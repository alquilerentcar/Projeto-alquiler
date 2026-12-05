-- SQL Editor, papel postgres. Rode depois de sql/app_locatario.sql.
-- Abas do app do locatário: Perfil, Financeiro, Documentos e Histórico. Tudo só de leitura e só do locatário logado.
-- Os arquivos (CNH, contratos, termos, CRLV, fotos) não ficam abertos: o servidor do app confere aqui se o arquivo é
-- deste locatário (app_arquivos_permitidos) e só então gera um link temporário. Não altera nenhum dado. Pode rodar mais de uma vez.
begin;

-- Perfil: dados do cadastro (só leitura; para corrigir, o locatário fala com a locadora).
create or replace function public.app_perfil()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare a public.locatario_app_acessos;
begin
 a:=public.app_meu_acesso();
 return (select jsonb_object_agg(k,v) from public.clientes c,jsonb_each(to_jsonb(c)) e(k,v)
  where c.id=a.cliente_id and k=any(array['nome_completo','cpf','data_nascimento','rg','cnh','cnh_validade','email','nacionalidade','profissao','estado_civil',
   'cep','endereco','numero','complemento','bairro','cidade','uf','contato_1_numero','contato_2_responsavel','contato_2_numero','contato_3_responsavel','contato_3_numero']))
  ||jsonb_build_object('empresa',(select coalesce(nullif(nome_fantasia,''),razao_social) from public.empresas where id=a.empresa_id),'tem_cnh_arquivo',
   exists(select 1 from public.clientes c where c.id=a.cliente_id and coalesce(to_jsonb(c)->>'foto_cnh_path','')<>''));
end $$;
revoke all on function public.app_perfil() from public,anon;
grant execute on function public.app_perfil() to authenticated;

-- Histórico: contratos, ocupações da frota, trocas de carro e as fotos de cada um.
create or replace function public.app_historico()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare a public.locatario_app_acessos;
begin
 a:=public.app_meu_acesso();
 return jsonb_build_object(
  'locacoes',coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'placa',c.placa,'veiculo',trim(coalesce(c.marca,'')||' '||coalesce(c.modelo,'')),
    'inicio',l.data_inicio,'fim',l.data_fim,'status',l.status,'diaria',l.valor_diaria,
    'fotos',coalesce((select jsonb_agg(jsonb_build_object('bucket','documentos-locacao','path',x.arquivo_path,'descricao',coalesce(to_jsonb(x)->>'descricao',to_jsonb(x)->>'categoria',x.tipo)) order by coalesce((to_jsonb(x)->>'ordem')::int,0),x.criado_em)
     from (select * from public.anexos_locacao y where y.locacao_id=l.id and y.tipo in ('foto_carro','vistoria') order by y.criado_em limit 40) x),'[]'::jsonb)) order by l.data_inicio desc)
   from public.locacoes l left join public.carros c on c.id=l.carro_id
   where l.empresa_id=a.empresa_id and l.cliente_id=a.cliente_id and l.status in ('Ativa','Encerrada')),'[]'::jsonb),
  'ocupacoes',coalesce((select jsonb_agg(jsonb_build_object('placa',c.placa,'veiculo',trim(coalesce(c.marca,'')||' '||coalesce(c.modelo,'')),'inicio',p.inicio,'fim',p.fim,'diaria',p.diaria) order by p.inicio desc)
   from public.frota_periodos p left join public.carros c on c.id=p.carro_id
   where p.empresa_id=a.empresa_id and p.cliente_id=a.cliente_id and p.tipo='locacao'),'[]'::jsonb)
   ||coalesce((select jsonb_agg(jsonb_build_object('placa',coalesce(c.placa,f.placa),'veiculo',trim(coalesce(c.marca,'')||' '||coalesce(c.modelo,'')),'inicio',f.inicio,'fim',null,'diaria',f.diaria))
   from public.frota_levantamento f left join public.carros c on c.id=f.carro_id
   where f.empresa_id=a.empresa_id and f.cliente_id=a.cliente_id and f.ativo),'[]'::jsonb),
  'trocas',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'data',s.data_troca,
    'de',(select jsonb_build_object('placa',c.placa,'veiculo',trim(coalesce(c.marca,'')||' '||coalesce(c.modelo,''))) from public.carros c where c.id=s.anterior_id),
    'para',(select jsonb_build_object('placa',c.placa,'veiculo',trim(coalesce(c.marca,'')||' '||coalesce(c.modelo,''))) from public.carros c where c.id=s.posterior_id),
    'tipo',s.valores->>'tipo_substituicao','motivo',s.valores->>'motivo_alteracao',
    'fotos',coalesce((select jsonb_agg(jsonb_build_object('bucket','substituicoes-frota','path',s.empresa_id::text||'/'||s.id::text||'/foto-'||n||'.jpg','descricao','Foto '||n) order by n)
     from generate_series(1,least(coalesce(s.fotos,0),60)) n),'[]'::jsonb)) order by s.data_troca desc)
   from public.frota_substituicoes s where s.empresa_id=a.empresa_id and s.cliente_id=a.cliente_id and s.confirmado_em is not null),'[]'::jsonb));
