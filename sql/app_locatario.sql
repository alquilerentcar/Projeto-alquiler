-- SQL Editor, papel postgres. Rode depois de levantamento_saldo_inicial.sql.
-- ATENÇÃO: se rodar este arquivo de novo, rode em seguida sql/app_locatario_abas.sql (ele traz as versões novas de app_documentos e app_documento_permitido).
-- Base do aplicativo do locatário (sistema separado, mesmo banco):
-- 1. O administrador escolhe quais locatários entram no app (precisa de CPF, data de nascimento e celular no cadastro).
-- 2. Primeiro acesso (ou "esqueci a senha"): CPF + data de nascimento -> código no WhatsApp e/ou no e-mail do cadastro -> o locatário cria a senha.
--    Quem confere CPF/nascimento/código é o servidor do app (chave de serviço); nada disso fica aberto ao público.
-- 3. Depois ele entra com CPF + senha e só vê os próprios dados, sempre por funções app_*; nenhuma tabela é aberta a ele.
-- 4. Documentos do veículo: lidos de carro_documentos (já existente, do CRLV); esta base não altera essa tabela.
-- Não altera dados existentes. Pode rodar mais de uma vez.
begin;
create table if not exists public.locatario_app_acessos(
 empresa_id uuid not null references public.empresas(id), cliente_id uuid not null references public.clientes(id),
 liberado boolean not null default false, liberado_por uuid, liberado_em timestamptz,
 auth_user_id uuid unique, primeiro_acesso_em timestamptz, ultimo_acesso_em timestamptz, senha_criada_em timestamptz,
 primary key(empresa_id,cliente_id)
);
alter table public.locatario_app_acessos add column if not exists senha_criada_em timestamptz;
alter table public.locatario_app_acessos enable row level security;
revoke all on public.locatario_app_acessos from public,anon,authenticated;
grant select on public.locatario_app_acessos to authenticated;
drop policy if exists app_acessos_equipe on public.locatario_app_acessos;
create policy app_acessos_equipe on public.locatario_app_acessos for select to authenticated using(public.acesso_modulo(empresa_id,'locacao'));

-- Códigos do WhatsApp (só o resumo do código fica guardado) e tentativas, para limitar quem tenta adivinhar.
create table if not exists public.locatario_app_codigos(
 id uuid primary key default gen_random_uuid(), empresa_id uuid not null, cliente_id uuid not null,
 codigo_hash text not null, expira_em timestamptz not null, tentativas int not null default 0, usado_em timestamptz,
 origem_ip text, criado_em timestamptz not null default now(),
 foreign key(empresa_id,cliente_id) references public.locatario_app_acessos(empresa_id,cliente_id));
create index if not exists locatario_app_codigos_cliente on public.locatario_app_codigos(cliente_id,criado_em desc);
create table if not exists public.locatario_app_tentativas(
 id bigint generated always as identity primary key, tipo text not null, cpf_hash text, ip text, ok boolean not null, criado_em timestamptz not null default now());
create index if not exists locatario_app_tentativas_busca on public.locatario_app_tentativas(criado_em desc);
alter table public.locatario_app_codigos enable row level security;
alter table public.locatario_app_tentativas enable row level security;
revoke all on public.locatario_app_codigos,public.locatario_app_tentativas from public,anon,authenticated;

