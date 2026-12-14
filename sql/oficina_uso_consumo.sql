-- Oficina: tipo "Uso e consumo" na peça que sai para um carro (além de corretiva, preventiva e avaria).
-- Uso e consumo = material gasto no carro que a empresa absorve: 0% locatário, sem a taxa da peça.
-- Cliente de fora continua pagando tudo (regra do orçamento "fora" não muda).

alter table public.oficina_movimentos drop constraint if exists oficina_movimentos_natureza_check;
alter table public.oficina_movimentos add constraint oficina_movimentos_natureza_check check(natureza in ('corretiva','preventiva','avaria','uso_consumo'));
alter table public.oficina_movimento_natureza drop constraint if exists oficina_movimento_natureza_natureza_check;
alter table public.oficina_movimento_natureza add constraint oficina_movimento_natureza_natureza_check check(natureza in ('corretiva','preventiva','avaria','uso_consumo'));
alter table public.oficina_manutencao_servicos drop constraint if exists oficina_manutencao_servicos_natureza_check;
alter table public.oficina_manutencao_servicos add constraint oficina_manutencao_servicos_natureza_check check(natureza in ('corretiva','preventiva','avaria','uso_consumo'));

-- Ajusta as funções que já existem trocando só os trechos da regra (o resto continua igual ao que está no banco).
do $$
declare
 f record; def text; novo text;
 trocas text[][] := array[
  -- porcentagem do locatário: uso e consumo = 0
  array[$a$when 'avaria' then 100 else$a$, $a$when 'avaria' then 100 when 'uso_consumo' then 0 else$a$],
  -- validações
  array[$a$not in ('corretiva','preventiva','avaria')$a$, $a$not in ('corretiva','preventiva','avaria','uso_consumo')$a$],
  array[$a$'Escolha corretiva, preventiva ou batida/avaria.'$a$, $a$'Escolha corretiva, preventiva, batida/avaria ou uso e consumo.'$a$],
  array[$a$'Informe se a peça é para manutenção corretiva, preventiva ou avaria.'$a$, $a$'Informe se a peça é corretiva, preventiva, avaria ou uso e consumo.'$a$]];
 i int; n int := 0;
begin
 for f in select p.oid from pg_proc p join pg_namespace s on s.oid=p.pronamespace
   where s.nspname='public' and p.prokind='f'
     and p.proname in ('oficina_orcamento','manutencao_debitos_relatorio','oficina_linha_natureza','oficina_saida','oficina_servico_lancar')
 loop
  def := pg_get_functiondef(f.oid); novo := def;
  for i in 1..array_length(trocas,1) loop
   if position(trocas[i][2] in novo)=0 then novo := replace(novo, trocas[i][1], trocas[i][2]); end if;
  end loop;
  if novo<>def then execute novo; n := n+1; end if;
 end loop;
 raise notice 'Uso e consumo: % função(ões) ajustada(s)', n;
end $$;
