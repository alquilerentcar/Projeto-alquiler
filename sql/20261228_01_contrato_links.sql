-- Link de contrato: a empresa manda um link para um locatário APROVADO (cliente Ativo). Sem login, ele vê os carros livres,
-- escolhe um e a forma de pagar a caução. O carro fica reservado por 8 horas; se ele não aparecer, volta sozinho para a lista
-- (a reserva vale só até reservado_ate: não depende de rotina agendada). A locação só nasce quando a equipe confirma a
-- chegada e a entrada recebida. A placa nunca aparece na página pública. Só acrescenta; não muda dados existentes.
-- Depende de cadastro_convites.sql (cadastro_hash) e avisos_automaticos.sql. Pode rodar mais de uma vez.
begin;

-- Formas de pagar a caução, por valor de caução. "Integral" existe sempre e não precisa de linha aqui.
create table if not exists public.caucao_opcoes(
 id uuid primary key default gen_random_uuid(),
 empresa_id uuid not null references public.empresas(id),
 valor_caucao numeric(10,2) not null check(valor_caucao>0),
 entrada numeric(10,2) not null check(entrada>0),
 parcela numeric(10,2) not null check(parcela>0),
 ativo boolean not null default true,
 criado_em timestamptz not null default now(),
 unique(empresa_id,valor_caucao,entrada),
 check(entrada+parcela<=valor_caucao));
alter table public.caucao_opcoes enable row level security;
revoke all on public.caucao_opcoes from public,anon,authenticated;
insert into public.caucao_opcoes(empresa_id,valor_caucao,entrada,parcela)
select e.id,v.c,v.e,v.p from public.empresas e
 cross join (values (2500,500,65),(2500,750,35),(2500,1000,25),(5000,1500,25)) v(c,e,p)
where regexp_replace(coalesce(e.cnpj,''),'\D','','g')='54135275000161'
on conflict(empresa_id,valor_caucao,entrada) do nothing;

create table if not exists public.contrato_links(
 id uuid primary key default gen_random_uuid(),
 empresa_id uuid not null references public.empresas(id),
 cliente_id uuid not null references public.clientes(id),
 token_hash text not null unique,
 prazo_dias integer not null check(prazo_dias between 1 and 730),
 status text not null default 'aberto' check(status in ('aberto','reservado','concluido','cancelado')),
 criado_por uuid default auth.uid(),
 criado_em timestamptz not null default now(),
 expira_em timestamptz not null default now()+interval '7 days',
 carro_id uuid references public.carros(id),
 diaria numeric(10,2), caucao numeric(10,2), entrada numeric(10,2),
 parcela numeric(10,2), parcelas integer, ultima_parcela numeric(10,2),
 reservado_em timestamptz, reservado_ate timestamptz,
 reservas_feitas integer not null default 0,
 locacao_id uuid references public.locacoes(id),
 concluido_em timestamptz, concluido_por uuid,
 check(status<>'reservado' or (carro_id is not null and reservado_ate is not null)));
create index if not exists contrato_links_carro on public.contrato_links(carro_id) where status='reservado';
create index if not exists contrato_links_empresa on public.contrato_links(empresa_id,criado_em desc);
alter table public.contrato_links enable row level security;
revoke all on public.contrato_links from public,anon,authenticated;

-- Carro livre de verdade: situação, locação ativa/reservada, período da frota, ocupação informada e reserva pelo link.
create or replace function public.contrato_carro_livre(p_empresa uuid,p_carro uuid,p_link uuid default null)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.carros c where c.id=p_carro and c.empresa_id=p_empresa and c.situacao='Disponível' and c.valor_diaria>0 and c.caucao>0
  and not exists(select 1 from public.locacoes l where l.carro_id=c.id and l.status in ('Ativa','Reservada'))
  and not exists(select 1 from public.frota_periodos p where p.carro_id=c.id and p.fim is null)
  and not exists(select 1 from public.frota_levantamento f where f.carro_id=c.id and f.ativo)
  and not exists(select 1 from public.contrato_links k where k.carro_id=c.id and k.status='reservado' and k.reservado_ate>now() and k.id is distinct from p_link))
$$;
revoke all on function public.contrato_carro_livre(uuid,uuid,uuid) from public,anon,authenticated;