-- ===================== Equipe: liberar locatários =====================
create or replace function public.app_locatarios_lista(p_empresa uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception using errcode='42501',message='Sem permissão.'; end if;
 return coalesce((select jsonb_agg(to_jsonb(q) order by q.liberado desc,q.com_carro desc,q.nome) from (
  with ativos as (
   select l.cliente_id,v.placa from public.locacoes l join public.carros v on v.id=l.carro_id where l.empresa_id=p_empresa and l.status='Ativa'
   union all select p.cliente_id,v.placa from public.frota_periodos p join public.carros v on v.id=p.carro_id where p.empresa_id=p_empresa and p.tipo='locacao' and p.fim is null and p.cliente_id is not null
   union all select f.cliente_id,v.placa from public.frota_levantamento f join public.carros v on v.id=f.carro_id where f.empresa_id=p_empresa and f.ativo and f.cliente_id is not null
  )
  select c.id cliente_id,c.nome_completo nome,c.contato_1_numero celular,
   (select string_agg(distinct a.placa,' · ') from ativos a where a.cliente_id=c.id) placas,exists(select 1 from ativos a where a.cliente_id=c.id) com_carro,
   coalesce(x.liberado,false) liberado,x.liberado_em,(x.auth_user_id is not null) vinculado,x.senha_criada_em,x.ultimo_acesso_em,
   array_remove(array[case when length(regexp_replace(coalesce(c.cpf,''),'\D','','g'))<>11 then 'CPF' end,
    case when c.data_nascimento is null then 'data de nascimento' end,
    case when length(regexp_replace(coalesce(c.contato_1_numero,''),'\D','','g'))<10 and coalesce(to_jsonb(c)->>'email','') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then 'celular ou e-mail' end],null) faltando
  from public.clientes c left join public.locatario_app_acessos x on x.empresa_id=p_empresa and x.cliente_id=c.id
  -- Todos os locatários da empresa (também os antigos, sem carro agora).
  where c.empresa_id=p_empresa and coalesce(to_jsonb(c)->>'tipo_pessoa','PF')<>'PJ'
 ) q),'[]'::jsonb);
end $$;
revoke all on function public.app_locatarios_lista(uuid) from public,anon;
grant execute on function public.app_locatarios_lista(uuid) to authenticated;

create or replace function public.app_locatario_liberar(p_empresa uuid,p_cliente uuid,p_liberado boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.clientes; r public.locatario_app_acessos; v_cpf text;
begin
 if auth.uid() is null or not coalesce(public.acesso_admin_empresa(p_empresa),false) then
  raise exception using errcode='42501',message='Somente o administrador libera o app.';
 end if;
 select * into c from public.clientes where id=p_cliente and empresa_id=p_empresa;
 if c.id is null or p_liberado is null then raise exception 'Locatário não encontrado nesta empresa.'; end if;
 v_cpf:=regexp_replace(coalesce(c.cpf,''),'\D','','g');
 if p_liberado then
  if length(v_cpf)<>11 or c.data_nascimento is null or (length(regexp_replace(coalesce(c.contato_1_numero,''),'\D','','g'))<10 and coalesce(to_jsonb(c)->>'email','') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
   raise exception 'Para liberar o app, o cadastro precisa ter CPF, data de nascimento e celular (WhatsApp) ou e-mail.';
  end if;
  -- O login é pelo CPF: dois cadastros liberados com o mesmo CPF não podem existir.
  if exists(select 1 from public.locatario_app_acessos a join public.clientes o on o.id=a.cliente_id
   where a.liberado and a.cliente_id<>p_cliente and regexp_replace(coalesce(o.cpf,''),'\D','','g')=v_cpf) then
   raise exception 'Já existe outro cadastro liberado no app com este CPF.';
  end if;
 end if;
 insert into public.locatario_app_acessos(empresa_id,cliente_id,liberado,liberado_por,liberado_em)
 values(p_empresa,p_cliente,p_liberado,auth.uid(),now())
 on conflict(empresa_id,cliente_id) do update set liberado=excluded.liberado,liberado_por=excluded.liberado_por,liberado_em=excluded.liberado_em
 returning * into r;
 return jsonb_build_object('liberado',r.liberado,'liberado_em',r.liberado_em,'vinculado',r.auth_user_id is not null);
end $$;
revoke all on function public.app_locatario_liberar(uuid,uuid,boolean) from public,anon;
grant execute on function public.app_locatario_liberar(uuid,uuid,boolean) to authenticated;

-- ===================== Servidor do app (chave de serviço) =====================
create or replace function public.app_hash(p text) returns text language sql immutable set search_path='' as $$select encode(sha256(convert_to(p,'UTF8')),'hex')$$;
revoke all on function public.app_hash(text) from public,anon,authenticated;

-- Limites por hora: 5 erros por CPF, 20 por aparelho/IP.
create or replace function public.app_limite(p_tipo text,p_cpf text,p_ip text)
returns boolean language sql stable security definer set search_path='' as $$
 select (select count(*) from public.locatario_app_tentativas t where t.tipo=p_tipo and not t.ok and t.cpf_hash=public.app_hash(p_cpf) and t.criado_em>now()-interval '1 hour')>=5
  or (p_ip is not null and (select count(*) from public.locatario_app_tentativas t where t.tipo=p_tipo and not t.ok and t.ip=p_ip and t.criado_em>now()-interval '1 hour')>=20)
$$;
revoke all on function public.app_limite(text,text,text) from public,anon,authenticated;

-- Passo 1: CPF + nascimento conferem? Gera o código (6 números, vale 10 minutos) para o servidor mandar no WhatsApp.
create or replace function public.app_codigo_pedir(p_cpf text,p_nascimento date,p_ip text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_cpf text:=regexp_replace(coalesce(p_cpf,''),'\D','','g'); v_ip text:=left(nullif(trim(coalesce(p_ip,'')),''),64);
 n int; a public.locatario_app_acessos; c public.clientes; fone text; mail text; cod text; emp text;
begin
 if length(v_cpf)<>11 or p_nascimento is null then return jsonb_build_object('situacao','nao_confere'); end if;
 perform pg_advisory_xact_lock(hashtextextended('appcod'||v_cpf,0));
 if public.app_limite('codigo',v_cpf,v_ip) then return jsonb_build_object('situacao','limite'); end if;
 select count(*) into n from public.locatario_app_acessos x join public.clientes k on k.id=x.cliente_id and k.empresa_id=x.empresa_id
  where x.liberado and regexp_replace(coalesce(k.cpf,''),'\D','','g')=v_cpf and k.data_nascimento=p_nascimento;
 if n<>1 then
  insert into public.locatario_app_tentativas(tipo,cpf_hash,ip,ok) values('codigo',public.app_hash(v_cpf),v_ip,false);
  return jsonb_build_object('situacao','nao_confere');
 end if;
 select x.* into a from public.locatario_app_acessos x join public.clientes k on k.id=x.cliente_id and k.empresa_id=x.empresa_id
  where x.liberado and regexp_replace(coalesce(k.cpf,''),'\D','','g')=v_cpf and k.data_nascimento=p_nascimento;
 select * into c from public.clientes where id=a.cliente_id;
 fone:=regexp_replace(coalesce(c.contato_1_numero,''),'\D','','g');
 if length(fone) between 10 and 11 then fone:='55'||fone; end if;
 if length(fone) not between 12 and 13 then fone:=null; end if;
 mail:=lower(trim(coalesce(to_jsonb(c)->>'email','')));
 if mail !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then mail:=null; end if;
 if fone is null and mail is null then return jsonb_build_object('situacao','sem_celular'); end if;
 if (select count(*) from public.locatario_app_codigos k where k.cliente_id=a.cliente_id and k.criado_em>now()-interval '1 hour')>=3 then
  return jsonb_build_object('situacao','limite');
 end if;
 insert into public.locatario_app_tentativas(tipo,cpf_hash,ip,ok) values('codigo',public.app_hash(v_cpf),v_ip,true);
 update public.locatario_app_codigos set usado_em=now() where cliente_id=a.cliente_id and usado_em is null;
 cod:=lpad(((('x'||substr(replace(gen_random_uuid()::text,'-',''),1,8))::bit(32)::bigint)%1000000)::text,6,'0');
 insert into public.locatario_app_codigos(empresa_id,cliente_id,codigo_hash,expira_em,origem_ip)
 values(a.empresa_id,a.cliente_id,public.app_hash(a.cliente_id::text||':'||cod),now()+interval '10 minutes',v_ip);
 select coalesce(nullif(nome_fantasia,''),razao_social) into emp from public.empresas where id=a.empresa_id;
 return jsonb_build_object('situacao','enviar','codigo',cod,'telefone',fone,'telefone_final',right(fone,4),'email',mail,
  'email_mascara',case when mail is null then null else left(mail,2)||'***@'||split_part(mail,'@',2) end,
  'primeiro_nome',initcap(split_part(trim(c.nome_completo),' ',1)),'empresa',emp,'ja_tem_senha',a.auth_user_id is not null);
end $$;
revoke all on function public.app_codigo_pedir(text,date,text) from public,anon,authenticated;

-- Passo 2: o código confere? Devolve os dados para o servidor criar (ou trocar) a senha. Até 5 tentativas por código.
create or replace function public.app_codigo_conferir(p_cpf text,p_codigo text,p_ip text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_cpf text:=regexp_replace(coalesce(p_cpf,''),'\D','','g'); k public.locatario_app_codigos; a public.locatario_app_acessos;
begin
 if length(v_cpf)<>11 or coalesce(p_codigo,'') !~ '^[0-9]{6}$' then return jsonb_build_object('situacao','codigo_errado'); end if;
 select x.* into a from public.locatario_app_acessos x join public.clientes c on c.id=x.cliente_id and c.empresa_id=x.empresa_id
  where x.liberado and regexp_replace(coalesce(c.cpf,''),'\D','','g')=v_cpf limit 1;
 if a.cliente_id is null then return jsonb_build_object('situacao','expirado'); end if;
 select * into k from public.locatario_app_codigos where cliente_id=a.cliente_id and usado_em is null and expira_em>now() order by criado_em desc limit 1 for update;
 if k.id is null or k.tentativas>=5 then return jsonb_build_object('situacao','expirado'); end if;
 if k.codigo_hash<>public.app_hash(a.cliente_id::text||':'||p_codigo) then
  update public.locatario_app_codigos set tentativas=tentativas+1 where id=k.id;
  insert into public.locatario_app_tentativas(tipo,cpf_hash,ip,ok) values('conferir',public.app_hash(v_cpf),left(p_ip,64),false);
  return jsonb_build_object('situacao','codigo_errado','restam',greatest(0,4-k.tentativas));
 end if;
 update public.locatario_app_codigos set usado_em=now() where id=k.id;
 return jsonb_build_object('situacao','ok','empresa_id',a.empresa_id,'cliente_id',a.cliente_id,'auth_user_id',a.auth_user_id,
  'email_login','locatario.'||a.cliente_id::text||'@app.grupoalquiler.com.br');
end $$;
revoke all on function public.app_codigo_conferir(text,text,text) from public,anon,authenticated;

-- Passo 3: liga o login criado pelo servidor ao cadastro (ou confirma a troca de senha).
create or replace function public.app_vincular_login(p_empresa uuid,p_cliente uuid,p_auth uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 update public.locatario_app_acessos set auth_user_id=p_auth,primeiro_acesso_em=coalesce(primeiro_acesso_em,now()),senha_criada_em=now()
 where empresa_id=p_empresa and cliente_id=p_cliente and liberado and (auth_user_id is null or auth_user_id=p_auth);
 if not found then raise exception 'Acesso não liberado ou já ligado a outro login.'; end if;
end $$;
revoke all on function public.app_vincular_login(uuid,uuid,uuid) from public,anon,authenticated;

-- Entrar com CPF + senha: o servidor descobre o login interno pelo CPF (com limite de tentativas).
create or replace function public.app_login_cpf(p_cpf text,p_ip text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_cpf text:=regexp_replace(coalesce(p_cpf,''),'\D','','g'); a public.locatario_app_acessos;
begin
 if length(v_cpf)<>11 then return jsonb_build_object('situacao','nao_confere'); end if;
 if public.app_limite('login',v_cpf,left(p_ip,64)) then return jsonb_build_object('situacao','limite'); end if;
 select x.* into a from public.locatario_app_acessos x join public.clientes c on c.id=x.cliente_id and c.empresa_id=x.empresa_id
  where x.liberado and x.auth_user_id is not null and regexp_replace(coalesce(c.cpf,''),'\D','','g')=v_cpf limit 1;
 if a.cliente_id is null then
  insert into public.locatario_app_tentativas(tipo,cpf_hash,ip,ok) values('login',public.app_hash(v_cpf),left(p_ip,64),false);
  return jsonb_build_object('situacao','nao_confere');
 end if;
 return jsonb_build_object('situacao','ok','email_login','locatario.'||a.cliente_id::text||'@app.grupoalquiler.com.br');
end $$;
revoke all on function public.app_login_cpf(text,text) from public,anon,authenticated;

create or replace function public.app_login_resultado(p_cpf text,p_ip text,p_ok boolean)
returns void language sql security definer set search_path='' as $$
 insert into public.locatario_app_tentativas(tipo,cpf_hash,ip,ok) values('login',public.app_hash(regexp_replace(coalesce(p_cpf,''),'\D','','g')),left(p_ip,64),coalesce(p_ok,false))
$$;
revoke all on function public.app_login_resultado(text,text,boolean) from public,anon,authenticated;

do $$begin if exists(select 1 from pg_roles where rolname='service_role') then
 grant execute on function public.app_codigo_pedir(text,date,text),public.app_codigo_conferir(text,text,text),public.app_vincular_login(uuid,uuid,uuid),
  public.app_login_cpf(text,text),public.app_login_resultado(text,text,boolean) to service_role;
end if;end$$;

-- ===================== Base interna (não exposta) =====================
-- Extrato completo de um locatário, usado pela equipe e pelo app.
create or replace function public.locatario_extrato_dados(p_empresa uuid,p_cliente uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'cobrancas',coalesce((select jsonb_agg(to_jsonb(q) order by q.vencimento,q.tipo) from(
   select 'diaria' tipo,b.placa descricao,b.competencia vencimento,b.diaria+b.multa valor,b.multa,
   coalesce((select sum(x.valor) from public.frota_recebimentos x where x.empresa_id=p_empresa and x.grupo_id=b.grupo_id and x.competencia=b.competencia),0) recebido,
   exists(select 1 from public.frota_recebimentos x where x.empresa_id=p_empresa and x.grupo_id=b.grupo_id and x.competencia=b.competencia and x.origem='levantamento') levantamento
   from public.frota_cobrancas b where b.empresa_id=p_empresa and b.cliente_id=p_cliente
   union all
   select d.categoria,d.descricao||' · parcela '||p.numero,p.vencimento,p.valor,0,
   coalesce((select sum(x.valor) from public.cliente_debito_recebimentos x where x.parcela_id=p.id),0),false
   from public.cliente_debito_parcelas p join public.cliente_debitos d on d.id=p.debito_id
   where p.empresa_id=p_empresa and d.cliente_id=p_cliente) q),'[]'::jsonb),
  'pagamentos',coalesce((select jsonb_agg(to_jsonb(q) order by q.recebido_em desc) from(
   select 'diaria' tipo,b.placa descricao,b.competencia referencia,x.valor,coalesce(x.recebido_em,x.criado_em) recebido_em
   from public.frota_recebimentos x join public.frota_cobrancas b on b.empresa_id=x.empresa_id and b.grupo_id=x.grupo_id and b.competencia=x.competencia
   where x.empresa_id=p_empresa and b.cliente_id=p_cliente and x.origem is distinct from 'levantamento'
   union all
   select d.categoria,d.descricao||' · parcela '||p.numero,p.vencimento,x.valor,x.recebido_em
   from public.cliente_debito_recebimentos x join public.cliente_debito_parcelas p on p.id=x.parcela_id join public.cliente_debitos d on d.id=p.debito_id
   where x.empresa_id=p_empresa and d.cliente_id=p_cliente) q),'[]'::jsonb))
$$;
revoke all on function public.locatario_extrato_dados(uuid,uuid) from public,anon,authenticated;

create or replace function public.locatario_extrato(p_empresa uuid,p_cliente uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception using errcode='42501',message='Sem permissão.';end if;
 if not exists(select 1 from public.clientes where id=p_cliente and empresa_id=p_empresa) then raise exception 'Locatário não encontrado nesta empresa.';end if;
 return public.locatario_extrato_dados(p_empresa,p_cliente);
end $$;
revoke all on function public.locatario_extrato(uuid,uuid) from public,anon;
grant execute on function public.locatario_extrato(uuid,uuid) to authenticated;

-- Acesso do locatário logado; recusa quem não foi liberado.
create or replace function public.app_meu_acesso()
returns public.locatario_app_acessos language plpgsql stable security definer set search_path='' as $$
declare r public.locatario_app_acessos;
begin
 select * into r from public.locatario_app_acessos where auth_user_id=auth.uid() and liberado;
 if r.cliente_id is null or auth.uid() is null then raise exception using errcode='42501',message='Acesso ao app não liberado. Fale com a locadora.'; end if;
 return r;
end $$;
revoke all on function public.app_meu_acesso() from public,anon,authenticated;

-- Veículo e locação atuais do locatário: contrato ativo, ocupação da frota ou levantamento.
create or replace function public.app_veiculo_atual(p_empresa uuid,p_cliente uuid)
returns table(origem text,grupo_id uuid,carro_id uuid,diaria numeric,inicio timestamptz,fim timestamptz,locacao_id uuid)
language sql stable security definer set search_path='' as $$
 (select 'contrato',l.id,l.carro_id,l.valor_diaria,l.data_inicio,l.data_fim,l.id from public.locacoes l
  where l.empresa_id=p_empresa and l.cliente_id=p_cliente and l.status='Ativa' order by l.data_inicio desc limit 1)
 union all
 (select 'periodo',p.grupo_id,p.carro_id,p.diaria,p.inicio,null::timestamptz,null::uuid from public.frota_periodos p
  where p.empresa_id=p_empresa and p.cliente_id=p_cliente and p.tipo='locacao' and p.fim is null order by p.inicio desc limit 1)
 union all
 (select 'levantamento',f.id,f.carro_id,coalesce(f.diaria,v.valor_diaria),f.inicio,null::timestamptz,null::uuid
  from public.frota_levantamento f join public.carros v on v.id=f.carro_id
  where f.empresa_id=p_empresa and f.cliente_id=p_cliente and f.ativo order by f.inicio desc nulls last limit 1)
 limit 1
$$;
revoke all on function public.app_veiculo_atual(uuid,uuid) from public,anon,authenticated;

-- ===================== App do locatário (logado) =====================
create or replace function public.app_entrar()
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.locatario_app_acessos;
begin
 if auth.uid() is null then raise exception using errcode='42501',message='Entre com o seu CPF e a sua senha.'; end if;
 select * into r from public.locatario_app_acessos where auth_user_id=auth.uid();
 if r.cliente_id is null or not r.liberado then raise exception using errcode='42501',message='Acesso ao app não liberado. Fale com a locadora.'; end if;
 update public.locatario_app_acessos set ultimo_acesso_em=now() where empresa_id=r.empresa_id and cliente_id=r.cliente_id;
 return jsonb_build_object('nome',(select nome_completo from public.clientes where id=r.cliente_id),
  'empresa',(select coalesce(nullif(nome_fantasia,''),razao_social) from public.empresas where id=r.empresa_id));
end $$;
revoke all on function public.app_entrar() from public,anon;
grant execute on function public.app_entrar() to authenticated;

-- Tela inicial do app: carro, diária, caução, KM e tudo o que tem a pagar.
create or replace function public.app_resumo()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare a public.locatario_app_acessos; v record; l jsonb; hoje date:=(now() at time zone 'America/Manaus')::date; itens jsonb;
begin
 a:=public.app_meu_acesso();
 select * into v from public.app_veiculo_atual(a.empresa_id,a.cliente_id);
 if v.locacao_id is not null then select to_jsonb(x) into l from public.locacoes x where x.id=v.locacao_id; end if;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.vencimento,q.tipo),'[]'::jsonb) into itens from (
  select 'diaria' tipo,'Diária · '||b.placa||case when b.multa>0 then ' (com multa de atraso)' else '' end descricao,
   b.competencia vencimento,b.diaria+b.multa valor,b.multa,
   coalesce((select sum(x.valor) from public.frota_recebimentos x where x.empresa_id=b.empresa_id and x.grupo_id=b.grupo_id and x.competencia=b.competencia),0) recebido
  from public.frota_cobrancas b where b.empresa_id=a.empresa_id and b.cliente_id=a.cliente_id
  union all
  select d.categoria,d.descricao||' · parcela '||p.numero,p.vencimento,p.valor,0,
   coalesce((select sum(x.valor) from public.cliente_debito_recebimentos x where x.parcela_id=p.id),0)
  from public.cliente_debito_parcelas p join public.cliente_debitos d on d.id=p.debito_id
  where p.empresa_id=a.empresa_id and d.cliente_id=a.cliente_id
 ) q where q.valor>q.recebido;
 return jsonb_build_object(
  'hoje',hoje,
  'locatario',(select jsonb_build_object('nome',c.nome_completo,'celular',c.contato_1_numero) from public.clientes c where c.id=a.cliente_id),
  'empresa',(select coalesce(nullif(nome_fantasia,''),razao_social) from public.empresas where id=a.empresa_id),
  'veiculo',(select jsonb_build_object('placa',c.placa,'marca',c.marca,'modelo',c.modelo,'ano',to_jsonb(c)->'ano','cor',to_jsonb(c)->'cor',
   'ultimo_km',(select jsonb_build_object('km',k.km,'leitura_em',k.leitura_em) from public.frota_km k where k.carro_id=c.id order by k.leitura_em desc limit 1))
   from public.carros c where c.id=v.carro_id),
  'locacao',case when v.carro_id is null then null else jsonb_build_object('origem',v.origem,'diaria',v.diaria,'inicio',v.inicio,'fim',v.fim) end,
  'caucao',case when l is null then null else jsonb_build_object('total',l->'valor_caucao','pago_na_saida',l->'valor_caucao_pago','parcela',l->'valor_parcela_caucao') end ||
   coalesce((select jsonb_build_object('em_aberto',sum(p.valor)-sum(coalesce((select sum(x.valor) from public.cliente_debito_recebimentos x where x.parcela_id=p.id),0)),
    'pago_em_parcelas',sum(coalesce((select sum(x.valor) from public.cliente_debito_recebimentos x where x.parcela_id=p.id),0)))
    from public.cliente_debito_parcelas p join public.cliente_debitos d on d.id=p.debito_id
    where d.empresa_id=a.empresa_id and d.cliente_id=a.cliente_id and d.categoria='caucao' having count(*)>0),'{}'::jsonb),
  'a_pagar',jsonb_build_object(
   'vencido',coalesce((select sum((x->>'valor')::numeric-(x->>'recebido')::numeric) from jsonb_array_elements(itens) x where (x->>'vencimento')::date<=hoje),0),
   'a_vencer',coalesce((select sum((x->>'valor')::numeric-(x->>'recebido')::numeric) from jsonb_array_elements(itens) x where (x->>'vencimento')::date>hoje),0),
   'proximo_vencimento',(select min((x->>'vencimento')::date) from jsonb_array_elements(itens) x where (x->>'vencimento')::date>hoje),
   'itens',itens));
end $$;
revoke all on function public.app_resumo() from public,anon;
grant execute on function public.app_resumo() to authenticated;

create or replace function public.app_extrato()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare a public.locatario_app_acessos;
begin
 a:=public.app_meu_acesso();
 return public.locatario_extrato_dados(a.empresa_id,a.cliente_id);
end $$;
revoke all on function public.app_extrato() from public,anon;
grant execute on function public.app_extrato() to authenticated;

-- Contratos do locatário e documentos (não arquivados) do veículo atual; o arquivo é aberto pelo servidor do app.
create or replace function public.app_documentos()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare a public.locatario_app_acessos; v record;
begin
 a:=public.app_meu_acesso();
 select * into v from public.app_veiculo_atual(a.empresa_id,a.cliente_id);
 return jsonb_build_object(
  'contratos',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'tipo',d.tipo,'placa',c.placa,'inicio',l.data_inicio,'bucket','documentos-contratuais','path',d.arquivo_original_path) order by l.data_inicio desc)
   from public.documentos_locacao d join public.locacoes l on l.id=d.locacao_id left join public.carros c on c.id=l.carro_id
   where l.empresa_id=a.empresa_id and l.cliente_id=a.cliente_id and d.arquivo_original_path is not null),'[]'::jsonb),
  'veiculo',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'tipo',d.tipo,'nome',d.nome,'bucket','documentos-veiculos','path',d.arquivo_path) order by d.criado_em desc)
   from public.carro_documentos d where d.carro_id=v.carro_id and d.arquivado_em is null),'[]'::jsonb));
