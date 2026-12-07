-- 06/12/2026 (rodado em produção): a pedido do usuário, o carro pode sair da manutenção sem a oficina registrar peça ou serviço.
-- A função public.carro_saida_manutencao_exige_oficina continua no banco. Para voltar a regra:
--   create trigger carro_saida_manutencao_oficina before update of situacao on public.carros
--   for each row execute function public.carro_saida_manutencao_exige_oficina();
begin;
drop trigger if exists carro_saida_manutencao_oficina on public.carros;
commit;
