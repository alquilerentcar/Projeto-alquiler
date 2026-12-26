-- SQL Editor, papel postgres. Rode depois de oficina_fotos_aprovacao.sql e oficina_orcamento_ajustes.sql.
-- Oficina: orçamento no modelo "Ordem de orçamento" (com sinistro e fotos).
-- 1. Fotos da peça deixam de ser obrigatórias (para concluir e para enviar o orçamento).
-- 2. Só conclui a manutenção cujo orçamento foi aprovado.
-- 3. Cancelar a manutenção devolve as peças ao estoque e apaga as fotos delas; tirar uma peça do orçamento apaga as fotos dela.
-- 4. Peça avulsa (sem estoque) e remoção (guincho) como itens com valor livre.
-- 5. Ocorrência, ressalvas e fotos do sinistro na manutenção.
-- Não altera dados existentes.
begin;

alter table public.oficina_manutencao_servicos add column if not exists item_tipo text not null default 'servico';
do $$ begin
 if not exists(select 1 from pg_constraint where conname='oficina_manutencao_servicos_item_tipo_check') then
  alter table public.oficina_manutencao_servicos add constraint oficina_manutencao_servicos_item_tipo_check check(item_tipo in ('servico','peca','remocao'));
 end if;
end $$;
alter table public.oficina_manutencoes add column if not exists ocorrencia text, add column if not exists ressalvas text;

create table if not exists public.oficina_manutencao_fotos(
 id uuid primary key default gen_random_uuid(), empresa_id uuid not null references public.empresas(id),
 manutencao_id uuid not null references public.oficina_manutencoes(id) on delete cascade,
 legenda text, arquivo_path text not null, ordem integer not null default 0, criado_por uuid, criado_em timestamptz not null default now());
create unique index if not exists oficina_manutencao_fotos_arquivo on public.oficina_manutencao_fotos(arquivo_path);
create index if not exists oficina_manutencao_fotos_manutencao on public.oficina_manutencao_fotos(manutencao_id);
alter table public.oficina_manutencao_fotos enable row level security;
revoke all on public.oficina_manutencao_fotos from public,anon,authenticated;
grant select on public.oficina_manutencao_fotos to authenticated;
drop policy if exists oficina_manutencao_fotos_leitura on public.oficina_manutencao_fotos;
create policy oficina_manutencao_fotos_leitura on public.oficina_manutencao_fotos for select to authenticated using(public.oficina_acesso(empresa_id));

