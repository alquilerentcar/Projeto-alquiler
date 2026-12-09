-- Relatório das manutenções parceladas: o que foi feito, o demonstrativo do valor (custo, margem, parte do locatário),
-- juros, em quantas vezes ficou e os vencimentos.
-- Usado pelo botão "Relatório de manutenções (PDF)" em Financeiro → Débitos extras. Pode rodar mais de uma vez.
-- O demonstrativo usa a mesma regra do orçamento da Oficina (oficina_orcamento): peça corretiva/avaria = custo + margem,
-- serviço pelo valor lançado, e a parte do locatário pelo rateio (corretiva 50%, avaria 100%, preventiva 0%).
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
    'valor_manutencao',coalesce((d.pedido->>'valor_manutencao')::numeric,d.valor_total-coalesce((d.pedido->>'juros')::numeric,0)),
    'valor_parcela',(d.pedido->>'valor_parcela')::numeric,'criado_em',d.criado_em,
    'manutencao',(select jsonb_build_object('numero',m.numero,'placa',m.placa,'veiculo',m.veiculo,'motivo',m.motivo,
       'tipo',m.tipo,'km',m.km,'entrada_em',m.entrada_em,'concluida_em',m.concluida_em,
       'rateio',public.oficina_rateio(m.empresa_id),
       'itens',coalesce((select jsonb_agg(to_jsonb(l) order by l.ordem,l.data) from (
         select z.*,round(z.total*z.pct/100,2) valor_locatario from (
          select 1 ordem,'peca' tipo,p.descricao,-v.quantidade quantidade,coalesce(pr.custo_unitario,v.custo_unitario,0) custo_unitario,g.mg margem,
           u.unit valor_unitario,round(-v.quantidade*u.unit,2) total,coalesce(t.natureza,v.natureza,m.tipo) natureza,v.criado_em data,
           case when m.responsavel_cliente_id is null then 0 else case coalesce(t.natureza,v.natureza,m.tipo) when 'preventiva' then (r.r->>'preventiva')::numeric when 'avaria' then 100 else (r.r->>'corretiva')::numeric end end pct
          from public.oficina_movimentos v join public.oficina_produtos p on p.id=v.produto_id
          cross join lateral (select public.oficina_rateio(m.empresa_id) r) r
          left join public.oficina_movimento_natureza t on t.movimento_id=v.id
          left join public.oficina_movimento_preco pr on pr.movimento_id=v.id
          cross join lateral (select case when m.responsavel_cliente_id is not null and coalesce(t.natureza,v.natureza,m.tipo) in ('corretiva','avaria') then coalesce((r.r->>'margem_corretiva')::numeric,0) else 0 end mg) g
          cross join lateral (select case when g.mg=0 then coalesce(pr.custo_unitario,v.custo_unitario,0) else round(coalesce(pr.custo_unitario,v.custo_unitario,0)*(1+g.mg/100),2) end unit) u
          where v.manutencao_id=m.id and v.tipo='saida' and not exists(select 1 from public.oficina_movimento_estorno e where e.movimento_id=v.id)
          union all
          select 2,'servico',s.descricao,s.quantidade,s.valor_unitario,0,s.valor_unitario,round(s.quantidade*s.valor_unitario,2),s.natureza,s.criado_em,
           case when m.responsavel_cliente_id is null then 0 else case s.natureza when 'preventiva' then (r.r->>'preventiva')::numeric when 'avaria' then 100 else (r.r->>'corretiva')::numeric end end
          from public.oficina_manutencao_servicos s cross join lateral (select public.oficina_rateio(m.empresa_id) r) r
          where s.manutencao_id=m.id and s.removido_em is null
         ) z) l),'[]'::jsonb))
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
select 'Relatório de manutenções com demonstrativo pronto' as resultado;
