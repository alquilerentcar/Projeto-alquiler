-- Link de cadastro do locatário: a empresa gera um link exclusivo (vale 7 dias, uma vez só); a pessoa preenche os dados
-- e anexa CNH, RG e comprovante sem login; o cadastro chega como "Aguardando conferência" e só vira locatário
-- quando alguém da empresa confere e aprova. O link guarda só o resumo (hash) do código, nunca o código.
-- Nada é apagado: convite cancelado ou vencido fica registrado. Pode rodar mais de uma vez.

create table if not exists public.cadastro_convites(
 id uuid primary key default gen_random_uuid(),
 empresa_id uuid not null references public.empresas(id),
 token_hash text not null unique,
 nome text,
 telefone text,
 status text not null default 'aberto' check(status in ('aberto','preenchido','aprovado','cancelado')),
 dados jsonb,
 arquivos jsonb not null default '{}'::jsonb,
 criado_por uuid default auth.uid(),
 criado_em timestamptz not null default now(),
 expira_em timestamptz not null default now()+interval '7 days',
 preenchido_em timestamptz,
 aprovado_em timestamptz,
 aprovado_por uuid,
 cliente_id uuid references public.clientes(id));
create index if not exists cadastro_convites_empresa on public.cadastro_convites(empresa_id,status);
alter table public.cadastro_convites enable row level security;
revoke all on public.cadastro_convites from anon,authenticated;

create or replace function public.cadastro_hash(p_token text) returns text language sql immutable set search_path='' as $$
 select encode(sha256(convert_to(coalesce(p_token,''),'UTF8')),'hex') $$;
revoke all on function public.cadastro_hash(text) from public,anon,authenticated;

-- ===== Empresa =====
create or replace function public.cadastro_convite_criar(p_empresa uuid,p_nome text default null,p_telefone text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare tok text:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-',''); r public.cadastro_convites;
begin
 if not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception using errcode='42501',message='Sem permissão.'; end if;
 insert into public.cadastro_convites(empresa_id,token_hash,nome,telefone)
 values(p_empresa,public.cadastro_hash(tok),nullif(left(upper(trim(coalesce(p_nome,''))),160),''),nullif(left(regexp_replace(coalesce(p_telefone,''),'\D','','g'),13),''))
 returning * into r;
 return jsonb_build_object('id',r.id,'token',tok,'expira_em',r.expira_em);
end $$;
revoke all on function public.cadastro_convite_criar(uuid,text,text) from public,anon;
grant execute on function public.cadastro_convite_criar(uuid,text,text) to authenticated;

-- Convites em aberto e cadastros aguardando conferência.
create or replace function public.cadastro_convites_listar(p_empresa uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception using errcode='42501',message='Sem permissão.'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'nome',coalesce(c.dados->>'nome_completo',c.nome),'telefone',coalesce(c.dados->>'contato_1_numero',c.telefone),
   'status',case when c.status='aberto' and c.expira_em<now() then 'vencido' else c.status end,'criado_em',c.criado_em,'expira_em',c.expira_em,'preenchido_em',c.preenchido_em,
   'dados',c.dados,'arquivos',c.arquivos) order by (c.status='preenchido') desc,coalesce(c.preenchido_em,c.criado_em) desc)
  from public.cadastro_convites c where c.empresa_id=p_empresa and (c.status='preenchido' or (c.status='aberto' and c.expira_em>now()-interval '7 days'))),'[]'::jsonb);
end $$;
revoke all on function public.cadastro_convites_listar(uuid) from public,anon;
grant execute on function public.cadastro_convites_listar(uuid) to authenticated;

