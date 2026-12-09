-- App do locatário: saldo da caução, pagamento por Pix (Mercado Pago) com baixa automática e multa só depois de 00:00 para quem usa o app.
-- Pode rodar mais de uma vez.
-- 1) app_financeiro devolve também a caução: total, quanto já pagou (pago antes + parcelas recebidas) e quanto falta.
-- 2) Pix: o app pede (app_pix_preparar), o servidor do app cria a cobrança no Mercado Pago (app_pix_registrar);
--    quando o Mercado Pago confirma, app_pix_confirmar_servico dá baixa em cada diária/parcela, do mais antigo para o mais novo.
-- 3) Multa: para locatário liberado no app, a diária vence às 00:00 do dia seguinte (em vez das 18h). Depois disso, multa de 11% como hoje.

-- ===== 1) Financeiro com a caução =====
create or replace function public.app_financeiro()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare a public.locatario_app_acessos; hoje date:=(now() at time zone 'America/Manaus')::date;
begin
 a:=public.app_meu_acesso();
 return jsonb_build_object('hoje',hoje,
  'aberto',coalesce((select jsonb_agg(to_jsonb(q) order by q.vencimento,q.tipo) from (
    select 'diaria' tipo,'Diária' titulo,b.placa detalhe,b.competencia vencimento,b.diaria+b.multa valor,b.multa,
     coalesce((select sum(x.valor) from public.frota_recebimentos x where x.empresa_id=b.empresa_id and x.grupo_id=b.grupo_id and x.competencia=b.competencia),0) recebido,
     null::uuid debito_id,null::int parcela,null::int parcelas
    from public.frota_cobrancas b where b.empresa_id=a.empresa_id and b.cliente_id=a.cliente_id
    union all
    select d.categoria,case d.categoria when 'caucao' then 'Caução' when 'manutencao' then 'Manutenção' when 'multa' then 'Multa' else 'Parcela' end,d.descricao,p.vencimento,p.valor,0,
     coalesce((select sum(x.valor) from public.cliente_debito_recebimentos x where x.parcela_id=p.id),0),d.id,p.numero,
     (select count(*)::int from public.cliente_debito_parcelas z where z.debito_id=d.id)
    from public.cliente_debito_parcelas p join public.cliente_debitos d on d.id=p.debito_id
    where p.empresa_id=a.empresa_id and d.cliente_id=a.cliente_id) q where q.valor>q.recebido),'[]'::jsonb),
  'parcelamentos',coalesce((select jsonb_agg(to_jsonb(q) order by q.proxima nulls last) from (
    select d.id,d.categoria,d.descricao,count(p.*)::int parcelas,
     count(*) filter(where p.valor<=coalesce(r.recebido,0))::int pagas,
     sum(p.valor) total,sum(least(p.valor,coalesce(r.recebido,0))) pago,
     min(p.vencimento) filter(where p.valor>coalesce(r.recebido,0)) proxima,
     (array_agg(p.valor order by p.numero) filter(where p.valor>coalesce(r.recebido,0)))[1] valor_proxima,
     count(*) filter(where p.valor>coalesce(r.recebido,0) and p.vencimento<hoje)::int atrasadas
    from public.cliente_debitos d join public.cliente_debito_parcelas p on p.debito_id=d.id
    left join lateral (select sum(x.valor) recebido from public.cliente_debito_recebimentos x where x.parcela_id=p.id) r on true
    where d.empresa_id=a.empresa_id and d.cliente_id=a.cliente_id
    group by d.id,d.categoria,d.descricao having sum(p.valor)>sum(least(p.valor,coalesce(r.recebido,0)))) q),'[]'::jsonb),
  'caucao',(select case when count(*)=0 then null else jsonb_build_object('total',sum(d.valor_total),'pago',sum(d.pago_anterior+coalesce(r.recebido,0)),
     'falta',greatest(sum(d.valor_total)-sum(d.pago_anterior+coalesce(r.recebido,0)),0)) end
    from public.cliente_debitos d
    left join lateral (select sum(least(p.valor,coalesce((select sum(x.valor) from public.cliente_debito_recebimentos x where x.parcela_id=p.id),0))) recebido
     from public.cliente_debito_parcelas p where p.debito_id=d.id) r on true
    where d.empresa_id=a.empresa_id and d.cliente_id=a.cliente_id and d.categoria='caucao'),
  'multa_ate',case when a.liberado then '00:00' else '18:00' end,
  'pix',(select jsonb_build_object('id',x.id,'valor',x.valor,'status',x.status,'qr_code',x.qr_code,'qr_base64',x.qr_base64,'link',x.link,'expira_em',x.expira_em)
    from public.app_pix x where x.cliente_id=a.cliente_id and x.empresa_id=a.empresa_id and x.status='pendente' and x.expira_em>now() order by x.criado_em desc limit 1),
  'pagos',coalesce((select jsonb_agg(x) from (select x from jsonb_array_elements(public.locatario_extrato_dados(a.empresa_id,a.cliente_id)->'pagamentos') x limit 60) y),'[]'::jsonb));