-- Opções de um valor de caução, com a conta pronta. A última parcela ajusta a diferença para fechar no valor exato.
create or replace function public.contrato_opcoes(p_empresa uuid,p_caucao numeric)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_array(jsonb_build_object('id','integral','entrada',p_caucao,'parcela',0,'parcelas',0,'ultima',0))
  ||coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'entrada',x.entrada,'parcela',x.parcela,'parcelas',x.n,'ultima',x.valor_caucao-x.entrada-(x.n-1)*x.parcela) order by x.entrada)
   from (select o.*,ceil((o.valor_caucao-o.entrada)/o.parcela)::integer n from public.caucao_opcoes o where o.empresa_id=p_empresa and o.valor_caucao=p_caucao and o.ativo) x),'[]'::jsonb)
$$;
revoke all on function public.contrato_opcoes(uuid,numeric) from public,anon,authenticated;

-- ===== Empresa =====
create or replace function public.contrato_link_criar(p_empresa uuid,p_cliente uuid,p_dias integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare tok text:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-',''); r public.contrato_links;
begin
 if not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception using errcode='42501',message='Sem permissão.'; end if;
 if p_dias is null or p_dias not between 1 and 730 then raise exception 'Informe o tempo de contrato entre 1 e 730 dias.'; end if;
 perform 1 from public.clientes where id=p_cliente and empresa_id=p_empresa and situacao='Ativo' for update;
 if not found then raise exception 'O link de contrato é só para locatário aprovado e ativo.'; end if;
 if exists(select 1 from public.contrato_links where cliente_id=p_cliente and empresa_id=p_empresa and status='reservado' and reservado_ate>now()) then
  raise exception 'Este locatário já tem um carro reservado. Conclua ou cancele a reserva antes de gerar outro link.'; end if;
 update public.contrato_links set status='cancelado' where cliente_id=p_cliente and empresa_id=p_empresa and status in ('aberto','reservado');
 insert into public.contrato_links(empresa_id,cliente_id,token_hash,prazo_dias) values(p_empresa,p_cliente,public.cadastro_hash(tok),p_dias) returning * into r;
 return jsonb_build_object('id',r.id,'token',tok,'expira_em',r.expira_em);
end $$;
revoke all on function public.contrato_link_criar(uuid,uuid,integer) from public,anon;
grant execute on function public.contrato_link_criar(uuid,uuid,integer) to authenticated;

create or replace function public.contrato_links_listar(p_empresa uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception using errcode='42501',message='Sem permissão.'; end if;
 -- Reserva que passou da hora: o aviso sai de Notificações.
 update public.avisos a set resolvido_em=now() from public.contrato_links k where a.empresa_id=p_empresa and a.tipo='reserva_link' and a.resolvido_em is null
  and k.empresa_id=p_empresa and a.chave like 'reserva_link:'||k.id||':%' and (k.status<>'reservado' or k.reservado_ate<=now());
 return coalesce((select jsonb_agg(jsonb_build_object('id',k.id,'cliente_id',k.cliente_id,'nome',cl.nome_completo,'telefone',cl.contato_1_numero,
   'situacao',case when k.status='reservado' and k.reservado_ate>now() then 'reservado' when k.status='reservado' then 'reserva_vencida' when k.expira_em<=now() then 'vencido' else 'aberto' end,
   'criado_em',k.criado_em,'expira_em',k.expira_em,'reservado_em',k.reservado_em,'reservado_ate',k.reservado_ate,'prazo_dias',k.prazo_dias,
   'placa',c.placa,'carro',concat_ws(' ',c.marca,c.modelo,c.ano,c.cor),'diaria',k.diaria,'caucao',k.caucao,'entrada',k.entrada,'parcela',k.parcela,'parcelas',k.parcelas,'ultima',k.ultima_parcela)
   order by (k.status='reservado' and k.reservado_ate>now()) desc,coalesce(k.reservado_em,k.criado_em) desc)
  from public.contrato_links k join public.clientes cl on cl.id=k.cliente_id left join public.carros c on c.id=k.carro_id and k.status='reservado'
  where k.empresa_id=p_empresa and k.status in ('aberto','reservado') and k.expira_em>now()-interval '1 day'),'[]'::jsonb);
end $$;
revoke all on function public.contrato_links_listar(uuid) from public,anon;
grant execute on function public.contrato_links_listar(uuid) to authenticated;

create or replace function public.contrato_link_cancelar(p_empresa uuid,p_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception using errcode='42501',message='Sem permissão.'; end if;
 update public.contrato_links set status='cancelado' where id=p_id and empresa_id=p_empresa and status in ('aberto','reservado');
 if not found then raise exception 'Link não encontrado ou já concluído.'; end if;
 update public.avisos set resolvido_em=now() where empresa_id=p_empresa and tipo='reserva_link' and resolvido_em is null and chave like 'reserva_link:'||p_id||':%';
end $$;
revoke all on function public.contrato_link_cancelar(uuid,uuid) from public,anon;
grant execute on function public.contrato_link_cancelar(uuid,uuid) to authenticated;

-- O locatário chegou e pagou a entrada: nasce a locação (Reservada), já preenchida. Vistoria e contrato seguem o fluxo de sempre.
-- Chegou depois das 8 horas: ainda dá para confirmar, se o carro continuar livre.
create or replace function public.contrato_link_confirmar(p_empresa uuid,p_id uuid,p_entrada numeric)
returns uuid language plpgsql security definer set search_path='' as $$
declare k public.contrato_links; nova uuid; inicio timestamptz:=date_trunc('minute',now());
begin
 if not coalesce(public.acesso_modulo(p_empresa,'locacao'),false) then raise exception using errcode='42501',message='Sem permissão.'; end if;
 perform pg_advisory_xact_lock(7261002);
 select * into k from public.contrato_links where id=p_id and empresa_id=p_empresa for update;
 if k.id is null or k.status<>'reservado' then raise exception 'Esta reserva não está mais aberta. Atualize a lista.'; end if;
 if p_entrada is distinct from k.entrada then raise exception 'A entrada mudou. Atualize a lista e confira o valor.'; end if;
 if not exists(select 1 from public.clientes where id=k.cliente_id and empresa_id=p_empresa and situacao='Ativo') then raise exception 'O locatário não está ativo.'; end if;
 if not public.contrato_carro_livre(p_empresa,k.carro_id,k.id) then raise exception 'O carro não está mais livre. Cancele esta reserva e gere outro link.'; end if;
 insert into public.locacoes(empresa_id,cliente_id,carro_id,data_inicio,data_fim,prazo_dias,valor_diaria,status,valor_caucao,valor_caucao_pago,saldo_caucao,numero_parcelas_caucao,valor_parcela_caucao,observacoes)
 values(p_empresa,k.cliente_id,k.carro_id,inicio,inicio+make_interval(days=>k.prazo_dias),k.prazo_dias,k.diaria,'Reservada',k.caucao,k.entrada,k.caucao-k.entrada,greatest(1,k.parcelas),k.parcela,'Carro e caução escolhidos pelo locatário no link de contrato.')
 returning id into nova;
 update public.contrato_links set status='concluido',locacao_id=nova,concluido_em=now(),concluido_por=auth.uid() where id=k.id;
 update public.avisos set resolvido_em=now() where empresa_id=p_empresa and tipo='reserva_link' and resolvido_em is null and chave like 'reserva_link:'||k.id||':%';
 return nova;
end $$;
revoke all on function public.contrato_link_confirmar(uuid,uuid,numeric) from public,anon;
grant execute on function public.contrato_link_confirmar(uuid,uuid,numeric) to authenticated;

-- Enquanto a reserva vale, ninguém abre locação desse carro para outra pessoa.
create or replace function public.contrato_link_proteger_carro()
returns trigger language plpgsql security definer set search_path='' as $$
declare k record;
begin
 if new.status<>'Reservada' or (tg_op='UPDATE' and new.carro_id is not distinct from old.carro_id) then return new; end if;
 select cl.nome_completo nome,l.reservado_ate into k from public.contrato_links l join public.clientes cl on cl.id=l.cliente_id
  where l.carro_id=new.carro_id and l.status='reservado' and l.reservado_ate>now() and l.cliente_id<>new.cliente_id limit 1;
 if found then raise exception 'Carro reservado pelo link de contrato para % até %. Cancele a reserva em Locatários para liberar.',k.nome,to_char(k.reservado_ate at time zone 'America/Manaus','DD/MM HH24:MI'); end if;
 return new;
end $$;
revoke all on function public.contrato_link_proteger_carro() from public,anon,authenticated;
drop trigger if exists contrato_link_carro_reservado on public.locacoes;
create trigger contrato_link_carro_reservado before insert or update of carro_id on public.locacoes for each row execute function public.contrato_link_proteger_carro();

-- ===== Página pública (sem login) =====
create or replace function public.contrato_publico_abrir(p_token text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare k public.contrato_links; e record; cl record; base jsonb;
begin
 if coalesce(p_token,'') !~ '^[0-9a-f]{64}$' then return jsonb_build_object('situacao','invalido'); end if;
 select * into k from public.contrato_links where token_hash=public.cadastro_hash(p_token);
 if k.id is null or k.status='cancelado' then return jsonb_build_object('situacao','invalido'); end if;
 select nome_completo,situacao into cl from public.clientes where id=k.cliente_id;
 if cl.situacao is distinct from 'Ativo' then return jsonb_build_object('situacao','invalido'); end if;
 select coalesce(nullif(nome_fantasia,''),razao_social) nome,nullif(regexp_replace(coalesce(telefone,''),'[^0-9]','','g'),'') fone into e from public.empresas where id=k.empresa_id;
 base:=jsonb_build_object('empresa',e.nome,'whatsapp',e.fone,'nome',split_part(trim(cl.nome_completo),' ',1),'prazo_dias',k.prazo_dias);
 if k.status='concluido' then return base||jsonb_build_object('situacao','concluido'); end if;
 if k.status='reservado' and k.reservado_ate>now() then
  return base||jsonb_build_object('situacao','reservado','reservado_ate',k.reservado_ate,'pode_trocar',k.reservas_feitas<3 and k.expira_em>now(),
   'carro',(select jsonb_build_object('marca',c.marca,'modelo',c.modelo,'ano',c.ano,'cor',c.cor) from public.carros c where c.id=k.carro_id),
   'diaria',k.diaria,'caucao',k.caucao,'opcao',jsonb_build_object('entrada',k.entrada,'parcela',k.parcela,'parcelas',k.parcelas,'ultima',k.ultima_parcela));
 end if;
 if k.expira_em<=now() then return base||jsonb_build_object('situacao','vencido'); end if;
 if k.reservas_feitas>=3 then return base||jsonb_build_object('situacao','limite'); end if;
 -- Carros iguais aparecem uma vez só. Sem placa.
 return base||jsonb_build_object('situacao','aberto','reserva_perdida',k.status='reservado','carros',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'marca',x.marca,'modelo',x.modelo,'ano',x.ano,'cor',x.cor,
   'diaria',x.valor_diaria,'caucao',x.caucao,'opcoes',public.contrato_opcoes(k.empresa_id,x.caucao)) order by x.valor_diaria,x.modelo,x.ano desc,x.cor)
  from (select distinct on (c.marca,c.modelo,c.ano,c.cor,c.valor_diaria,c.caucao) c.* from public.carros c
   where c.empresa_id=k.empresa_id and public.contrato_carro_livre(k.empresa_id,c.id,k.id) order by c.marca,c.modelo,c.ano,c.cor,c.valor_diaria,c.caucao,c.id) x),'[]'::jsonb));
