-- Chat "Informar erro" da barra superior: o usuário conta o problema; o desenvolvedor (Controle · Grupo Alquiler) vê todos e responde.
-- Pode rodar mais de uma vez.
begin;
create table if not exists public.sistema_relatos(
 id uuid primary key default gen_random_uuid(),
 empresa_id uuid references public.empresas(id),
 usuario_id uuid not null,
 usuario_nome text,
 tela text,
 mensagem text not null check(length(mensagem) between 3 and 4000),
 detalhes jsonb not null default '{}',
 status text not null default 'aberto' check(status in ('aberto','resolvido')),
 resposta text check(resposta is null or length(resposta)<=4000),
 respondido_em timestamptz,
 criado_em timestamptz not null default now()
);
create index if not exists sistema_relatos_usuario on public.sistema_relatos(usuario_id,criado_em desc);
alter table public.sistema_relatos enable row level security;
revoke all on public.sistema_relatos from public,anon,authenticated;

-- Enviar: quem está logado. Até 20 relatos por hora por pessoa.
create or replace function public.sistema_relato_enviar(p_empresa uuid,p_tela text,p_mensagem text,p_detalhes jsonb default '{}')
returns uuid language plpgsql security definer set search_path='' as $$
declare novo uuid; nome text;
begin
 if auth.uid() is null then raise exception 'Entre no sistema para informar o erro.'; end if;
 if length(trim(coalesce(p_mensagem,'')))<3 then raise exception 'Escreva o que aconteceu.'; end if;
 if (select count(*) from public.sistema_relatos where usuario_id=auth.uid() and criado_em>now()-interval '1 hour')>=20 then
  raise exception 'Muitos relatos em pouco tempo. Tente de novo mais tarde.'; end if;
 if p_empresa is not null and not exists(select 1 from public.usuarios_empresa u where u.empresa_id=p_empresa and u.auth_user_id=auth.uid()) and not coalesce(public.acesso_desenvolvedor(),false) then
  p_empresa:=null; end if;
 select coalesce(u.nome,'') into nome from public.usuarios_empresa u where u.auth_user_id=auth.uid() order by (u.empresa_id=p_empresa) desc nulls last limit 1;
 insert into public.sistema_relatos(empresa_id,usuario_id,usuario_nome,tela,mensagem,detalhes)
 values(p_empresa,auth.uid(),nullif(nome,''),left(coalesce(p_tela,''),300),left(trim(p_mensagem),4000),
  case when jsonb_typeof(p_detalhes)='object' and length(p_detalhes::text)<=20000 then p_detalhes else '{}'::jsonb end)
 returning id into novo;
 return novo;
end $$;

-- Lista: cada um vê os seus; o desenvolvedor vê todos (os abertos primeiro).
create or replace function public.sistema_relatos_listar()
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(r)-'detalhes'||jsonb_build_object('empresa',(select to_jsonb(e)->>'nome_fantasia' from public.empresas e where e.id=r.empresa_id),'meu',r.usuario_id=auth.uid())
  order by (r.status='aberto') desc,r.criado_em desc),'[]'::jsonb)
 from (select * from public.sistema_relatos x where auth.uid() is not null and (x.usuario_id=auth.uid() or coalesce(public.acesso_desenvolvedor(),false))
  order by x.criado_em desc limit 100) r;
$$;

-- Responder / resolver: só o desenvolvedor.
create or replace function public.sistema_relato_responder(p_id uuid,p_resposta text,p_status text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(public.acesso_desenvolvedor(),false) then raise exception 'Somente o suporte responde.'; end if;
 if p_status not in ('aberto','resolvido') then raise exception 'Situação inválida.'; end if;
 update public.sistema_relatos set resposta=nullif(left(trim(coalesce(p_resposta,'')),4000),''),status=p_status,respondido_em=now() where id=p_id;
 if not found then raise exception 'Relato não encontrado.'; end if;
end $$;

revoke all on function public.sistema_relato_enviar(uuid,text,text,jsonb),public.sistema_relatos_listar(),public.sistema_relato_responder(uuid,text,text) from public,anon;
grant execute on function public.sistema_relato_enviar(uuid,text,text,jsonb),public.sistema_relatos_listar(),public.sistema_relato_responder(uuid,text,text) to authenticated;
commit;
select 'Chat de erros pronto' as resultado;
