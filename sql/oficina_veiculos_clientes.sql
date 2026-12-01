-- Oficina: cadastro dos veículos de clientes de fora da frota (placa, modelo, dono, documentos e CRLV).
-- Na Nova manutenção a placa já preenche o veículo e o cliente; o histórico do carro junta as manutenções pela placa.
-- A frota (tabela carros) não muda. Nada é apagado: veículo que não volta mais é arquivado. Pode rodar mais de uma vez.

create table if not exists public.oficina_veiculos_clientes(
 id uuid primary key default gen_random_uuid(),
 empresa_id uuid not null references public.empresas(id),
 placa text not null check(placa ~ '^[A-Z0-9]{7,8}$'),
 marca text, modelo text, ano text, cor text, renavam text, chassi text,
 proprietario_nome text not null check(length(trim(proprietario_nome))>=2),
 proprietario_documento text, telefone text, email text, observacoes text,
 crlv_path text,
 criado_por uuid default auth.uid(), criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now(),
 arquivado_em timestamptz);
create unique index if not exists oficina_veiculos_clientes_placa on public.oficina_veiculos_clientes(empresa_id,placa) where arquivado_em is null;
alter table public.oficina_veiculos_clientes enable row level security;
revoke all on public.oficina_veiculos_clientes from anon,authenticated;

