-- Infrações de trânsito por carro: cadastro, locatário responsável e situação. Não gera cobrança.
create table if not exists public.infracoes(
 id uuid primary key default gen_random_uuid(),
 empresa_id uuid not null references public.empresas(id),
 carro_id uuid not null references public.carros(id),
 auto text not null check(length(auto) between 3 and 40),
 ocorrida_em timestamptz not null,
 hora_informada boolean not null default true,
 local text check(local is null or length(local)<=300),
 descricao text check(descricao is null or length(descricao)<=300),
 valor numeric(12,2) not null check(valor>0),
 cliente_id uuid references public.clientes(id),
 cliente_sugerido_id uuid references public.clientes(id),
 condutor_informado text check(condutor_informado is null or length(condutor_informado)<=160),
 situacao text not null default 'aberta' check(situacao in ('aberta','vencida','recurso','descontada','paga','cancelada')),
 observacao text check(observacao is null or length(observacao)<=1000),
 origem text not null default 'manual',
 criado_por uuid default auth.uid(), criado_em timestamptz not null default now(),
 atualizado_por uuid, atualizado_em timestamptz,
 unique(empresa_id,auto)
);
create index if not exists infracoes_carro on public.infracoes(empresa_id,carro_id,ocorrida_em desc);
create index if not exists infracoes_cliente on public.infracoes(cliente_id) where cliente_id is not null;
alter table public.infracoes enable row level security;
revoke all on public.infracoes from public, anon, authenticated;

create or replace function public.infracoes_painel(p_empresa uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception 'Sem acesso.'; end if;
 return jsonb_build_object(
  'infracoes',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'carro_id',i.carro_id,'placa',c.placa,'modelo',c.modelo,'auto',i.auto,'ocorrida_em',i.ocorrida_em,'hora_informada',i.hora_informada,
    'local',i.local,'descricao',i.descricao,'valor',i.valor,'cliente_id',i.cliente_id,'cliente',k.nome_completo,'sugerido_id',i.cliente_sugerido_id,'sugerido',s.nome_completo,
    'condutor',i.condutor_informado,'situacao',i.situacao,'observacao',i.observacao) order by i.ocorrida_em desc)
   from public.infracoes i join public.carros c on c.id=i.carro_id left join public.clientes k on k.id=i.cliente_id left join public.clientes s on s.id=i.cliente_sugerido_id where i.empresa_id=p_empresa),'[]'::jsonb),
  'carros',coalesce((select jsonb_agg(jsonb_build_object('id',id,'placa',placa,'modelo',modelo) order by placa) from public.carros where empresa_id=p_empresa),'[]'::jsonb),
  'clientes',coalesce((select jsonb_agg(jsonb_build_object('id',id,'nome',nome_completo) order by nome_completo) from public.clientes where empresa_id=p_empresa and nome_completo is not null),'[]'::jsonb));
end $$;

create or replace function public.infracao_salvar(p_empresa uuid,p_id uuid,p_dados jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_carro uuid:=nullif(p_dados->>'carro_id','')::uuid; v_cliente uuid:=nullif(p_dados->>'cliente_id','')::uuid;
 v_auto text:=upper(regexp_replace(coalesce(p_dados->>'auto',''),'\s','','g')); v_valor numeric:=nullif(p_dados->>'valor','')::numeric;
 v_data date:=nullif(p_dados->>'data','')::date; v_hora time:=nullif(p_dados->>'hora','')::time; v_sit text:=coalesce(nullif(p_dados->>'situacao',''),'aberta'); v_quando timestamptz;
begin
 if auth.uid() is null or not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception 'Sem acesso.'; end if;
 if not exists(select 1 from public.carros where id=v_carro and empresa_id=p_empresa) then raise exception 'Escolha um carro da frota.'; end if;
 if v_cliente is not null and not exists(select 1 from public.clientes where id=v_cliente and empresa_id=p_empresa) then raise exception 'Locatário não encontrado nesta empresa.'; end if;
 if length(v_auto) not between 3 and 40 then raise exception 'Informe o número do auto.'; end if;
 if v_data is null then raise exception 'Informe a data da infração.'; end if;
 v_quando:=(v_data+coalesce(v_hora,time '00:00')) at time zone 'America/Manaus';
 if v_quando>now() then raise exception 'A data da infração não pode estar no futuro.'; end if;
 if v_valor is null or v_valor::text in ('NaN','Infinity','-Infinity') or v_valor<=0 or v_valor>9999999 or v_valor<>round(v_valor,2) then raise exception 'Confira o valor da multa.'; end if;
 if v_sit not in ('aberta','vencida','recurso','descontada','paga','cancelada') then raise exception 'Situação inválida.'; end if;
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
revoke all on function public.infracoes_painel(uuid), public.infracao_salvar(uuid,uuid,jsonb) from public, anon;
grant execute on function public.infracoes_painel(uuid), public.infracao_salvar(uuid,uuid,jsonb) to authenticated;
