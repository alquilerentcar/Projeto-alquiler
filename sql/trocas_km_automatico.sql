-- KM automático pelo rastreador e aviso de troca (óleo, filtros, pastilha) de hora em hora.
-- 1) Cada KM digitado guarda também o KM do rastreador naquele horário (km_rastreador): KM de agora = KM digitado + o que o rastreador contou depois.
-- 2) Uma rotina de hora em hora (pg_cron do Supabase chama /api/trocas-km) calcula o KM de cada carro e avisa pelo sino e e-mail
--    quando faltam 500 km ou menos para a troca, e de novo quando passa.
-- Pode rodar mais de uma vez.

alter table public.frota_km add column if not exists km_rastreador numeric;
update public.frota_km k set km_rastreador=t.km_rastreador from public.frota_trocas t
 where t.carro_id=k.carro_id and t.feita_em=k.leitura_em and t.km_rastreador is not null and k.km_rastreador is null;

-- Tela: grava a base do rastreador de uma leitura de KM (só quando está vazia).
create or replace function public.frota_km_definir_base(p_empresa uuid,p_carro uuid,p_leitura timestamptz,p_km_rastreador numeric)
returns integer language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if auth.uid() is null or not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception 'Sem acesso à empresa.'; end if;
 if p_km_rastreador is null or p_km_rastreador<0 or p_km_rastreador>5000000 then raise exception 'KM do rastreador inválido.'; end if;
 update public.frota_km set km_rastreador=p_km_rastreador where empresa_id=p_empresa and carro_id=p_carro and leitura_em=p_leitura and km_rastreador is null;
 get diagnostics n=row_count; return n;
end $$;
revoke all on function public.frota_km_definir_base(uuid,uuid,timestamptz,numeric) from public,anon;
grant execute on function public.frota_km_definir_base(uuid,uuid,timestamptz,numeric) to authenticated;

-- A base gravada numa troca vale também para a leitura de KM do mesmo horário.
create or replace function public.frota_troca_definir_base(p_empresa uuid,p_carro uuid,p_feita_em timestamptz,p_km_rastreador numeric)
returns integer language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if auth.uid() is null or not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception 'Sem acesso à empresa.'; end if;
 if p_km_rastreador is null or p_km_rastreador<0 or p_km_rastreador>5000000 then raise exception 'KM do rastreador inválido.'; end if;
 update public.frota_trocas set km_rastreador=p_km_rastreador where empresa_id=p_empresa and carro_id=p_carro and feita_em=p_feita_em and km_rastreador is null;
 get diagnostics n=row_count;
 update public.frota_km set km_rastreador=p_km_rastreador where carro_id=p_carro and leitura_em=p_feita_em and km_rastreador is null;
 return n;
end $$;

-- Rotina (servidor): última troca de cada item e, por carro, a última leitura de KM e a última com base do rastreador.
create or replace function public.trocas_km_dados_servico()
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'trocas',coalesce((select jsonb_agg(to_jsonb(t)) from (select distinct on (f.carro_id,lower(f.item)) f.empresa_id,f.carro_id,f.item,f.feita_em,f.km,f.km_rastreador,f.intervalo_km
     from public.frota_trocas f order by f.carro_id,lower(f.item),f.feita_em desc,f.criado_em desc) t),'[]'::jsonb),
  'ultimas',coalesce((select jsonb_agg(to_jsonb(k)) from (select distinct on (carro_id) carro_id,leitura_em,km,km_rastreador from public.frota_km order by carro_id,leitura_em desc) k),'[]'::jsonb),
  'ancoras',coalesce((select jsonb_agg(to_jsonb(k)) from (select distinct on (carro_id) carro_id,leitura_em,km,km_rastreador from public.frota_km where km_rastreador is not null order by carro_id,leitura_em desc) k),'[]'::jsonb),
  'carros',coalesce((select jsonb_agg(jsonb_build_object('id',id,'placa',placa,'modelo',modelo,'empresa_id',empresa_id)) from public.carros),'[]'::jsonb));
$$;

-- Rotina (servidor): grava a base calculada pelo trajeto (troca e/ou leitura de KM do mesmo carro e horário).
create or replace function public.trocas_km_base_servico(p_carro uuid,p_em timestamptz,p_km_rastreador numeric)
returns integer language plpgsql security definer set search_path='' as $$
declare a integer; b integer;
begin
 if p_km_rastreador is null or p_km_rastreador<0 or p_km_rastreador>5000000 then return 0; end if;
 update public.frota_trocas set km_rastreador=p_km_rastreador where carro_id=p_carro and feita_em=p_em and km_rastreador is null; get diagnostics a=row_count;
 update public.frota_km set km_rastreador=p_km_rastreador where carro_id=p_carro and leitura_em=p_em and km_rastreador is null; get diagnostics b=row_count;
 return a+b;
end $$;

-- Rotina (servidor): atualiza o sino. Devolve só os avisos novos ou que pioraram (de "perto" para "passou"), para o e-mail não repetir.
create or replace function public.trocas_avisos_sincronizar(p_empresa uuid,p_itens jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare i jsonb; ch text; antigo text; novos jsonb:='[]'; chaves text[]:='{}';
begin
 for i in select value from jsonb_array_elements(coalesce(p_itens,'[]')) loop
  ch:='trocakm:'||left(md5(lower(i->>'item')),10)||':'||(i->>'carro_id'); chaves:=chaves||ch;
  select case when resolvido_em is null then nivel end into antigo from public.avisos where empresa_id=p_empresa and chave=ch;
  insert into public.avisos(empresa_id,tipo,chave,nivel,titulo,mensagem,link,carro_id)
  values(p_empresa,'troca_km',ch,i->>'nivel',left(i->>'titulo',200),left(i->>'mensagem',1000),'/frota',(i->>'carro_id')::uuid)
  on conflict(empresa_id,chave) do update set nivel=excluded.nivel,titulo=excluded.titulo,mensagem=excluded.mensagem,resolvido_em=null,resolvido_por=null;
  if antigo is null or antigo<>(i->>'nivel') then novos:=novos||jsonb_build_array(i); end if;
 end loop;
 update public.avisos set resolvido_em=now() where empresa_id=p_empresa and tipo='troca_km' and resolvido_em is null and not (chave=any(chaves));
 return novos;
end $$;

revoke all on function public.trocas_km_dados_servico(),public.trocas_km_base_servico(uuid,timestamptz,numeric),public.trocas_avisos_sincronizar(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.trocas_km_dados_servico(),public.trocas_km_base_servico(uuid,timestamptz,numeric),public.trocas_avisos_sincronizar(uuid,jsonb) to service_role;

-- Senha do agendador: gerada aqui dentro, ninguém precisa ver. O pg_cron manda e o servidor confere lendo esta tabela.
create table if not exists public.agendador_token(id integer primary key default 1 check(id=1),token text not null default replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''));
alter table public.agendador_token enable row level security;
revoke all on public.agendador_token from public,anon,authenticated;
grant select on public.agendador_token to service_role;
insert into public.agendador_token(id) values(1) on conflict(id) do nothing;

-- De hora em hora (minuto 7), o Supabase chama a rotina no site.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('trocas-km-hora','7 * * * *',$job$select net.http_post(url:='https://projeto-alquiler.vercel.app/api/trocas-km',
 headers:=jsonb_build_object('Content-Type','application/json','x-agendador',(select token from public.agendador_token where id=1)),
 body:='{}'::jsonb,timeout_milliseconds:=55000)$job$);
select 'KM automático e aviso de troca de hora em hora prontos' as resultado;