create or replace function public.oficina_sinistro_salvar(p_empresa uuid,p_manutencao uuid,p_ocorrencia text,p_ressalvas text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare m public.oficina_manutencoes;
begin
 if not public.oficina_acesso(p_empresa) then raise exception using errcode='42501',message='Sem acesso à Oficina.'; end if;
 m:=public.oficina_manutencao_editavel(p_empresa,p_manutencao);
 if length(coalesce(p_ocorrencia,''))>4000 or length(coalesce(p_ressalvas,''))>8000 then raise exception 'Texto muito longo.'; end if;
 update public.oficina_manutencoes set ocorrencia=nullif(trim(coalesce(p_ocorrencia,'')),''),ressalvas=nullif(trim(coalesce(p_ressalvas,'')),'') where id=m.id returning * into m;
 return jsonb_build_object('ocorrencia',m.ocorrencia,'ressalvas',m.ressalvas);
end $$;
revoke all on function public.oficina_sinistro_salvar(uuid,uuid,text,text) from public,anon;
grant execute on function public.oficina_sinistro_salvar(uuid,uuid,text,text) to authenticated;

create or replace function public.oficina_manut_foto_registrar(p_empresa uuid,p_manutencao uuid,p_path text,p_legenda text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare m public.oficina_manutencoes; f public.oficina_manutencao_fotos;
begin
 if not public.oficina_acesso(p_empresa) then raise exception using errcode='42501',message='Sem acesso à Oficina.'; end if;
 m:=public.oficina_manutencao_editavel(p_empresa,p_manutencao);
 if p_path is null or p_path not like p_empresa::text||'/sinistro/'||m.id::text||'/%' or p_path like '%..%' then raise exception 'Arquivo de foto inválido.'; end if;
 insert into public.oficina_manutencao_fotos(empresa_id,manutencao_id,legenda,arquivo_path,ordem,criado_por)
 values(p_empresa,m.id,nullif(trim(coalesce(p_legenda,'')),''),p_path,(select coalesce(max(ordem),0)+1 from public.oficina_manutencao_fotos where manutencao_id=m.id),auth.uid()) returning * into f;
 return to_jsonb(f);
end $$;
revoke all on function public.oficina_manut_foto_registrar(uuid,uuid,text,text) from public,anon;
grant execute on function public.oficina_manut_foto_registrar(uuid,uuid,text,text) to authenticated;

create or replace function public.oficina_manut_foto_remover(p_empresa uuid,p_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare f public.oficina_manutencao_fotos;
begin
 if not public.oficina_acesso(p_empresa) then raise exception using errcode='42501',message='Sem acesso à Oficina.'; end if;
 select * into f from public.oficina_manutencao_fotos where id=p_id and empresa_id=p_empresa;
 if f.id is null then raise exception 'Foto não encontrada.'; end if;
 perform public.oficina_manutencao_editavel(p_empresa,f.manutencao_id);
 delete from public.oficina_manutencao_fotos where id=f.id;
 return jsonb_build_object('arquivo_path',f.arquivo_path);
end $$;
revoke all on function public.oficina_manut_foto_remover(uuid,uuid) from public,anon;
grant execute on function public.oficina_manut_foto_remover(uuid,uuid) to authenticated;

create or replace function public.oficina_manutencao_status(p_empresa uuid,p_id uuid,p_status text,p_observacao text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.oficina_manutencoes; mv public.oficina_movimentos; p public.oficina_produtos; dev uuid; fotos text[]:='{}'; devolvidas int:=0;
begin
 if not public.oficina_acesso(p_empresa) then raise exception using errcode='42501',message='Sem acesso à Oficina.'; end if;
 if p_status not in ('aberta','aguardando_pecas','concluida','cancelada') then raise exception 'Situação inválida.'; end if;
 select * into r from public.oficina_manutencoes where id=p_id and empresa_id=p_empresa for update;
 if r.id is null then raise exception 'Manutenção não encontrada.'; end if;
 if r.status in ('concluida','cancelada') then raise exception 'A manutenção % já foi encerrada.',r.numero; end if;
 if p_status='cancelada' then
  if r.cobranca_debito_id is not null then raise exception 'A manutenção #% já foi cobrada do locatário. Não dá para cancelar.',r.numero; end if;
  -- Cancelar devolve ao estoque as peças retiradas e apaga as fotos delas.
  for mv in select * from public.oficina_movimentos m where m.manutencao_id=p_id and m.tipo='saida'
   and not exists(select 1 from public.oficina_movimento_estorno e where e.movimento_id=m.id) order by m.criado_em loop
   select * into p from public.oficina_produtos where id=mv.produto_id for update;
   update public.oficina_produtos set saldo=saldo-mv.quantidade where id=p.id returning * into p;
   dev:=gen_random_uuid();
   insert into public.oficina_movimentos(id,empresa_id,produto_id,tipo,quantidade,saldo_depois,custo_unitario,manutencao_id,carro_id,placa,lote,observacao,operacao_id,criado_por)
   values(dev,p_empresa,p.id,'ajuste',-mv.quantidade,p.saldo,mv.custo_unitario,mv.manutencao_id,mv.carro_id,mv.placa,mv.lote,
    'Devolvida ao estoque: manutenção #'||r.numero||' cancelada.',gen_random_uuid(),auth.uid());
   insert into public.oficina_movimento_estorno(movimento_id,devolucao_id,motivo,alterado_por) values(mv.id,dev,'Manutenção cancelada',auth.uid());
   devolvidas:=devolvidas+1;
  end loop;
  select coalesce(array_agg(f.arquivo_path) filter(where f.arquivo_path is not null),'{}') into fotos from public.oficina_fotos f join public.oficina_movimentos m on m.id=f.movimento_id where m.manutencao_id=p_id;
  delete from public.oficina_fotos f using public.oficina_movimentos m where m.id=f.movimento_id and m.manutencao_id=p_id;
 end if;
 if p_status='concluida' then
  -- Só conclui depois que o analista aprovou o orçamento.
  if r.orcamento_status is distinct from 'aprovado' then raise exception 'A manutenção #% só pode ser concluída depois que o orçamento for aprovado.',r.numero; end if;
  if not exists(select 1 from public.oficina_movimentos x where x.manutencao_id=p_id and x.tipo='saida')
   and not exists(select 1 from public.oficina_manutencao_servicos s where s.manutencao_id=p_id and s.removido_em is null) then
   raise exception 'Lance pelo menos uma peça ou serviço antes de concluir a manutenção #%.',r.numero;
  end if;
 end if;
 update public.oficina_manutencoes set status=p_status,concluida_em=case when p_status in ('concluida','cancelada') then now() end,
  observacoes=coalesce(nullif(trim(coalesce(p_observacao,'')),''),observacoes) where id=p_id returning * into r;
 return to_jsonb(r)||jsonb_build_object('fotos_removidas',to_jsonb(fotos),'pecas_devolvidas',devolvidas);
end $$;

create or replace function public.oficina_peca_remover(p_empresa uuid, p_movimento uuid, p_motivo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
as $$
declare fotos text[]:='{}'; x public.oficina_movimentos; m public.oficina_manutencoes; p public.oficina_produtos; dev uuid:=gen_random_uuid();
begin
 if not public.oficina_acesso(p_empresa) then raise exception using errcode='42501',message='Sem acesso à Oficina.'; end if;
 if length(trim(coalesce(p_motivo,''))) not between 3 and 300 then raise exception 'Explique por que a peça saiu do orçamento.'; end if;
 select * into x from public.oficina_movimentos where id=p_movimento and empresa_id=p_empresa and tipo='saida' and manutencao_id is not null;
 if x.id is null then raise exception 'Peça do orçamento não encontrada.'; end if;
 m:=public.oficina_manutencao_editavel(p_empresa,x.manutencao_id);
 perform 1 from public.oficina_movimentos where id=x.id for share;
 if exists(select 1 from public.oficina_movimento_estorno where movimento_id=x.id) then raise exception 'Esta peça já foi tirada do orçamento.'; end if;
 select * into p from public.oficina_produtos where id=x.produto_id for update;
 update public.oficina_produtos set saldo=saldo-x.quantidade where id=p.id returning * into p;
 insert into public.oficina_movimentos(id,empresa_id,produto_id,tipo,quantidade,saldo_depois,custo_unitario,manutencao_id,carro_id,placa,lote,observacao,operacao_id,criado_por)
 values(dev,p_empresa,p.id,'ajuste',-x.quantidade,p.saldo,x.custo_unitario,x.manutencao_id,x.carro_id,x.placa,x.lote,
  'Devolvida ao estoque: tirada do orçamento da manutenção #'||m.numero||'. '||trim(p_motivo),gen_random_uuid(),auth.uid());
 insert into public.oficina_movimento_estorno(movimento_id,devolucao_id,motivo,alterado_por) values(x.id,dev,trim(p_motivo),auth.uid());
 select coalesce(array_agg(arquivo_path) filter(where arquivo_path is not null),'{}') into fotos from public.oficina_fotos where movimento_id=x.id;
 delete from public.oficina_fotos where movimento_id=x.id;
 return jsonb_build_object('produto',p.descricao,'quantidade',-x.quantidade,'saldo',p.saldo,'fotos_removidas',to_jsonb(fotos));
end $$;

create or replace function public.oficina_orcamento_enviar(p_empresa uuid, p_manutencao uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare m public.oficina_manutencoes; pend int;
begin
 if not public.oficina_acesso(p_empresa) then raise exception using errcode='42501',message='Sem acesso à Oficina.'; end if;
 m:=public.oficina_manutencao_editavel(p_empresa,p_manutencao);
 if not exists(select 1 from public.oficina_movimentos where manutencao_id=m.id) and not exists(select 1 from public.oficina_manutencao_servicos where manutencao_id=m.id and removido_em is null) then
  raise exception 'Lance as peças e os serviços antes de enviar o orçamento.';
 end if;
 update public.oficina_manutencoes set orcamento_status='aguardando_aprovacao',orcamento_enviado_em=now(),orcamento_observacao=null where id=m.id returning * into m;
 return to_jsonb(m);
end $$;

create or replace function public.oficina_servico_lancar(p_empresa uuid, p_operacao uuid, p_manutencao uuid, p_dados jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare r public.oficina_manutencao_servicos; m public.oficina_manutencoes; s public.oficina_servicos; qtd numeric:=coalesce(nullif(p_dados->>'quantidade','')::numeric,1); valor numeric:=nullif(p_dados->>'valor_unitario','')::numeric; nat text;
begin
 if not public.oficina_acesso(p_empresa) then raise exception using errcode='42501',message='Sem acesso à Oficina.'; end if;
 if p_operacao is null then raise exception 'Operação inválida.'; end if;
 select * into r from public.oficina_manutencao_servicos where operacao_id=p_operacao;
 if r.id is not null then return to_jsonb(r); end if;
 m:=public.oficina_manutencao_editavel(p_empresa,p_manutencao);
 if nullif(p_dados->>'servico_id','') is not null then
  select * into s from public.oficina_servicos where id=(p_dados->>'servico_id')::uuid and empresa_id=p_empresa and ativo;
  if s.id is null then raise exception 'Serviço não encontrado no catálogo.'; end if;
 end if;
 if coalesce(nullif(p_dados->>'item_tipo',''),'servico') not in ('servico','peca','remocao') then raise exception 'Tipo de item inválido.'; end if;
 nat:=coalesce(nullif(p_dados->>'natureza',''),m.tipo);
 if nat not in ('corretiva','preventiva','avaria','uso_consumo') then raise exception 'Informe se o serviço é corretivo, preventivo ou de avaria.'; end if;
 valor:=coalesce(valor,s.valor_padrao);
 if valor is null or valor<0 or valor<>round(valor,2) or not public.oficina_numero(qtd,0.001) then raise exception 'Confira quantidade e valor do serviço.'; end if;
 if length(trim(coalesce(p_dados->>'descricao',s.descricao,''))) <2 then raise exception 'Informe a descrição do serviço.'; end if;
 if coalesce((p_dados->>'externo')::boolean,false) and length(trim(coalesce(p_dados->>'fornecedor','')))<2 then raise exception 'Informe quem fez o serviço de fora.'; end if;
 insert into public.oficina_manutencao_servicos(empresa_id,manutencao_id,servico_id,descricao,categoria,natureza,quantidade,valor_unitario,externo,fornecedor,documento,observacao,operacao_id,criado_por,item_tipo)
 values(p_empresa,m.id,s.id,trim(coalesce(nullif(p_dados->>'descricao',''),s.descricao)),coalesce(nullif(p_dados->>'categoria',''),s.categoria,'mecanica'),nat,qtd,valor,
  coalesce((p_dados->>'externo')::boolean,false),nullif(trim(coalesce(p_dados->>'fornecedor','')),''),nullif(trim(coalesce(p_dados->>'documento','')),''),nullif(trim(coalesce(p_dados->>'observacao','')),''),p_operacao,auth.uid(),coalesce(nullif(p_dados->>'item_tipo',''),'servico'))
 returning * into r;
 return to_jsonb(r);
exception when check_violation then raise exception 'Escolha uma das categorias de serviço.';
end $$;

create or replace function public.oficina_orcamento(p_empresa uuid, p_manutencao uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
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
  select z.*,case when tem then (case z.natureza when 'preventiva' then (r->>'preventiva')::numeric when 'avaria' then 100 when 'uso_consumo' then 0 else (r->>'corretiva')::numeric end) else 0 end pct_locatario from (
   select 'peca' tipo,x.id,p.descricao,coalesce(p.codigo_barras,p.codigo_interno) codigo,pr.origem preco_origem,x.custo_unitario custo_saida,p.unidade,-x.quantidade quantidade,v.unit valor_unitario,
    round(-x.quantidade*v.unit,2) total,coalesce(t.natureza,x.natureza) natureza,x.observacao motivo,false externo,null::text fornecedor,null::text categoria,x.criado_em data,
    coalesce(pr.custo_unitario,x.custo_unitario,0) custo_unitario,g.mg margem,'peca' grupo
   from public.oficina_movimentos x join public.oficina_produtos p on p.id=x.produto_id
   left join public.oficina_movimento_natureza t on t.movimento_id=x.id
   left join public.oficina_movimento_preco pr on pr.movimento_id=x.id
   cross join lateral (select case when fora then margem when coalesce(t.natureza,x.natureza,m.tipo) in ('corretiva','avaria') then margem else 0 end mg) g
   cross join lateral (select case when g.mg=0 then coalesce(pr.custo_unitario,x.custo_unitario,0) else round(coalesce(pr.custo_unitario,x.custo_unitario,0)*(1+g.mg/100),2) end unit) v
   where x.manutencao_id=m.id and x.tipo='saida' and not exists(select 1 from public.oficina_movimento_estorno e where e.movimento_id=x.id)
   union all
   select 'servico',s.id,s.descricao,null,null,null,'SV',s.quantidade,s.valor_unitario,round(s.quantidade*s.valor_unitario,2),s.natureza,s.observacao,s.externo,s.fornecedor,s.categoria,s.criado_em,
    s.valor_unitario,0,s.item_tipo
   from public.oficina_manutencao_servicos s where s.manutencao_id=m.id and s.removido_em is null
  ) z
 ) q;
 select coalesce(jsonb_agg(l||jsonb_build_object('valor_locatario',round((l->>'total')::numeric*(l->>'pct_locatario')::numeric/100,2),
   'valor_empresa',(l->>'total')::numeric-round((l->>'total')::numeric*(l->>'pct_locatario')::numeric/100,2))),'[]'::jsonb) into linhas from jsonb_array_elements(linhas) l;
 return jsonb_build_object(
  'empresa',(select jsonb_build_object('razao_social',e.razao_social,'nome_fantasia',e.nome_fantasia,'cnpj',e.cnpj) from public.empresas e where e.id=p_empresa),
  'manutencao',to_jsonb(m),'rateio',r,
  'veiculo',(select jsonb_build_object('placa',c.placa,'marca',c.marca,'modelo',c.modelo,'ano',c.ano,'cor',c.cor,'renavam',c.renavam,'chassi',c.chassi) from public.carros c where c.id=m.carro_id),
  'locadora',(select (select jsonb_object_agg(j.key,j.value) from jsonb_each(to_jsonb(e)) j where j.key in ('razao_social','nome_fantasia','cnpj','endereco','numero','complemento','bairro','cidade','uf','cep','telefone','email')) from public.carros c join public.empresas e on e.id=c.empresa_id where c.id=m.carro_id and c.empresa_id<>p_empresa),
  'responsavel',case when tem then (select jsonb_build_object('nome',c.nome_completo,'cpf',c.cpf,'telefone',coalesce(c.contato_1_numero,c.contato_2_numero),'rg',c.rg,'cnh',c.cnh,'cnh_validade',c.cnh_validade,'email',c.email,'endereco',c.endereco,'numero',c.numero,'bairro',c.bairro,'cidade',c.cidade,'uf',c.uf,'cep',c.cep) from public.clientes c where c.id=m.responsavel_cliente_id) end,
  'cliente',case when fora then coalesce((select jsonb_build_object('id',v.id,'nome',v.proprietario_nome,'documento',v.proprietario_documento,'telefone',v.telefone,'email',v.email,
     'marca',v.marca,'modelo',v.modelo,'ano',v.ano,'cor',v.cor,'cadastrado',true)
    from public.oficina_veiculos_clientes v where v.empresa_id=p_empresa and v.placa=upper(regexp_replace(m.placa,'[^A-Za-z0-9]','','g')) and v.arquivado_em is null limit 1),
    jsonb_build_object('nome',m.cliente_externo,'cadastrado',false)) end,
  'fora',fora,'margem_fora',case when fora then margem end,
  'recebivel',case when rec is not null then public.oficina_recebivel_json(rec) end,
  'linhas',linhas,
  'sinistro',jsonb_build_object('ocorrencia',m.ocorrencia,'ressalvas',m.ressalvas,'contrato',(select to_jsonb(l2) from (select lo.data_inicio,lo.data_assinatura from public.locacoes lo where lo.id=m.responsavel_locacao_id) l2)),
  'fotos',coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'legenda',f.legenda,'arquivo_path',f.arquivo_path) order by f.ordem,f.criado_em) from public.oficina_manutencao_fotos f where f.manutencao_id=m.id),'[]'::jsonb),
  'totais',jsonb_build_object(
   'pecas',coalesce((select sum((l->>'total')::numeric) from jsonb_array_elements(linhas) l where l->>'grupo'='peca'),0),
   'custo_pecas',coalesce((select sum(round((l->>'quantidade')::numeric*(l->>'custo_unitario')::numeric,2)) from jsonb_array_elements(linhas) l where l->>'tipo'='peca'),0),
   'servicos',coalesce((select sum((l->>'total')::numeric) from jsonb_array_elements(linhas) l where l->>'grupo'='servico'),0),
   'remocao',coalesce((select sum((l->>'total')::numeric) from jsonb_array_elements(linhas) l where l->>'grupo'='remocao'),0),
   'bruto',coalesce((select sum((l->>'total')::numeric) from jsonb_array_elements(linhas) l),0),'desconto',case when fora then least(coalesce(m.desconto,0),coalesce((select sum((l->>'total')::numeric) from jsonb_array_elements(linhas) l),0)) else 0 end,'geral',coalesce((select sum((l->>'total')::numeric) from jsonb_array_elements(linhas) l),0)-case when fora then least(coalesce(m.desconto,0),coalesce((select sum((l->>'total')::numeric) from jsonb_array_elements(linhas) l),0)) else 0 end,
   'locatario',coalesce((select sum((l->>'valor_locatario')::numeric) from jsonb_array_elements(linhas) l),0),
   'empresa',coalesce((select sum((l->>'valor_empresa')::numeric) from jsonb_array_elements(linhas) l),0)));
end $$;

commit;
