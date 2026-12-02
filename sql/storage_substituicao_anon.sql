-- Corrige o envio de arquivos sem login (link de cadastro): a regra da pasta da substituição valia para todos
-- e chamava substituicao_arquivo(), que quem não tem login não pode executar -> "permission denied for function".
-- Agora: logado segue a mesma regra de antes; sem login, a pasta da substituição continua fechada (sem chamar função).
-- Não muda nenhum arquivo nem dado. Pode rodar mais de uma vez.
drop policy if exists substituicao_storage_limite on storage.objects;
create policy substituicao_storage_limite on storage.objects as restrictive for all to authenticated
using(bucket_id<>'substituicoes-frota' or public.substituicao_arquivo(name,false))
with check(bucket_id<>'substituicoes-frota' or public.substituicao_arquivo(name,true));
drop policy if exists substituicao_storage_sem_login on storage.objects;
create policy substituicao_storage_sem_login on storage.objects as restrictive for all to anon
using(bucket_id<>'substituicoes-frota')
with check(bucket_id<>'substituicoes-frota');

select policyname,roles::text from pg_policies where schemaname='storage' and tablename='objects' and policyname like 'substituicao_storage_%' order by 1;
