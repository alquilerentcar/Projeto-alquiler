-- Desconto no orçamento do cliente de fora: o orçamento mostra subtotal, desconto e total; a conta a receber sai pelo total com desconto.
-- Só enquanto o orçamento está em elaboração e sem conta a receber.
alter table public.oficina_manutencoes add column if not exists desconto numeric(12,2) not null default 0;
alter table public.oficina_manutencoes add column if not exists desconto_motivo text;
do $$ begin
 if not exists(select 1 from pg_constraint where conname='oficina_manutencoes_desconto_ck') then
  alter table public.oficina_manutencoes add constraint oficina_manutencoes_desconto_ck check(desconto>=0);
 end if;
end $$;

-- Totais do orçamento: 'bruto' (soma das linhas), 'desconto' e 'geral' (bruto menos desconto). Desconto só vale para cliente de fora.
do $$
declare def text; antigo text:='''geral'',coalesce((select sum((l->>''total'')::numeric) from jsonb_array_elements(linhas) l),0),';
 novo text:='''bruto'',coalesce((select sum((l->>''total'')::numeric) from jsonb_array_elements(linhas) l),0),'
  ||'''desconto'',case when fora then least(coalesce(m.desconto,0),coalesce((select sum((l->>''total'')::numeric) from jsonb_array_elements(linhas) l),0)) else 0 end,'
  ||'''geral'',coalesce((select sum((l->>''total'')::numeric) from jsonb_array_elements(linhas) l),0)-case when fora then least(coalesce(m.desconto,0),coalesce((select sum((l->>''total'')::numeric) from jsonb_array_elements(linhas) l),0)) else 0 end,';
begin
 select pg_get_functiondef('public.oficina_orcamento(uuid,uuid)'::regprocedure) into def;
 if position('''bruto''' in def)>0 then raise notice 'Desconto já aplicado no orçamento.'; return; end if;
 if position(antigo in def)=0 then raise exception 'Não achei o total geral em oficina_orcamento.'; end if;
 execute replace(def,antigo,novo);
end $$;

create or replace function public.oficina_desconto_salvar(p_empresa uuid,p_manutencao uuid,p_valor numeric,p_motivo text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare m public.oficina_manutencoes; bruto numeric; v numeric:=round(coalesce(p_valor,0),2);
begin
 if not public.oficina_acesso(p_empresa) then raise exception using errcode='42501',message='Sem acesso à Oficina.'; end if;
 select * into m from public.oficina_manutencoes where id=p_manutencao and empresa_id=p_empresa for update;
 if m.id is null then raise exception 'Manutenção não encontrada.'; end if;
 if m.responsavel_cliente_id is not null or m.carro_id is not null or m.cliente_externo is null then raise exception 'Desconto só vale para orçamento de cliente de fora.'; end if;
 if coalesce(m.orcamento_status,'em_elaboracao')<>'em_elaboracao' then raise exception 'Reabra o orçamento #% para mudar o desconto.',m.numero; end if;
 if exists(select 1 from public.oficina_recebiveis where manutencao_id=m.id and cancelado_em is null) then raise exception 'O orçamento #% já tem conta a receber.',m.numero; end if;
 if v<0 then raise exception 'Desconto inválido.'; end if;
 bruto:=coalesce((public.oficina_orcamento(p_empresa,m.id)->'totais'->>'bruto')::numeric,0);
 if v>bruto then raise exception 'O desconto (R$ %) passa do valor do orçamento (R$ %).',v,bruto; end if;
 if v>0 and length(trim(coalesce(p_motivo,'')))<3 then raise exception 'Informe o motivo do desconto.'; end if;
 update public.oficina_manutencoes set desconto=v,desconto_motivo=case when v>0 then left(trim(p_motivo),300) end where id=m.id;
 return public.oficina_orcamento(p_empresa,m.id)->'totais';
end $$;
revoke all on function public.oficina_desconto_salvar(uuid,uuid,numeric,text) from public,anon;
grant execute on function public.oficina_desconto_salvar(uuid,uuid,numeric,text) to authenticated;
notify pgrst, 'reload schema';
select 'Desconto no orçamento do cliente de fora pronto.' as resultado;