end $$;
revoke all on function public.app_documentos() from public,anon;
grant execute on function public.app_documentos() to authenticated;

-- Usada pelo servidor do app antes de gerar o link temporário: o arquivo é mesmo deste locatário?
create or replace function public.app_documento_permitido(p_bucket text,p_path text)
returns boolean language plpgsql stable security definer set search_path='' as $$
declare a public.locatario_app_acessos; v record;
begin
 a:=public.app_meu_acesso();
 if p_bucket='documentos-contratuais' then
  return exists(select 1 from public.documentos_locacao d join public.locacoes l on l.id=d.locacao_id
   where l.empresa_id=a.empresa_id and l.cliente_id=a.cliente_id and d.arquivo_original_path=p_path);
 elsif p_bucket='documentos-veiculos' then
  select * into v from public.app_veiculo_atual(a.empresa_id,a.cliente_id);
  return exists(select 1 from public.carro_documentos d where d.carro_id=v.carro_id and d.arquivado_em is null and d.arquivo_path=p_path);
 end if;
 return false;
end $$;
revoke all on function public.app_documento_permitido(text,text) from public,anon;
grant execute on function public.app_documento_permitido(text,text) to authenticated;

-- KM informado pelo locatário: entra nas leituras da frota marcado como "app".
create or replace function public.app_informar_km(p_km bigint,p_observacao text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.locatario_app_acessos; v record; ultimo public.frota_km; momento timestamptz:=date_trunc('second',now()); nome text;
begin
 a:=public.app_meu_acesso();
 select * into v from public.app_veiculo_atual(a.empresa_id,a.cliente_id);
 if v.carro_id is null then raise exception 'Você não está com nenhum veículo no momento.'; end if;
 if p_km is null or p_km<0 or p_km>3000000 or length(coalesce(p_observacao,''))>500 then raise exception 'Informe o KM que aparece no painel do carro.'; end if;
 perform pg_advisory_xact_lock(hashtextextended(v.carro_id::text,0));
 select * into ultimo from public.frota_km where carro_id=v.carro_id order by leitura_em desc limit 1;
 if ultimo.id is not null and p_km<ultimo.km then raise exception 'O KM informado é menor que a última leitura (% km). Confira o painel.',ultimo.km; end if;
 if exists(select 1 from public.frota_km where carro_id=v.carro_id and origem='app' and leitura_em>now()-interval '10 minutes') then
  raise exception 'Você acabou de informar o KM. Tente de novo em alguns minutos.';
 end if;
 select nome_completo into nome from public.clientes where id=a.cliente_id;
 insert into public.frota_km(empresa_id,carro_id,leitura_em,km,cliente_id,responsavel,observacoes,criado_por,precisao_data,origem)
 values(a.empresa_id,v.carro_id,momento,p_km,a.cliente_id,nome,nullif(trim(coalesce(p_observacao,'')),''),auth.uid(),'hora','app');
 return jsonb_build_object('km',p_km,'leitura_em',momento,'anterior',ultimo.km);
end $$;
revoke all on function public.app_informar_km(bigint,text) from public,anon;
grant execute on function public.app_informar_km(bigint,text) to authenticated;
notify pgrst,'reload schema';
commit;
select 'Base do app do locatário pronta. Nenhum locatário liberado ainda.' as resultado;
