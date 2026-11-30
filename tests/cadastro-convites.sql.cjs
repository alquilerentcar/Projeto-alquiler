// Link de cadastro do locatário: código guardado só como resumo, uso único, prazo de 7 dias, campos filtrados,
// arquivos só na pasta do convite, conferência pela empresa e nada visível para outra empresa.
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
 await db.exec(fs.readFileSync(root+'/sql/cadastro_convites.sql','utf8')); // rodar de novo não quebra
 const q=async(s,p)=>(await db.query(s,p)).rows[0];
 assert.equal((await q("select public from storage.buckets where id='cadastro-convites'")).public,false,'arquivos privados');
 // Sem login não cria convite; outra empresa também não.
 await assert.rejects(()=>db.query('select cadastro_convite_criar($1)',[E]),/Sem permissão/);
 await db.exec(`set test.uid='${U}'`);
 await assert.rejects(()=>db.query('select cadastro_convite_criar($1)',[O]),/Sem permissão/);
 const conv=(await q('select cadastro_convite_criar($1,$2,$3) c',[E,' joão victor ','(92) 99123-4567'])).c;
 assert.equal(conv.token.length,64);assert.equal((await q('select count(*)::int n from cadastro_convites where token_hash=$1',[conv.token])).n,0,'código não fica guardado');
 assert.equal((await q('select nome,telefone from cadastro_convites where id=$1',[conv.id])).nome,'JOÃO VICTOR');
 // Página pública.
 await db.exec("set test.uid=''");
 let ab=(await q('select cadastro_publico_abrir($1) a',[conv.token])).a;assert.deepEqual(ab,{situacao:'aberto',id:conv.id,empresa:'ALQUILER RENT A CAR',nome:'JOÃO VICTOR'});
 assert.deepEqual((await q('select cadastro_publico_abrir($1) a',['x'.repeat(64)])).a,{situacao:'invalido'},'código errado não revela nada');
 assert.deepEqual((await q('select cadastro_publico_abrir($1) a',['curto'])).a,{situacao:'invalido'});
 // Upload só na pasta do convite, pastas conhecidas, até 10 arquivos.
 assert.equal((await q('select cadastro_upload_permitido($1) p',[conv.id+'/cnh/a.jpg'])).p,true);
 assert.equal((await q('select cadastro_upload_permitido($1) p',[conv.id+'/outra/a.jpg'])).p,false);
 assert.equal((await q('select cadastro_upload_permitido($1) p',['00000000-0000-0000-0000-000000000099/cnh/a.jpg'])).p,false,'convite que não existe');
 assert.equal((await q('select cadastro_upload_permitido($1) p',['lixo/cnh/a.jpg'])).p,false);
 assert.equal((await q('select cadastro_upload_permitido($1) p',[conv.id+'/cnh/../x.jpg'])).p,false);
 await db.exec(`insert into storage.objects(bucket_id,name) values('cadastro-convites','${conv.id}/cnh/a.jpg'),('cadastro-convites','${conv.id}/rg/b.jpg')`);
 const dados={nome_completo:'JOÃO VICTOR CUNHA',cpf:'529.982.247-25',contato_1_numero:'92991234567',data_nascimento:'1990-05-10',email:'joao@exemplo.com',cep:'69057000',
  empresa_id:'${O}',situacao:'Aprovado',observacoes:'campo que não deve entrar'};
 await assert.rejects(()=>db.query('select cadastro_publico_enviar($1,$2,$3)',[conv.token,{...dados,cpf:''},{cnh:conv.id+'/cnh/a.jpg'}]),/CPF/);
 await assert.rejects(()=>db.query('select cadastro_publico_enviar($1,$2,$3)',[conv.token,dados,{}]),/CNH/);
 await assert.rejects(()=>db.query('select cadastro_publico_enviar($1,$2,$3)',[conv.token,dados,{cnh:'00000000-0000-0000-0000-000000000099/cnh/a.jpg'}]),/Arquivo inválido/,'arquivo de outro convite');
 await assert.rejects(()=>db.query('select cadastro_publico_enviar($1,$2,$3)',[conv.token,dados,{cnh:conv.id+'/cnh/nao-existe.jpg'}]),/Envie de novo/);
 await assert.rejects(()=>db.query('select cadastro_publico_enviar($1,$2,$3)',['y'.repeat(64),dados,{cnh:conv.id+'/cnh/a.jpg'}]),/Link inválido/);
 assert.deepEqual((await q('select cadastro_publico_enviar($1,$2,$3) r',[conv.token,dados,{cnh:conv.id+'/cnh/a.jpg',rg:conv.id+'/rg/b.jpg'}])).r,{enviado:true});
 const salvo=await q('select status,dados,arquivos from cadastro_convites where id=$1',[conv.id]);
 assert.equal(salvo.status,'preenchido');assert.equal(salvo.dados.empresa_id,undefined,'campo de fora não entra');assert.equal(salvo.dados.situacao,undefined);assert.equal(salvo.dados.observacoes,undefined);
 assert.equal(salvo.dados.nome_completo,'JOÃO VICTOR CUNHA');assert.deepEqual(salvo.arquivos,{cnh:conv.id+'/cnh/a.jpg',rg:conv.id+'/rg/b.jpg'});
 // Uso único: não envia de novo e não aceita mais arquivos.
 await assert.rejects(()=>db.query('select cadastro_publico_enviar($1,$2,$3)',[conv.token,dados,{cnh:conv.id+'/cnh/a.jpg'}]),/já foi enviado/);
 assert.equal((await q('select cadastro_upload_permitido($1) p',[conv.id+'/cnh/c.jpg'])).p,false,'depois de enviado, sem upload');
 assert.equal((await q('select cadastro_publico_abrir($1) a',[conv.token])).a.situacao,'enviado');
 // Empresa vê o cadastro aguardando conferência e aprova ligando ao locatário salvo.
 await assert.rejects(()=>db.query('select cadastro_convites_listar($1)',[E]),/Sem permissão/,'sem login não lista');
 await db.exec(`set test.uid='${U}'`);
 let lista=(await q('select cadastro_convites_listar($1) l',[E])).l;assert.equal(lista.length,1);assert.equal(lista[0].status,'preenchido');assert.equal(lista[0].nome,'JOÃO VICTOR CUNHA');
 assert.equal((await q('select cadastro_arquivo_leitura($1) p',[conv.id+'/cnh/a.jpg'])).p,true);
 const CLI=(await q(`insert into clientes(empresa_id,nome_completo) values('${E}','JOÃO VICTOR CUNHA') returning id`)).id,CLIO=(await q(`insert into clientes(empresa_id,nome_completo) values('${O}','X') returning id`)).id;
 await assert.rejects(()=>db.query('select cadastro_convite_aprovar($1,$2,$3)',[E,conv.id,CLIO]),/não encontrado nesta empresa/);
 await db.query('select cadastro_convite_aprovar($1,$2,$3)',[E,conv.id,CLI]);
 assert.equal((await q('select status,cliente_id from cadastro_convites where id=$1',[conv.id])).cliente_id,CLI);
 await assert.rejects(()=>db.query('select cadastro_convite_aprovar($1,$2,$3)',[E,conv.id,CLI]),/não está aguardando/);
 assert.equal((await q('select cadastro_convites_listar($1) l',[E])).l.length,0,'aprovado sai da lista');
 // Vencido: não abre o formulário nem aceita envio; cancelado vira inválido.
 const v=(await q('select cadastro_convite_criar($1) c',[E])).c;await db.query("update cadastro_convites set expira_em=now()-interval '1 day' where id=$1",[v.id]);
 assert.equal((await q('select cadastro_publico_abrir($1) a',[v.token])).a.situacao,'vencido');assert.equal((await q('select cadastro_publico_abrir($1) a',[v.token])).a.id,null);
 await assert.rejects(()=>db.query('select cadastro_publico_enviar($1,$2,$3)',[v.token,dados,{}]),/venceu/);
 assert.equal((await q('select cadastro_convites_listar($1) l',[E])).l[0].status,'vencido');
 const c2=(await q('select cadastro_convite_criar($1) c',[E])).c;await db.query('select cadastro_convite_cancelar($1,$2)',[E,c2.id]);
 assert.equal((await q('select cadastro_publico_abrir($1) a',[c2.token])).a.situacao,'invalido');
 assert.equal((await q('select count(*)::int n from cadastro_convites')).n,3,'nada apagado');
 // Outra empresa não lê os arquivos; tabela fechada para acesso direto.
 await db.exec("set test.uid=''");assert.equal((await q('select cadastro_arquivo_leitura($1) p',[conv.id+'/cnh/a.jpg'])).p,false);
 await db.exec('set role anon');await assert.rejects(()=>db.query('select * from cadastro_convites'),/permission denied/);await db.exec('reset role');
 await db.close();console.log('PASS SQL: link de cadastro (código só como resumo, uso único, prazo, campos filtrados, arquivos na pasta do convite, conferência pela empresa, vencido e cancelado, nada apagado).');
})().catch(e=>{console.error(e);process.exit(1)});