-- Lista com o histórico resumido (quantas vezes veio, última entrada).
create or replace function public.oficina_veiculos_clientes_listar(p_empresa uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(public.oficina_acesso(p_empresa),false) then raise exception using errcode='42501',message='Sem acesso à Oficina.'; end if;
 return coalesce((select jsonb_agg(to_jsonb(v)||jsonb_build_object(
   'visitas',(select count(*) from public.oficina_manutencoes m where m.empresa_id=p_empresa and m.carro_id is null and m.placa=v.placa),
   'ultima_entrada',(select max(m.entrada_em) from public.oficina_manutencoes m where m.empresa_id=p_empresa and m.carro_id is null and m.placa=v.placa),
   'aberta',(select m.numero from public.oficina_manutencoes m where m.empresa_id=p_empresa and m.carro_id is null and m.placa=v.placa and m.status in ('aberta','aguardando_pecas') order by m.entrada_em desc limit 1))
   order by v.atualizado_em desc)
  from public.oficina_veiculos_clientes v where v.empresa_id=p_empresa and v.arquivado_em is null),'[]'::jsonb);
end $$;
revoke all on function public.oficina_veiculos_clientes_listar(uuid) from public,anon;
grant execute on function public.oficina_veiculos_clientes_listar(uuid) to authenticated;

-- Cadastrar (p_id nulo) ou atualizar. Placa de carro da frota não entra aqui.
create or replace function public.oficina_veiculo_cliente_salvar(p_empresa uuid,p_id uuid,p_dados jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.oficina_veiculos_clientes; v_placa text:=upper(regexp_replace(coalesce(p_dados->>'placa',''),'[^A-Za-z0-9]','','g'));
 t text:=nullif(regexp_replace(coalesce(p_dados->>'telefone',''),'\D','','g'),''); doc text:=nullif(upper(regexp_replace(coalesce(p_dados->>'proprietario_documento',''),'[^A-Za-z0-9]','','g')),'');
 txt text[]:=array['marca','modelo','ano','cor','renavam','chassi','email','observacoes'];
 f text; d jsonb:='{}'::jsonb;
begin
 if not coalesce(public.oficina_acesso(p_empresa),false) then raise exception using errcode='42501',message='Sem acesso à Oficina.'; end if;
 if v_placa !~ '^[A-Z0-9]{7,8}$' then raise exception 'Informe a placa do veículo.'; end if;
 if length(trim(coalesce(p_dados->>'proprietario_nome','')))<2 then raise exception 'Informe o nome do cliente (dono do veículo).'; end if;
 if t is not null and length(t) not between 10 and 13 then raise exception 'Confira o telefone com DDD.'; end if;
 if exists(select 1 from public.carros c where upper(regexp_replace(c.placa,'[^A-Za-z0-9]','','g'))=v_placa and coalesce(c.situacao,'') not in ('Vendido','Inativo')) then
  raise exception 'A placa % é de um carro da frota. Abra a manutenção pela placa normalmente.',v_placa; end if;
 if exists(select 1 from public.oficina_veiculos_clientes x where x.empresa_id=p_empresa and x.placa=v_placa and x.arquivado_em is null and x.id is distinct from p_id) then
  raise exception 'O veículo % já está cadastrado.',v_placa; end if;
 foreach f in array txt loop d:=d||jsonb_build_object(f,nullif(left(trim(coalesce(p_dados->>f,'')),case when f='observacoes' then 2000 else 120 end),'')); end loop;
 if p_id is null then
  insert into public.oficina_veiculos_clientes(empresa_id,placa,marca,modelo,ano,cor,renavam,chassi,proprietario_nome,proprietario_documento,telefone,email,observacoes)
  values(p_empresa,v_placa,upper(d->>'marca'),upper(d->>'modelo'),d->>'ano',upper(d->>'cor'),d->>'renavam',upper(d->>'chassi'),upper(trim(p_dados->>'proprietario_nome')),doc,t,lower(d->>'email'),d->>'observacoes')
  returning * into r;
 else
  update public.oficina_veiculos_clientes set placa=v_placa,marca=upper(d->>'marca'),modelo=upper(d->>'modelo'),ano=d->>'ano',cor=upper(d->>'cor'),renavam=d->>'renavam',chassi=upper(d->>'chassi'),
   proprietario_nome=upper(trim(p_dados->>'proprietario_nome')),proprietario_documento=doc,telefone=t,email=lower(d->>'email'),observacoes=d->>'observacoes',atualizado_em=now()
  where id=p_id and empresa_id=p_empresa and arquivado_em is null returning * into r;
  if r.id is null then raise exception 'Veículo não encontrado.'; end if;
 end if;
 return to_jsonb(r);
end $$;
revoke all on function public.oficina_veiculo_cliente_salvar(uuid,uuid,jsonb) from public,anon;
grant execute on function public.oficina_veiculo_cliente_salvar(uuid,uuid,jsonb) to authenticated;

-- CRLV anexado (o arquivo fica na pasta da oficina) e arquivar.
create or replace function public.oficina_veiculo_cliente_crlv(p_empresa uuid,p_id uuid,p_path text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(public.oficina_acesso(p_empresa),false) then raise exception using errcode='42501',message='Sem acesso à Oficina.'; end if;
 if p_path is not null and (split_part(p_path,'/',1)<>p_empresa::text or split_part(p_path,'/',2)<>p_id::text or p_path like '%..%') then raise exception 'Confira o arquivo.'; end if;
 update public.oficina_veiculos_clientes set crlv_path=p_path,atualizado_em=now() where id=p_id and empresa_id=p_empresa and arquivado_em is null;
 if not found then raise exception 'Veículo não encontrado.'; end if;
end $$;
revoke all on function public.oficina_veiculo_cliente_crlv(uuid,uuid,text) from public,anon;
grant execute on function public.oficina_veiculo_cliente_crlv(uuid,uuid,text) to authenticated;

create or replace function public.oficina_veiculo_cliente_arquivar(p_empresa uuid,p_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(public.oficina_acesso(p_empresa),false) then raise exception using errcode='42501',message='Sem acesso à Oficina.'; end if;
 update public.oficina_veiculos_clientes set arquivado_em=now() where id=p_id and empresa_id=p_empresa and arquivado_em is null;
 if not found then raise exception 'Veículo não encontrado.'; end if;
end $$;
revoke all on function public.oficina_veiculo_cliente_arquivar(uuid,uuid) from public,anon;
grant execute on function public.oficina_veiculo_cliente_arquivar(uuid,uuid) to authenticated;

-- Arquivos (CRLV): pasta privada, só quem acessa a Oficina da empresa (primeira pasta = empresa).
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('oficina-veiculos-clientes','oficina-veiculos-clientes',false,10485760,array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
create or replace function public.oficina_arquivo_cliente(p_nome text)
returns boolean language plpgsql stable security definer set search_path='' as $$
declare eid uuid;
begin
 begin eid:=split_part(p_nome,'/',1)::uuid; exception when others then return false; end;
 return p_nome not like '%..%' and coalesce(public.oficina_acesso(eid),false);
end $$;
revoke all on function public.oficina_arquivo_cliente(text) from public;
grant execute on function public.oficina_arquivo_cliente(text) to authenticated;
drop policy if exists oficina_veiculos_clientes_arquivos on storage.objects;
create policy oficina_veiculos_clientes_arquivos on storage.objects for all to authenticated
 using(bucket_id='oficina-veiculos-clientes' and public.oficina_arquivo_cliente(name))
 with check(bucket_id='oficina-veiculos-clientes' and public.oficina_arquivo_cliente(name));

select to_regclass('public.oficina_veiculos_clientes') is not null tabela,
 (select public from storage.buckets where id='oficina-veiculos-clientes') publico,
 (select count(*) from pg_policies where policyname='oficina_veiculos_clientes_arquivos') politica;
