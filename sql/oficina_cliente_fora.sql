-- SQL Editor, papel postgres. Rode depois de oficina_orcamento_cliente_completo.sql e oficina_veiculos_clientes.sql.
-- Cliente de fora da frota (ex.: empresa com CNPJ):
-- 1. A peça sai com a mesma taxa da corretiva (margem_corretiva, hoje 55%) em qualquer tipo de manutenção. Serviço não muda.
-- 2. O orçamento traz os dados do cliente (nome, CPF/CNPJ, telefone, e-mail) do cadastro em Veículos de clientes.
-- 3. Conta a receber do cliente: gerada depois do orçamento aprovado, com recebimentos (parciais ou não) e estorno com motivo.
--    Ao gerar, a taxa fica guardada na manutenção: mudar a taxa depois não altera o que já foi cobrado.
-- Nada é apagado. Pode rodar mais de uma vez.
begin;

alter table public.oficina_manutencoes add column if not exists margem_aplicada numeric(6,2);

create table if not exists public.oficina_recebiveis(
 id uuid primary key default gen_random_uuid(),
 empresa_id uuid not null references public.empresas(id),
 manutencao_id uuid not null references public.oficina_manutencoes(id),
 cliente_nome text not null, cliente_documento text,
 valor numeric(12,2) not null check(valor>0),
 vencimento date not null,
 observacao text,
 criado_por uuid not null default auth.uid(), criado_em timestamptz not null default now(),
 cancelado_em timestamptz, cancelado_por uuid, motivo_cancelamento text);
create unique index if not exists oficina_recebiveis_ativo on public.oficina_recebiveis(manutencao_id) where cancelado_em is null;
create index if not exists oficina_recebiveis_empresa on public.oficina_recebiveis(empresa_id,vencimento);

create table if not exists public.oficina_recebimentos(
 id uuid primary key default gen_random_uuid(),
 recebivel_id uuid not null references public.oficina_recebiveis(id),
 valor numeric(12,2) not null check(valor>0),
 recebido_em date not null,
 forma text not null check(forma in ('pix','dinheiro','cartao','boleto','transferencia','outro')),
 observacao text,
 criado_por uuid not null default auth.uid(), criado_em timestamptz not null default now(),
 estornado_em timestamptz, estornado_por uuid, motivo_estorno text);
create index if not exists oficina_recebimentos_recebivel on public.oficina_recebimentos(recebivel_id);

alter table public.oficina_recebiveis enable row level security;
alter table public.oficina_recebimentos enable row level security;
revoke all on public.oficina_recebiveis from public,anon,authenticated;
revoke all on public.oficina_recebimentos from public,anon,authenticated;