end $$;

-- ===== 2) Pix =====
create table if not exists public.app_pix(
 id uuid primary key default gen_random_uuid(),
 empresa_id uuid not null references public.empresas(id),
 cliente_id uuid not null,
 auth_user_id uuid not null,
 valor numeric(12,2) not null check(valor>0),
 itens jsonb not null,
 status text not null default 'criando' check(status in ('criando','pendente','pago','expirado','erro')),
 mp_id text unique,
 qr_code text, qr_base64 text, link text,
 expira_em timestamptz not null,
 criado_em timestamptz not null default now(),
 pago_em timestamptz, valor_pago numeric(12,2), observacao text
);
create index if not exists app_pix_cliente on public.app_pix(cliente_id,criado_em desc);
alter table public.app_pix enable row level security;
revoke all on public.app_pix from public,anon,authenticated;

-- O que vence até hoje e ainda não foi pago, do mais antigo para o mais novo (diárias e parcelas).
create or replace function public.app_pix_devido(p_empresa uuid,p_cliente uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(q) order by q.vencimento,q.ordem),'[]'::jsonb) from (
  select 'diaria' tipo,1 ordem,b.grupo_id,b.competencia,null::uuid parcela_id,b.competencia vencimento,'Diária · '||b.placa descricao,
   b.diaria+b.multa-coalesce((select sum(x.valor) from public.frota_recebimentos x where x.empresa_id=b.empresa_id and x.grupo_id=b.grupo_id and x.competencia=b.competencia),0) valor
  from public.frota_cobrancas b where b.empresa_id=p_empresa and b.cliente_id=p_cliente and b.competencia<=(now() at time zone 'America/Manaus')::date
  union all
  select 'parcela',2,null,null,p.id,p.vencimento,d.descricao||' · parcela '||p.numero,
   p.valor-coalesce((select sum(x.valor) from public.cliente_debito_recebimentos x where x.parcela_id=p.id),0)
  from public.cliente_debito_parcelas p join public.cliente_debitos d on d.id=p.debito_id
  where p.empresa_id=p_empresa and d.cliente_id=p_cliente and p.vencimento<=(now() at time zone 'America/Manaus')::date
 ) q where q.valor>0.004;
$$;
revoke all on function public.app_pix_devido(uuid,uuid) from public,anon,authenticated;

