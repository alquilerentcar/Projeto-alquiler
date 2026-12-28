-- Parcelamento de infrações: escolhe quais multas do mesmo locatário entram, o prazo (primeiro e último vencimento) e o valor a pagar.
-- As parcelas nascem como débito do locatário (categoria 'multa'), então aparecem em Contas a receber e na baixa do Financeiro.
-- Depende de sql/infracoes.sql e sql/clientes_operacao_complementos.sql.

-- 1) Nova situação: parcelada (a multa saiu do controle e virou débito parcelado).
do $$declare c text;begin
 select conname into c from pg_constraint where conrelid='public.infracoes'::regclass and contype='c' and pg_get_constraintdef(oid) like '%situacao%';
 if c is not null then execute format('alter table public.infracoes drop constraint %I',c);end if;
 alter table public.infracoes add constraint infracoes_situacao_check check(situacao in ('aberta','vencida','recurso','descontada','paga','cancelada','parcelada'));
end$$;

-- 2) Quais infrações estão em qual parcelamento (e como estavam antes, para desfazer).
create table if not exists public.infracao_parcelamentos(
 infracao_id uuid primary key references public.infracoes(id),
 empresa_id uuid not null references public.empresas(id),
 debito_id uuid not null references public.cliente_debitos(id),
 situacao_anterior text not null,
 criado_em timestamptz not null default now()
);
create index if not exists infracao_parcelamentos_debito on public.infracao_parcelamentos(debito_id);
alter table public.infracao_parcelamentos enable row level security;
revoke all on public.infracao_parcelamentos from public, anon, authenticated;

-- 3) Quantas parcelas cabem entre o primeiro e o último vencimento.
create or replace function public.infracao_parcelas_prazo(p_inicio date,p_fim date,p_periodicidade text) returns integer
language plpgsql immutable set search_path='' as $$
declare n integer:=1;
begin
 if p_inicio is null or p_fim is null or p_fim<p_inicio then return null; end if;
 if p_periodicidade='diaria' then return (p_fim-p_inicio)+1; end if;
 if p_periodicidade='semanal' then return ((p_fim-p_inicio)/7)+1; end if;
 if p_periodicidade='mensal' then
  while n<=731 and (p_inicio+make_interval(months=>n))::date<=p_fim loop n:=n+1; end loop;
  return n;
 end if;
 return null;
end $$;

-- 4) Parcelar. Só administrador (é dinheiro a receber). A mesma operação não cria duas dívidas.
create or replace function public.infracoes_parcelar(p_empresa uuid,p_operacao uuid,p_cliente uuid,p_infracoes uuid[],p_total numeric,p_inicio date,p_fim date,p_periodicidade text) returns uuid
language plpgsql security definer set search_path='' as $$
declare ids uuid[]; sel record; n integer; soma numeric; autos text; centavos bigint; base bigint; resto bigint; i integer; venc date; pedido jsonb; original public.cliente_debitos; qtd integer;
begin
 if auth.uid() is null or not coalesce(public.acesso_admin_empresa(p_empresa),false) then raise exception using errcode='42501',message='Somente o administrador pode parcelar infrações.'; end if;
 if p_operacao is null or p_cliente is null or p_infracoes is null then raise exception 'Escolha o locatário e as infrações.'; end if;
 select array_agg(distinct x order by x) into ids from unnest(p_infracoes) x;
 qtd:=coalesce(array_length(ids,1),0);
 if qtd not between 1 and 60 then raise exception 'Escolha de 1 a 60 infrações.'; end if;
 if p_periodicidade is null or p_periodicidade not in ('diaria','semanal','mensal') then raise exception 'Escolha diária, semanal ou mensal.'; end if;
 if p_inicio is null or p_fim is null or not isfinite(p_inicio) or not isfinite(p_fim) or p_fim<p_inicio then raise exception 'O último vencimento não pode ser antes do primeiro.'; end if;
 n:=public.infracao_parcelas_prazo(p_inicio,p_fim,p_periodicidade);
 if n is null or n not between 1 and 730 then raise exception 'O prazo comporta de 1 a 730 parcelas. Ajuste as datas ou a periodicidade.'; end if;
 if p_total is null or p_total::text in ('NaN','Infinity','-Infinity') or p_total<=0 or p_total>9999999.99 or p_total<>round(p_total,2) then raise exception 'Confira o valor a pagar.'; end if;
 if not exists(select 1 from public.clientes where id=p_cliente and empresa_id=p_empresa) then raise exception 'Locatário não encontrado nesta empresa.'; end if;
 centavos:=(p_total*100)::bigint; if centavos<n then raise exception 'Com % parcelas, cada uma ficaria abaixo de R$ 0,01. Reduza o prazo ou aumente o valor.',n; end if;
 pedido:=jsonb_build_object('cliente',p_cliente,'infracoes',to_jsonb(ids),'total',p_total,'inicio',p_inicio,'fim',p_fim,'periodicidade',p_periodicidade);
 perform pg_advisory_xact_lock(hashtextextended(p_empresa::text||p_operacao::text,0));
 select * into original from public.cliente_debitos where id=p_operacao;
 if found then if original.empresa_id<>p_empresa or original.pedido<>pedido then raise exception 'Operação já utilizada com outros dados.'; end if; return original.id; end if;
 -- Todas devem ser da empresa, do mesmo locatário e ainda pendentes (não pagas, não canceladas, não parceladas).
 select count(*),coalesce(sum(valor),0),string_agg(auto,', ' order by ocorrida_em) into qtd,soma,autos
  from public.infracoes where id=any(ids) and empresa_id=p_empresa and cliente_id=p_cliente and situacao in ('aberta','vencida','recurso');
 if qtd<>array_length(ids,1) then raise exception 'Todas as infrações escolhidas devem ser pendentes e do mesmo locatário, sem parcelamento anterior.'; end if;
 insert into public.cliente_debitos(id,empresa_id,cliente_id,categoria,descricao,valor_total,pago_anterior,pedido,criado_por)
 values(p_operacao,p_empresa,p_cliente,'multa',left('Parcelamento de infrações: '||autos,990),p_total,0,pedido,auth.uid());
 base:=centavos/n; resto:=centavos%n;
 for i in 1..n loop
  venc:=case p_periodicidade when 'mensal' then (p_inicio+make_interval(months=>i-1))::date when 'semanal' then p_inicio+(i-1)*7 else p_inicio+i-1 end;
  insert into public.cliente_debito_parcelas(empresa_id,debito_id,numero,vencimento,valor) values(p_empresa,p_operacao,i,venc,(base+case when i=n then resto else 0 end)::numeric/100);
 end loop;
 insert into public.infracao_parcelamentos(infracao_id,empresa_id,debito_id,situacao_anterior)
  select id,empresa_id,p_operacao,situacao from public.infracoes where id=any(ids);
 update public.infracoes set situacao='parcelada',atualizado_por=auth.uid(),atualizado_em=now() where id=any(ids);
 return p_operacao;
