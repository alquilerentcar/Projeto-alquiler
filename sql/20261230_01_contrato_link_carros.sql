-- Link de contrato: a equipe escolhe quais carros aparecem, e o locatário vê placa, modelo e ano.
-- O carro da lista só aparece enquanto estiver livre: alugado, reservado ou em manutenção some sozinho e volta quando liberar.
-- Rascunho de reserva vencido (fim já passou, sem contrato gerado) deixa de prender o carro no link.
-- Depende de 20261228_01 e 20261228_02. Só acrescenta; pode rodar mais de uma vez.
create table if not exists public.contrato_link_carros(
 carro_id uuid primary key references public.carros(id) on delete cascade,
 empresa_id uuid not null references public.empresas(id),
 criado_por uuid default auth.uid(),
 criado_em timestamptz not null default now());
alter table public.contrato_link_carros enable row level security;
revoke all on public.contrato_link_carros from public,anon,authenticated;

do $$
declare d text; n text;
begin
 d:=pg_get_functiondef('public.contrato_carro_livre(uuid,uuid,uuid)'::regprocedure);
 if d not like '%contrato_gerado_em%' then
  n:=replace(d,'l.status in (''Ativa'',''Reservada'')','(l.status=''Ativa'' or (l.status=''Reservada'' and (l.contrato_gerado_em is not null or l.data_fim is null or l.data_fim>now())))');
  if n=d then raise exception 'contrato_carro_livre mudou; confira antes de aplicar.'; end if;execute n;
 end if;
 d:=pg_get_functiondef('public.contrato_publico_reservar(text,uuid,text,numeric,numeric)'::regprocedure);
 if d not like '%contrato_link_carros%' then
  n:=replace(d,'if c.id is null or not','if c.id is null or not exists(select 1 from public.contrato_link_carros x where x.carro_id=c.id) or not');
  if n=d then raise exception 'contrato_publico_reservar mudou; confira antes de aplicar.'; end if;execute n;
 end if;
 d:=pg_get_functiondef('public.contrato_publico_abrir(text)'::regprocedure);
 if d not like '%contrato_link_carros%' then
  n:=replace(d,'''marca'',c.marca,''modelo'',c.modelo,''ano'',c.ano,''cor'',c.cor','''placa'',c.placa,''modelo'',c.modelo,''ano'',c.ano');
  n:=replace(n,'''marca'',x.marca,''modelo'',x.modelo,''ano'',x.ano,''cor'',x.cor','''placa'',x.placa,''modelo'',x.modelo,''ano'',x.ano');
  n:=replace(n,'x.ano desc,x.cor','x.ano desc,x.placa');
  n:=replace(n,'select distinct on (c.marca,c.modelo,c.ano,c.cor,c.valor_diaria,c.caucao) c.* from public.carros c','select c.* from public.contrato_link_carros y join public.carros c on c.id=y.carro_id');
  n:=replace(n,' order by c.marca,c.modelo,c.ano,c.cor,c.valor_diaria,c.caucao,c.id) x',') x');
  n:=replace(n,'-- Carros iguais aparecem uma vez só. Sem placa.','-- Só os carros que a equipe colocou no link e que estão livres.');
  if n ~ 'distinct on|c\.marca|x\.cor' or n not like '%contrato_link_carros%' then raise exception 'contrato_publico_abrir mudou; confira antes de aplicar.'; end if;execute n;
 end if;
end $$;

create or replace function public.contrato_carros_listar(p_empresa uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception using errcode='42501',message='Sem permissão.'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'placa',c.placa,'modelo',c.modelo,'ano',c.ano,'no_link',y.carro_id is not null,'livre',public.contrato_carro_livre(p_empresa,c.id),
   'motivo',case when exists(select 1 from public.contrato_links k where k.carro_id=c.id and k.status='reservado' and k.reservado_ate>now()) then 'Reservado pelo link'
    when exists(select 1 from public.locacoes l where l.carro_id=c.id and l.status='Ativa') then 'Locação ativa'
    when exists(select 1 from public.frota_periodos p where p.carro_id=c.id and p.fim is null) or exists(select 1 from public.frota_levantamento f where f.carro_id=c.id and f.ativo) then 'Com locatário na Frota'
    when c.situacao is distinct from 'Disponível' then coalesce(c.situacao,'Sem situação')
    when coalesce(c.valor_diaria,0)<=0 or coalesce(c.caucao,0)<=0 then 'Falta diária ou caução'
    when not public.contrato_carro_livre(p_empresa,c.id) then 'Rascunho de reserva em aberto' end) order by c.modelo,c.placa)
  from public.carros c left join public.contrato_link_carros y on y.carro_id=c.id where c.empresa_id=p_empresa and coalesce(c.situacao,'') not in ('Vendido','Inativo')),'[]'::jsonb);
end $$;
revoke all on function public.contrato_carros_listar(uuid) from public,anon;
grant execute on function public.contrato_carros_listar(uuid) to authenticated;

create or replace function public.contrato_carro_marcar(p_empresa uuid,p_carro uuid,p_no_link boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception using errcode='42501',message='Sem permissão.'; end if;
 if not exists(select 1 from public.carros where id=p_carro and empresa_id=p_empresa) then raise exception 'Carro não encontrado nesta empresa.'; end if;
 if p_no_link then insert into public.contrato_link_carros(carro_id,empresa_id) values(p_carro,p_empresa) on conflict(carro_id) do nothing;
 else delete from public.contrato_link_carros where carro_id=p_carro and empresa_id=p_empresa; end if;
end $$;
revoke all on function public.contrato_carro_marcar(uuid,uuid,boolean) from public,anon;
grant execute on function public.contrato_carro_marcar(uuid,uuid,boolean) to authenticated;

insert into public.sistema_migracoes(codigo) values('20261230_01_contrato_link_carros') on conflict(codigo) do nothing;
