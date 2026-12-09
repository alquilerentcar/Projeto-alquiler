-- Trocas por KM: grava a base do rastreador de uma troca lançada depois (mais de 6 h), calculada pela tela
-- como KM do rastreador agora − distância rodada desde a troca. Só preenche quando ainda está vazia. Pode rodar mais de uma vez.
create or replace function public.frota_troca_definir_base(p_empresa uuid,p_carro uuid,p_feita_em timestamptz,p_km_rastreador numeric)
returns integer language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if auth.uid() is null or not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception 'Sem acesso à empresa.'; end if;
 if p_km_rastreador is null or p_km_rastreador<0 or p_km_rastreador>5000000 then raise exception 'KM do rastreador inválido.'; end if;
 update public.frota_trocas set km_rastreador=p_km_rastreador
  where empresa_id=p_empresa and carro_id=p_carro and feita_em=p_feita_em and km_rastreador is null;
 get diagnostics n=row_count;
 return n;
end $$;
revoke all on function public.frota_troca_definir_base(uuid,uuid,timestamptz,numeric) from public,anon;
grant execute on function public.frota_troca_definir_base(uuid,uuid,timestamptz,numeric) to authenticated;
select 'Base do rastreador para trocas antigas pronta' as resultado;
