-- Agenda do grupo: calendário com o que foi agendado (manutenção, revisão, outro), registros do dia
-- e o que o sistema já registra sozinho (manutenções abertas/concluídas, entradas e saídas de peças, substituições).
-- Cada pessoa vê só as empresas em que tem acesso à Locação ou à Oficina.

create table if not exists public.agenda_itens(
 id uuid primary key default gen_random_uuid(),
 empresa_id uuid not null references public.empresas(id),
 data date not null,
 hora time,
 tipo text not null check(tipo in ('manutencao','revisao','registro','outro')),
 titulo text not null check(length(titulo) between 2 and 200),
 descricao text check(descricao is null or length(descricao)<=2000),
 placa text check(placa is null or placa ~ '^[A-Z0-9]{7,8}$'),
 responsavel text check(responsavel is null or length(responsavel) between 2 and 60),
 status text not null default 'agendado' check(status in ('agendado','feito','cancelado')),
 feito_em timestamptz, feito_por uuid,
 criado_por uuid default auth.uid(), criado_em timestamptz not null default now(),
 atualizado_por uuid, atualizado_em timestamptz not null default now()
);
create index if not exists agenda_itens_data on public.agenda_itens(empresa_id,data);
alter table public.agenda_itens enable row level security;
revoke all on public.agenda_itens from anon, authenticated;

create or replace function public.agenda_pode(p_empresa uuid) returns boolean
language sql stable security definer set search_path=public as $$
 select auth.uid() is not null and (coalesce(public.acesso_modulo(p_empresa,'locacao'),false) or coalesce(public.acesso_modulo(p_empresa,'oficina'),false))
$$;
revoke all on function public.agenda_pode(uuid) from public, anon;

-- Eventos de um período (no máximo 62 dias), em horário de Manaus.
create or replace function public.agenda_eventos(p_de date, p_ate date) returns jsonb
language plpgsql stable security definer set search_path=public as $$
declare tz constant text := 'America/Manaus'; r jsonb;
begin
 if auth.uid() is null then raise exception 'Entre no sistema.'; end if;
 if p_de is null or p_ate is null or p_ate<p_de or p_ate-p_de>62 then raise exception 'Escolha um período de até 62 dias.'; end if;
 with emp as (select e.id, e.nome_fantasia nome from public.empresas e where public.agenda_pode(e.id)),
 resp as (select upper(placa) placa, max(responsavel_adm) responsavel from public.carros where responsavel_adm is not null group by 1),
 ev as (
  -- Agendamentos e registros
  select 'agenda:'||a.id id, a.id item_id, a.data, to_char(a.hora,'HH24:MI') hora,
   case when a.tipo='registro' then 'registro' else 'agendado' end categoria, a.tipo subtipo, a.titulo, a.descricao detalhe,
   a.placa, a.status, emp.nome empresa, a.empresa_id, coalesce(a.responsavel,resp.responsavel) responsavel, null::text link
  from public.agenda_itens a join emp on emp.id=a.empresa_id left join resp on resp.placa=a.placa
  where a.data between p_de and p_ate
  union all
  -- Manutenção aberta
  select 'man-ab:'||m.id, null, (coalesce(m.entrada_em,m.criado_em) at time zone tz)::date, to_char(coalesce(m.entrada_em,m.criado_em) at time zone tz,'HH24:MI'),
   'manutencao_aberta', m.tipo, 'Manutenção #'||m.numero||' aberta · '||coalesce(m.placa,'')||coalesce(' · '||m.veiculo,''), m.motivo,
   m.placa, m.status, emp.nome, m.empresa_id, resp.responsavel, 'oficina.html?secao=manutencoes&busca='||coalesce(m.placa,'')
  from public.oficina_manutencoes m join emp on emp.id=m.empresa_id left join resp on resp.placa=upper(m.placa)
  where (coalesce(m.entrada_em,m.criado_em) at time zone tz)::date between p_de and p_ate
  union all
  -- Manutenção concluída
  select 'man-ok:'||m.id, null, (m.concluida_em at time zone tz)::date, to_char(m.concluida_em at time zone tz,'HH24:MI'),
   'manutencao_feita', m.tipo, 'Manutenção #'||m.numero||' concluída · '||coalesce(m.placa,'')||coalesce(' · '||m.veiculo,''), m.motivo,
   m.placa, m.status, emp.nome, m.empresa_id, resp.responsavel, 'oficina.html?secao=manutencoes&busca='||coalesce(m.placa,'')
  from public.oficina_manutencoes m join emp on emp.id=m.empresa_id left join resp on resp.placa=upper(m.placa)
  where m.concluida_em is not null and m.status<>'cancelada' and (m.concluida_em at time zone tz)::date between p_de and p_ate
  union all
  -- Entradas e saídas de peças (uma linha por operação)
  select 'mov:'||g.chave, null, (g.quando at time zone tz)::date, to_char(g.quando at time zone tz,'HH24:MI'),
   case g.tipo when 'entrada' then 'entrada_pecas' else 'saida_pecas' end, g.destino,
   case g.tipo when 'entrada' then 'Entrada de peças'||coalesce(' · '||g.fornecedor,'')||coalesce(' · '||g.documento,'')
    else 'Saída de peças'||coalesce(' · '||g.placa,'')||case when g.placa is null and g.destino is not null then ' · '||replace(g.destino,'_',' ') else '' end end,
   g.itens, g.placa, null, emp.nome, g.empresa_id, resp.responsavel, 'oficina.html?secao=movimentos'
  from (select coalesce(x.operacao_id,x.id)::text chave, x.empresa_id, x.tipo, min(x.criado_em) quando, max(x.placa) placa, max(x.fornecedor) fornecedor,
         max(x.documento) documento, max(x.destino) destino,
         string_agg(p.descricao||' ('||trim(to_char(abs(x.quantidade),'FM999G990D###'))||')',', ' order by p.descricao) itens
        from public.oficina_movimentos x join public.oficina_produtos p on p.id=x.produto_id
        where x.tipo in ('entrada','saida') and (x.criado_em at time zone tz)::date between p_de and p_ate
        group by 1,2,3) g
  join emp on emp.id=g.empresa_id left join resp on resp.placa=upper(g.placa)
  union all
  -- Substituições de carro
  select 'sub:'||s.id, null, (coalesce(s.data_troca,s.criado_em) at time zone tz)::date, to_char(coalesce(s.data_troca,s.criado_em) at time zone tz,'HH24:MI'),
   'substituicao', case when s.confirmado_em is null then 'rascunho' else 'confirmada' end,
   'Substituição · '||coalesce(a.placa,'?')||' → '||coalesce(b.placa,'?'),
   coalesce(to_jsonb(cl)->>'nome_completo',to_jsonb(cl)->>'nome',to_jsonb(cl)->>'razao_social'),
   b.placa, case when s.confirmado_em is null then 'rascunho' else 'confirmada' end, emp.nome, s.empresa_id, resp.responsavel, 'frota.html'
  from public.frota_substituicoes s join emp on emp.id=s.empresa_id
   left join public.carros a on a.id=s.anterior_id left join public.carros b on b.id=s.posterior_id
   left join public.clientes cl on cl.id=s.cliente_id left join resp on resp.placa=upper(b.placa)
  where (coalesce(s.data_troca,s.criado_em) at time zone tz)::date between p_de and p_ate
 )
 select coalesce(jsonb_agg(to_jsonb(ev) order by ev.data, ev.hora nulls first, ev.categoria),'[]') into r from ev;
 return jsonb_build_object('eventos',r,'empresas',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'nome',nome) order by nome),'[]') from (select e.id, e.nome_fantasia nome from public.empresas e where public.agenda_pode(e.id)) emp),
  'responsaveis',(select coalesce(jsonb_agg(distinct responsavel_adm),'[]') from public.carros where responsavel_adm is not null and public.agenda_pode(empresa_id)));
