-- WhatsApp (API oficial da Meta / Cloud API) no sistema.
-- Números: a empresa cadastra cada número (o "Phone number ID" que a Meta mostra) e a função dele.
-- Mensagens: tudo o que chega (pela Meta) e sai (pelo sistema) fica registrado; nada é apagado.
-- A chave da Meta NÃO fica no banco: fica nas variáveis da Vercel (WHATSAPP_TOKEN etc.).
-- Pode rodar mais de uma vez.

create table if not exists public.whatsapp_numeros(
 id uuid primary key default gen_random_uuid(),
 empresa_id uuid not null references public.empresas(id),
 phone_number_id text not null unique check(phone_number_id ~ '^[0-9]{5,30}$'),
 numero text not null check(numero ~ '^[0-9]{10,15}$'),
 nome text not null,
 funcao text,
 ativo boolean not null default true,
 criado_por uuid default auth.uid(),
 criado_em timestamptz not null default now());
alter table public.whatsapp_numeros enable row level security;
revoke all on public.whatsapp_numeros from anon,authenticated;

create table if not exists public.whatsapp_mensagens(
 id uuid primary key default gen_random_uuid(),
 empresa_id uuid not null references public.empresas(id),
 numero_id uuid not null references public.whatsapp_numeros(id),
 contato text not null check(contato ~ '^[0-9]{8,15}$'),
 contato_nome text,
 direcao text not null check(direcao in ('entrada','saida')),
 tipo text not null,
 texto text,
 arquivo_nome text,
 media_id text,
 wamid text unique,
 status text,
 erro text,
 enviado_por uuid,
 criado_em timestamptz not null default now(),
 status_em timestamptz);
create index if not exists whatsapp_mensagens_conversa on public.whatsapp_mensagens(empresa_id,contato,criado_em desc);
alter table public.whatsapp_mensagens enable row level security;
revoke all on public.whatsapp_mensagens from anon,authenticated;

-- ===== Números (administrador da empresa) =====
create or replace function public.whatsapp_numeros_listar(p_empresa uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception using errcode='42501',message='Sem permissão.'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',n.id,'phone_number_id',n.phone_number_id,'numero',n.numero,'nome',n.nome,'funcao',n.funcao,'ativo',n.ativo) order by n.nome)
  from public.whatsapp_numeros n where n.empresa_id=p_empresa),'[]'::jsonb);
end $$;
revoke all on function public.whatsapp_numeros_listar(uuid) from public,anon;
grant execute on function public.whatsapp_numeros_listar(uuid) to authenticated;