end $$;
revoke all on function public.app_historico() from public,anon;
grant execute on function public.app_historico() to authenticated;

-- Documentos: carro atual (CRLV etc.), CNH, contratos e termos.
create or replace function public.app_documentos()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare a public.locatario_app_acessos; v record; cnh text;
begin
 a:=public.app_meu_acesso();
 select * into v from public.app_veiculo_atual(a.empresa_id,a.cliente_id);
 select nullif(to_jsonb(c)->>'foto_cnh_path','') into cnh from public.clientes c where c.id=a.cliente_id;
 return jsonb_build_object(
  'veiculo',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'tipo',d.tipo,'nome',d.nome,'validade',d.validade,'bucket','documentos-veiculos','path',d.arquivo_path) order by d.criado_em desc)
   from public.carro_documentos d where d.carro_id=v.carro_id and d.arquivado_em is null),'[]'::jsonb),
  'cnh',case when cnh is null then '[]'::jsonb else jsonb_build_array(jsonb_build_object('nome','CNH','bucket','documentos-clientes','path',cnh)) end,
  'contratos',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'tipo',d.tipo,'nome',coalesce(d.nome,'Contrato'),'placa',c.placa,'data',l.data_inicio,'assinado',d.arquivo_assinado_path is not null,
    'bucket','documentos-contratuais','path',coalesce(d.arquivo_assinado_path,d.arquivo_original_path)) order by l.data_inicio desc,d.criado_em desc)
   from public.documentos_locacao d join public.locacoes l on l.id=d.locacao_id left join public.carros c on c.id=l.carro_id
   where l.empresa_id=a.empresa_id and l.cliente_id=a.cliente_id and d.tipo in ('contrato_locacao','aditivo')
    and coalesce(d.arquivo_assinado_path,d.arquivo_original_path) is not null and d.status not in ('rascunho','cancelado','recusado')),'[]'::jsonb),
  'termos',coalesce((select jsonb_agg(t order by t->>'data' desc) from (
    select jsonb_build_object('nome',coalesce(d.nome,case d.tipo when 'alteracao_veiculo' then 'Termo de alteração do veículo' when 'distrato' then 'Distrato' when 'vistoria' then 'Vistoria' else 'Documento' end),
     'placa',c.placa,'data',coalesce(d.gerado_em,d.criado_em),'bucket','documentos-contratuais','path',coalesce(d.arquivo_assinado_path,d.arquivo_original_path)) t
    from public.documentos_locacao d join public.locacoes l on l.id=d.locacao_id left join public.carros c on c.id=l.carro_id
    where l.empresa_id=a.empresa_id and l.cliente_id=a.cliente_id and d.tipo in ('alteracao_veiculo','distrato','vistoria')
     and coalesce(d.arquivo_assinado_path,d.arquivo_original_path) is not null and d.status not in ('rascunho','cancelado','recusado')
    union all
    select jsonb_build_object('nome',e.nome,'placa',c.placa,'data',e.criado_em,'bucket','documentos-modelos','path',e.arquivo_path)
    from public.documentos_modelos_emitidos e join public.locacoes l on l.id=e.locacao_id left join public.carros c on c.id=l.carro_id
    where e.empresa_id=a.empresa_id and l.cliente_id=a.cliente_id and e.arquivo_path is not null
    union all
    select jsonb_build_object('nome','Termo de troca de veículo','placa',(select placa from public.carros where id=s.posterior_id),'data',s.data_troca,
     'bucket','substituicoes-frota','path',s.empresa_id::text||'/'||s.id::text||'/termo.pdf')
    from public.frota_substituicoes s where s.empresa_id=a.empresa_id and s.cliente_id=a.cliente_id and s.confirmado_em is not null) x),'[]'::jsonb));
