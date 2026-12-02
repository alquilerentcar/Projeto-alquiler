-- Link fixo de cadastro da empresa (para a IA / WhatsApp mandar a qualquer cliente): /cadastro?l=CÓDIGO.
-- Cada pessoa que abre o link ganha um cadastro próprio (vale 1 dia, uma vez só) e o resto segue igual ao link
-- individual: preenche, anexa a CNH e o cadastro chega como "Aguardando conferência". Nada vira locatário sem aprovação.
-- Proteção: limite de aberturas por hora (por link e por aparelho/IP); a empresa pode trocar o link a qualquer momento
-- (o antigo para de funcionar). Nada é apagado. Pode rodar mais de uma vez. Depende de sql/cadastro_convites.sql.

create table if not exists public.cadastro_links(
 id uuid primary key default gen_random_uuid(),
 empresa_id uuid not null references public.empresas(id),
 codigo text not null unique check(codigo ~ '^[0-9a-f]{20}$'),
 ativo boolean not null default true,
 criado_por uuid default auth.uid(),
 criado_em timestamptz not null default now(),
 desativado_em timestamptz);
create unique index if not exists cadastro_links_ativo on public.cadastro_links(empresa_id) where ativo;
alter table public.cadastro_links enable row level security;
revoke all on public.cadastro_links from anon,authenticated;

alter table public.cadastro_convites add column if not exists link_id uuid references public.cadastro_links(id);
alter table public.cadastro_convites add column if not exists origem_ip text;
create index if not exists cadastro_convites_link on public.cadastro_convites(link_id,criado_em) where link_id is not null;

-- ===== Empresa =====
-- Link fixo atual (cria na primeira vez).
create or replace function public.cadastro_link_fixo(p_empresa uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.cadastro_links;
begin
 if not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception using errcode='42501',message='Sem permissão.'; end if;
 select * into r from public.cadastro_links where empresa_id=p_empresa and ativo;
 if r.id is null then
  insert into public.cadastro_links(empresa_id,codigo) values(p_empresa,left(replace(gen_random_uuid()::text,'-',''),20)) returning * into r;
 end if;
 return jsonb_build_object('id',r.id,'codigo',r.codigo,'criado_em',r.criado_em,
  'cadastros',(select count(*) from public.cadastro_convites c where c.link_id=r.id and c.status<>'aberto'));
end $$;
revoke all on function public.cadastro_link_fixo(uuid) from public,anon;
grant execute on function public.cadastro_link_fixo(uuid) to authenticated;

-- Trocar: o link antigo para de funcionar e nasce outro.
create or replace function public.cadastro_link_trocar(p_empresa uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception using errcode='42501',message='Sem permissão.'; end if;
 update public.cadastro_links set ativo=false,desativado_em=now() where empresa_id=p_empresa and ativo;
 return public.cadastro_link_fixo(p_empresa);
end $$;
revoke all on function public.cadastro_link_trocar(uuid) from public,anon;
grant execute on function public.cadastro_link_trocar(uuid) to authenticated;

-- Lista da empresa: links abertos pelo link fixo e não preenchidos não aparecem (seriam só visitas).
create or replace function public.cadastro_convites_listar(p_empresa uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception using errcode='42501',message='Sem permissão.'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'nome',coalesce(c.dados->>'nome_completo',c.nome),'telefone',coalesce(c.dados->>'contato_1_numero',c.telefone),
   'status',case when c.status='aberto' and c.expira_em<now() then 'vencido' else c.status end,'criado_em',c.criado_em,'expira_em',c.expira_em,'preenchido_em',c.preenchido_em,
   'dados',c.dados,'arquivos',c.arquivos,'pelo_link_fixo',c.link_id is not null) order by (c.status='preenchido') desc,coalesce(c.preenchido_em,c.criado_em) desc)
  from public.cadastro_convites c where c.empresa_id=p_empresa
   and (c.status='preenchido' or (c.status='aberto' and c.link_id is null and c.expira_em>now()-interval '7 days'))),'[]'::jsonb);
end $$;
revoke all on function public.cadastro_convites_listar(uuid) from public,anon;
grant execute on function public.cadastro_convites_listar(uuid) to authenticated;

-- ===== Página pública (sem login) =====
-- Abre o link fixo: cria um cadastro próprio para esta pessoa e devolve o código dele.
create or replace function public.cadastro_link_abrir(p_codigo text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare l public.cadastro_links; e record; tok text; c public.cadastro_convites; v_ip text;
begin
 if coalesce(p_codigo,'') !~ '^[0-9a-f]{20}$' then return jsonb_build_object('situacao','invalido'); end if;
 select * into l from public.cadastro_links where codigo=p_codigo and ativo;
 if l.id is null then return jsonb_build_object('situacao','invalido'); end if;
 begin v_ip:=nullif(trim(split_part(coalesce(current_setting('request.headers',true)::json->>'x-forwarded-for',''),',',1)),''); exception when others then v_ip:=null; end;
 perform pg_advisory_xact_lock(hashtextextended('cadlink'||l.id::text,0));
 if (select count(*) from public.cadastro_convites x where x.link_id=l.id and x.criado_em>now()-interval '1 hour')>=60
  or (v_ip is not null and (select count(*) from public.cadastro_convites x where x.link_id=l.id and x.origem_ip=v_ip and x.criado_em>now()-interval '1 hour')>=5) then
  return jsonb_build_object('situacao','limite');
 end if;
 tok:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
 insert into public.cadastro_convites(empresa_id,token_hash,link_id,origem_ip,expira_em,criado_por)
 values(l.empresa_id,public.cadastro_hash(tok),l.id,left(v_ip,64),now()+interval '1 day',null) returning * into c;
 select coalesce(nullif(nome_fantasia,''),razao_social) nome into e from public.empresas where id=l.empresa_id;
 return jsonb_build_object('situacao','aberto','token',tok,'id',c.id,'empresa',e.nome);
end $$;
revoke all on function public.cadastro_link_abrir(text) from public;
grant execute on function public.cadastro_link_abrir(text) to anon,authenticated;

select to_regclass('public.cadastro_links') is not null tabela,
 (select count(*) from information_schema.columns where table_name='cadastro_convites' and column_name in ('link_id','origem_ip')) colunas,
 has_function_privilege('anon','public.cadastro_link_abrir(text)','execute') publico_abre,
 has_function_privilege('anon','public.cadastro_link_fixo(uuid)','execute') publico_ve_link;