end $$;

-- 5) Desfazer: só enquanto nenhuma parcela recebeu pagamento. As infrações voltam à situação de antes.
create or replace function public.infracoes_parcelamento_desfazer(p_empresa uuid,p_debito uuid) returns integer
language plpgsql security definer set search_path='' as $$
declare qtd integer;
begin
 if auth.uid() is null or not coalesce(public.acesso_admin_empresa(p_empresa),false) then raise exception using errcode='42501',message='Somente o administrador pode desfazer o parcelamento.'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_empresa::text||p_debito::text,0));
 if not exists(select 1 from public.infracao_parcelamentos where debito_id=p_debito and empresa_id=p_empresa) then raise exception 'Parcelamento não encontrado.'; end if;
 if exists(select 1 from public.cliente_debito_recebimentos r join public.cliente_debito_parcelas p on p.id=r.parcela_id where p.debito_id=p_debito) then
  raise exception 'Já há pagamento nas parcelas. Não dá para desfazer; use a baixa do Financeiro.'; end if;
 update public.infracoes i set situacao=l.situacao_anterior,atualizado_por=auth.uid(),atualizado_em=now()
  from public.infracao_parcelamentos l where l.infracao_id=i.id and l.debito_id=p_debito and l.empresa_id=p_empresa;
 get diagnostics qtd=row_count;
 delete from public.infracao_parcelamentos where debito_id=p_debito and empresa_id=p_empresa;
 delete from public.cliente_debito_parcelas where debito_id=p_debito and empresa_id=p_empresa;
 delete from public.cliente_debitos where id=p_debito and empresa_id=p_empresa;
 return qtd;
end $$;

-- 6) Painel: cada infração diz em qual parcelamento está e quanto já foi pago dele.
create or replace function public.infracoes_painel(p_empresa uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception 'Sem acesso.'; end if;
 return jsonb_build_object(
  'infracoes',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'carro_id',i.carro_id,'placa',c.placa,'modelo',c.modelo,'auto',i.auto,'ocorrida_em',i.ocorrida_em,'hora_informada',i.hora_informada,
    'local',i.local,'descricao',i.descricao,'valor',i.valor,'cliente_id',i.cliente_id,'cliente',k.nome_completo,'sugerido_id',i.cliente_sugerido_id,'sugerido',s.nome_completo,
    'condutor',i.condutor_informado,'situacao',i.situacao,'observacao',i.observacao,'debito_id',l.debito_id,
    'pago_parcelamento',case when l.debito_id is null then null else coalesce((select sum(r.valor) from public.cliente_debito_parcelas pp join public.cliente_debito_recebimentos r on r.parcela_id=pp.id where pp.debito_id=l.debito_id),0) end) order by i.ocorrida_em desc)
   from public.infracoes i join public.carros c on c.id=i.carro_id left join public.clientes k on k.id=i.cliente_id left join public.clientes s on s.id=i.cliente_sugerido_id
   left join public.infracao_parcelamentos l on l.infracao_id=i.id where i.empresa_id=p_empresa),'[]'::jsonb),
  'carros',coalesce((select jsonb_agg(jsonb_build_object('id',id,'placa',placa,'modelo',modelo) order by placa) from public.carros where empresa_id=p_empresa),'[]'::jsonb),
  'clientes',coalesce((select jsonb_agg(jsonb_build_object('id',id,'nome',nome_completo) order by nome_completo) from public.clientes where empresa_id=p_empresa and nome_completo is not null),'[]'::jsonb),
  'admin',coalesce(public.acesso_admin_empresa(p_empresa),false));
