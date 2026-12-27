-- Cobrança da oficina: o limite de parcelas diárias passa de 120 para 730 (2 anos).
do $$
declare d text;
begin
 select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname='oficina_cobrar_vinculada';
 if d is null then raise exception 'oficina_cobrar_vinculada não encontrada'; end if;
 d:=replace(d,'not between 1 and 120','not between 1 and 730');
 d:=replace(d,'de 1 a 120 parcelas','de 1 a 730 parcelas');
 if position('730' in d)=0 then raise exception 'Limite não encontrado na função'; end if;
 execute d;
end $$;
insert into public.sistema_migracoes(codigo) values('20261227_01_oficina_parcelas_730') on conflict(codigo) do nothing;