create or replace function public.cadastro_convite_cancelar(p_empresa uuid,p_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception using errcode='42501',message='Sem permissão.'; end if;
 update public.cadastro_convites set status='cancelado' where id=p_id and empresa_id=p_empresa and status in ('aberto','preenchido');
 if not found then raise exception 'Convite não encontrado ou já concluído.'; end if;
end $$;
revoke all on function public.cadastro_convite_cancelar(uuid,uuid) from public,anon;
grant execute on function public.cadastro_convite_cancelar(uuid,uuid) to authenticated;

-- Depois que a empresa conferiu e salvou o locatário, o convite fica ligado a ele.
create or replace function public.cadastro_convite_aprovar(p_empresa uuid,p_id uuid,p_cliente uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception using errcode='42501',message='Sem permissão.'; end if;
 if not exists(select 1 from public.clientes where id=p_cliente and empresa_id=p_empresa) then raise exception 'Locatário não encontrado nesta empresa.'; end if;
 update public.cadastro_convites set status='aprovado',aprovado_em=now(),aprovado_por=auth.uid(),cliente_id=p_cliente where id=p_id and empresa_id=p_empresa and status='preenchido';
 if not found then raise exception 'Cadastro não está aguardando conferência.'; end if;
end $$;
revoke all on function public.cadastro_convite_aprovar(uuid,uuid,uuid) from public,anon;
grant execute on function public.cadastro_convite_aprovar(uuid,uuid,uuid) to authenticated;

-- ===== Página pública (sem login) =====
-- Abre o link: diz se ainda vale e de qual empresa é. Código errado não revela nada.
create or replace function public.cadastro_publico_abrir(p_token text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare c public.cadastro_convites; e record;
begin
 if length(coalesce(p_token,''))<>64 then return jsonb_build_object('situacao','invalido'); end if;
 select * into c from public.cadastro_convites where token_hash=public.cadastro_hash(p_token);
 if c.id is null or c.status='cancelado' then return jsonb_build_object('situacao','invalido'); end if;
 select coalesce(nullif(nome_fantasia,''),razao_social) nome into e from public.empresas where id=c.empresa_id;
 return jsonb_build_object('situacao',case when c.status<>'aberto' then 'enviado' when c.expira_em<now() then 'vencido' else 'aberto' end,
  'id',case when c.status='aberto' and c.expira_em>=now() then c.id end,'empresa',e.nome,'nome',c.nome);
end $$;
revoke all on function public.cadastro_publico_abrir(text) from public;
grant execute on function public.cadastro_publico_abrir(text) to anon,authenticated;

-- Envia os dados (uma vez só). Só os campos do cadastro entram; os arquivos têm de estar na pasta deste convite.
create or replace function public.cadastro_publico_enviar(p_token text,p_dados jsonb,p_arquivos jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.cadastro_convites; d jsonb:='{}'::jsonb; k text; v text; arq jsonb:='{}'::jsonb; doc text;
 campos text[]:=array['nome_completo','cpf','rg','cnh','data_nascimento','nacionalidade','profissao','estado_civil','email','cep','endereco','numero','complemento','bairro','cidade','uf','nome_pai','nome_mae',
  'contato_1_numero','contato_1_responsavel','contato_2_numero','contato_2_responsavel','contato_3_numero','contato_3_responsavel','contato_4_numero','contato_4_responsavel'];
begin
 if length(coalesce(p_token,''))<>64 then raise exception 'Link inválido.'; end if;
 select * into c from public.cadastro_convites where token_hash=public.cadastro_hash(p_token) for update;
 if c.id is null or c.status='cancelado' then raise exception 'Link inválido.'; end if;
 if c.status<>'aberto' then raise exception 'Este cadastro já foi enviado. Fale com a locadora se precisar corrigir algo.'; end if;
 if c.expira_em<now() then raise exception 'Este link venceu. Peça um novo à locadora.'; end if;
 if jsonb_typeof(p_dados)<>'object' then raise exception 'Dados inválidos.'; end if;
 foreach k in array campos loop
  v:=nullif(trim(coalesce(p_dados->>k,'')),'');
  if v is not null then d:=d||jsonb_build_object(k,left(v,200)); end if;
 end loop;
 if length(coalesce(d->>'nome_completo',''))<5 then raise exception 'Informe o nome completo.'; end if;
 if length(regexp_replace(coalesce(d->>'cpf',''),'\D','','g'))<>11 then raise exception 'Informe o CPF.'; end if;
 if length(regexp_replace(coalesce(d->>'contato_1_numero',''),'\D','','g')) not between 10 and 13 then raise exception 'Informe o telefone com DDD.'; end if;
 if d ? 'data_nascimento' and (d->>'data_nascimento') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Confira a data de nascimento.'; end if;
 -- Documentos: CNH, RG e comprovante; cada um precisa estar na pasta do convite.
 foreach doc in array array['cnh','rg','comprovante'] loop
  v:=p_arquivos->>doc;
  if v is null then continue; end if;
  if split_part(v,'/',1)<>c.id::text or split_part(v,'/',2)<>doc or v like '%..%' then raise exception 'Arquivo inválido.'; end if;
  if not exists(select 1 from storage.objects o where o.bucket_id='cadastro-convites' and o.name=v) then raise exception 'Envie de novo o arquivo de %.',doc; end if;
  arq:=arq||jsonb_build_object(doc,v);
 end loop;
 if not (arq ? 'cnh') then raise exception 'Anexe a foto da CNH.'; end if;
 update public.cadastro_convites set status='preenchido',dados=d,arquivos=arq,preenchido_em=now() where id=c.id;
 return jsonb_build_object('enviado',true);
end $$;
revoke all on function public.cadastro_publico_enviar(text,jsonb,jsonb) from public;
grant execute on function public.cadastro_publico_enviar(text,jsonb,jsonb) to anon,authenticated;

-- ===== Arquivos =====
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('cadastro-convites','cadastro-convites',false,10485760,array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

-- Envio sem login: só na pasta de um convite aberto e dentro do prazo, no máximo 10 arquivos por convite.
create or replace function public.cadastro_upload_permitido(p_nome text)
returns boolean language plpgsql stable security definer set search_path='' as $$
declare cid uuid;
begin
 if p_nome is null or p_nome like '%..%' or split_part(p_nome,'/',2) not in ('cnh','rg','comprovante') then return false; end if;
 begin cid:=split_part(p_nome,'/',1)::uuid; exception when others then return false; end;
 return exists(select 1 from public.cadastro_convites where id=cid and status='aberto' and expira_em>=now())
  and (select count(*) from storage.objects where bucket_id='cadastro-convites' and name like cid::text||'/%')<10;
end $$;
revoke all on function public.cadastro_upload_permitido(text) from public;
grant execute on function public.cadastro_upload_permitido(text) to anon,authenticated;

-- Leitura dos arquivos: só quem tem acesso à locação da empresa do convite.
create or replace function public.cadastro_arquivo_leitura(p_nome text)
returns boolean language plpgsql stable security definer set search_path='' as $$
declare eid uuid;
begin
 begin select empresa_id into eid from public.cadastro_convites where id=split_part(p_nome,'/',1)::uuid; exception when others then return false; end;
 return eid is not null and coalesce(public.acesso_modulo(eid,'locacao'),false);
end $$;
revoke all on function public.cadastro_arquivo_leitura(text) from public;
grant execute on function public.cadastro_arquivo_leitura(text) to authenticated;

drop policy if exists cadastro_convites_enviar on storage.objects;
create policy cadastro_convites_enviar on storage.objects for insert to anon,authenticated
 with check(bucket_id='cadastro-convites' and public.cadastro_upload_permitido(name));
drop policy if exists cadastro_convites_ler on storage.objects;
create policy cadastro_convites_ler on storage.objects for select to authenticated
 using(bucket_id='cadastro-convites' and public.cadastro_arquivo_leitura(name));

select (select count(*) from pg_policies where policyname like 'cadastro_convites_%') politicas,
 (select public from storage.buckets where id='cadastro-convites') publico,
 to_regclass('public.cadastro_convites') is not null tabela;
