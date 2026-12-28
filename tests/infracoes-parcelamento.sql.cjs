const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{const {PGlite}=await import('@electric-sql/pglite');const db=new PGlite();
 const A='00000000-0000-0000-0000-00000000000a',B='00000000-0000-0000-0000-00000000000b',C1='00000000-0000-0000-0000-0000000000c1',D1='00000000-0000-0000-0000-0000000000d1',D2='00000000-0000-0000-0000-0000000000d2',ADM='00000000-0000-0000-0000-0000000000f1',USR='00000000-0000-0000-0000-0000000000f2';
 await db.exec(`create role anon;create role authenticated;create schema auth;create function auth.uid() returns uuid language sql as $$select nullif(current_setting('t.uid',true),'')::uuid$$;
 create table public.empresas(id uuid primary key);create table public.carros(id uuid primary key,empresa_id uuid,placa text,modelo text);create table public.clientes(id uuid primary key,empresa_id uuid,nome_completo text);
 create function public.acesso_modulo(e uuid,m text) returns boolean language sql as $$select e='${A}'::uuid and auth.uid() is not null$$;
 create function public.acesso_admin_empresa(e uuid) returns boolean language sql as $$select e='${A}'::uuid and auth.uid()='${ADM}'::uuid$$;
 create table public.cliente_debitos(id uuid primary key,empresa_id uuid not null references public.empresas(id),cliente_id uuid not null references public.clientes(id),categoria text not null check(categoria in ('caucao','multa','manutencao','outro')),descricao text not null,valor_total numeric(12,2) not null check(valor_total>0),pago_anterior numeric(12,2) not null check(pago_anterior>=0 and pago_anterior<valor_total),pedido jsonb not null,criado_em timestamptz not null default now(),criado_por uuid not null);
 create table public.cliente_debito_parcelas(id uuid primary key default gen_random_uuid(),empresa_id uuid not null references public.empresas(id),debito_id uuid not null references public.cliente_debitos(id),numero integer not null check(numero>0),vencimento date not null,valor numeric(12,2) not null check(valor>0),unique(debito_id,numero));
 create table public.cliente_debito_recebimentos(id uuid primary key,empresa_id uuid not null references public.empresas(id),parcela_id uuid not null references public.cliente_debito_parcelas(id),valor numeric(12,2) not null check(valor>0),recebido_em timestamptz not null,observacao text,criado_em timestamptz not null default now(),criado_por uuid not null);
 grant usage on schema public,auth to authenticated,anon;
 insert into empresas values('${A}'),('${B}');insert into carros values('${C1}','${A}','AAA1A11','GOL');
 insert into clientes values('${D1}','${A}','Cliente A'),('${D2}','${A}','Cliente B');`);
 const infr=fs.readFileSync(path.join(__dirname,'../sql/infracoes.sql'),'utf8'),parc=fs.readFileSync(path.join(__dirname,'../sql/infracoes_parcelamento.sql'),'utf8');
 await db.exec(infr);await db.exec(parc);await db.exec(parc);
 await db.exec('set role authenticated');await db.exec(`set t.uid='${ADM}'`);
 const base={carro_id:C1,data:'2026-01-10',hora:'10:00',cliente_id:D1};
 const salvar=async(d={},id=null)=>(await db.query('select public.infracao_salvar($1,$2,$3) id',[A,id,JSON.stringify({...base,...d})])).rows[0].id;
 const falha=(p,re)=>assert.rejects(p,re);
 const raw=async(q,a)=>{await db.exec('reset role');try{return await db.query(q,a);}finally{await db.exec('set role authenticated');}};
 const i1=await salvar({auto:'MR001',valor:293.47}),i2=await salvar({auto:'MR002',valor:130.16}),i3=await salvar({auto:'MR003',valor:50,cliente_id:D2}),i4=await salvar({auto:'MR004',valor:70,situacao:'paga'}),i5=await salvar({auto:'MR005',valor:80});
 const op=()=>(globalThis.crypto||require('node:crypto')).randomUUID();
 const parcelar=async(o={},id=op())=>{const a={cliente:D1,ids:[i1,i2],total:400,inicio:'2026-01-10',fim:'2026-01-19',per:'diaria',...o};return (await db.query('select public.infracoes_parcelar($1,$2,$3,$4::uuid[],$5,$6,$7,$8) id',[A,id,a.cliente,a.ids,a.total,a.inicio,a.fim,a.per])).rows[0].id;};
 // contagem de parcelas por prazo
 const prazo=async(i,f,p)=>(await db.query('select public.infracao_parcelas_prazo($1,$2,$3) n',[i,f,p])).rows[0].n;
 assert.equal(await prazo('2026-01-10','2026-01-19','diaria'),10);assert.equal(await prazo('2026-01-10','2026-01-10','diaria'),1);assert.equal(await prazo('2026-01-10','2026-02-07','semanal'),5);assert.equal(await prazo('2026-01-31','2026-04-30','mensal'),4);assert.equal(await prazo('2026-01-10','2026-01-09','diaria'),null);
 // quem pode
 await db.exec(`set t.uid='${USR}'`);await falha(parcelar(),/Somente o administrador/);await db.exec(`set t.uid='${ADM}'`);
 // regras
 await falha(parcelar({ids:[i1,i3]}),/mesmo locatário/);await falha(parcelar({ids:[i1,i4]}),/pendentes/);await falha(parcelar({fim:'2026-01-09'}),/antes do primeiro/);
 await falha(parcelar({total:0}),/valor a pagar/);await falha(parcelar({total:10.005}),/valor a pagar/);await falha(parcelar({per:'anual'}),/diária, semanal/);await falha(parcelar({total:0.05}),/abaixo de R\$ 0,01/);
 await falha(parcelar({fim:'2029-01-10'}),/1 a 730/);await falha(parcelar({ids:[]}),/1 a 60/);
 // parcelar de verdade: 10 parcelas de 40,00 somando exatamente o total pedido
 const op1=op(),deb=await parcelar({},op1);assert.equal(deb,op1);
 let r=(await raw('select count(*)::int n,sum(valor) s,min(vencimento)::text mi,max(vencimento)::text ma from public.cliente_debito_parcelas where debito_id=$1',[deb])).rows[0];assert.deepEqual([r.n,Number(r.s),r.mi,r.ma],[10,400,'2026-01-10','2026-01-19']);
 const d=(await raw('select categoria,descricao,valor_total from public.cliente_debitos where id=$1',[deb])).rows[0];assert.equal(d.categoria,'multa');assert.match(d.descricao,/MR001, MR002/);assert.equal(Number(d.valor_total),400);
 assert.equal((await raw('select situacao from public.infracoes where id=any($1::uuid[]) order by auto',[[i1,i2]])).rows.map(x=>x.situacao).join(),'parcelada,parcelada');
 // repetir a mesma operação não duplica; mesma operação com outros dados é recusada; já parceladas não entram de novo
 assert.equal(await parcelar({},op1),op1);assert.equal((await raw('select count(*)::int n from public.cliente_debitos')).rows[0].n,1);await falha(parcelar({total:500},op1),/outros dados/);await falha(parcelar({ids:[i1]}),/pendentes/);
 // divisão com resto: 100,00 em 3 vezes = 33,33 + 33,33 + 33,34
 const deb2=await parcelar({ids:[i5],total:100,inicio:'2026-02-01',fim:'2026-02-15',per:'semanal'});r=(await raw('select array_agg(valor order by numero)::text v from public.cliente_debito_parcelas where debito_id=$1',[deb2])).rows[0];assert.equal(r.v,'{33.33,33.33,33.34}');
 // painel mostra o parcelamento e se a pessoa é admin
 let p=(await db.query('select public.infracoes_painel($1) p',[A])).rows[0].p;assert.equal(p.admin,true);assert.equal(p.infracoes.find(x=>x.id===i1).debito_id,deb);assert.equal(p.infracoes.find(x=>x.id===i3).debito_id,null);assert.equal(Number(p.infracoes.find(x=>x.id===i1).pago_parcelamento),0);
 // situação "parcelada" não se mexe à mão
 await falha(salvar({auto:'MR003',valor:50,cliente_id:D2,situacao:'parcelada'},i3),/só vem do parcelamento/);await falha(salvar({auto:'MR001',valor:293.47,situacao:'aberta'},i1),/Desfaça o parcelamento/);await falha(salvar({auto:'MR001',valor:300,situacao:'parcelada'},i1),/não mudam/);
 await salvar({auto:'MR001',valor:293.47,situacao:'parcelada',observacao:'conferida'},i1);
 // desfazer: bloqueado depois de pagamento; sem pagamento volta tudo ao que era
 await raw("insert into public.cliente_debito_recebimentos(id,empresa_id,parcela_id,valor,recebido_em,criado_por) select $1,empresa_id,id,10,now(),$2 from public.cliente_debito_parcelas where debito_id=$3 and numero=1",[op(),ADM,deb]);
 p=(await db.query('select public.infracoes_painel($1) p',[A])).rows[0].p;assert.equal(Number(p.infracoes.find(x=>x.id===i1).pago_parcelamento),10);
 await db.exec(`set t.uid='${USR}'`);await falha(db.query('select public.infracoes_parcelamento_desfazer($1,$2)',[A,deb2]),/Somente o administrador/);await db.exec(`set t.uid='${ADM}'`);
 await falha(db.query('select public.infracoes_parcelamento_desfazer($1,$2)',[A,deb]),/Já há pagamento/);
 assert.equal((await db.query('select public.infracoes_parcelamento_desfazer($1,$2) n',[A,deb2])).rows[0].n,1);
 assert.equal((await raw('select situacao from public.infracoes where id=$1',[i5])).rows[0].situacao,'aberta');
 p=(await db.query('select public.infracoes_painel($1) p',[A])).rows[0].p;assert.equal(p.infracoes.find(x=>x.id===i5).situacao,'aberta');assert.equal(p.infracoes.find(x=>x.id===i5).debito_id,null);
 assert.equal((await raw('select count(*)::int n from public.cliente_debitos where id=$1',[deb2])).rows[0].n,0);
 await db.exec('set role anon');await falha(db.query('select public.infracoes_painel($1)',[A]),/permission denied/);
 console.log('sql ok: parcelamento de infrações');})().catch(e=>{console.error(e);process.exit(1)});
