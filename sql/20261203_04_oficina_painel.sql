-- Depois da etapa 1 desta revisão. Apenas leitura; não altera operações.
reset role;begin;
create or replace function public.oficina_painel_secao(p_empresa uuid,p_secao text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(public.oficina_acesso(p_empresa),false) then raise exception using errcode='42501',message='Sem acesso à Oficina.';end if;
 -- O cadastro de veículos externos tem consultas próprias: não carregar estoque e todas as manutenções.
 if p_secao='clientes' then return jsonb_build_object('produtos','[]'::jsonb,'servicos','[]'::jsonb,'manutencoes','[]'::jsonb,'frota_em_manutencao','[]'::jsonb,'rateio',public.oficina_rateio(p_empresa),'analista',public.oficina_pode_aprovar(p_empresa));end if;
 return public.oficina_painel(p_empresa);
end $$;
revoke all on function public.oficina_painel_secao(uuid,text) from public,anon;
grant execute on function public.oficina_painel_secao(uuid,text) to authenticated;
notify pgrst,'reload schema';
create table if not exists public.sistema_migracoes(codigo text primary key,aplicada_em timestamptz not null default now(),executor text not null default current_user);
alter table public.sistema_migracoes enable row level security;
revoke all on public.sistema_migracoes from public,anon,authenticated;
insert into public.sistema_migracoes(codigo) values('20261203_04_oficina_painel') on conflict(codigo) do nothing;
commit;
