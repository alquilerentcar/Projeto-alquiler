-- Conferência do KM de toda a frota de uma vez (KM do painel, conferido pela equipe).
-- É a base exata para o rastreador (Strategia) calcular o KM diário, a troca de óleo e o tempo parado.
-- Requer frota_km.sql. Cada carro é gravado separado: se um der erro, os outros continuam.
begin;
create or replace function public.frota_conferir_km(p_empresa uuid,p_leitura timestamptz,p_itens jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare item jsonb; novo uuid; saida jsonb:='[]'::jsonb; carro uuid;
begin
 if auth.uid() is null or not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception 'Sem acesso à empresa.'; end if;
 if p_itens is null or jsonb_typeof(p_itens)<>'array' or jsonb_array_length(p_itens) not between 1 and 300 then raise exception 'Informe o KM de 1 a 300 veículos.'; end if;
 for item in select value from jsonb_array_elements(p_itens) loop
  carro:=null;
  begin
   carro:=(item->>'carro_id')::uuid;
   if coalesce(item->>'km','')!~'^[0-9]{1,7}$' then raise exception 'KM inválido.'; end if;
   novo:=public.frota_registrar_km(p_empresa,carro,p_leitura,(item->>'km')::bigint,coalesce(nullif(trim(item->>'observacoes'),''),'Conferência do KM da frota'));
   update public.frota_km set origem='conferencia' where id=novo;
   saida:=saida||jsonb_build_object('carro_id',carro,'ok',true,'id',novo);
  exception when others then
   saida:=saida||jsonb_build_object('carro_id',coalesce(carro::text,item->>'carro_id'),'ok',false,'erro',
    case when sqlstate='23505' then 'Já existe leitura deste carro neste mesmo horário.' else sqlerrm end);
  end;
 end loop;
 return saida;
end $$;
revoke all on function public.frota_conferir_km(uuid,timestamptz,jsonb) from public,anon;
grant execute on function public.frota_conferir_km(uuid,timestamptz,jsonb) to authenticated;
commit;
select 'Conferência do KM da frota pronta' as resultado;