-- Locatário: prepara o Pix do que vence até hoje. Se já existe um Pix pendente do mesmo valor e ainda válido, devolve ele.
-- Vale até 00:00 (no mínimo 30 minutos, exigência do Mercado Pago).
create or replace function public.app_pix_preparar()
returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.locatario_app_acessos; itens jsonb; total numeric; x public.app_pix; email text; nome text;
begin
 a:=public.app_meu_acesso();
 perform pg_advisory_xact_lock(hashtextextended('pix:'||a.cliente_id::text,0));
 itens:=public.app_pix_devido(a.empresa_id,a.cliente_id);
 select round(coalesce(sum((i->>'valor')::numeric),0),2) into total from jsonb_array_elements(itens) i;
 if total<=0 then raise exception 'Você não tem nada para pagar hoje.'; end if;
 select * into x from public.app_pix where cliente_id=a.cliente_id and empresa_id=a.empresa_id and status in ('pendente','criando') and valor=total and expira_em>now()+interval '5 minutes' order by criado_em desc limit 1;
 if x.id is null then
  update public.app_pix set status='expirado' where cliente_id=a.cliente_id and status in ('pendente','criando');
  insert into public.app_pix(empresa_id,cliente_id,auth_user_id,valor,itens,expira_em)
  values(a.empresa_id,a.cliente_id,auth.uid(),total,itens,greatest((((now() at time zone 'America/Manaus')::date+1)::timestamp at time zone 'America/Manaus'),now()+interval '31 minutes'))
  returning * into x;
 end if;
 select nullif(trim(c.email),''),c.nome_completo into email,nome from public.clientes c where c.id=a.cliente_id;
 return jsonb_build_object('id',x.id,'valor',x.valor,'status',x.status,'expira_em',x.expira_em,'mp_id',x.mp_id,'qr_code',x.qr_code,'qr_base64',x.qr_base64,'link',x.link,
  'quantidade',jsonb_array_length(x.itens),'email',email,'nome',nome);
end $$;
revoke all on function public.app_pix_preparar() from public,anon;
grant execute on function public.app_pix_preparar() to authenticated;

