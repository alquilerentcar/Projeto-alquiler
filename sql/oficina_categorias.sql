-- Categorias do estoque cadastradas pela empresa (Peças, Uso e consumo, Combustíveis, Lubrificantes, Obras...).
-- Antes eram 7 fixas. As 7 entram automaticamente e os itens continuam com a categoria que já tinham.
-- Categoria nunca é apagada: só desativada (some da lista de escolha, o histórico continua certo).
-- Pode rodar mais de uma vez.

create table if not exists public.oficina_categorias(
 id uuid primary key default gen_random_uuid(),
 empresa_id uuid not null references public.empresas(id),
 chave text not null,
 nome text not null check(length(trim(nome)) between 2 and 60),
 ativo boolean not null default true,
 ordem int not null default 100,
 criado_em timestamptz not null default now(),
 unique(empresa_id,chave));
alter table public.oficina_categorias enable row level security;
revoke all on public.oficina_categorias from anon,authenticated;
create unique index if not exists oficina_categorias_nome_unico on public.oficina_categorias(empresa_id,lower(trim(nome)));

-- As 7 que já existiam, para a empresa que ainda não tem nenhuma.
create or replace function public.oficina_categorias_padrao(p_empresa uuid)
returns void language sql security definer set search_path='' as $$
 insert into public.oficina_categorias(empresa_id,chave,nome,ordem)
 select p_empresa,c.chave,c.nome,c.ordem from (values
  ('pecas','Peças',10),('uso_consumo','Uso e consumo',20),('revenda','Revenda',30),('obra','Construção em andamento',40),
  ('limpeza','Material de limpeza',50),('ferramenta','Ferramenta',60),('outros','Outros',990)) c(chave,nome,ordem)
 on conflict(empresa_id,chave) do nothing;
$$;
revoke all on function public.oficina_categorias_padrao(uuid) from public,anon,authenticated;

-- Todas as empresas que já usam o estoque ganham as 7.
select public.oficina_categorias_padrao(e.id) from public.empresas e
 where not exists(select 1 from public.oficina_categorias c where c.empresa_id=e.id);

-- Lista (ativas e desativadas, com quantos itens usam cada uma).
create or replace function public.oficina_categorias_listar(p_empresa uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not public.oficina_acesso(p_empresa) then raise exception using errcode='42501',message='Sem acesso à Oficina.'; end if;
 if not exists(select 1 from public.oficina_categorias where empresa_id=p_empresa) then perform public.oficina_categorias_padrao(p_empresa); end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'chave',c.chave,'nome',c.nome,'ativo',c.ativo,
   'itens',(select count(*) from public.oficina_produtos p where p.empresa_id=p_empresa and p.categoria=c.chave and p.ativo)) order by c.ativo desc,c.ordem,c.nome)
  from public.oficina_categorias c where c.empresa_id=p_empresa),'[]'::jsonb);
end $$;
revoke all on function public.oficina_categorias_listar(uuid) from public,anon;
grant execute on function public.oficina_categorias_listar(uuid) to authenticated;

-- Cadastrar (p_id nulo), renomear ou ativar/desativar.
create or replace function public.oficina_categoria_salvar(p_empresa uuid,p_id uuid,p_nome text,p_ativo boolean default true)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_nome text:=regexp_replace(trim(coalesce(p_nome,'')),'\s+',' ','g'); base text; v_chave text; n int:=1; r public.oficina_categorias;
begin
 if not public.oficina_acesso(p_empresa) then raise exception using errcode='42501',message='Sem acesso à Oficina.'; end if;
 if length(v_nome) not between 2 and 60 then raise exception 'Informe o nome da categoria (2 a 60 letras).'; end if;
 if exists(select 1 from public.oficina_categorias c where c.empresa_id=p_empresa and lower(c.nome)=lower(v_nome) and c.id is distinct from p_id) then
  raise exception 'Já existe uma categoria com esse nome.'; end if;
 if p_id is null then
  base:=nullif(trim(both '_' from regexp_replace(lower(translate(v_nome,'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ','aaaaaeeeeiiiiooooouuuucnAAAAAEEEEIIIIOOOOOUUUUCN')),'[^a-z0-9]+','_','g')),'');
  base:=left(coalesce(base,'categoria'),40);v_chave:=base;
  while exists(select 1 from public.oficina_categorias c where c.empresa_id=p_empresa and c.chave=v_chave) loop n:=n+1;v_chave:=base||'_'||n; end loop;
  insert into public.oficina_categorias(empresa_id,chave,nome,ordem) values(p_empresa,v_chave,v_nome,
   coalesce((select max(ordem) from public.oficina_categorias where empresa_id=p_empresa and ordem<990),0)+10) returning * into r;
 else
  update public.oficina_categorias set nome=v_nome,ativo=coalesce(p_ativo,true) where id=p_id and empresa_id=p_empresa returning * into r;
  if r.id is null then raise exception 'Categoria não encontrada.'; end if;
 end if;
 return to_jsonb(r);
end $$;
revoke all on function public.oficina_categoria_salvar(uuid,uuid,text,boolean) from public,anon;
grant execute on function public.oficina_categoria_salvar(uuid,uuid,text,boolean) to authenticated;

-- O item aceita qualquer categoria ativa da empresa (ou a que ele já tinha, mesmo desativada).
alter table public.oficina_produtos drop constraint if exists oficina_produtos_categoria_check;
do $$
declare def text; antigo text:=$q$ if cat not in ('pecas','uso_consumo','revenda','obra','limpeza','ferramenta','outros') then raise exception 'Escolha a categoria do item.'; end if;$q$;
 novo text:=$q$ perform public.oficina_categorias_padrao(p_empresa); if not exists(select 1 from public.oficina_categorias c where c.empresa_id=p_empresa and c.chave=cat and (c.ativo or cat=atual.categoria)) then raise exception 'Escolha a categoria do item.'; end if;$q$;
begin
 def:=pg_get_functiondef('public.oficina_produto_salvar(uuid,uuid,jsonb)'::regprocedure);
 if position(novo in def)>0 then return; end if;
 if position(antigo in def)=0 then raise exception 'oficina_produto_salvar mudou: conferir a checagem de categoria antes de rodar.'; end if;
 execute replace(def,antigo,novo);
end $$;
-- Garante as categorias antes de salvar o primeiro item de uma empresa nova.
create or replace function public.oficina_categorias_antes_produto() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.oficina_categorias where empresa_id=new.empresa_id) then perform public.oficina_categorias_padrao(new.empresa_id); end if;
 return new;
end $$;
drop trigger if exists oficina_categorias_antes_produto on public.oficina_produtos;
create trigger oficina_categorias_antes_produto before insert on public.oficina_produtos for each row execute function public.oficina_categorias_antes_produto();

select (select count(*) from public.oficina_categorias) categorias,
 (select count(*) from pg_constraint where conname='oficina_produtos_categoria_check') trava_antiga,
 position('oficina_categorias' in pg_get_functiondef('public.oficina_produto_salvar(uuid,uuid,jsonb)'::regprocedure))>0 salvar_usa_lista;
