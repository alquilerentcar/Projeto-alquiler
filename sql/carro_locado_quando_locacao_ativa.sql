-- Carro com locação ativa não pode ficar "Disponível".
-- Aplicada em produção em 26/12/2026 (migração carro_locado_quando_locacao_ativa).
-- 1) Corrige os carros que já estavam "Disponível" com locação ativa.
update public.carros c
   set situacao='Locado'
 where c.situacao='Disponível'
   and exists(select 1 from public.locacoes l where l.carro_id=c.id and l.empresa_id=c.empresa_id and l.status='Ativa');

-- 2) Daqui para frente, ativar uma locação marca o carro como "Locado".
create or replace function public.locacao_marcar_carro_locado()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.status='Ativa' and new.carro_id is not null then
    update public.carros set situacao='Locado'
     where id=new.carro_id and empresa_id=new.empresa_id and situacao='Disponível';
  end if;
  return new;
end $$;

drop trigger if exists locacao_marca_carro_locado on public.locacoes;
create trigger locacao_marca_carro_locado
  after insert or update of status,carro_id on public.locacoes
  for each row execute function public.locacao_marcar_carro_locado();
