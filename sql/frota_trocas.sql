-- Trocas por KM (óleo, filtro de óleo, pastilha de freio...): grava o KM do painel na hora da troca e o KM que o
-- rastreador mostrava nesse momento. A tela calcula quanto o carro já rodou desde a troca e quanto falta para a próxima.
-- O KM também entra no histórico de KM do carro (frota_km). Pode rodar mais de uma vez.
begin;
create table if not exists public.frota_trocas(
 id uuid primary key default gen_random_uuid(),
 empresa_id uuid not null references public.empresas(id),
 carro_id uuid not null references public.carros(id),
 item text not null check(length(trim(item)) between 2 and 60),
 feita_em timestamptz not null,
 km bigint not null check(km>=0),
 km_rastreador numeric,
 intervalo_km integer not null check(intervalo_km between 100 and 200000),
 observacoes text,
 criado_por uuid,
 criado_em timestamptz not null default now()
);
create index if not exists frota_trocas_carro on public.frota_trocas(empresa_id,carro_id,item,feita_em desc);
alter table public.frota_trocas enable row level security;
revoke all on public.frota_trocas from public,anon,authenticated;
grant select on public.frota_trocas to authenticated;
drop policy if exists frota_trocas_leitura on public.frota_trocas;
create policy frota_trocas_leitura on public.frota_trocas for select to authenticated using(public.acesso_modulo(empresa_id,'locacao'));

-- Registrar: um registro por item trocado, todos com o mesmo KM e horário.
create or replace function public.frota_troca_registrar(p_empresa uuid,p_carro uuid,p_feita_em timestamptz,p_km bigint,p_km_rastreador numeric,p_itens jsonb,p_observacoes text default '')
returns integer language plpgsql security definer set search_path='' as $$
declare i jsonb; n integer:=0;
begin
 if auth.uid() is null or not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception 'Sem acesso à empresa.'; end if;
 if p_feita_em is null or p_feita_em>now()+interval '10 minutes' then raise exception 'Informe a data e a hora da troca (não pode ser no futuro).'; end if;
 if p_km is null or p_km<0 or p_km>3000000 then raise exception 'Informe o KM do painel.'; end if;
 if p_itens is null or jsonb_typeof(p_itens)<>'array' or jsonb_array_length(p_itens) not between 1 and 12 then raise exception 'Marque o que foi trocado.'; end if;
 if not exists(select 1 from public.carros where id=p_carro and empresa_id=p_empresa) and not exists(select 1 from public.frota_periodos where carro_id=p_carro and empresa_id=p_empresa) then raise exception 'Veículo não encontrado nesta empresa.'; end if;
 for i in select value from jsonb_array_elements(p_itens) loop
  insert into public.frota_trocas(empresa_id,carro_id,item,feita_em,km,km_rastreador,intervalo_km,observacoes,criado_por)
  values(p_empresa,p_carro,trim(i->>'item'),p_feita_em,p_km,p_km_rastreador,(i->>'intervalo_km')::integer,nullif(left(trim(coalesce(p_observacoes,'')),500),''),auth.uid());
  n:=n+1;
 end loop;
 -- Histórico de KM do carro: se já existe leitura nesse horário, ou o KM não bate com outra leitura, a troca fica gravada assim mesmo.
 begin
  perform public.frota_registrar_km(p_empresa,p_carro,least(p_feita_em,now()),p_km,'Troca: '||(select string_agg(trim(x->>'item'),', ') from jsonb_array_elements(p_itens) x));
 exception when others then null;
 end;
 return n;
end $$;

-- Lista: a última troca de cada item de cada carro.
create or replace function public.frota_trocas_listar(p_empresa uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception 'Sem acesso à empresa.'; end if;
 return coalesce((select jsonb_agg(to_jsonb(t) order by t.feita_em desc) from (
  select distinct on (f.carro_id,lower(f.item)) f.id,f.carro_id,f.item,f.feita_em,f.km,f.km_rastreador,f.intervalo_km,f.observacoes,c.placa,c.modelo
  from public.frota_trocas f join public.carros c on c.id=f.carro_id
  where f.empresa_id=p_empresa order by f.carro_id,lower(f.item),f.feita_em desc,f.criado_em desc) t),'[]'::jsonb);
end $$;

-- Apagar um registro feito por engano (administrador).
create or replace function public.frota_troca_excluir(p_empresa uuid,p_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not coalesce(public.acesso_admin_empresa(p_empresa),false) then raise exception 'Somente o administrador apaga uma troca.'; end if;
 delete from public.frota_trocas where id=p_id and empresa_id=p_empresa;
 return found;
end $$;

revoke all on function public.frota_troca_registrar(uuid,uuid,timestamptz,bigint,numeric,jsonb,text),public.frota_trocas_listar(uuid),public.frota_troca_excluir(uuid,uuid) from public,anon;
grant execute on function public.frota_troca_registrar(uuid,uuid,timestamptz,bigint,numeric,jsonb,text),public.frota_trocas_listar(uuid),public.frota_troca_excluir(uuid,uuid) to authenticated;
commit;
select 'Trocas por KM prontas' as resultado;
