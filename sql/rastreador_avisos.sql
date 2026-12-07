-- Avisos dos rastreadores: e-mail diário (rotina das 06:00 de Manaus) e sino de Notificações.
-- Quem recebe fica na aba Rastreadores (sem lista, vai para o e-mail da empresa). Pode rodar mais de uma vez.
begin;
-- Notificações aceitam os novos tipos (rastreador_*), além dos que já existem.
alter table public.avisos drop constraint if exists avisos_tipo_check;
alter table public.avisos add constraint avisos_tipo_check check(tipo ~ '^[a-z_]{3,40}$');

create table if not exists public.rastreador_config(
 empresa_id uuid primary key references public.empresas(id),
 emails text[] not null default '{}',
 atualizado_em timestamptz not null default now(),
 atualizado_por uuid
);
alter table public.rastreador_config enable row level security;
revoke all on public.rastreador_config from public,anon,authenticated;

-- Ler: quem tem o módulo Locação. Mostra também o e-mail da empresa (usado quando a lista está vazia).
create or replace function public.rastreador_config_ler(p_empresa uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception using errcode='42501',message='Sem acesso.'; end if;
 return jsonb_build_object('emails',coalesce((select to_jsonb(c.emails) from public.rastreador_config c where c.empresa_id=p_empresa),'[]'::jsonb),
  'email_empresa',(select to_jsonb(e)->>'email' from public.empresas e where e.id=p_empresa),
  'pode_editar',coalesce(public.acesso_admin_empresa(p_empresa),false));
end $$;

-- Salvar: administrador da empresa. Até 10 e-mails válidos.
create or replace function public.rastreador_config_salvar(p_empresa uuid,p_emails text[])
returns jsonb language plpgsql security definer set search_path='' as $$
declare lista text[];
begin
 if auth.uid() is null or not coalesce(public.acesso_admin_empresa(p_empresa),false) then raise exception using errcode='42501',message='Somente o administrador da empresa altera quem recebe.'; end if;
 select coalesce(array_agg(distinct lower(trim(x))),'{}') into lista from unnest(coalesce(p_emails,'{}')) x where trim(x)<>'';
 if cardinality(lista)>10 then raise exception 'No máximo 10 e-mails.'; end if;
 if exists(select 1 from unnest(lista) x where x !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$') then raise exception 'Confira os e-mails: algum está inválido.'; end if;
 insert into public.rastreador_config(empresa_id,emails,atualizado_em,atualizado_por) values(p_empresa,lista,now(),auth.uid())
 on conflict(empresa_id) do update set emails=excluded.emails,atualizado_em=now(),atualizado_por=auth.uid();
 return public.rastreador_config_ler(p_empresa);
end $$;

-- Rotina (chave de serviço): abre/atualiza os avisos atuais e resolve os que deixaram de valer. Devolve quantos são novos.
create or replace function public.rastreador_avisos_sincronizar(p_empresa uuid,p_itens jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare novos integer:=0; chaves text[];
begin
 select coalesce(array_agg('rastreador:'||(i->>'tipo')||':'||(i->>'carro_id')),'{}') into chaves from jsonb_array_elements(coalesce(p_itens,'[]')) i;
 with ins as (
  insert into public.avisos(empresa_id,tipo,chave,nivel,titulo,mensagem,link,carro_id)
  select p_empresa,'rastreador_'||(i->>'tipo'),'rastreador:'||(i->>'tipo')||':'||(i->>'carro_id'),coalesce(i->>'nivel','atencao'),left(i->>'titulo',200),left(i->>'mensagem',1000),'/rastreadores',(i->>'carro_id')::uuid
  from jsonb_array_elements(coalesce(p_itens,'[]')) i
  on conflict(empresa_id,chave) do update set titulo=excluded.titulo,mensagem=excluded.mensagem,resolvido_em=null,resolvido_por=null
  returning (xmax=0) as novo)
 select count(*) filter(where novo) into novos from ins;
 update public.avisos set resolvido_em=now() where empresa_id=p_empresa and tipo like 'rastreador\_%' and resolvido_em is null and not (chave=any(chaves));
 return novos;
end $$;

revoke all on function public.rastreador_config_ler(uuid),public.rastreador_config_salvar(uuid,text[]),public.rastreador_avisos_sincronizar(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.rastreador_config_ler(uuid),public.rastreador_config_salvar(uuid,text[]) to authenticated;
grant execute on function public.rastreador_avisos_sincronizar(uuid,jsonb) to service_role;
grant select on public.rastreador_config to service_role;
commit;
select 'Avisos dos rastreadores prontos' as resultado;