end $$;
revoke all on function public.app_documentos() from public,anon;
grant execute on function public.app_documentos() to authenticated;

-- Financeiro organizado para o locatário: o que está em aberto (cada diária e parcela, com data),
-- os parcelamentos que ele está pagando (quantas pagas, quanto falta, próxima) e o que já pagou.
create or replace function public.app_financeiro()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare a public.locatario_app_acessos; hoje date:=(now() at time zone 'America/Manaus')::date;
begin
 a:=public.app_meu_acesso();
 return jsonb_build_object('hoje',hoje,
  'aberto',coalesce((select jsonb_agg(to_jsonb(q) order by q.vencimento,q.tipo) from (
    select 'diaria' tipo,'Diária' titulo,b.placa detalhe,b.competencia vencimento,b.diaria+b.multa valor,b.multa,
     coalesce((select sum(x.valor) from public.frota_recebimentos x where x.empresa_id=b.empresa_id and x.grupo_id=b.grupo_id and x.competencia=b.competencia),0) recebido,
     null::uuid debito_id,null::int parcela,null::int parcelas
    from public.frota_cobrancas b where b.empresa_id=a.empresa_id and b.cliente_id=a.cliente_id
    union all
    select d.categoria,case d.categoria when 'caucao' then 'Caução' when 'manutencao' then 'Manutenção' when 'multa' then 'Multa' else 'Parcela' end,d.descricao,p.vencimento,p.valor,0,
     coalesce((select sum(x.valor) from public.cliente_debito_recebimentos x where x.parcela_id=p.id),0),d.id,p.numero,
     (select count(*)::int from public.cliente_debito_parcelas z where z.debito_id=d.id)
    from public.cliente_debito_parcelas p join public.cliente_debitos d on d.id=p.debito_id
    where p.empresa_id=a.empresa_id and d.cliente_id=a.cliente_id) q where q.valor>q.recebido),'[]'::jsonb),
  'parcelamentos',coalesce((select jsonb_agg(to_jsonb(q) order by q.proxima nulls last) from (
    select d.id,d.categoria,d.descricao,count(p.*)::int parcelas,
     count(*) filter(where p.valor<=coalesce(r.recebido,0))::int pagas,
     sum(p.valor) total,sum(least(p.valor,coalesce(r.recebido,0))) pago,
     min(p.vencimento) filter(where p.valor>coalesce(r.recebido,0)) proxima,
     (array_agg(p.valor order by p.numero) filter(where p.valor>coalesce(r.recebido,0)))[1] valor_proxima,
     count(*) filter(where p.valor>coalesce(r.recebido,0) and p.vencimento<hoje)::int atrasadas
    from public.cliente_debitos d join public.cliente_debito_parcelas p on p.debito_id=d.id
    left join lateral (select sum(x.valor) recebido from public.cliente_debito_recebimentos x where x.parcela_id=p.id) r on true
    where d.empresa_id=a.empresa_id and d.cliente_id=a.cliente_id
    group by d.id,d.categoria,d.descricao having sum(p.valor)>sum(least(p.valor,coalesce(r.recebido,0)))) q),'[]'::jsonb),
  'pagos',coalesce((select jsonb_agg(x) from (select x from jsonb_array_elements(public.locatario_extrato_dados(a.empresa_id,a.cliente_id)->'pagamentos') x limit 60) y),'[]'::jsonb));
