// Conferência do KM da frota: grava vários carros de uma vez, marca como "conferencia", um erro não derruba os outros.
const {PGlite}=require('@electric-sql/pglite'),fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'..');
(async()=>{
 const db=new PGlite();const E='00000000-0000-0000-0000-0000000000e1',O='00000000-0000-0000-0000-0000000000e2',U='00000000-0000-0000-0000-00000000000a';
 const A='00000000-0000-0000-0000-0000000000c1',B='00000000-0000-0000-0000-0000000000c2',C='00000000-0000-0000-0000-0000000000c3',X='00000000-0000-0000-0000-0000000000c9';
 await db.exec(`create role anon;create role authenticated;create schema auth;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create table public.empresas(id uuid primary key);insert into public.empresas values('${E}'),('${O}');
 create function public.acesso_modulo(p uuid,m text) returns boolean language sql stable as $$select auth.uid()='${U}'::uuid and p='${E}'::uuid and m='locacao'$$;
 create table public.clientes(id uuid primary key,empresa_id uuid,nome_completo text);
 create table public.carros(id uuid primary key,empresa_id uuid,placa text);
 insert into public.carros values('${A}','${E}','AAA1A11'),('${B}','${E}','BBB2B22'),('${C}','${E}','CCC3C33'),('${X}','${O}','XXX9X99');
 create table public.frota_periodos(id uuid primary key default gen_random_uuid(),empresa_id uuid,carro_id uuid,cliente_id uuid,inicio timestamptz,fim timestamptz,tipo text,observacoes text);
 create table public.locacoes(id uuid primary key default gen_random_uuid(),empresa_id uuid,carro_id uuid,cliente_id uuid,status text,data_inicio timestamptz,data_fim timestamptz);
 create table public.frota_levantamento(id uuid primary key default gen_random_uuid(),empresa_id uuid,carro_id uuid,cliente_id uuid,responsavel text,ativo boolean,inicio timestamptz,registrado_em timestamptz default now());`);
 await db.exec(fs.readFileSync(root+'/sql/frota_km.sql','utf8'));
 for(let i=0;i<2;i++)await db.exec(fs.readFileSync(root+'/sql/frota_km_conferencia.sql','utf8'));
 const como=async(uid,sql,args=[])=>{await db.exec(`set test.uid='${uid}';set role authenticated`);try{return (await db.query(sql,args)).rows[0];}catch(e){return {erro:e.message};}finally{await db.exec('reset role')}};
 // Leitura antiga do carro B: 50.000 km. Conferir com menos que isso tem que dar erro só nele.
 await db.query(`insert into public.frota_km(empresa_id,carro_id,leitura_em,km) values($1,$2,now()-interval '30 days',50000)`,[E,B]);
 const itens=JSON.stringify([{carro_id:A,km:'10250'},{carro_id:B,km:'40000'},{carro_id:C,km:'abc'},{carro_id:X,km:'1000'},{carro_id:C,km:'87311',observacoes:'painel com foto'}]);
 const r=(await como(U,`select public.frota_conferir_km($1,now()-interval '1 minute',$2::jsonb) r`,[E,itens])).r;
 assert.equal(r.length,5);
 assert.deepEqual(r.map(x=>x.ok),[true,false,false,false,true],JSON.stringify(r));
 assert.match(r[1].erro,/incompat/,'KM menor que leitura anterior');
 assert.match(r[2].erro,/inválido/,'texto no lugar do KM');
 assert.match(r[3].erro,/não pertence/,'carro de outra empresa');
 const gravados=(await db.query(`select carro_id,km,origem,observacoes from public.frota_km where origem='conferencia' order by km`)).rows;
 assert.deepEqual(gravados.map(x=>[x.carro_id,Number(x.km)]),[[A,10250],[C,87311]]);
 assert.equal(gravados[0].observacoes,'Conferência do KM da frota');assert.equal(gravados[1].observacoes,'painel com foto');
 assert.match((await como(O,`select public.frota_conferir_km($1,now(),'[]'::jsonb) r`,[E])).erro,/Sem acesso/);
 assert.match((await como(U,`select public.frota_conferir_km($1,now(),'[]'::jsonb) r`,[E])).erro,/1 a 300/);
 assert.match((await como(U,`select public.frota_conferir_km($1,now()+interval '1 day',$2::jsonb) r`,[E,JSON.stringify([{carro_id:A,km:'10300'}])])).r[0].erro,/data real/,'não aceita data futura');
 console.log('PASS SQL: conferência do KM da frota (vários carros, erro por carro, outra empresa bloqueada).');
})().catch(e=>{console.error(e);process.exit(1)});
