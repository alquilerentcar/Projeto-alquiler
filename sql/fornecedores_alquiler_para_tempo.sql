-- 05/12/2026: a Alquiler não tem fornecedores. Os cadastrados nela (lojas de peças/material e oficinas de ar)
-- são da Tempo da Mecânica. O banco não deixa trocar a empresa de um registro, e CNPJ e id_origem não podem repetir. Então:
-- copia cada fornecedor ativo para a Tempo levando CNPJ e id_origem; o original fica inativo na Alquiler (sem CNPJ/id_origem).
-- Não apaga nada. Pode rodar mais de uma vez (na segunda não há mais ativos na Alquiler).
begin;
create temp table _forn_mover on commit drop as
 select * from public.fornecedores where empresa_id='71236d9a-d7aa-420b-a3a0-bdba2e9d8359' and situacao='Ativo';
update public.fornecedores set cnpj=null,id_origem=null,situacao='Inativo' where id in (select id from _forn_mover);
do $$
declare cols text;
begin
 select string_agg(quote_ident(column_name),',' order by ordinal_position) into cols
 from information_schema.columns where table_schema='public' and table_name='fornecedores'
 and column_name not in ('id','empresa_id','criado_em','atualizado_em','created_at','updated_at')
 and is_generated='NEVER' and is_identity='NO';
 execute format('insert into public.fornecedores(empresa_id,%1$s) select %2$L::uuid,%1$s from _forn_mover',cols,'dfb5bb82-9eba-4984-bd77-526423c81b82');
end $$;
commit;
select coalesce(to_jsonb(e)->>'nome_fantasia',to_jsonb(e)->>'nome',to_jsonb(e)->>'razao_social') empresa,
 count(f.id) filter(where f.situacao='Ativo') ativos,count(f.id) filter(where f.situacao<>'Ativo') inativos
from public.empresas e left join public.fornecedores f on f.empresa_id=e.id
where e.id in ('71236d9a-d7aa-420b-a3a0-bdba2e9d8359','dfb5bb82-9eba-4984-bd77-526423c81b82') group by 1 order by 1;