end $$;
revoke all on function public.contrato_publico_abrir(text) from public;
grant execute on function public.contrato_publico_abrir(text) to anon,authenticated;

-- Reserva por 8 horas. Os valores vêm do banco, nunca da página; p_diaria e p_caucao só conferem se o cliente viu o preço atual.
create or replace function public.contrato_publico_reservar(p_token text,p_carro uuid,p_opcao text,p_diaria numeric,p_caucao numeric)
returns jsonb language plpgsql security definer set search_path='' as $$
declare k public.contrato_links; c public.carros; o jsonb; cl record; ate timestamptz:=now()+interval '8 hours';
begin
 if coalesce(p_token,'') !~ '^[0-9a-f]{64}$' then raise exception 'Link inválido.'; end if;
 perform pg_advisory_xact_lock(7261002); -- dois clientes não reservam o mesmo carro
 select * into k from public.contrato_links where token_hash=public.cadastro_hash(p_token) for update;
 if k.id is null or k.status='cancelado' then raise exception 'Link inválido.'; end if;
 select nome_completo,situacao into cl from public.clientes where id=k.cliente_id;
 if cl.situacao is distinct from 'Ativo' then raise exception 'Link inválido.'; end if;
 if k.status='concluido' then raise exception 'Esta locação já foi aberta. Fale com a locadora.'; end if;
 if k.expira_em<=now() then raise exception 'Este link venceu. Peça um novo à locadora.'; end if;
 if k.reservas_feitas>=3 then raise exception 'Você já fez 3 reservas por este link. Fale com a locadora.'; end if;
 if k.status='reservado' and k.reservado_ate>now() then raise exception 'Você já tem um carro reservado. Abra o link de novo para ver.'; end if;
 select * into c from public.carros where id=p_carro and empresa_id=k.empresa_id;
 if c.id is null or not public.contrato_carro_livre(k.empresa_id,c.id,k.id) then raise exception 'Este carro acabou de ser reservado. Escolha outro.'; end if;
 if c.valor_diaria is distinct from p_diaria or c.caucao is distinct from p_caucao then raise exception 'O valor deste carro mudou. Abra o link de novo para conferir.'; end if;
 select x into o from jsonb_array_elements(public.contrato_opcoes(k.empresa_id,c.caucao)) x where x->>'id'=p_opcao;
 if o is null then raise exception 'Escolha como pagar a caução.'; end if;
 update public.contrato_links set status='reservado',carro_id=c.id,diaria=c.valor_diaria,caucao=c.caucao,entrada=(o->>'entrada')::numeric,parcela=(o->>'parcela')::numeric,
  parcelas=(o->>'parcelas')::integer,ultima_parcela=(o->>'ultima')::numeric,reservado_em=now(),reservado_ate=ate,reservas_feitas=k.reservas_feitas+1 where id=k.id;
 insert into public.avisos(empresa_id,tipo,chave,nivel,titulo,mensagem,link,cliente_id,carro_id)
 values(k.empresa_id,'reserva_link','reserva_link:'||k.id||':'||(k.reservas_feitas+1),'atencao','Carro reservado pelo link · '||c.placa,
  cl.nome_completo||' reservou '||concat_ws(' ',c.modelo,c.cor)||' até '||to_char(ate at time zone 'America/Manaus','DD/MM "às" HH24:MI')||'. Entrada da caução: R$ '||replace((o->>'entrada')::numeric(10,2)::text,'.',',')||'.',
  'clientes.html',k.cliente_id,c.id) on conflict(empresa_id,chave) do nothing;
 return public.contrato_publico_abrir(p_token);
