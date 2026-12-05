// App do locatário: liberação pelo administrador, primeiro acesso com CPF + nascimento + código do WhatsApp,
// limites de tentativa, login pelo CPF e nada aberto ao público.
const {PGlite}=require('@electric-sql/pglite'),fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'..'),id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const E=id(1),ADM=id(2),FUNC=id(3),CLI=id(10),CLI2=id(11),CLI3=id(12),LOGIN=id(50);
(async()=>{const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create table empresas(id uuid primary key,nome_fantasia text,razao_social text);insert into empresas values('${E}','ALQUILER',null);
 create table clientes(id uuid primary key,empresa_id uuid,nome_completo text,cpf text,data_nascimento date,contato_1_numero text,email text);
 insert into clientes values('${CLI}','${E}','ANA MARIA SOUZA','123.456.789-09','1990-05-20','(92) 99999-0000','Ana@Exemplo.test '),('${CLI2}','${E}','SEM NASCIMENTO','98765432100',null,'92988887777','bia@exemplo.test'),('${CLI3}','${E}','MESMO CPF','12345678909','1990-05-20','92977776666','c@exemplo.test');
 create table carros(id uuid primary key,empresa_id uuid,placa text,marca text,modelo text,valor_diaria numeric);
 create table locacoes(id uuid primary key,empresa_id uuid,cliente_id uuid,carro_id uuid,status text,data_inicio timestamptz,data_fim timestamptz,valor_diaria numeric);
 create table frota_periodos(id uuid primary key,grupo_id uuid,empresa_id uuid,carro_id uuid,cliente_id uuid,tipo text,inicio timestamptz,fim timestamptz,diaria numeric);
 create table frota_levantamento(id uuid primary key,empresa_id uuid,carro_id uuid,cliente_id uuid,diaria numeric,inicio timestamptz,ativo boolean);
 insert into carros values('${id(20)}','${E}','ABC1D23','FIAT','MOBI',100);insert into locacoes values('${id(30)}','${E}','${CLI}','${id(20)}','Ativa',now(),null,100);
 create table frota_cobrancas(empresa_id uuid,grupo_id uuid,cliente_id uuid,placa text,competencia date,diaria numeric,multa numeric);
 create table frota_recebimentos(empresa_id uuid,grupo_id uuid,competencia date,valor numeric,origem text,recebido_em timestamptz,criado_em timestamptz);
 create table cliente_debitos(id uuid primary key,empresa_id uuid,cliente_id uuid,categoria text,descricao text);
 create table cliente_debito_parcelas(id uuid primary key,empresa_id uuid,debito_id uuid,numero int,vencimento date,valor numeric);
 create table cliente_debito_recebimentos(empresa_id uuid,parcela_id uuid,valor numeric,recebido_em timestamptz);
 create table documentos_locacao(id uuid primary key,locacao_id uuid,tipo text,arquivo_original_path text);
 create table carro_documentos(id uuid primary key,carro_id uuid,tipo text,nome text,arquivo_path text,criado_em timestamptz,arquivado_em timestamptz);
 create table frota_km(id uuid primary key default gen_random_uuid(),carro_id uuid,km bigint,leitura_em timestamptz,origem text);
 create function acesso_modulo(p uuid,m text) returns boolean language sql stable as $$select auth.uid() in ('${ADM}'::uuid,'${FUNC}'::uuid) and p='${E}'::uuid$$;
 create function acesso_admin_empresa(p uuid) returns boolean language sql stable as $$select auth.uid()='${ADM}'::uuid and p='${E}'::uuid$$;`);
 for(let i=0;i<2;i++)await db.exec(fs.readFileSync(root+'/sql/app_locatario.sql','utf8'));
 const como=async(uid,sql,args=[],role='authenticated')=>{await db.exec(`set test.uid='${uid}';set role ${role}`);try{return (await db.query(sql,args)).rows[0];}catch(e){return {erro:e.message};}finally{await db.exec('reset role')}};
 const srv=(sql,args)=>como('',sql,args,'service_role');

 // Equipe
 const lista=(await como(FUNC,'select app_locatarios_lista($1) l',[E])).l;const ana=lista.find(x=>x.cliente_id===CLI);
 assert.equal(ana.liberado,false);assert.deepEqual(ana.faltando,[]);
 const antigo=lista.find(x=>x.cliente_id===CLI3);assert.ok(antigo,'locatário antigo (sem carro) aparece');assert.equal(antigo.com_carro,false);assert.equal(ana.com_carro,true);
 assert.match((await como(FUNC,'select app_locatario_liberar($1,$2,true)',[E,CLI])).erro,/administrador/,'funcionário não libera');
 await db.exec(`insert into locacoes values('${id(31)}','${E}','${CLI2}','${id(20)}','Ativa',now(),null,100)`);
 assert.deepEqual((await como(FUNC,'select app_locatarios_lista($1) l',[E])).l.find(x=>x.cliente_id===CLI2).faltando,['data de nascimento']);
 assert.match((await como(ADM,'select app_locatario_liberar($1,$2,true)',[E,CLI2])).erro,/data de nascimento/);
 assert.equal((await como(ADM,'select app_locatario_liberar($1,$2,true) r',[E,CLI])).r.liberado,true);
 assert.match((await como(ADM,'select app_locatario_liberar($1,$2,true)',[E,CLI3])).erro,/com este CPF/,'CPF repetido não é liberado duas vezes');

 // Nada disso é aberto a quem não é o servidor
 for(const role of ['anon','authenticated']){assert.match((await como(FUNC,"select app_codigo_pedir('12345678909','1990-05-20','1.1.1.1')",[],role)).erro,/permission denied/);
  assert.match((await como(FUNC,"select app_login_cpf('12345678909','1.1.1.1')",[],role)).erro,/permission denied/);
  assert.match((await como(FUNC,'select * from locatario_app_codigos',[],role)).erro,/permission denied/);}

 // Primeiro acesso
 assert.equal((await srv("select app_codigo_pedir('12345678909','1990-05-21','1.1.1.1') r")).r.situacao,'nao_confere','nascimento errado');
 assert.equal((await srv("select app_codigo_pedir('98765432100','1990-05-20','1.1.1.1') r")).r.situacao,'nao_confere','não liberado');
 let p=(await srv("select app_codigo_pedir('123.456.789-09','1990-05-20','1.1.1.1') r")).r;
 assert.equal(p.situacao,'enviar');assert.match(p.codigo,/^\d{6}$/);assert.equal(p.telefone,'5592999990000');assert.equal(p.email,'ana@exemplo.test');assert.equal(p.email_mascara,'an***@exemplo.test');assert.equal(p.telefone_final,'0000');assert.equal(p.primeiro_nome,'Ana');assert.equal(p.ja_tem_senha,false);
 assert.notEqual((await db.query('select codigo_hash from locatario_app_codigos')).rows[0].codigo_hash,p.codigo,'código não fica guardado como texto');
 const errado=p.codigo==='000000'?'111111':'000000';
 let c=(await srv("select app_codigo_conferir('12345678909',$1,'1.1.1.1') r",[errado])).r;assert.equal(c.situacao,'codigo_errado');assert.equal(c.restam,4);
 c=(await srv("select app_codigo_conferir('12345678909',$1,'1.1.1.1') r",[p.codigo])).r;assert.equal(c.situacao,'ok');assert.equal(c.cliente_id,CLI);assert.equal(c.auth_user_id,null);
 assert.match(c.email_login,/^locatario\.[0-9a-f-]+@app\.grupoalquiler\.com\.br$/);
 assert.equal((await srv("select app_codigo_conferir('12345678909',$1,'1.1.1.1') r",[p.codigo])).r.situacao,'expirado','código vale uma vez');
 await srv('select app_vincular_login($1,$2,$3)',[E,CLI,LOGIN]);
 assert.match((await srv('select app_vincular_login($1,$2,$3)',[E,CLI,id(51)])).erro,/outro login/,'não troca o dono do acesso');

 // Login pelo CPF e app
 assert.deepEqual((await srv("select app_login_cpf('123.456.789-09','1.1.1.1') r")).r,{situacao:'ok',email_login:c.email_login});
 assert.equal((await como(LOGIN,'select app_entrar() r')).r.nome,'ANA MARIA SOUZA');
 assert.match((await como(id(52),'select app_entrar()')).erro,/não liberado/,'outro login não entra');

 // Esqueci a senha: mesmo caminho, avisa que já tem senha
 p=(await srv("select app_codigo_pedir('12345678909','1990-05-20','1.1.1.1') r")).r;assert.equal(p.ja_tem_senha,true);
 assert.equal((await srv("select app_codigo_conferir('12345678909',$1,'1.1.1.1') r",[p.codigo])).r.auth_user_id,LOGIN);

 // 5 códigos errados queimam o código
 p=(await srv("select app_codigo_pedir('12345678909','1990-05-20','2.2.2.2') r")).r;const err2=p.codigo==='000000'?'111111':'000000';
 for(let i=0;i<5;i++)await srv("select app_codigo_conferir('12345678909',$1,'2.2.2.2')",[err2]);
 assert.equal((await srv("select app_codigo_conferir('12345678909',$1,'2.2.2.2') r",[p.codigo])).r.situacao,'expirado','depois de 5 erros, nem o certo vale');
 // Limite de 10 códigos por hora
 for(let i=0;i<7;i++)await srv("select app_codigo_pedir('12345678909','1990-05-20','3.3.3.3')");
 assert.equal((await srv("select app_codigo_pedir('12345678909','1990-05-20','3.3.3.3') r")).r.situacao,'limite');
 // Limite de erros por CPF
 for(let i=0;i<10;i++)await srv("select app_codigo_pedir('11122233344','2000-01-01',$1)",['4.4.4.'+i]);
 assert.equal((await srv("select app_codigo_pedir('11122233344','2000-01-01','5.5.5.5') r")).r.situacao,'limite');

 // Sem e-mail não libera nem manda código
 await db.exec(`update clientes set email=null where id='${CLI2}';update clientes set data_nascimento='2000-01-01' where id='${CLI2}'`);
 assert.match((await como(ADM,'select app_locatario_liberar($1,$2,true)',[E,CLI2])).erro,/e-mail/);
 assert.deepEqual((await como(FUNC,'select app_locatarios_lista($1) l',[E])).l.find(x=>x.cliente_id===CLI2).faltando,['e-mail']);
 // Bloquear no sistema tira o acesso na hora
 await como(ADM,'select app_locatario_liberar($1,$2,false)',[E,CLI]);
 assert.match((await como(LOGIN,'select app_entrar()')).erro,/não liberado/);
 assert.equal((await srv("select app_login_cpf('12345678909','1.1.1.1') r")).r.situacao,'nao_confere');
 console.log('PASS sql: app do locatário — liberação só pelo administrador com CPF/nascimento/celular, código de uso único no WhatsApp, limites, login pelo CPF, bloqueio imediato.');
})().catch(e=>{console.error(e.message||e);process.exit(1);});