-- Resumo de uma conta a receber (valor, recebido, saldo e os recebimentos).
create or replace function public.oficina_recebivel_json(p_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select to_jsonb(r)||jsonb_build_object(
  'recebido',coalesce((select sum(x.valor) from public.oficina_recebimentos x where x.recebivel_id=r.id and x.estornado_em is null),0),
  'saldo',r.valor-coalesce((select sum(x.valor) from public.oficina_recebimentos x where x.recebivel_id=r.id and x.estornado_em is null),0),
  'recebimentos',coalesce((select jsonb_agg(to_jsonb(x) order by x.recebido_em,x.criado_em) from public.oficina_recebimentos x where x.recebivel_id=r.id),'[]'::jsonb))
 from public.oficina_recebiveis r where r.id=p_id
$$;
revoke all on function public.oficina_recebivel_json(uuid) from public,anon,authenticated;

-- Orçamento: igual ao anterior, mais a taxa na peça do cliente de fora, os dados do cliente e a conta a receber.
create or replace function public.oficina_orcamento(p_empresa uuid,p_manutencao uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare m public.oficina_manutencoes; r jsonb:=public.oficina_rateio(p_empresa); linhas jsonb; tem boolean; fora boolean; margem numeric; rec uuid;
begin
 if not public.oficina_acesso(p_empresa) then raise exception using errcode='42501',message='Sem acesso à Oficina.'; end if;
 select * into m from public.oficina_manutencoes where id=p_manutencao and empresa_id=p_empresa;
 if m.id is null then raise exception 'Manutenção não encontrada.'; end if;
 tem:=m.responsavel_cliente_id is not null;
 fora:=not tem and m.carro_id is null and m.cliente_externo is not null;
 margem:=case when tem and m.cobranca_debito_id is null then coalesce((r->>'margem_corretiva')::numeric,0)
              when fora then coalesce(m.margem_aplicada,(r->>'margem_corretiva')::numeric,0) else 0 end;
 select x.id into rec from public.oficina_recebiveis x where x.manutencao_id=m.id and x.cancelado_em is null;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.tipo,q.data),'[]'::jsonb) into linhas from (
  select z.*,case when tem then (case z.natureza when 'preventiva' then (r->>'preventiva')::numeric when 'avaria' then 100 else (r->>'corretiva')::numeric end) else 0 end pct_locatario from (
   select 'peca' tipo,x.id,p.descricao,coalesce(p.codigo_barras,p.codigo_interno) codigo,pr.origem preco_origem,x.custo_unitario custo_saida,p.unidade,-x.quantidade quantidade,v.unit valor_unitario,
    round(-x.quantidade*v.unit,2) total,coalesce(t.natureza,x.natureza) natureza,x.observacao motivo,false externo,null::text fornecedor,null::text categoria,x.criado_em data,
    coalesce(pr.custo_unitario,x.custo_unitario,0) custo_unitario,g.mg margem
   from public.oficina_movimentos x join public.oficina_produtos p on p.id=x.produto_id
   left join public.oficina_movimento_natureza t on t.movimento_id=x.id
   left join public.oficina_movimento_preco pr on pr.movimento_id=x.id
   cross join lateral (select case when fora then margem when coalesce(t.natureza,x.natureza,m.tipo) in ('corretiva','avaria') then margem else 0 end mg) g
   cross join lateral (select case when g.mg=0 then coalesce(pr.custo_unitario,x.custo_unitario,0) else round(coalesce(pr.custo_unitario,x.custo_unitario,0)*(1+g.mg/100),2) end unit) v
   where x.manutencao_id=m.id and x.tipo='saida' and not exists(select 1 from public.oficina_movimento_estorno e where e.movimento_id=x.id)
   union all
   select 'servico',s.id,s.descricao,null,null,null,'SV',s.quantidade,s.valor_unitario,round(s.quantidade*s.valor_unitario,2),s.natureza,s.observacao,s.externo,s.fornecedor,s.categoria,s.criado_em,
    s.valor_unitario,0
   from public.oficina_manutencao_servicos s where s.manutencao_id=m.id and s.removido_em is null
  ) z
 ) q;
 select coalesce(jsonb_agg(l||jsonb_build_object('valor_locatario',round((l->>'total')::numeric*(l->>'pct_locatario')::numeric/100,2),
   'valor_empresa',(l->>'total')::numeric-round((l->>'total')::numeric*(l->>'pct_locatario')::numeric/100,2))),'[]'::jsonb) into linhas from jsonb_array_elements(linhas) l;
 return jsonb_build_object(
  'empresa',(select jsonb_build_object('razao_social',e.razao_social,'nome_fantasia',e.nome_fantasia,'cnpj',e.cnpj) from public.empresas e where e.id=p_empresa),
  'manutencao',to_jsonb(m),'rateio',r,
  'veiculo',(select jsonb_build_object('placa',c.placa,'marca',c.marca,'modelo',c.modelo,'ano',c.ano,'cor',c.cor) from public.carros c where c.id=m.carro_id),
  'locadora',(select (select jsonb_object_agg(j.key,j.value) from jsonb_each(to_jsonb(e)) j where j.key in ('razao_social','nome_fantasia','cnpj','endereco','numero','complemento','bairro','cidade','uf','cep','telefone','email')) from public.carros c join public.empresas e on e.id=c.empresa_id where c.id=m.carro_id and c.empresa_id<>p_empresa),
  'responsavel',case when tem then (select jsonb_build_object('nome',c.nome_completo,'cpf',c.cpf,'telefone',coalesce(c.contato_1_numero,c.contato_2_numero)) from public.clientes c where c.id=m.responsavel_cliente_id) end,
  'cliente',case when fora then coalesce((select jsonb_build_object('id',v.id,'nome',v.proprietario_nome,'documento',v.proprietario_documento,'telefone',v.telefone,'email',v.email,
     'marca',v.marca,'modelo',v.modelo,'ano',v.ano,'cor',v.cor,'cadastrado',true)
    from public.oficina_veiculos_clientes v where v.empresa_id=p_empresa and v.placa=upper(regexp_replace(m.placa,'[^A-Za-z0-9]','','g')) and v.arquivado_em is null limit 1),
    jsonb_build_object('nome',m.cliente_externo,'cadastrado',false)) end,
  'fora',fora,'margem_fora',case when fora then margem end,
  'recebivel',case when rec is not null then public.oficina_recebivel_json(rec) end,
  'linhas',linhas,
  'totais',jsonb_build_object(
   'pecas',coalesce((select sum((l->>'total')::numeric) from jsonb_array_elements(linhas) l where l->>'tipo'='peca'),0),
   'custo_pecas',coalesce((select sum(round((l->>'quantidade')::numeric*(l->>'custo_unitario')::numeric,2)) from jsonb_array_elements(linhas) l where l->>'tipo'='peca'),0),
   'servicos',coalesce((select sum((l->>'total')::numeric) from jsonb_array_elements(linhas) l where l->>'tipo'='servico'),0),
   'geral',coalesce((select sum((l->>'total')::numeric) from jsonb_array_elements(linhas) l),0),
   'locatario',coalesce((select sum((l->>'valor_locatario')::numeric) from jsonb_array_elements(linhas) l),0),
   'empresa',coalesce((select sum((l->>'valor_empresa')::numeric) from jsonb_array_elements(linhas) l),0)));