end $$;
revoke all on function public.contrato_publico_reservar(text,uuid,text,numeric,numeric) from public;
grant execute on function public.contrato_publico_reservar(text,uuid,text,numeric,numeric) to anon,authenticated;

-- O cliente solta o carro para escolher outro.
create or replace function public.contrato_publico_trocar(p_token text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare k public.contrato_links;
begin
 if coalesce(p_token,'') !~ '^[0-9a-f]{64}$' then raise exception 'Link inválido.'; end if;
 select * into k from public.contrato_links where token_hash=public.cadastro_hash(p_token) for update;
 if k.id is null or k.status<>'reservado' then raise exception 'Não há reserva para trocar.'; end if;
 if k.reservas_feitas>=3 or k.expira_em<=now() then raise exception 'Para trocar agora, fale com a locadora.'; end if;
 update public.contrato_links set status='aberto',carro_id=null,reservado_em=null,reservado_ate=null,diaria=null,caucao=null,entrada=null,parcela=null,parcelas=null,ultima_parcela=null where id=k.id;
 update public.avisos set resolvido_em=now() where empresa_id=k.empresa_id and tipo='reserva_link' and resolvido_em is null and chave like 'reserva_link:'||k.id||':%';
 return public.contrato_publico_abrir(p_token);
end $$;
revoke all on function public.contrato_publico_trocar(text) from public;
grant execute on function public.contrato_publico_trocar(text) to anon,authenticated;

-- O cliente desistiu: o carro volta na hora, o link termina e a equipe recebe o aviso.
create or replace function public.contrato_publico_desistir(p_token text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare k public.contrato_links;
begin
 if coalesce(p_token,'') !~ '^[0-9a-f]{64}$' then raise exception 'Link inválido.'; end if;
 select * into k from public.contrato_links where token_hash=public.cadastro_hash(p_token) for update;
 if k.id is null or k.status not in ('aberto','reservado') then raise exception 'Esta reserva não pode mais ser cancelada por aqui. Fale com a locadora.'; end if;
 update public.contrato_links set status='cancelado' where id=k.id;
 update public.avisos set resolvido_em=now() where empresa_id=k.empresa_id and tipo='reserva_link' and resolvido_em is null and chave like 'reserva_link:'||k.id||':%';
 insert into public.avisos(empresa_id,tipo,chave,nivel,titulo,mensagem,link,cliente_id,carro_id)
 select k.empresa_id,'desistencia_link','desistencia_link:'||k.id,'info','Cliente desistiu da reserva',cl.nome_completo||' cancelou pelo link'||coalesce('. O carro '||c.placa||' foi liberado.','.'),'clientes.html',k.cliente_id,k.carro_id
  from public.clientes cl left join public.carros c on c.id=k.carro_id where cl.id=k.cliente_id
 on conflict(empresa_id,chave) do nothing;
 return jsonb_build_object('situacao','desistiu');
end $$;
revoke all on function public.contrato_publico_desistir(text) from public;
grant execute on function public.contrato_publico_desistir(text) to anon,authenticated;

insert into public.sistema_migracoes(codigo) values('20261228_01_contrato_links') on conflict(codigo) do nothing;
commit;
