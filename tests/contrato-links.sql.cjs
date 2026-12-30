// Link de contrato no banco: só locatário ativo, só carro livre de verdade, valores da caução, 8 horas, disputa pelo mesmo carro e permissões.
const {PGlite}=require('@electric-sql/pglite'),fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'..');
(async()=>{
 const db=new PGlite(),E='00000000-0000-0000-0000-0000000000e1',O='00000000-0000-0000-0000-0000000000e2',U='00000000-0000-0000-0000-00000000000a';
 const id=n=>'00000000-0000-0000-0000-'+String(n).padStart(12,'0');
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create table empresas(id uuid primary key,nome_fantasia text,razao_social text,cnpj text,telefone text);
 insert into empresas values('${E}','ALQUILER RENT A CAR',null,'54.135.275/0001-61','(92) 98111-2222'),('${O}','OUTRA',null,'1',null);
 create table clientes(id uuid primary key,empresa_id uuid,nome_completo text,situacao text,contato_1_numero text);
 insert into clientes values('${id(1)}','${E}','MARIA DE SOUZA','Ativo','92993334444'),('${id(2)}','${E}','PEDRO LIMA','Ativo',null),('${id(3)}','${E}','INATIVO','Inativo',null),('${id(4)}','${O}','DE OUTRA','Ativo',null);
 create table carros(id uuid primary key,empresa_id uuid,placa text,marca text,modelo text,ano int,cor text,valor_diaria numeric(10,2),caucao numeric(10,2),situacao text);
 insert into carros values
 ('${id(11)}','${E}','GOL1A11','VW','GOL',2021,'PRETA',145,2500,'Disponível'),('${id(12)}','${E}','GOL1A12','VW','GOL',2021,'PRETA',145,2500,'Disponível'),
 ('${id(13)}','${E}','TER1A13','VW','TERA',2026,'PRATA',210,5000,'Disponível'),('${id(14)}','${E}','MAN1A14','VW','GOL',2020,'CINZA',145,2500,'Manutenção'),
 ('${id(15)}','${E}','ATI1A15','VW','POLO ATIVA',2025,'PRETA',145,2500,'Disponível'),('${id(16)}','${E}','RES1A16','VW','POLO RESERVADA',2025,'PRETA',145,2500,'Disponível'),
 ('${id(17)}','${E}','PER1A17','VW','POLO PERIODO',2025,'PRETA',145,2500,'Disponível'),('${id(18)}','${E}','OCU1A18','VW','POLO OCUPACAO',2025,'PRETA',145,2500,'Disponível'),
 ('${id(19)}','${E}','SEM1A19','VW','SEM CAUCAO',2025,'PRETA',145,null,'Disponível'),('${id(20)}','${O}','OUT1A20','VW','DE OUTRA',2025,'PRETA',145,2500,'Disponível');
 create table locacoes(id uuid primary key default gen_random_uuid(),empresa_id uuid,cliente_id uuid,carro_id uuid,data_inicio timestamptz,data_fim timestamptz,prazo_dias int,valor_diaria numeric,status text,valor_caucao numeric,valor_caucao_pago numeric,saldo_caucao numeric,numero_parcelas_caucao int,valor_parcela_caucao numeric,observacoes text,contrato_gerado_em timestamptz);
 insert into locacoes(empresa_id,cliente_id,carro_id,status) values('${E}','${id(2)}','${id(15)}','Ativa'),('${E}','${id(2)}','${id(16)}','Reservada'),('${E}','${id(2)}','${id(11)}','Encerrada'),('${E}','${id(2)}','${id(12)}','Cancelada');
 create table frota_periodos(carro_id uuid,fim timestamptz);insert into frota_periodos values('${id(17)}',null),('${id(11)}',now());
 create table frota_levantamento(carro_id uuid,ativo boolean);insert into frota_levantamento values('${id(18)}',true),('${id(11)}',false);
 create table avisos(id uuid primary key default gen_random_uuid(),empresa_id uuid,tipo text check(tipo ~ '^[a-z_]{3,40}$'),chave text,nivel text,titulo text,mensagem text,link text,cliente_id uuid,carro_id uuid,resolvido_em timestamptz,unique(empresa_id,chave));
 create table sistema_migracoes(codigo text primary key);
 create function cadastro_hash(p_token text) returns text language sql immutable set search_path='' as $$ select encode(sha256(convert_to(coalesce(p_token,''),'UTF8')),'hex') $$;
 create function acesso_modulo(p uuid,m text) returns boolean language sql stable as $$select auth.uid()='${U}'::uuid and p='${E}'::uuid and m='locacao'$$;`);
 for(let i=0;i<2;i++)await db.exec(fs.readFileSync(root+'/sql/20261228_01_contrato_links.sql','utf8')); // roda duas vezes
 for(let i=0;i<2;i++)await db.exec(fs.readFileSync(root+'/sql/20261228_02_contrato_links_em_locacoes.sql','utf8'));
 for(let i=0;i<2;i++)await db.exec(fs.readFileSync(root+'/sql/20261230_01_contrato_link_carros.sql','utf8'));
 await db.exec("insert into contrato_link_carros(carro_id,empresa_id) select id,empresa_id from carros");
 const q=async(s,p)=>(await db.query(s,p)).rows[0],r=async(s,p)=>(await q('select '+s+' r',p)).r;
 const equipe=()=>db.exec(`set test.uid='${U}'`),publico=()=>db.exec("set test.uid=''");
 const abrir=t=>r('contrato_publico_abrir($1)',[t]),reservar=(t,c,o,d=145,k=2500)=>r('contrato_publico_reservar($1,$2,$3,$4,$5)',[t,c,o,d,k]);
 assert.equal((await q('select count(*)::int n from caucao_opcoes')).n,4,'opções criadas uma vez, só na Alquiler');

 // Só a equipe gera, e só para locatário ativo da empresa.
 await assert.rejects(()=>r('contrato_link_criar($1,$2,180)',[E,id(1)]),/Sem permissão/);
 await equipe();
 await assert.rejects(()=>r('contrato_link_criar($1,$2,180)',[E,id(3)]),/aprovado e ativo/);
 await assert.rejects(()=>r('contrato_link_criar($1,$2,180)',[E,id(4)]),/aprovado e ativo/);
 await assert.rejects(()=>r('contrato_link_criar($1,$2,0)',[E,id(1)]),/entre 1 e 730/);
 const velho=await r('contrato_link_criar($1,$2,90)',[E,id(1)]),maria=await r('contrato_link_criar($1,$2,180)',[E,id(1)]),pedro=await r('contrato_link_criar($1,$2,90)',[E,id(2)]);
 await publico();
 assert.equal((await abrir(velho.token)).situacao,'invalido','gerar outro cancela o anterior');
 assert.deepEqual(await abrir('f'.repeat(64)),{situacao:'invalido'});assert.deepEqual(await abrir("' or 1=1"),{situacao:'invalido'});

 // Só carro livre e da lista do link; mostra placa, modelo e ano.
 const a=await abrir(maria.token);assert.equal(a.situacao,'aberto');assert.equal(a.nome,'MARIA');assert.equal(a.whatsapp,'92981112222');
 assert.deepEqual(a.carros.map(c=>c.modelo),['GOL','GOL','TERA']);assert.deepEqual(Object.keys(a.carros[0]).sort(),['ano','caucao','diaria','id','modelo','opcoes','placa']);assert.equal(a.carros[0].placa,'GOL1A11');assert.doesNotMatch(JSON.stringify(a),/SOUZA/);
 const [gol,,tera]=a.carros,soma=(c,o)=>Number(o.entrada)+(o.parcelas?(o.parcelas-1)*Number(o.parcela)+Number(o.ultima):0);
 assert.deepEqual(gol.opcoes.map(o=>[o.entrada,o.parcela,o.parcelas,o.ultima].map(Number)),[[2500,0,0,0],[500,65,31,50],[750,35,50,35],[1000,25,60,25]]);
 assert.deepEqual(tera.opcoes.map(o=>[o.entrada,o.parcela,o.parcelas,o.ultima].map(Number)),[[5000,0,0,0],[1500,25,140,25]]);
 for(const c of a.carros)for(const o of c.opcoes)assert.equal(soma(c,o),Number(c.caucao),'fecha no valor da caução');

 // Rascunho vencido sem contrato não prende o carro; com contrato gerado ou ainda no prazo, prende.
 const livre=()=>r('contrato_carro_livre($1,$2)',[E,id(16)]);
 await db.query("update locacoes set data_fim=now()-interval '1 day' where carro_id=$1",[id(16)]);assert.equal(await livre(),true);
 await db.query("update locacoes set contrato_gerado_em=now() where carro_id=$1",[id(16)]);assert.equal(await livre(),false);
 await db.query("update locacoes set contrato_gerado_em=null,data_fim=now()+interval '1 day' where carro_id=$1",[id(16)]);assert.equal(await livre(),false);
 // A equipe tira e põe carros no link.
 await assert.rejects(()=>r('contrato_carro_marcar($1,$2,false)',[E,id(13)]),/Sem permissão/);await assert.rejects(()=>r('contrato_carros_listar($1)',[E]),/Sem permissão/);
 await equipe();await r('contrato_carro_marcar($1,$2,false)',[E,id(13)]);await assert.rejects(()=>r('contrato_carro_marcar($1,$2,true)',[E,id(20)]),/não encontrado/);
 const cl=Object.fromEntries((await r('contrato_carros_listar($1)',[E])).map(c=>[c.placa,c]));assert.equal(cl.TER1A13.no_link,false);assert.equal(cl.MAN1A14.motivo,'Manutenção');assert.equal(cl.ATI1A15.motivo,'Locação ativa');assert.equal(cl.RES1A16.motivo,'Rascunho de reserva em aberto');assert.equal(cl.GOL1A11.motivo,null);assert.ok(!cl.OUT1A20);
 await publico();assert.ok(!(await abrir(maria.token)).carros.some(c=>c.placa==='TER1A13'));await assert.rejects(()=>reservar(maria.token,id(13),'integral',210,5000),/acabou de ser reservado/,'fora da lista não reserva');
 await equipe();await r('contrato_carro_marcar($1,$2,true)',[E,id(13)]);await publico();

 // Não reserva carro ocupado, preço adulterado nem opção de outro carro.
 for(const n of [14,15,16,17,18,19,20])await assert.rejects(()=>reservar(maria.token,id(n),'integral'),/acabou de ser reservado/);
 await assert.rejects(()=>reservar(maria.token,id(11),'integral',1),/valor deste carro mudou/);
 await assert.rejects(()=>reservar(maria.token,id(11),tera.opcoes[1].id),/como pagar/);

 // Reserva por 8 horas: some para o outro cliente e avisa a equipe.
 const res=await reservar(maria.token,id(11),gol.opcoes[1].id);assert.equal(res.situacao,'reservado');
 const horas=(new Date(res.reservado_ate)-Date.now())/3600000;assert.ok(horas>7.9&&horas<=8.01,'8 horas');
 await assert.rejects(()=>reservar(maria.token,id(12),'integral'),/já tem um carro/);
 await assert.rejects(()=>reservar(pedro.token,id(11),'integral'),/acabou de ser reservado/);
 assert.equal((await abrir(pedro.token)).carros.find(c=>c.modelo==='GOL').id,id(12),'sobra o outro GOL');
 const av=await q("select * from avisos where resolvido_em is null");assert.equal(av.link,'locacoes.html');assert.match(av.mensagem,/MARIA DE SOUZA reservou GOL PRETA até .*R\$ 500,00/);
 await assert.rejects(()=>db.query("insert into locacoes(empresa_id,cliente_id,carro_id,status) values($1,$2,$3,'Reservada')",[E,id(2),id(11)]),/reservado pelo link de contrato para MARIA.*em Locações/);
 await assert.rejects(()=>r('contrato_link_confirmar($1,$2,500)',[E,maria.id]),/Sem permissão/);
 await equipe();await assert.rejects(()=>r('contrato_link_criar($1,$2,180)',[E,id(1)]),/já tem um carro reservado/);

 // Passou das 8 horas: volta sozinho, sem rotina, e o outro cliente consegue reservar.
 await db.query("update contrato_links set reservado_ate=now()-interval '1 second' where id=$1",[maria.id]);
 let lista=await r('contrato_links_listar($1)',[E]);assert.equal(lista.find(k=>k.id===maria.id).situacao,'reserva_vencida');assert.equal((await q('select count(*)::int n from avisos where resolvido_em is null')).n,0,'aviso encerrado');
 await publico();const volta=await abrir(maria.token);assert.equal(volta.situacao,'aberto');assert.equal(volta.reserva_perdida,true);assert.ok(volta.carros.some(c=>c.id===id(11)));
 await reservar(pedro.token,id(11),'integral');
 await equipe();await assert.rejects(()=>r('contrato_link_confirmar($1,$2,500)',[E,maria.id]),/não está mais livre/);

 // Trocar de carro solta o anterior; a terceira reserva é a última.
 await publico();assert.equal((await r('contrato_publico_trocar($1)',[pedro.token])).situacao,'aberto');
 await reservar(pedro.token,id(12),'integral');await r('contrato_publico_trocar($1)',[pedro.token]);
 assert.equal((await reservar(pedro.token,id(13),tera.opcoes[1].id,210,5000)).pode_trocar,false);await assert.rejects(()=>r('contrato_publico_trocar($1)',[pedro.token]),/fale com a locadora/);

 // Confirmar: nasce a locação preenchida e o link termina.
 await equipe();await assert.rejects(()=>r('contrato_link_confirmar($1,$2,1)',[E,pedro.id]),/entrada mudou/);
 const nova=await r('contrato_link_confirmar($1,$2,1500)',[E,pedro.id]),l=await q('select *,(data_fim-data_inicio)=interval \'90 days\' prazo from locacoes where id=$1',[nova]);
 assert.deepEqual([l.status,l.cliente_id,l.carro_id,l.prazo],['Reservada',id(2),id(13),true]);
 assert.deepEqual([l.valor_diaria,l.valor_caucao,l.valor_caucao_pago,l.saldo_caucao,l.numero_parcelas_caucao,l.valor_parcela_caucao].map(Number),[210,5000,1500,3500,140,25]);
 await assert.rejects(()=>r('contrato_link_confirmar($1,$2,1500)',[E,pedro.id]),/não está mais aberta/,'não duplica');
 await publico();assert.equal((await abrir(pedro.token)).situacao,'concluido');

 // Atrasou, mas o carro continua livre: a equipe ainda confirma. Integral fica sem saldo.
 await reservar(maria.token,id(11),'integral');await db.query("update contrato_links set reservado_ate=now()-interval '1 second' where id=$1",[maria.id]);
 await equipe();const l2=await q('select * from locacoes where id=$1',[await r('contrato_link_confirmar($1,$2,2500)',[E,maria.id])]);
 assert.deepEqual([l2.valor_caucao_pago,l2.saldo_caucao,l2.numero_parcelas_caucao,l2.valor_parcela_caucao].map(Number),[2500,0,1,0]);

 // O cliente desiste: libera o carro na hora, encerra o link e avisa a equipe. Depois de aberta a locação, só com a locadora.
 await assert.rejects(()=>r('contrato_publico_desistir($1)',[maria.token]),/Fale com a locadora/);
 const w=await r('contrato_link_criar($1,$2,90)',[E,id(1)]),w2=await r('contrato_link_criar($1,$2,90)',[E,id(2)]);await reservar(w.token,id(12),'integral');
 assert.ok(!(await abrir(w2.token)).carros.some(c=>c.id===id(12)));assert.deepEqual(await r('contrato_publico_desistir($1)',[w.token]),{situacao:'desistiu'});
 assert.ok((await abrir(w2.token)).carros.some(c=>c.id===id(12)),'carro liberado na hora');assert.equal((await abrir(w.token)).situacao,'invalido');
 const ds=(await db.query('select tipo,mensagem from avisos where resolvido_em is null')).rows;assert.equal(ds.length,1);assert.match(ds[0].mensagem,/MARIA DE SOUZA cancelou pelo link. O carro GOL1A12 foi liberado/);

 // Cancelar, vencer e inativar fecham o link.
 const x=await r('contrato_link_criar($1,$2,30)',[E,id(1)]);await r('contrato_link_cancelar($1,$2)',[E,x.id]);assert.equal((await abrir(x.token)).situacao,'invalido');
 const y=await r('contrato_link_criar($1,$2,30)',[E,id(1)]);await db.query("update contrato_links set expira_em=now()-interval '1 second' where id=$1",[y.id]);assert.equal((await abrir(y.token)).situacao,'vencido');
 await assert.rejects(()=>reservar(y.token,id(12),'integral'),/venceu/);
 const z=await r('contrato_link_criar($1,$2,30)',[E,id(1)]);await db.query("update clientes set situacao='Inativo' where id=$1",[id(1)]);assert.deepEqual(await abrir(z.token),{situacao:'invalido'});

 // Permissões: sem login só abre, reserva e troca; as tabelas ficam fechadas.
 const f=(await db.query("select p.oid::regprocedure::text f,has_function_privilege('anon',p.oid,'execute') ok from pg_proc p where proname like 'contrato\\_%' order by 1")).rows.filter(v=>v.ok).map(v=>v.f.split('(')[0]).sort();
 assert.deepEqual(f,['contrato_publico_abrir','contrato_publico_desistir','contrato_publico_reservar','contrato_publico_trocar']);
 assert.deepEqual(await q("select has_table_privilege('anon','contrato_links','select') a,has_table_privilege('authenticated','contrato_links','select') b,has_table_privilege('anon','caucao_opcoes','select') c"),{a:false,b:false,c:false});
 console.log('PASS sql: link de contrato (só aprovado, só carro livre, valores fecham, 8 horas, disputa, troca, confirmação e permissões).');
})().catch(e=>{console.error(e);process.exit(1);});
