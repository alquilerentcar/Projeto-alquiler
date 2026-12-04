-- Executar inteiro como postgres. Cada etapa é transacional; não reaplicar scripts antigos depois.
-- Aplicar por último, após os SQLs atuais da Oficina. Não altera cobranças anteriores.
reset role;
begin;
alter table public.oficina_manutencoes add column if not exists responsavel_locacao_id uuid references public.locacoes(id);
create or replace function public.oficina_locacoes_cobranca(p_empresa uuid,p_manutencao uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare m public.oficina_manutencoes;
begin
 if not public.oficina_acesso(p_empresa) or not public.oficina_pode_aprovar(p_empresa) then raise exception using errcode='42501',message='Somente o analista da oficina.';end if;
 select * into m from public.oficina_manutencoes where id=p_manutencao and empresa_id=p_empresa;
 if m.id is null or not public.oficina_atende(p_empresa,m.responsavel_empresa_id) then raise exception 'Manutenção não encontrada ou empresa não atendida.';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'placa',c.placa,'inicio',l.data_inicio,'fim',l.data_fim,'status',l.status,'compativel',l.carro_id=m.carro_id and l.data_inicio<=m.entrada_em and (l.data_fim is null or l.data_fim>=m.entrada_em)) order by l.data_inicio desc)
 from public.locacoes l join public.carros c on c.id=l.carro_id where l.empresa_id=m.responsavel_empresa_id and l.cliente_id=m.responsavel_cliente_id and l.status<>'Cancelada'),'[]'::jsonb);
