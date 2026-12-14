-- Revisão por KM e por tempo (POP Rev. 06, slide 13).
-- Plano de itens (óleo a cada X km ou Y meses...), revisões feitas por carro e painel com o que está vencido ou perto.
-- KM atual = a leitura mais recente entre: frota_km (Frota/rastreador), levantamento, KM da oficina e KM das revisões.

create table if not exists public.revisao_planos(
 id uuid primary key default gen_random_uuid(),
 empresa_id uuid not null references public.empresas(id),
 item text not null check(length(item) between 2 and 120),
 intervalo_km integer check(intervalo_km is null or intervalo_km between 500 and 300000),
 intervalo_meses integer check(intervalo_meses is null or intervalo_meses between 1 and 120),
 modelos text[], -- vazio = todos os modelos; senão a primeira palavra do modelo (GOL, POLO, TERA...)
 ordem integer not null default 100,
 ativo boolean not null default true,
 criado_em timestamptz not null default now(),
 check(intervalo_km is not null or intervalo_meses is not null)
);
create table if not exists public.revisao_registros(
 id uuid primary key default gen_random_uuid(),
 empresa_id uuid not null references public.empresas(id),
 carro_id uuid not null references public.carros(id),
 data date not null,
 km integer check(km is null or km between 0 and 2000000),
 observacao text check(observacao is null or length(observacao)<=1000),
 criado_por uuid default auth.uid(), criado_em timestamptz not null default now(),
 cancelado_em timestamptz, cancelado_por uuid, motivo_cancelamento text
);
create table if not exists public.revisao_registro_itens(
 registro_id uuid not null references public.revisao_registros(id) on delete cascade,
 plano_id uuid not null references public.revisao_planos(id),
 primary key(registro_id,plano_id)
);
create index if not exists revisao_registros_carro on public.revisao_registros(carro_id,data desc);
alter table public.revisao_planos enable row level security;
alter table public.revisao_registros enable row level security;
alter table public.revisao_registro_itens enable row level security;
revoke all on public.revisao_planos, public.revisao_registros, public.revisao_registro_itens from anon, authenticated;

-- Plano inicial da Alquiler (ajustável na tela).
insert into public.revisao_planos(empresa_id,item,intervalo_km,intervalo_meses,ordem)
select '71236d9a-d7aa-420b-a3a0-bdba2e9d8359',v.item,v.km,v.meses,v.ordem
from (values ('Troca de óleo e filtro de óleo',10000,6,10),('Pastilhas e discos de freio (conferir)',10000,6,20),('Filtro de ar do motor',20000,12,30),
 ('Filtro de combustível',20000,12,40),('Filtro do ar-condicionado',15000,12,50),('Velas de ignição',40000,24,60),('Fluido de freio',null,24,70),
 ('Alinhamento e balanceamento',10000,6,80)) v(item,km,meses,ordem)
where not exists(select 1 from public.revisao_planos p where p.empresa_id='71236d9a-d7aa-420b-a3a0-bdba2e9d8359');

