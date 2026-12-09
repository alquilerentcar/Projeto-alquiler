-- Link de cadastro: ao terminar, o cliente avisa a locadora pelo WhatsApp ("Já finalizei meu cadastro" + nome).
-- cadastro_publico_abrir passa a devolver o WhatsApp da empresa (empresas.telefone, só os números).
-- Só acrescenta um campo na resposta; não muda dados. Pode rodar mais de uma vez.
do $$
declare d text; n text;
begin
 d:=pg_get_functiondef('public.cadastro_publico_abrir(text)'::regprocedure);
 if position('''whatsapp''' in d)>0 then return; end if;
 n:=replace(d,'''nome'',c.nome);','''nome'',c.nome,''whatsapp'',(select nullif(regexp_replace(coalesce(x.telefone,''''),''[^0-9]'','''',''g''),'''') from public.empresas x where x.id=c.empresa_id));');
 if n=d then raise exception 'Trecho de retorno não encontrado em cadastro_publico_abrir.'; end if;
 execute n;
end $$;
select 'Aviso pelo WhatsApp pronto' as resultado;