end $$;
-- Versão anterior (sem valor da parcela) não fica como segunda opção.
drop function if exists public.oficina_cobrar_vinculada(uuid,uuid,integer,date,uuid,boolean);
create or replace function public.oficina_cobrar_vinculada(p_empresa uuid,p_manutencao uuid,p_parcelas integer,p_primeiro date,p_locacao uuid default null,p_sem_locacao boolean default false,p_valor_parcela numeric default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare m public.oficina_manutencoes; o jsonb; valor numeric; novo uuid:=gen_random_uuid(); loc uuid; centavos bigint; total numeric; juros numeric:=0; base bigint; resto bigint; i int;
begin
 if not public.oficina_acesso(p_empresa) or not public.oficina_pode_aprovar(p_empresa) then raise exception using errcode='42501',message='Somente o analista da oficina lança a cobrança.'; end if;
 select * into m from public.oficina_manutencoes where id=p_manutencao and empresa_id=p_empresa for update;
 if m.id is null then raise exception 'Manutenção não encontrada.'; end if;
 if m.cobranca_debito_id is not null then raise exception 'A manutenção #% já foi cobrada do locatário.',m.numero; end if;
 if m.orcamento_status<>'aprovado' then raise exception 'O orçamento precisa ser aprovado pelo analista antes da cobrança.'; end if;
 if m.responsavel_cliente_id is null then raise exception 'Esta manutenção não tem locatário responsável.'; end if;
 if not public.oficina_atende(p_empresa,m.responsavel_empresa_id) then raise exception 'Esta oficina não atende a empresa do locatário.'; end if;
 if p_parcelas is null or p_parcelas not between 1 and 120 or p_primeiro is null or p_primeiro<(now() at time zone 'America/Manaus')::date-1 then
  raise exception 'Informe de 1 a 120 parcelas diárias e a data da primeira (a partir de hoje).';
 end if;
 o:=public.oficina_orcamento(p_empresa,p_manutencao); valor:=(o->'totais'->>'locatario')::numeric;
 if valor is distinct from (m.orcamento_aprovado->>'locatario')::numeric then raise exception 'O orçamento mudou depois da aprovação. Peça ao analista para revisar.'; end if;
 if valor<=0 then raise exception 'Não há valor a cobrar do locatário.'; end if;
 if not exists(select 1 from public.clientes where id=m.responsavel_cliente_id and empresa_id=m.responsavel_empresa_id) then raise exception 'Cliente não pertence à empresa responsável.';end if;
 if p_sem_locacao is null then raise exception 'Confirme se a cobrança possui contrato.';end if;
 if p_locacao is not null and p_sem_locacao then raise exception 'Escolha a locação ou a cobrança sem contrato, não ambos.';end if;
 if p_locacao is not null then
  select l.id into loc from public.locacoes l where l.id=p_locacao and l.empresa_id=m.responsavel_empresa_id and l.cliente_id=m.responsavel_cliente_id and l.status<>'Cancelada' for share;
  if loc is null then raise exception 'Locação não pertence ao cliente e à empresa responsáveis.';end if;
 elsif not p_sem_locacao then
  if (select count(*) from public.locacoes l where l.empresa_id=m.responsavel_empresa_id and l.cliente_id=m.responsavel_cliente_id and l.carro_id=m.carro_id and l.status<>'Cancelada' and l.data_inicio<=m.entrada_em and (l.data_fim is null or l.data_fim>=m.entrada_em))<>1 then raise exception 'Selecione a locação responsável. Sem contrato correspondente, confirme a cobrança no cadastro do locatário.';end if;
  select l.id into loc from public.locacoes l where l.empresa_id=m.responsavel_empresa_id and l.cliente_id=m.responsavel_cliente_id and l.carro_id=m.carro_id and l.status<>'Cancelada' and l.data_inicio<=m.entrada_em and (l.data_fim is null or l.data_fim>=m.entrada_em) for share;
 end if;
 -- Valor da parcela escolhido: o que passar do valor da manutenção é juros (nunca menos que o valor).
 if p_valor_parcela is not null then
  if p_valor_parcela::text in ('NaN','Infinity','-Infinity') or p_valor_parcela<=0 or p_valor_parcela<>round(p_valor_parcela,2) then raise exception 'Valor da parcela inválido.'; end if;
  if p_valor_parcela*p_parcelas<valor then raise exception '% parcelas de R$ % não cobrem R$ % da manutenção.',p_parcelas,replace(to_char(p_valor_parcela,'FM999999990.00'),'.',','),replace(to_char(valor,'FM999999990.00'),'.',','); end if;
  juros:=p_valor_parcela*p_parcelas-valor;
  if juros>valor then raise exception 'Os juros (R$ %) passam do valor da manutenção. Confira o valor da parcela.',replace(to_char(juros,'FM999999990.00'),'.',','); end if;
 end if;
 total:=valor+juros;
 centavos:=round(total*100); if centavos<p_parcelas then raise exception 'Cada parcela deve ter pelo menos R$ 0,01.'; end if;
 base:=centavos/p_parcelas; resto:=centavos%p_parcelas;
 insert into public.cliente_debitos(id,empresa_id,cliente_id,categoria,descricao,valor_total,pago_anterior,pedido,criado_por)
 values(novo,m.responsavel_empresa_id,m.responsavel_cliente_id,'manutencao','Manutenção #'||m.numero||' · '||m.placa||case when juros>0 then ' · juros R$ '||replace(to_char(juros,'FM999999990.00'),'.',',') else '' end,total,0,
  jsonb_build_object('origem','oficina','oficina',p_empresa,'manutencao',m.id,'parcelas',p_parcelas,'primeiro',p_primeiro,'periodicidade','diaria','locacao_id',loc,'vinculo_sem_contrato',p_sem_locacao,'valor_manutencao',valor,'juros',juros,'valor_parcela',p_valor_parcela),auth.uid());
 for i in 1..p_parcelas loop
  insert into public.cliente_debito_parcelas(empresa_id,debito_id,numero,vencimento,valor)
  values(m.responsavel_empresa_id,novo,i,p_primeiro+i-1,(base+case when i=p_parcelas then resto else 0 end)::numeric/100);
 end loop;
 -- Vínculo resolvido antes da criação do débito; não escolhe a última locação por acaso.
 if loc is not null and exists(select 1 from information_schema.columns where table_schema='public' and table_name='cliente_debitos' and column_name='locacao_id') then
  execute 'update public.cliente_debitos set locacao_id=$1 where id=$2' using loc,novo;
 end if;
 update public.oficina_manutencoes set cobranca_debito_id=novo,cobrada_em=now(),responsavel_locacao_id=loc where id=m.id;
 return jsonb_build_object('debito_id',novo,'valor',valor,'juros',juros,'total',total,'parcelas',p_parcelas,'primeira',p_primeiro,'locatario',m.responsavel_nome);
end $$;

-- Clientes antigos também passam pela regra corrigida.
create or replace function public.oficina_cobrar_locatario(p_empresa uuid,p_manutencao uuid,p_parcelas integer,p_primeiro date)
returns jsonb language sql security definer set search_path='' as $$select public.oficina_cobrar_vinculada(p_empresa,p_manutencao,p_parcelas,p_primeiro)$$;
revoke all on function public.oficina_cobrar_vinculada(uuid,uuid,integer,date,uuid,boolean,numeric),public.oficina_locacoes_cobranca(uuid,uuid) from public,anon;
grant execute on function public.oficina_cobrar_vinculada(uuid,uuid,integer,date,uuid,boolean,numeric),public.oficina_locacoes_cobranca(uuid,uuid) to authenticated;
notify pgrst,'reload schema';

create table if not exists public.sistema_migracoes(codigo text primary key,aplicada_em timestamptz not null default now(),executor text not null default current_user);
alter table public.sistema_migracoes enable row level security;
revoke all on public.sistema_migracoes from public,anon,authenticated;
insert into public.sistema_migracoes(codigo) values('20261203_01_oficina_vinculo') on conflict(codigo) do nothing;
commit;


-- Depois da etapa 1 desta revisão. Apenas leitura; não altera operações.
reset role;begin;
create or replace function public.oficina_painel_secao(p_empresa uuid,p_secao text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(public.oficina_acesso(p_empresa),false) then raise exception using errcode='42501',message='Sem acesso à Oficina.';end if;
 -- O cadastro de veículos externos tem consultas próprias: não carregar estoque e todas as manutenções.
 if p_secao='clientes' then return jsonb_build_object('produtos','[]'::jsonb,'servicos','[]'::jsonb,'manutencoes','[]'::jsonb,'frota_em_manutencao','[]'::jsonb,'rateio',public.oficina_rateio(p_empresa),'analista',public.oficina_pode_aprovar(p_empresa));end if;
 return public.oficina_painel(p_empresa);
end $$;
revoke all on function public.oficina_painel_secao(uuid,text) from public,anon;
grant execute on function public.oficina_painel_secao(uuid,text) to authenticated;
notify pgrst,'reload schema';
create table if not exists public.sistema_migracoes(codigo text primary key,aplicada_em timestamptz not null default now(),executor text not null default current_user);
alter table public.sistema_migracoes enable row level security;
revoke all on public.sistema_migracoes from public,anon,authenticated;
insert into public.sistema_migracoes(codigo) values('20261203_04_oficina_painel') on conflict(codigo) do nothing;
commit;

select codigo,aplicada_em from public.sistema_migracoes order by aplicada_em;