create or replace function public.revisao_painel(p_empresa uuid) returns jsonb
language plpgsql stable security definer set search_path=public as $$
declare hoje date := (now() at time zone 'America/Manaus')::date; r jsonb;
begin
 if auth.uid() is null or not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception 'Sem acesso.'; end if;
 with carros as (
  select c.id,c.placa,c.marca,c.modelo,c.ano,c.responsavel_adm,upper(split_part(coalesce(c.modelo,''),' ',1)) chave
  from public.carros c where c.empresa_id=p_empresa and coalesce(c.situacao,'') !~* 'vend'),
 leituras as (
  select carro_id, km::bigint km, leitura_em quando, 'Frota / rastreador' fonte from public.frota_km where empresa_id=p_empresa and km is not null
  union all select carro_id, km::bigint, (km_data::timestamp at time zone 'America/Manaus'), 'Levantamento' from public.frota_levantamento where ativo and km is not null and carro_id is not null
  union all select carro_id, km, coalesce(entrada_em,criado_em), 'Oficina' from public.oficina_manutencoes where km is not null and carro_id is not null
  union all select carro_id, km, (data::timestamp at time zone 'America/Manaus') + interval '12 hours', 'Revisão' from public.revisao_registros where cancelado_em is null and km is not null),
 km_atual as (select distinct on (carro_id) carro_id, km, quando, fonte from leituras order by carro_id, quando desc, km desc),
 ultimo as (
  select distinct on (g.carro_id,i.plano_id) g.carro_id,i.plano_id,g.data,g.km
  from public.revisao_registros g join public.revisao_registro_itens i on i.registro_id=g.id
  where g.empresa_id=p_empresa and g.cancelado_em is null order by g.carro_id,i.plano_id,g.data desc,g.km desc nulls last),
 itens as (
  select c.id carro_id,p.id plano_id,p.item,p.intervalo_km,p.intervalo_meses,p.ordem,u.data ult_data,u.km ult_km,
   case when u.km is not null and p.intervalo_km is not null then u.km+p.intervalo_km end prox_km,
   case when u.data is not null and p.intervalo_meses is not null then (u.data + make_interval(months=>p.intervalo_meses))::date end prox_data,
   k.km km_atual
  from carros c join public.revisao_planos p on p.empresa_id=p_empresa and p.ativo and (p.modelos is null or cardinality(p.modelos)=0 or c.chave=any(p.modelos))
  left join ultimo u on u.carro_id=c.id and u.plano_id=p.id left join km_atual k on k.carro_id=c.id),
 itens2 as (
  select i.*, case when i.prox_km is not null and i.km_atual is not null then i.prox_km-i.km_atual end falta_km,
   case when i.prox_data is not null then i.prox_data-hoje end falta_dias from itens i),
 itens3 as (
  select i.*, case when i.ult_data is null then 'sem_historico'
   when coalesce(i.falta_km,1)<=0 or coalesce(i.falta_dias,1)<=0 then 'vencida'
   when coalesce(i.falta_km,99999)<=1000 or coalesce(i.falta_dias,9999)<=30 then 'proxima' else 'ok' end situacao from itens2 i)
 select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'placa',c.placa,'marca',c.marca,'modelo',c.modelo,'ano',c.ano,'responsavel',c.responsavel_adm,
   'km',k.km,'km_em',k.quando,'km_fonte',k.fonte,
   'ultima_revisao',(select jsonb_build_object('id',g.id,'data',g.data,'km',g.km,'observacao',g.observacao,'itens',(select jsonb_agg(p.item order by p.ordem) from public.revisao_registro_itens ri join public.revisao_planos p on p.id=ri.plano_id where ri.registro_id=g.id))
     from public.revisao_registros g where g.carro_id=c.id and g.cancelado_em is null order by g.data desc, g.criado_em desc limit 1),
   'agendada',(select jsonb_build_object('data',a.data,'hora',to_char(a.hora,'HH24:MI'),'titulo',a.titulo) from public.agenda_itens a where a.placa=c.placa and a.tipo='revisao' and a.status='agendado' and a.data>=hoje order by a.data limit 1),
   'itens',(select jsonb_agg(to_jsonb(i3)-'carro_id' order by case i3.situacao when 'vencida' then 0 when 'proxima' then 1 when 'sem_historico' then 2 else 3 end, i3.ordem) from itens3 i3 where i3.carro_id=c.id),
   'situacao',(select case when bool_or(i3.situacao='vencida') then 'vencida' when bool_or(i3.situacao='proxima') then 'proxima' when bool_and(i3.situacao='sem_historico') then 'sem_historico' when bool_or(i3.situacao='sem_historico') then 'incompleta' else 'ok' end from itens3 i3 where i3.carro_id=c.id)
  ) order by c.placa),'[]') into r
 from carros c left join km_atual k on k.carro_id=c.id;
 return jsonb_build_object('hoje',hoje,'carros',r,
  'planos',(select coalesce(jsonb_agg(to_jsonb(p) order by p.ativo desc,p.ordem,p.item),'[]') from public.revisao_planos p where p.empresa_id=p_empresa));
end $$;