-- Locatário: situação de um Pix dele.
create or replace function public.app_pix_situacao(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare a public.locatario_app_acessos; x public.app_pix;
begin
 a:=public.app_meu_acesso();
 select * into x from public.app_pix where id=p_id and cliente_id=a.cliente_id;
 if x.id is null then raise exception 'Pagamento não encontrado.'; end if;
 return jsonb_build_object('id',x.id,'status',case when x.status='pendente' and x.expira_em<now() then 'expirado' else x.status end,'mp_id',x.mp_id,'valor',x.valor,'pago_em',x.pago_em);
end $$;
revoke all on function public.app_pix_situacao(uuid) from public,anon;
grant execute on function public.app_pix_situacao(uuid) to authenticated;

-- Servidor do app: guarda a cobrança criada no Mercado Pago.
create or replace function public.app_pix_registrar(p_id uuid,p_mp_id text,p_qr text,p_base64 text,p_link text)
returns void language sql security definer set search_path='' as $$
 update public.app_pix set mp_id=p_mp_id,qr_code=p_qr,qr_base64=p_base64,link=p_link,status='pendente' where id=p_id and status='criando';
$$;

-- Servidor do app: o Mercado Pago confirmou o pagamento (valor e data conferidos lá). Dá baixa uma vez só.
-- Cada item recebe no máximo o que ainda falta nele hoje; se alguém já tinha dado baixa à mão, a sobra fica anotada para a equipe.
create or replace function public.app_pix_confirmar_servico(p_id uuid,p_mp_id text,p_valor numeric,p_pago_em timestamptz)
returns jsonb language plpgsql security definer set search_path='' as $$
declare x public.app_pix; i jsonb; falta numeric; usar numeric; resto numeric; baixados int:=0;
begin
 select * into x from public.app_pix where id=p_id for update;
 if x.id is null then return jsonb_build_object('ok',false,'motivo','não encontrado'); end if;
 if x.status='pago' then return jsonb_build_object('ok',true,'ja_baixado',true); end if;
 if x.mp_id is distinct from p_mp_id then return jsonb_build_object('ok',false,'motivo','pagamento de outra cobrança'); end if;
 if p_valor is null or p_valor<x.valor-0.009 then
  update public.app_pix set status='erro',observacao='Valor pago ('||coalesce(p_valor::text,'?')||') menor que o cobrado. Conferir.' where id=x.id;
  return jsonb_build_object('ok',false,'motivo','valor menor');
 end if;
 resto:=round(p_valor,2);
 for i in select value from jsonb_array_elements(x.itens) loop
  if i->>'tipo'='diaria' then
   select b.diaria+b.multa-coalesce((select sum(r.valor) from public.frota_recebimentos r where r.empresa_id=b.empresa_id and r.grupo_id=b.grupo_id and r.competencia=b.competencia),0)
    into falta from public.frota_cobrancas b where b.empresa_id=x.empresa_id and b.grupo_id=(i->>'grupo_id')::uuid and b.competencia=(i->>'competencia')::date;
   usar:=least(coalesce(falta,0),(i->>'valor')::numeric,resto);
   if usar>0 then insert into public.frota_recebimentos(empresa_id,grupo_id,competencia,valor,criado_por,recebido_em,origem)
    values(x.empresa_id,(i->>'grupo_id')::uuid,(i->>'competencia')::date,usar,x.auth_user_id,p_pago_em,'pix_app');resto:=resto-usar;baixados:=baixados+1;end if;
  else
   select p.valor-coalesce((select sum(r.valor) from public.cliente_debito_recebimentos r where r.parcela_id=p.id),0) into falta from public.cliente_debito_parcelas p where p.id=(i->>'parcela_id')::uuid;
   usar:=least(coalesce(falta,0),(i->>'valor')::numeric,resto);
   if usar>0 then insert into public.cliente_debito_recebimentos(id,empresa_id,parcela_id,valor,recebido_em,observacao,criado_por)
    values(gen_random_uuid(),x.empresa_id,(i->>'parcela_id')::uuid,usar,p_pago_em,'Pix pelo app · Mercado Pago '||p_mp_id,x.auth_user_id);resto:=resto-usar;baixados:=baixados+1;end if;
  end if;
 end loop;
 update public.app_pix set status='pago',pago_em=p_pago_em,valor_pago=p_valor,
  observacao=case when resto>0.009 then 'Sobrou R$ '||to_char(resto,'FM999990D00')||' (já havia baixa à mão em algum item). Conferir com o locatário.' end where id=x.id;
 return jsonb_build_object('ok',true,'baixados',baixados,'sobra',resto);
end $$;
revoke all on function public.app_pix_registrar(uuid,text,text,text,text),public.app_pix_confirmar_servico(uuid,text,numeric,timestamptz) from public,anon,authenticated;
grant execute on function public.app_pix_registrar(uuid,text,text,text,text),public.app_pix_confirmar_servico(uuid,text,numeric,timestamptz) to service_role;

-- ===== 3) Multa às 00:00 para quem usa o app =====
-- A diária nasce com vencimento às 18h; para locatário liberado no app, passa para 00:00 do dia seguinte.
create or replace function public.frota_cobranca_vencimento_app()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.cliente_id is not null and exists(select 1 from public.locatario_app_acessos a where a.empresa_id=new.empresa_id and a.cliente_id=new.cliente_id and a.liberado) then
  new.vencimento:=((new.competencia+1)::timestamp at time zone 'America/Manaus');
 end if;
 return new;
end $$;
drop trigger if exists frota_cobranca_vencimento_app on public.frota_cobrancas;
create trigger frota_cobranca_vencimento_app before insert on public.frota_cobrancas for each row execute function public.frota_cobranca_vencimento_app();
-- Diárias de hoje ainda sem multa, de quem já está liberado no app: passam a vencer às 00:00.
update public.frota_cobrancas b set vencimento=((b.competencia+1)::timestamp at time zone 'America/Manaus')
 where b.multa=0 and b.vencimento>now() and exists(select 1 from public.locatario_app_acessos a where a.empresa_id=b.empresa_id and a.cliente_id=b.cliente_id and a.liberado);

select 'Caução, Pix e multa às 00:00 do app prontos' as resultado;