end $$;

-- Criar ou editar um agendamento / registro.
create or replace function public.agenda_salvar(p_id uuid, p_dados jsonb) returns jsonb
language plpgsql security definer set search_path=public as $$
declare a public.agenda_itens; emp uuid := nullif(p_dados->>'empresa_id','')::uuid; pl text := nullif(upper(regexp_replace(coalesce(p_dados->>'placa',''),'[^A-Za-z0-9]','','g')),'');
begin
 if p_id is not null then select * into a from public.agenda_itens where id=p_id for update; if not found then raise exception 'Item não encontrado.'; end if; emp:=a.empresa_id; end if;
 if emp is null or not public.agenda_pode(emp) then raise exception 'Sem acesso à agenda desta empresa.'; end if;
 if nullif(p_dados->>'data','') is null then raise exception 'Informe a data.'; end if;
 if length(trim(coalesce(p_dados->>'titulo','')))<2 then raise exception 'Escreva o que é (título).'; end if;
 if p_id is null then
  insert into public.agenda_itens(empresa_id,data,hora,tipo,titulo,descricao,placa,responsavel)
  values(emp,(p_dados->>'data')::date,nullif(p_dados->>'hora','')::time,coalesce(nullif(p_dados->>'tipo',''),'manutencao'),trim(p_dados->>'titulo'),
   nullif(trim(coalesce(p_dados->>'descricao','')),''),pl,nullif(trim(coalesce(p_dados->>'responsavel','')),''))
  returning * into a;
 else
  update public.agenda_itens set data=(p_dados->>'data')::date,hora=nullif(p_dados->>'hora','')::time,tipo=coalesce(nullif(p_dados->>'tipo',''),tipo),
   titulo=trim(p_dados->>'titulo'),descricao=nullif(trim(coalesce(p_dados->>'descricao','')),''),placa=pl,
   responsavel=nullif(trim(coalesce(p_dados->>'responsavel','')),''),atualizado_por=auth.uid(),atualizado_em=now()
  where id=p_id returning * into a;
 end if;
 return to_jsonb(a);
end $$;

-- Marcar como feito, cancelado ou voltar para agendado.
create or replace function public.agenda_status(p_id uuid, p_status text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare a public.agenda_itens;
begin
 select * into a from public.agenda_itens where id=p_id for update;
 if not found or not public.agenda_pode(a.empresa_id) then raise exception 'Item não encontrado.'; end if;
 if p_status not in ('agendado','feito','cancelado') then raise exception 'Situação inválida.'; end if;
 update public.agenda_itens set status=p_status,feito_em=case when p_status='feito' then now() end,feito_por=case when p_status='feito' then auth.uid() end,
  atualizado_por=auth.uid(),atualizado_em=now() where id=p_id returning * into a;
 return to_jsonb(a);
end $$;

revoke all on function public.agenda_eventos(date,date), public.agenda_salvar(uuid,jsonb), public.agenda_status(uuid,text) from public, anon;
grant execute on function public.agenda_eventos(date,date), public.agenda_salvar(uuid,jsonb), public.agenda_status(uuid,text) to authenticated;