create or replace function public.revisao_registrar(p_empresa uuid, p_carro uuid, p_data date, p_km integer, p_itens uuid[], p_observacao text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare g public.revisao_registros;
begin
 if auth.uid() is null or not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception 'Sem acesso.'; end if;
 if not exists(select 1 from public.carros where id=p_carro and empresa_id=p_empresa) then raise exception 'Carro não encontrado.'; end if;
 if p_data is null or p_data>(now() at time zone 'America/Manaus')::date or p_data<'2015-01-01' then raise exception 'Informe a data da revisão (não pode ser no futuro).'; end if;
 if p_km is not null and (p_km<0 or p_km>2000000) then raise exception 'KM inválida.'; end if;
 if coalesce(cardinality(p_itens),0)=0 then raise exception 'Marque o que foi feito na revisão.'; end if;
 if exists(select 1 from unnest(p_itens) x where not exists(select 1 from public.revisao_planos p where p.id=x and p.empresa_id=p_empresa)) then raise exception 'Item de revisão inválido.'; end if;
 insert into public.revisao_registros(empresa_id,carro_id,data,km,observacao) values(p_empresa,p_carro,p_data,p_km,nullif(trim(coalesce(p_observacao,'')),'')) returning * into g;
 insert into public.revisao_registro_itens(registro_id,plano_id) select g.id, x from (select distinct unnest(p_itens) x) s;
 return to_jsonb(g);
end $$;

create or replace function public.revisao_registro_cancelar(p_empresa uuid, p_registro uuid, p_motivo text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare g public.revisao_registros;
begin
 if auth.uid() is null or not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception 'Sem acesso.'; end if;
 if length(trim(coalesce(p_motivo,'')))<3 then raise exception 'Informe o motivo.'; end if;
 update public.revisao_registros set cancelado_em=now(),cancelado_por=auth.uid(),motivo_cancelamento=trim(p_motivo)
 where id=p_registro and empresa_id=p_empresa and cancelado_em is null returning * into g;
 if not found then raise exception 'Revisão não encontrada.'; end if;
 return to_jsonb(g);
end $$;

create or replace function public.revisao_plano_salvar(p_empresa uuid, p_id uuid, p_dados jsonb) returns jsonb
language plpgsql security definer set search_path=public as $$
declare p public.revisao_planos; mods text[];
begin
 if auth.uid() is null or not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception 'Sem acesso.'; end if;
 if length(trim(coalesce(p_dados->>'item','')))<2 then raise exception 'Informe o item.'; end if;
 if nullif(p_dados->>'intervalo_km','') is null and nullif(p_dados->>'intervalo_meses','') is null then raise exception 'Informe a cada quantos km ou meses.'; end if;
 select array_agg(distinct upper(trim(x))) into mods from jsonb_array_elements_text(coalesce(p_dados->'modelos','[]')) x where trim(x)<>'';
 if p_id is null then
  insert into public.revisao_planos(empresa_id,item,intervalo_km,intervalo_meses,modelos,ordem,ativo)
  values(p_empresa,trim(p_dados->>'item'),nullif(p_dados->>'intervalo_km','')::int,nullif(p_dados->>'intervalo_meses','')::int,mods,coalesce(nullif(p_dados->>'ordem','')::int,100),coalesce((p_dados->>'ativo')::boolean,true)) returning * into p;
 else
  update public.revisao_planos set item=trim(p_dados->>'item'),intervalo_km=nullif(p_dados->>'intervalo_km','')::int,intervalo_meses=nullif(p_dados->>'intervalo_meses','')::int,
   modelos=mods,ativo=coalesce((p_dados->>'ativo')::boolean,ativo) where id=p_id and empresa_id=p_empresa returning * into p;
  if not found then raise exception 'Item não encontrado.'; end if;
 end if;
 return to_jsonb(p);
end $$;

revoke all on function public.revisao_painel(uuid), public.revisao_registrar(uuid,uuid,date,integer,uuid[],text), public.revisao_registro_cancelar(uuid,uuid,text), public.revisao_plano_salvar(uuid,uuid,jsonb) from public, anon;
grant execute on function public.revisao_painel(uuid), public.revisao_registrar(uuid,uuid,date,integer,uuid[],text), public.revisao_registro_cancelar(uuid,uuid,text), public.revisao_plano_salvar(uuid,uuid,jsonb) to authenticated;