end $$;

-- 7) Editar uma infração não pode mexer à mão na situação "parcelada": entra e sai só pelo parcelamento.
create or replace function public.infracao_salvar(p_empresa uuid,p_id uuid,p_dados jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_carro uuid:=nullif(p_dados->>'carro_id','')::uuid; v_cliente uuid:=nullif(p_dados->>'cliente_id','')::uuid;
 v_auto text:=upper(regexp_replace(coalesce(p_dados->>'auto',''),'\s','','g')); v_valor numeric:=nullif(p_dados->>'valor','')::numeric;
 v_data date:=nullif(p_dados->>'data','')::date; v_hora time:=nullif(p_dados->>'hora','')::time; v_sit text:=coalesce(nullif(p_dados->>'situacao',''),'aberta'); v_quando timestamptz; v_atual public.infracoes;
begin
 if auth.uid() is null or not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception 'Sem acesso.'; end if;
 if not exists(select 1 from public.carros where id=v_carro and empresa_id=p_empresa) then raise exception 'Escolha um carro da frota.'; end if;
 if v_cliente is not null and not exists(select 1 from public.clientes where id=v_cliente and empresa_id=p_empresa) then raise exception 'Locatário não encontrado nesta empresa.'; end if;
 if length(v_auto) not between 3 and 40 then raise exception 'Informe o número do auto.'; end if;
 if v_data is null then raise exception 'Informe a data da infração.'; end if;
 v_quando:=(v_data+coalesce(v_hora,time '00:00')) at time zone 'America/Manaus';
 if v_quando>now() then raise exception 'A data da infração não pode estar no futuro.'; end if;
 if v_valor is null or v_valor::text in ('NaN','Infinity','-Infinity') or v_valor<=0 or v_valor>9999999 or v_valor<>round(v_valor,2) then raise exception 'Confira o valor da multa.'; end if;
 if v_sit not in ('aberta','vencida','recurso','descontada','paga','cancelada','parcelada') then raise exception 'Situação inválida.'; end if;
 if p_id is not null then select * into v_atual from public.infracoes where id=p_id and empresa_id=p_empresa; end if;
 if v_sit='parcelada' and v_atual.situacao is distinct from 'parcelada' then raise exception 'A situação Parcelada só vem do parcelamento.'; end if;
 if v_atual.situacao='parcelada' then
  if v_sit<>'parcelada' then raise exception 'Esta infração está parcelada. Desfaça o parcelamento primeiro.'; end if;
  if v_valor<>v_atual.valor or v_cliente is distinct from v_atual.cliente_id then raise exception 'Infração parcelada: valor e locatário não mudam. Desfaça o parcelamento primeiro.'; end if;
 end if;
 if exists(select 1 from public.infracoes where empresa_id=p_empresa and auto=v_auto and id is distinct from p_id) then raise exception 'O auto % já está cadastrado.',v_auto; end if;
 if p_id is null then
  insert into public.infracoes(empresa_id,carro_id,auto,ocorrida_em,hora_informada,local,descricao,valor,cliente_id,situacao,observacao)
  values(p_empresa,v_carro,v_auto,v_quando,v_hora is not null,nullif(trim(p_dados->>'local'),''),nullif(trim(p_dados->>'descricao'),''),v_valor,v_cliente,v_sit,nullif(trim(p_dados->>'observacao'),'')) returning id into v_id;
 else
  update public.infracoes set carro_id=v_carro,auto=v_auto,ocorrida_em=v_quando,hora_informada=v_hora is not null,local=nullif(trim(p_dados->>'local'),''),descricao=nullif(trim(p_dados->>'descricao'),''),
   valor=v_valor,cliente_id=v_cliente,situacao=v_sit,observacao=nullif(trim(p_dados->>'observacao'),''),atualizado_por=auth.uid(),atualizado_em=now()
  where id=p_id and empresa_id=p_empresa returning id into v_id;
  if v_id is null then raise exception 'Infração não encontrada.'; end if;
 end if;
 return v_id;
end $$;

revoke all on function public.infracao_parcelas_prazo(date,date,text), public.infracoes_parcelar(uuid,uuid,uuid,uuid[],numeric,date,date,text),
 public.infracoes_parcelamento_desfazer(uuid,uuid), public.infracoes_painel(uuid), public.infracao_salvar(uuid,uuid,jsonb) from public, anon;
grant execute on function public.infracao_parcelas_prazo(date,date,text), public.infracoes_parcelar(uuid,uuid,uuid,uuid[],numeric,date,date,text),
 public.infracoes_parcelamento_desfazer(uuid,uuid), public.infracoes_painel(uuid), public.infracao_salvar(uuid,uuid,jsonb) to authenticated;