create or replace function public.whatsapp_numero_salvar(p_empresa uuid,p_id uuid,p_phone_number_id text,p_numero text,p_nome text,p_funcao text,p_ativo boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_num text:=regexp_replace(coalesce(p_numero,''),'\D','','g');
begin
 if not coalesce(public.acesso_admin_empresa(p_empresa),false) then raise exception using errcode='42501',message='Somente o administrador cadastra os números do WhatsApp.'; end if;
 if length(trim(coalesce(p_nome,'')))<2 then raise exception 'Dê um nome ao número (ex.: Comercial).'; end if;
 if length(v_num) between 10 and 11 then v_num:='55'||v_num; end if;
 if p_id is null then
  insert into public.whatsapp_numeros(empresa_id,phone_number_id,numero,nome,funcao,ativo)
  values(p_empresa,trim(p_phone_number_id),v_num,trim(p_nome),nullif(trim(coalesce(p_funcao,'')),''),coalesce(p_ativo,true)) returning id into v_id;
 else
  update public.whatsapp_numeros set phone_number_id=trim(p_phone_number_id),numero=v_num,nome=trim(p_nome),funcao=nullif(trim(coalesce(p_funcao,'')),''),ativo=coalesce(p_ativo,true)
  where id=p_id and empresa_id=p_empresa returning id into v_id;
  if v_id is null then raise exception 'Número não encontrado.'; end if;
 end if;
 return v_id;
end $$;
revoke all on function public.whatsapp_numero_salvar(uuid,uuid,text,text,text,text,boolean) from public,anon;
grant execute on function public.whatsapp_numero_salvar(uuid,uuid,text,text,text,text,boolean) to authenticated;

-- ===== Envio (chamado pelo servidor com a sessão de quem envia) =====
-- Devolve o ID da Meta do número, se a pessoa pode enviar por ele.
create or replace function public.whatsapp_numero_envio(p_empresa uuid,p_numero uuid)
returns text language plpgsql stable security definer set search_path='' as $$
declare v text;
begin
 if not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception using errcode='42501',message='Sem permissão.'; end if;
 select phone_number_id into v from public.whatsapp_numeros where id=p_numero and empresa_id=p_empresa and ativo;
 if v is null then raise exception 'Número do WhatsApp não encontrado ou desativado.'; end if;
 return v;
end $$;
revoke all on function public.whatsapp_numero_envio(uuid,uuid) from public,anon;
grant execute on function public.whatsapp_numero_envio(uuid,uuid) to authenticated;

create or replace function public.whatsapp_registrar_envio(p_empresa uuid,p_numero uuid,p_contato text,p_tipo text,p_texto text,p_arquivo_nome text,p_wamid text,p_erro text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v uuid;
begin
 if not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception using errcode='42501',message='Sem permissão.'; end if;
 if not exists(select 1 from public.whatsapp_numeros where id=p_numero and empresa_id=p_empresa) then raise exception 'Número do WhatsApp não encontrado.'; end if;
 insert into public.whatsapp_mensagens(empresa_id,numero_id,contato,direcao,tipo,texto,arquivo_nome,wamid,status,erro,enviado_por)
 values(p_empresa,p_numero,regexp_replace(p_contato,'\D','','g'),'saida',left(coalesce(p_tipo,'texto'),20),left(p_texto,4096),left(p_arquivo_nome,200),nullif(p_wamid,''),
  case when nullif(p_erro,'') is null then 'enviado' else 'falhou' end,left(nullif(p_erro,''),500),auth.uid())
 returning id into v;
 return v;
end $$;
revoke all on function public.whatsapp_registrar_envio(uuid,uuid,text,text,text,text,text,text) from public,anon;
grant execute on function public.whatsapp_registrar_envio(uuid,uuid,text,text,text,text,text,text) to authenticated;

-- ===== Conversas (tela) =====
create or replace function public.whatsapp_conversas(p_empresa uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception using errcode='42501',message='Sem permissão.'; end if;
 return coalesce((select jsonb_agg(c order by c->>'ultima_em' desc) from (
  select jsonb_build_object('contato',m.contato,'numero_id',m.numero_id,
   'nome',(select x.contato_nome from public.whatsapp_mensagens x where x.empresa_id=p_empresa and x.contato=m.contato and x.contato_nome is not null order by x.criado_em desc limit 1),
   'ultima_em',max(m.criado_em),'janela_aberta',coalesce(max(m.criado_em) filter(where m.direcao='entrada')>now()-interval '24 hours',false),
   'ultimo_texto',(array_agg(coalesce(m.texto,'['||m.tipo||']') order by m.criado_em desc))[1]) c
  from public.whatsapp_mensagens m where m.empresa_id=p_empresa group by m.contato,m.numero_id) t),'[]'::jsonb);
end $$;
revoke all on function public.whatsapp_conversas(uuid) from public,anon;
grant execute on function public.whatsapp_conversas(uuid) to authenticated;

create or replace function public.whatsapp_mensagens_contato(p_empresa uuid,p_contato text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception using errcode='42501',message='Sem permissão.'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'numero_id',m.numero_id,'direcao',m.direcao,'tipo',m.tipo,'texto',m.texto,'arquivo_nome',m.arquivo_nome,'status',m.status,'erro',m.erro,'criado_em',m.criado_em) order by m.criado_em)
  from (select * from public.whatsapp_mensagens where empresa_id=p_empresa and contato=regexp_replace(p_contato,'\D','','g') order by criado_em desc limit 300) m),'[]'::jsonb);
end $$;
revoke all on function public.whatsapp_mensagens_contato(uuid,text) from public,anon;
grant execute on function public.whatsapp_mensagens_contato(uuid,text) to authenticated;

select to_regclass('public.whatsapp_numeros') is not null numeros,to_regclass('public.whatsapp_mensagens') is not null mensagens,
 has_table_privilege('anon','public.whatsapp_mensagens','select') publico_le_mensagens;
