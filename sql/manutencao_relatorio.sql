-- Relatório das manutenções parceladas: o que foi feito em cada manutenção, em quantas vezes ficou e os vencimentos.
-- Usado pelo botão "Relatório de manutenções (PDF)" em Financeiro → Débitos extras. Pode rodar mais de uma vez.
create or replace function public.manutencao_debitos_relatorio(p_empresa uuid,p_cliente uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then
  raise exception using errcode='42501',message='Sem permissão.';
 end if;
 return coalesce((
  select jsonb_agg(x order by x->>'cliente',x->>'criado_em') from (
   select jsonb_build_object(
    'id',d.id,'cliente',c.nome_completo,'cliente_id',d.cliente_id,'descricao',d.descricao,
    'valor_total',d.valor_total,'pago_anterior',d.pago_anterior,'juros',coalesce((d.pedido->>'juros')::numeric,0),
    'criado_em',d.criado_em,
    'manutencao',(select jsonb_build_object('numero',m.numero,'placa',m.placa,'veiculo',m.veiculo,'motivo',m.motivo,
       'tipo',m.tipo,'km',m.km,'entrada_em',m.entrada_em,'concluida_em',m.concluida_em,
       'itens',coalesce((select jsonb_agg(jsonb_build_object('descricao',s.descricao,'natureza',s.natureza,
          'tipo','servico','quantidade',s.quantidade) order by s.criado_em)
         from public.oficina_manutencao_servicos s where s.manutencao_id=m.id and s.removido_em is null),'[]'::jsonb)
        ||coalesce((select jsonb_agg(jsonb_build_object('descricao',pr.descricao,'natureza',pc.natureza,'tipo','peca','quantidade',pc.qtd) order by pr.descricao)
         from (select v.produto_id,min(v.natureza) natureza,-sum(v.quantidade) qtd from public.oficina_movimentos v
               where v.manutencao_id=m.id group by v.produto_id having -sum(v.quantidade)>0) pc
         join public.oficina_produtos pr on pr.id=pc.produto_id),'[]'::jsonb))
      from public.oficina_manutencoes m where m.id::text=d.pedido->>'manutencao'),
    'parcelas',coalesce((select jsonb_agg(jsonb_build_object('numero',p.numero,'vencimento',p.vencimento,'valor',p.valor,
       'recebido',coalesce((select sum(r.valor) from public.cliente_debito_recebimentos r where r.parcela_id=p.id),0)) order by p.numero)
      from public.cliente_debito_parcelas p where p.debito_id=d.id),'[]'::jsonb)) x
   from public.cliente_debitos d join public.clientes c on c.id=d.cliente_id
   where d.empresa_id=p_empresa and d.categoria='manutencao' and (p_cliente is null or d.cliente_id=p_cliente)
  ) t),'[]'::jsonb);
end $$;
revoke all on function public.manutencao_debitos_relatorio(uuid,uuid) from public,anon;
grant execute on function public.manutencao_debitos_relatorio(uuid,uuid) to authenticated;
select 'Relatório de manutenções pronto' as resultado;
