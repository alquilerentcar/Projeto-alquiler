// Envio sem login (link de cadastro) não pode quebrar por causa de regras de outras pastas (substituição).
const {PGlite}=require('@electric-sql/pglite'),fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'..');
(async()=>{const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create schema storage;
 create table storage.objects(id serial primary key,bucket_id text,name text);alter table storage.objects enable row level security;
 grant select,insert on storage.objects to anon,authenticated;grant usage on schema storage to anon,authenticated;grant usage,select on sequence storage.objects_id_seq to anon,authenticated;
 create function public.substituicao_arquivo(p_nome text,p_escrita boolean) returns boolean language sql security definer as $$select false$$;
 revoke all on function public.substituicao_arquivo(text,boolean) from public,anon;grant execute on function public.substituicao_arquivo(text,boolean) to authenticated;
 create policy cadastro_convites_enviar on storage.objects for insert to anon,authenticated with check(bucket_id='cadastro-convites');
 create policy substituicao_storage_limite on storage.objects as restrictive for all to public
  using(bucket_id<>'substituicoes-frota' or public.substituicao_arquivo(name,false)) with check(bucket_id<>'substituicoes-frota' or public.substituicao_arquivo(name,true));`);
 const enviar=async(role,bucket)=>{await db.exec(`set role ${role}`);try{await db.query('insert into storage.objects(bucket_id,name) values($1,$2)',[bucket,'x/cnh/a.jpg']);return 'ok';}catch(e){return e.message;}finally{await db.exec('reset role');}};
 assert.match(await enviar('anon','cadastro-convites'),/permission denied for function substituicao_arquivo/,'reproduz o erro do celular');
 for(let i=0;i<2;i++)await db.exec(fs.readFileSync(root+'/sql/storage_substituicao_anon.sql','utf8'));
 assert.equal(await enviar('anon','cadastro-convites'),'ok','CNH pelo link entra');
 assert.notEqual(await enviar('anon','substituicoes-frota'),'ok','sem login continua sem acesso à pasta da substituição');
 assert.notEqual(await enviar('authenticated','substituicoes-frota'),'ok','logado segue a regra da substituição');
 assert.equal(await enviar('authenticated','cadastro-convites'),'ok');
 console.log('PASS sql: envio sem login não quebra pela regra da substituição, e a pasta da substituição continua fechada.');
})().catch(e=>{console.error(e);process.exit(1);});