end $$;

-- Gera a conta a receber do cliente de fora com o total do orçamento aprovado e guarda a taxa usada.
create or replace function public.oficina_receber_gerar(p_empresa uuid,p_manutencao uuid,p_vencimento date,p_observacao text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare m public.oficina_manutencoes; o jsonb; novo uuid; cli jsonb;
begin
 if not public.oficina_acesso(p_empresa) then raise exception using errcode='42501',message='Sem acesso à Oficina.'; end if;
 select * into m from public.oficina_manutencoes where id=p_manutencao and empresa_id=p_empresa for update;
 if m.id is null then raise exception 'Manutenção não encontrada.'; end if;
 if m.status='cancelada' then raise exception 'A manutenção #% está cancelada.',m.numero; end if;
 if m.responsavel_cliente_id is not null or m.carro_id is not null or m.cliente_externo is null then raise exception 'A manutenção #% não é de cliente de fora.',m.numero; end if;
 if coalesce(m.orcamento_status,'')<>'aprovado' then raise exception 'Aprove o orçamento #% antes de gerar a conta a receber.',m.numero; end if;
 if exists(select 1 from public.oficina_recebiveis where manutencao_id=m.id and cancelado_em is null) then raise exception 'A manutenção #% já tem conta a receber.',m.numero; end if;
 if p_vencimento is null or p_vencimento<(now() at time zone 'America/Manaus')::date-1 or p_vencimento>(now() at time zone 'America/Manaus')::date+366 then raise exception 'Informe um vencimento entre hoje e 1 ano.'; end if;
 o:=public.oficina_orcamento(p_empresa,m.id);
 if coalesce((o->'totais'->>'geral')::numeric,0)<=0 then raise exception 'O orçamento #% está sem valor.',m.numero; end if;
 if exists(select 1 from jsonb_array_elements(o->'linhas') l where l->>'tipo'='peca' and coalesce((l->>'custo_unitario')::numeric,0)=0) then raise exception 'Há peça sem valor no orçamento #%. Informe o valor antes de cobrar.',m.numero; end if;
 cli:=o->'cliente';
 update public.oficina_manutencoes set margem_aplicada=(o->>'margem_fora')::numeric,cobrada_em=now() where id=m.id;
 insert into public.oficina_recebiveis(empresa_id,manutencao_id,cliente_nome,cliente_documento,valor,vencimento,observacao)
 values(p_empresa,m.id,coalesce(cli->>'nome',m.cliente_externo),cli->>'documento',(o->'totais'->>'geral')::numeric,p_vencimento,nullif(left(trim(coalesce(p_observacao,'')),500),''))
 returning id into novo;
 return public.oficina_recebivel_json(novo);
end $$;

-- Registra um recebimento (pode ser parcial; nunca acima do saldo).
create or replace function public.oficina_receber_registrar(p_empresa uuid,p_recebivel uuid,p_valor numeric,p_data date,p_forma text,p_observacao text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.oficina_recebiveis; saldo numeric;
begin
 if not public.oficina_acesso(p_empresa) then raise exception using errcode='42501',message='Sem acesso à Oficina.'; end if;
 select * into r from public.oficina_recebiveis where id=p_recebivel and empresa_id=p_empresa for update;
 if r.id is null or r.cancelado_em is not null then raise exception 'Conta a receber não encontrada.'; end if;
 saldo:=r.valor-coalesce((select sum(valor) from public.oficina_recebimentos where recebivel_id=r.id and estornado_em is null),0);
 if p_valor is null or p_valor<=0 or p_valor<>round(p_valor,2) then raise exception 'Informe o valor recebido.'; end if;
 if p_valor>saldo then raise exception 'O valor passa do que falta receber (R$ %).',replace(to_char(saldo,'FM999999990.00'),'.',','); end if;
 if p_data is null or p_data>(now() at time zone 'America/Manaus')::date or p_data<(now() at time zone 'America/Manaus')::date-400 then raise exception 'Informe a data em que o dinheiro entrou.'; end if;
 if p_forma not in ('pix','dinheiro','cartao','boleto','transferencia','outro') then raise exception 'Escolha a forma de pagamento.'; end if;
 insert into public.oficina_recebimentos(recebivel_id,valor,recebido_em,forma,observacao) values(r.id,p_valor,p_data,p_forma,nullif(left(trim(coalesce(p_observacao,'')),500),''));
 return public.oficina_recebivel_json(r.id);
end $$;

-- Estorna um recebimento lançado errado (fica registrado com quem, quando e por quê).
create or replace function public.oficina_receber_estornar(p_empresa uuid,p_recebimento uuid,p_motivo text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare x public.oficina_recebimentos;
begin
 if not public.oficina_acesso(p_empresa) then raise exception using errcode='42501',message='Sem acesso à Oficina.'; end if;
 select x0.* into x from public.oficina_recebimentos x0 join public.oficina_recebiveis r on r.id=x0.recebivel_id where x0.id=p_recebimento and r.empresa_id=p_empresa for update of x0;
 if x.id is null or x.estornado_em is not null then raise exception 'Recebimento não encontrado ou já estornado.'; end if;
 if length(trim(coalesce(p_motivo,'')))<3 then raise exception 'Explique por que o recebimento será estornado.'; end if;
 update public.oficina_recebimentos set estornado_em=now(),estornado_por=auth.uid(),motivo_estorno=left(trim(p_motivo),500) where id=x.id;
 return public.oficina_recebivel_json(x.recebivel_id);
end $$;

-- Cancela a conta a receber (só sem recebimentos ativos): a manutenção volta a poder ser ajustada e cobrada de novo.
create or replace function public.oficina_receber_cancelar(p_empresa uuid,p_recebivel uuid,p_motivo text)
returns void language plpgsql security definer set search_path='' as $$
declare r public.oficina_recebiveis;
begin
 if not public.oficina_acesso(p_empresa) then raise exception using errcode='42501',message='Sem acesso à Oficina.'; end if;
 select * into r from public.oficina_recebiveis where id=p_recebivel and empresa_id=p_empresa for update;
 if r.id is null or r.cancelado_em is not null then raise exception 'Conta a receber não encontrada.'; end if;
 if exists(select 1 from public.oficina_recebimentos where recebivel_id=r.id and estornado_em is null) then raise exception 'Estorne os recebimentos antes de cancelar a conta.'; end if;
 if length(trim(coalesce(p_motivo,'')))<3 then raise exception 'Explique por que a conta será cancelada.'; end if;
 update public.oficina_recebiveis set cancelado_em=now(),cancelado_por=auth.uid(),motivo_cancelamento=left(trim(p_motivo),500) where id=r.id;
 update public.oficina_manutencoes set margem_aplicada=null,cobrada_em=null where id=r.manutencao_id;
end $$;

-- Lista das contas a receber da oficina (abertas primeiro).
create or replace function public.oficina_receber_lista(p_empresa uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.oficina_acesso(p_empresa) then raise exception using errcode='42501',message='Sem acesso à Oficina.'; end if;
 return coalesce((select jsonb_agg(public.oficina_recebivel_json(r.id)||jsonb_build_object('numero',m.numero,'placa',m.placa,'veiculo',m.veiculo,'manutencao_status',m.status,'motivo',m.motivo)
   order by r.vencimento,r.criado_em)
  from public.oficina_recebiveis r join public.oficina_manutencoes m on m.id=r.manutencao_id where r.empresa_id=p_empresa and r.cancelado_em is null),'[]'::jsonb);
end $$;

revoke all on function public.oficina_receber_gerar(uuid,uuid,date,text),public.oficina_receber_registrar(uuid,uuid,numeric,date,text,text),
 public.oficina_receber_estornar(uuid,uuid,text),public.oficina_receber_cancelar(uuid,uuid,text),public.oficina_receber_lista(uuid) from public,anon;
grant execute on function public.oficina_receber_gerar(uuid,uuid,date,text),public.oficina_receber_registrar(uuid,uuid,numeric,date,text,text),
 public.oficina_receber_estornar(uuid,uuid,text),public.oficina_receber_cancelar(uuid,uuid,text),public.oficina_receber_lista(uuid) to authenticated;

commit;
select 'Cliente de fora: peça com taxa, dados do cliente no orçamento e conta a receber prontos.' as resultado;
