-- Empresa padrão de cada usuário (Meu perfil): quem tem mais de uma empresa entra direto nela depois do login.
-- Vale para o usuário em qualquer aparelho. Pode rodar mais de uma vez.
begin;
create table if not exists public.usuario_preferencias(
 auth_user_id uuid primary key references auth.users(id) on delete cascade,
 empresa_padrao uuid references public.empresas(id) on delete set null,
 atualizado_em timestamptz not null default now()
);
alter table public.usuario_preferencias enable row level security;
revoke all on public.usuario_preferencias from public,anon,authenticated;

-- Só devolve a empresa se o usuário ainda tiver acesso a ela.
create or replace function public.minha_empresa_padrao()
returns uuid language sql stable security definer set search_path='' as $$
 select p.empresa_padrao from public.usuario_preferencias p
 where p.auth_user_id=auth.uid() and p.empresa_padrao is not null and public.acesso_empresa(p.empresa_padrao);
$$;

create or replace function public.definir_empresa_padrao(p_empresa uuid)
returns uuid language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception using errcode='42501',message='Sessão necessária.'; end if;
 if p_empresa is not null and not public.acesso_empresa(p_empresa) then raise exception using errcode='42501',message='Você não tem acesso a essa empresa.'; end if;
 insert into public.usuario_preferencias(auth_user_id,empresa_padrao,atualizado_em) values(auth.uid(),p_empresa,now())
 on conflict(auth_user_id) do update set empresa_padrao=excluded.empresa_padrao,atualizado_em=now();
 return p_empresa;
end $$;

revoke all on function public.minha_empresa_padrao(),public.definir_empresa_padrao(uuid) from public,anon;
grant execute on function public.minha_empresa_padrao(),public.definir_empresa_padrao(uuid) to authenticated;
commit;
select 'Empresa padrão pronta' as resultado;
