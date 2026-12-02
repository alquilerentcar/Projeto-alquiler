// Link fixo de cadastro: um link para todos, cada pessoa ganha um cadastro próprio (1 dia, uso único),
// limite por hora (por link e por IP), trocar desativa o antigo, a lista esconde visitas sem preenchimento.
const {PGlite}=require('@electric-sql/pglite'),fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'..');
(async()=>{
 const db=new PGlite();const E='00000000-0000-0000-0000-0000000000e1',O='00000000-0000-0000-0000-0000000000e2',U='00000000-0000-0000-0000-00000000000a';
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema storage;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);alter table storage.objects enable row level security;
 create table public.empresas(id uuid primary key,nome_fantasia text,razao_social text);insert into public.empresas values('${E}','ALQUILER RENT A CAR','ALQUILER LTDA'),('${O}','OUTRA',null);
 create table public.clientes(id uuid primary key default gen_random_uuid(),empresa_id uuid,nome_completo text);
 create function public.acesso_modulo(p uuid,m text) returns boolean language sql stable as $$select auth.uid()='${U}'::uuid and p='${E}'::uuid and m='locacao'$$;`);
 await db.exec(fs.readFileSync(root+'/sql/cadastro_convites.sql','utf8'));
 for(let i=0;i<2;i++)await db.exec(fs.readFileSync(root+'/sql/cadastro_link_fixo.sql','utf8')); // roda duas vezes
 const q=async(s,p)=>(await db.query(s,p)).rows[0];
 const ip=v=>db.exec(`set request.headers='{"x-forwarded-for":"${v}, 10.0.0.1"}'`);
 // Sem login não vê nem troca o link.
 await assert.rejects(()=>db.query('select cadastro_link_fixo($1)',[E]),/Sem permissão/);
 await db.exec(`set test.uid='${U}'`);
 await assert.rejects(()=>db.query('select cadastro_link_fixo($1)',[O]),/Sem permissão/,'outra empresa');
 const l1=(await q('select cadastro_link_fixo($1) r',[E])).r;assert.match(l1.codigo,/^[0-9a-f]{20}$/);
 assert.equal((await q('select cadastro_link_fixo($1) r',[E])).r.codigo,l1.codigo,'é sempre o mesmo link');
 // Página pública: cada abertura cria um cadastro próprio, de 1 dia.
 await db.exec("set test.uid=''");await ip('200.1.1.1');
 const a=(await q('select cadastro_link_abrir($1) r',[l1.codigo])).r;assert.equal(a.situacao,'aberto');assert.equal(a.token.length,64);assert.equal(a.empresa,'ALQUILER RENT A CAR');
 const b=(await q('select cadastro_link_abrir($1) r',[l1.codigo])).r;assert.notEqual(a.token,b.token,'cada pessoa um cadastro');
 const c=await q('select link_id,origem_ip,expira_em<now()+interval \'25 hours\' curto,empresa_id from cadastro_convites where id=$1',[a.id]);
 assert.equal(c.link_id,l1.id);assert.equal(c.origem_ip,'200.1.1.1');assert.equal(c.curto,true);assert.equal(c.empresa_id,E);
 assert.equal((await q('select cadastro_publico_abrir($1) r',[a.token])).r.situacao,'aberto','o resto do fluxo segue igual');
 assert.deepEqual((await q('select cadastro_link_abrir($1) r',['f'.repeat(20)])).r,{situacao:'invalido'});
 assert.deepEqual((await q('select cadastro_link_abrir($1) r',["x' or 1=1"])).r,{situacao:'invalido'});
 // Limite: 5 por hora do mesmo IP; outro IP continua.
 for(let i=0;i<3;i++)assert.equal((await q('select cadastro_link_abrir($1) r',[l1.codigo])).r.situacao,'aberto');
 assert.equal((await q('select cadastro_link_abrir($1) r',[l1.codigo])).r.situacao,'limite','6º do mesmo IP');
 await ip('200.2.2.2');assert.equal((await q('select cadastro_link_abrir($1) r',[l1.codigo])).r.situacao,'aberto','outro aparelho');
 // Preencher pelo link fixo.
 await db.exec(`insert into storage.objects(bucket_id,name) values('cadastro-convites','${a.id}/cnh/a.jpg')`);
 await q('select cadastro_publico_enviar($1,$2,$3)',[a.token,{nome_completo:'MARIA DE SOUZA',cpf:'52998224725',contato_1_numero:'92991234567'},{cnh:a.id+'/cnh/a.jpg'}]);
 // Lista da empresa: só o preenchido aparece (visitas sem preenchimento ficam escondidas).
 await db.exec(`set test.uid='${U}'`);
 const lista=(await q('select cadastro_convites_listar($1) r',[E])).r;assert.equal(lista.length,1);assert.equal(lista[0].status,'preenchido');assert.equal(lista[0].pelo_link_fixo,true);
 assert.equal((await q('select cadastro_link_fixo($1) r',[E])).r.cadastros,1);
 // Trocar: o antigo para de funcionar, o novo funciona.
 const l2=(await q('select cadastro_link_trocar($1) r',[E])).r;assert.notEqual(l2.codigo,l1.codigo);assert.equal(l2.cadastros,0);
 await db.exec("set test.uid=''");await ip('200.3.3.3');
 assert.deepEqual((await q('select cadastro_link_abrir($1) r',[l1.codigo])).r,{situacao:'invalido'},'link antigo morto');
 assert.equal((await q('select cadastro_link_abrir($1) r',[l2.codigo])).r.situacao,'aberto');
 // Sem cabeçalho de IP também funciona (só o limite por link vale).
 await db.exec("reset request.headers");assert.equal((await q('select cadastro_link_abrir($1) r',[l2.codigo])).r.situacao,'aberto');
 // Permissões: anon abre; anon não vê nem troca o link da empresa.
 const perm=await q(`select has_function_privilege('anon','public.cadastro_link_abrir(text)','execute') abre,has_function_privilege('anon','public.cadastro_link_fixo(uuid)','execute') ve,has_function_privilege('anon','public.cadastro_link_trocar(uuid)','execute') troca`);
 assert.deepEqual(perm,{abre:true,ve:false,troca:false});
 console.log('PASS sql: link fixo (mesmo link, cadastro próprio por pessoa, 1 dia, limite por hora e IP, trocar desativa, lista sem visitas).');
})().catch(e=>{console.error(e);process.exit(1);});
