-- KM do rastreador guardado todo dia, para responder "quanto o carro rodou entre duas datas" (mais de 7 dias).
-- A rotina de hora em hora (/api/trocas-km) grava o contador do rastreador; vale o último valor de cada dia.
create table if not exists public.frota_km_diario(
 carro_id uuid not null references public.carros(id) on delete cascade,
 empresa_id uuid not null,
 dia date not null,
 km_rastreador numeric not null check(km_rastreador>=0 and km_rastreador<=5000000),
 atualizado_em timestamptz not null default now(),
 primary key(carro_id,dia));
create index if not exists frota_km_diario_empresa_dia on public.frota_km_diario(empresa_id,dia);
alter table public.frota_km_diario enable row level security;
drop policy if exists frota_km_diario_leitura on public.frota_km_diario;
create policy frota_km_diario_leitura on public.frota_km_diario for select using(public.acesso_modulo(empresa_id,'locacao'));
revoke all on public.frota_km_diario from anon,authenticated;
grant select on public.frota_km_diario to authenticated;

create or replace function public.km_diario_gravar_servico(p_itens jsonb) returns integer
language plpgsql security definer set search_path='' as $$
declare n integer:=0; i jsonb;
begin
 for i in select * from jsonb_array_elements(coalesce(p_itens,'[]'::jsonb)) loop
  insert into public.frota_km_diario(carro_id,empresa_id,dia,km_rastreador)
  select c.id,c.empresa_id,(i->>'dia')::date,(i->>'km_rastreador')::numeric from public.carros c where c.id=(i->>'carro')::uuid
  on conflict(carro_id,dia) do update set km_rastreador=excluded.km_rastreador,atualizado_em=now()
   where excluded.km_rastreador>=public.frota_km_diario.km_rastreador;
  n:=n+1;
 end loop;
 return n;
end $$;
revoke all on function public.km_diario_gravar_servico(jsonb) from public,anon,authenticated;
grant execute on function public.km_diario_gravar_servico(jsonb) to service_role;
insert into public.sistema_migracoes(codigo) values('frota_km_diario') on conflict(codigo) do nothing;
