-- As reservas do link de contrato ficam na tela de Locações: a mensagem da trava e os avisos passam a apontar para lá.
-- Só troca textos das funções criadas em 20261228_01. Pode rodar mais de uma vez.
do $$
declare d text;
begin
 d:=pg_get_functiondef('public.contrato_link_proteger_carro()'::regprocedure);execute replace(d,'reserva em Locatários','reserva em Locações');
 d:=pg_get_functiondef('public.contrato_publico_reservar(text,uuid,text,numeric,numeric)'::regprocedure);execute replace(d,'''clientes.html''','''locacoes.html''');
 d:=pg_get_functiondef('public.contrato_publico_desistir(text)'::regprocedure);execute replace(d,'''clientes.html''','''locacoes.html''');
end $$;
insert into public.sistema_migracoes(codigo) values('20261228_02_contrato_links_em_locacoes') on conflict(codigo) do nothing;
