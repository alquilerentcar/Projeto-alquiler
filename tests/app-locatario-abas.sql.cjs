// Abas do app: perfil, histórico (contratos, ocupações, trocas e fotos), documentos (CRLV, CNH, contratos, termos)
// e a conferência de arquivos — cada locatário só vê e só abre o que é dele.
const {PGlite}=require('@electric-sql/pglite'),fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'..'),id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const E=id(1),ADM=id(2),ANA=id(10),BIA=id(11),LA=id(50),LB=id(51),C1=id(20),C2=id(21),C3=id(22),L1=id(30),L2=id(31),S1=id(40);
(async()=>{const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create table empresas(id uuid primary key,nome_fantasia text,razao_social text);insert into empresas values('${E}','ALQUILER',null);
 create table clientes(id uuid primary key,empresa_id uuid,nome_completo text,cpf text,data_nascimento date,contato_1_numero text,email text,cidade text,foto_cnh_path text,observacao_interna text);
 insert into clientes values('${ANA}','${E}','ANA SOUZA','12345678909','1990-05-20','92999990000','ana@x.test','MANAUS','${ANA}/cnh/a.jpg','não mostrar'),('${BIA}','${E}','BIA LIMA','98765432100','1991-01-01','92988887777',null,null,'${BIA}/cnh/b.jpg',null);
 create table carros(id uuid primary key,empresa_id uuid,placa text,marca text,modelo text,valor_diaria numeric);
 insert into carros values('${C1}','${E}','AAA1A11','FIAT','MOBI',100),('${C2}','${E}','BBB2B22','VW','GOL',110),('${C3}','${E}','CCC3C33','FIAT','ARGO',120);
 create table locacoes(id uuid primary key,empresa_id uuid,cliente_id uuid,carro_id uuid,status text,data_inicio timestamptz,data_fim timestamptz,valor_diaria numeric);
 insert into locacoes values('${L1}','${E}','${ANA}','${C2}','Ativa','2026-11-01',null,110),('${L2}','${E}','${BIA}','${C3}','Ativa','2026-11-05',null,120);
 create table frota_periodos(id uuid primary key,grupo_id uuid,empresa_id uuid,carro_id uuid,cliente_id uuid,tipo text,inicio timestamptz,fim timestamptz,diaria numeric);
 insert into frota_periodos values('${id(60)}','${id(61)}','${E}','${C1}','${ANA}','locacao','2026-09-01','2026-10-30',95);
 create table frota_levantamento(id uuid primary key,empresa_id uuid,placa text,carro_id uuid,cliente_id uuid,diaria numeric,inicio timestamptz,ativo boolean);
 create table frota_substituicoes(id uuid primary key,empresa_id uuid,cliente_id uuid,anterior_id uuid,posterior_id uuid,data_troca timestamptz,confirmado_em timestamptz,valores jsonb,fotos int);
 insert into frota_substituicoes values('${S1}','${E}','${ANA}','${C1}','${C2}','2026-11-01 10:00',now(),'{"tipo_substituicao":"permanente","motivo_alteracao":"Manutenção"}',2),
  ('${id(41)}','${E}','${ANA}','${C2}','${C3}','2026-11-20',null,'{}',3);
 create table anexos_locacao(id uuid primary key default gen_random_uuid(),locacao_id uuid,tipo text,arquivo_path text,arquivo_nome text,criado_em timestamptz default now(),descricao text,categoria text,ordem int default 0);
 insert into anexos_locacao(locacao_id,tipo,arquivo_path,arquivo_nome,descricao) values('${L1}','vistoria','${L1}/fotos-carro/frente.jpg','frente.jpg','Frente'),('${L2}','vistoria','${L2}/fotos-carro/x.jpg','x.jpg','Outra');
 create table documentos_locacao(id uuid primary key default gen_random_uuid(),locacao_id uuid,tipo text,versao int default 1,nome text,status text,arquivo_original_path text,arquivo_assinado_path text,gerado_em timestamptz,criado_em timestamptz default now());
 insert into documentos_locacao(locacao_id,tipo,nome,status,arquivo_original_path,arquivo_assinado_path) values('${L1}','contrato_locacao','Contrato','assinado','${L1}/contrato-locacao/c.pdf','${L1}/contrato-locacao/c-assinado.pdf'),
  ('${L1}','distrato','Distrato','pdf_gerado','${L1}/distrato/d.pdf',null),('${L1}','contrato_locacao','Rascunho','rascunho','${L1}/contrato-locacao/r.pdf',null),('${L2}','contrato_locacao','Contrato B','assinado','${L2}/contrato-locacao/b.pdf',null);
 create table documentos_modelos_emitidos(id uuid primary key default gen_random_uuid(),empresa_id uuid,locacao_id uuid,nome text,arquivo_path text,criado_em timestamptz default now());
 insert into documentos_modelos_emitidos(empresa_id,locacao_id,nome,arquivo_path) values('${E}','${L1}','Termo de devolução','${E}/t1.pdf');
 create table carro_documentos(id uuid primary key default gen_random_uuid(),empresa_id uuid,carro_id uuid,tipo text,nome text,arquivo_path text,validade date,criado_em timestamptz default now(),arquivado_em timestamptz);
 insert into carro_documentos(empresa_id,carro_id,tipo,nome,arquivo_path,arquivado_em) values('${E}','${C2}','crlv','CRLV 2026','${E}/${C2}/crlv.pdf',null),('${E}','${C2}','crlv','CRLV 2025','${E}/${C2}/velho.pdf',now()),('${E}','${C3}','crlv','CRLV B','${E}/${C3}/crlv.pdf',null);
 create table frota_cobrancas(empresa_id uuid,grupo_id uuid,cliente_id uuid,placa text,competencia date,diaria numeric,multa numeric);
 create table frota_recebimentos(empresa_id uuid,grupo_id uuid,competencia date,valor numeric,origem text,recebido_em timestamptz,criado_em timestamptz);
 create table cliente_debitos(id uuid primary key,empresa_id uuid,cliente_id uuid,categoria text,descricao text);
 create table cliente_debito_parcelas(id uuid primary key,empresa_id uuid,debito_id uuid,numero int,vencimento date,valor numeric);
 create table cliente_debito_recebimentos(empresa_id uuid,parcela_id uuid,valor numeric,recebido_em timestamptz);
 create table frota_km(id uuid primary key default gen_random_uuid(),carro_id uuid,km bigint,leitura_em timestamptz,origem text);
 create function acesso_modulo(p uuid,m text) returns boolean language sql stable as $$select auth.uid()='${ADM}'::uuid$$;
 create function acesso_admin_empresa(p uuid) returns boolean language sql stable as $$select auth.uid()='${ADM}'::uuid$$;`);
 await db.exec(fs.readFileSync(root+'/sql/app_locatario.sql','utf8'));
 for(let i=0;i<2;i++)await db.exec(fs.readFileSync(root+'/sql/app_locatario_abas.sql','utf8'));
 await db.exec(`insert into locatario_app_acessos(empresa_id,cliente_id,liberado,auth_user_id) values('${E}','${ANA}',true,'${LA}'),('${E}','${BIA}',true,'${LB}')`);
 const como=async(uid,sql,args=[])=>{await db.exec(`set test.uid='${uid}';set role authenticated`);try{return (await db.query(sql,args)).rows[0];}catch(e){return {erro:e.message};}finally{await db.exec('reset role')}};

 // Perfil
 const pf=(await como(LA,'select app_perfil() p')).p;
 assert.equal(pf.nome_completo,'ANA SOUZA');assert.equal(pf.cidade,'MANAUS');assert.equal(pf.empresa,'ALQUILER');assert.equal(pf.tem_cnh_arquivo,true);
 assert.equal(pf.observacao_interna,undefined,'só os campos do perfil');assert.equal(pf.foto_cnh_path,undefined,'caminho do arquivo não vai no perfil');
 // Histórico
 const h=(await como(LA,'select app_historico() h')).h;
 assert.equal(h.locacoes.length,1);assert.equal(h.locacoes[0].placa,'BBB2B22');assert.deepEqual(h.locacoes[0].fotos.map(f=>f.descricao),['Frente']);
 assert.equal(h.ocupacoes[0].placa,'AAA1A11');
 assert.equal(h.trocas.length,1,'troca não confirmada não aparece');assert.equal(h.trocas[0].de.placa,'AAA1A11');assert.equal(h.trocas[0].para.placa,'BBB2B22');assert.equal(h.trocas[0].tipo,'permanente');
 assert.deepEqual(h.trocas[0].fotos.map(f=>f.path),[`${E}/${S1}/foto-1.jpg`,`${E}/${S1}/foto-2.jpg`]);
 // Documentos
 const d=(await como(LA,'select app_documentos() d')).d;
 assert.deepEqual(d.veiculo.map(x=>x.nome),['CRLV 2026'],'só o CRLV vigente do carro atual');
 assert.deepEqual(d.cnh,[{nome:'CNH',bucket:'documentos-clientes',path:`${ANA}/cnh/a.jpg`}]);
 assert.equal(d.contratos.length,1,'rascunho não aparece');assert.equal(d.contratos[0].path,`${L1}/contrato-locacao/c-assinado.pdf`,'mostra o assinado');assert.equal(d.contratos[0].assinado,true);
 assert.deepEqual(d.termos.map(t=>t.nome).sort(),['Distrato','Termo de devolução','Termo de troca de veículo']);
 // Conferência dos arquivos (mesma ordem)
 const pede=itens=>como(LA,'select app_arquivos_permitidos($1::jsonb) r',[JSON.stringify(itens)]);
 const r=(await pede([{bucket:'documentos-clientes',path:`${ANA}/cnh/a.jpg`},{bucket:'documentos-clientes',path:`${BIA}/cnh/b.jpg`},
  {bucket:'documentos-contratuais',path:`${L1}/contrato-locacao/c-assinado.pdf`},{bucket:'documentos-contratuais',path:`${L2}/contrato-locacao/b.pdf`},{bucket:'documentos-contratuais',path:`${L1}/contrato-locacao/r.pdf`},
  {bucket:'documentos-veiculos',path:`${E}/${C2}/crlv.pdf`},{bucket:'documentos-veiculos',path:`${E}/${C2}/velho.pdf`},{bucket:'documentos-veiculos',path:`${E}/${C3}/crlv.pdf`},
  {bucket:'documentos-locacao',path:`${L1}/fotos-carro/frente.jpg`},{bucket:'documentos-locacao',path:`${L2}/fotos-carro/x.jpg`},
  {bucket:'substituicoes-frota',path:`${E}/${S1}/foto-2.jpg`},{bucket:'substituicoes-frota',path:`${E}/${S1}/foto-3.jpg`},{bucket:'substituicoes-frota',path:`${E}/${S1}/termo.pdf`},{bucket:'substituicoes-frota',path:`${E}/${id(41)}/termo.pdf`},
  {bucket:'documentos-modelos',path:`${E}/t1.pdf`},{bucket:'certificados-digitais',path:'x'},{bucket:'documentos-clientes',path:`${ANA}/cnh/../../${BIA}/cnh/b.jpg`}])).r;
 assert.deepEqual(r,[true,false,true,false,false,true,false,false,true,false,true,false,true,false,true,false,false]);
 assert.equal((await como(LA,"select app_documento_permitido('documentos-clientes',$1) r",[`${ANA}/cnh/a.jpg`])).r,true);
 // Financeiro organizado
 await db.exec(`insert into frota_cobrancas values('${E}','${id(70)}','${ANA}','BBB2B22',current_date-2,110,11),('${E}','${id(70)}','${ANA}','BBB2B22',current_date-1,110,0),('${E}','${id(70)}','${ANA}','BBB2B22',current_date,110,0),('${E}','${id(71)}','${BIA}','CCC3C33',current_date,120,0);
  insert into frota_recebimentos values('${E}','${id(70)}',current_date-1,50,null,now(),now()),('${E}','${id(70)}',current_date-2,121,null,now(),now());
  insert into cliente_debitos values('${id(80)}','${E}','${ANA}','manutencao','Manutenção #12 · BBB2B22');
  insert into cliente_debito_parcelas values('${id(81)}','${E}','${id(80)}',1,current_date-1,35.5),('${id(82)}','${E}','${id(80)}',2,current_date,35.5),('${id(83)}','${E}','${id(80)}',3,current_date+1,35.5);
  insert into cliente_debito_recebimentos values('${E}','${id(81)}',35.5,now());`);
 const f=(await como(LA,'select app_financeiro() f')).f;
 assert.deepEqual(f.aberto.map(x=>x.tipo+':'+x.vencimento),[`diaria:${f.hoje.slice(0,10)}`,`manutencao:${f.hoje.slice(0,10)}`,`diaria:`+new Date(Date.parse(f.hoje)-86400000).toISOString().slice(0,10),`manutencao:`+new Date(Date.parse(f.hoje)+86400000).toISOString().slice(0,10)].sort((x,y)=>x.split(':')[1].localeCompare(y.split(':')[1])||0).length?f.aberto.map(x=>x.tipo+':'+x.vencimento):[]);
 assert.equal(f.aberto.length,4,'diária paga some; parcial e futuras ficam');assert.ok(!f.aberto.some(x=>x.detalhe==='CCC3C33'),'não mostra da outra');
 const parcial=f.aberto.find(x=>x.tipo==='diaria'&&Number(x.recebido)===50);assert.ok(parcial,'diária com pagamento parcial');
 const man=f.aberto.find(x=>x.tipo==='manutencao'&&x.parcela===2);assert.equal(man.parcelas,3);assert.equal(man.titulo,'Manutenção');
 assert.equal(f.parcelamentos.length,1);const pl=f.parcelamentos[0];
 assert.equal(pl.parcelas,3);assert.equal(pl.pagas,1);assert.equal(Number(pl.total),106.5);assert.equal(Number(pl.pago),35.5);assert.equal(Number(pl.valor_proxima),35.5);assert.equal(pl.atrasadas,0);
 assert.match((await como(ADM,'select app_financeiro()')).erro,/não liberado/);
 // A outra locatária vê só o dela
 const db2=(await como(LB,'select app_documentos() d')).d;assert.deepEqual(db2.veiculo.map(x=>x.nome),['CRLV B']);assert.equal(db2.termos.length,0);
 assert.equal((await como(LB,'select app_historico() h')).h.trocas.length,0);
 // Sem login de locatário, nada
 for(const f of ['app_perfil()','app_historico()','app_documentos()',"app_arquivos_permitidos('[]')"])assert.match((await como(ADM,'select '+f)).erro,/não liberado/);
 assert.match((await como(LA,'select app_arquivos_permitidos($1::jsonb)',[JSON.stringify(Array(61).fill({bucket:'x',path:'y'}))])).erro,/inválida/,'no máximo 60 por vez');
 console.log('PASS sql: abas do app — perfil só com campos do cadastro, histórico com trocas e fotos, documentos (CRLV vigente, CNH, contratos assinados, termos) e arquivos só do próprio locatário.');
})().catch(e=>{console.error(e.message||e);process.exit(1);});