end $$;
revoke all on function public.app_financeiro() from public,anon;
grant execute on function public.app_financeiro() to authenticated;

-- O servidor do app pergunta, com o login do locatário, quais destes arquivos são dele. Devolve true/false na mesma ordem.
create or replace function public.app_arquivos_permitidos(p_itens jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare a public.locatario_app_acessos; v record; it jsonb; b text; p text; ok boolean; out jsonb:='[]'::jsonb; sid uuid;
begin
 a:=public.app_meu_acesso();
 if jsonb_typeof(p_itens) is distinct from 'array' or jsonb_array_length(p_itens)>60 then raise exception 'Lista de arquivos inválida.'; end if;
 select * into v from public.app_veiculo_atual(a.empresa_id,a.cliente_id);
 for it in select * from jsonb_array_elements(p_itens) loop
  b:=it->>'bucket'; p:=it->>'path'; ok:=false;
  if p is not null and p not like '%..%' then
   if b='documentos-contratuais' then
    ok:=exists(select 1 from public.documentos_locacao d join public.locacoes l on l.id=d.locacao_id
     where l.empresa_id=a.empresa_id and l.cliente_id=a.cliente_id and p in (d.arquivo_original_path,d.arquivo_assinado_path) and d.status not in ('rascunho','cancelado','recusado'));
   elsif b='documentos-veiculos' then
    ok:=exists(select 1 from public.carro_documentos d where d.carro_id=v.carro_id and d.arquivado_em is null and d.arquivo_path=p);
   elsif b='documentos-clientes' then
    ok:=exists(select 1 from public.clientes c where c.id=a.cliente_id and to_jsonb(c)->>'foto_cnh_path'=p);
   elsif b='documentos-locacao' then
    ok:=exists(select 1 from public.anexos_locacao x join public.locacoes l on l.id=x.locacao_id
     where l.empresa_id=a.empresa_id and l.cliente_id=a.cliente_id and x.arquivo_path=p and x.tipo in ('foto_carro','vistoria'));
   elsif b='documentos-modelos' then
    ok:=exists(select 1 from public.documentos_modelos_emitidos e join public.locacoes l on l.id=e.locacao_id
     where e.empresa_id=a.empresa_id and l.cliente_id=a.cliente_id and e.arquivo_path=p);
   elsif b='substituicoes-frota' and p ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/(termo\.pdf|foto-[0-9]{1,2}\.jpg)$' then
    begin sid:=split_part(p,'/',2)::uuid; exception when others then sid:=null; end;
    ok:=exists(select 1 from public.frota_substituicoes s where s.id=sid and s.empresa_id=a.empresa_id and split_part(p,'/',1)=s.empresa_id::text
     and s.cliente_id=a.cliente_id and s.confirmado_em is not null
     and (split_part(p,'/',3)='termo.pdf' or substring(split_part(p,'/',3) from 'foto-([0-9]+)')::int between 1 and coalesce(s.fotos,0)));
   end if;
  end if;
  out:=out||to_jsonb(ok);
 end loop;
 return out;
end $$;
revoke all on function public.app_arquivos_permitidos(jsonb) from public,anon;
grant execute on function public.app_arquivos_permitidos(jsonb) to authenticated;

create or replace function public.app_documento_permitido(p_bucket text,p_path text)
returns boolean language sql stable security definer set search_path='' as $$
 select (public.app_arquivos_permitidos(jsonb_build_array(jsonb_build_object('bucket',p_bucket,'path',p_path)))->>0)::boolean
$$;
revoke all on function public.app_documento_permitido(text,text) from public,anon;
grant execute on function public.app_documento_permitido(text,text) to authenticated;
notify pgrst,'reload schema';
commit;
select 'Abas do app do locatário prontas.' as resultado;
