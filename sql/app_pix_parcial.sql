-- Pix do app: pagamento parcial. O locatário escolhe quanto pagar (de R$ 1,00 até o total que vence até hoje);
-- o valor abate da cobrança mais antiga para a mais nova, e a última pode ficar paga em parte.
-- Diária paga em parte continua com multa se não for quitada até 00:00 (regra de hoje). Pode rodar mais de uma vez.
drop function if exists public.app_pix_preparar();
create or replace function public.app_pix_preparar(p_valor numeric default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.locatario_app_acessos; devido jsonb; v_itens jsonb:='[]'::jsonb; total numeric; quero numeric; resto numeric; i jsonb; v numeric;
 x public.app_pix; email text; nome text;
begin
 a:=public.app_meu_acesso();
 perform pg_advisory_xact_lock(hashtextextended('pix:'||a.cliente_id::text,0));
 devido:=public.app_pix_devido(a.empresa_id,a.cliente_id);
 select round(coalesce(sum((e->>'valor')::numeric),0),2) into total from jsonb_array_elements(devido) e;
 if total<=0 then raise exception 'Você não tem nada para pagar hoje.'; end if;
 quero:=round(coalesce(p_valor,total),2);
 if quero<1 then raise exception 'O valor mínimo do Pix é R$ 1,00.'; end if;
 if quero>total then raise exception 'O valor passa do que vence até hoje (R$ %).',to_char(total,'FM999G990D00'); end if;
 resto:=quero;
 for i in select value from jsonb_array_elements(devido) loop
  exit when resto<=0;
  v:=least(round((i->>'valor')::numeric,2),resto);
  v_itens:=v_itens||jsonb_set(i,'{valor}',to_jsonb(v));resto:=resto-v;
 end loop;
 select * into x from public.app_pix where cliente_id=a.cliente_id and empresa_id=a.empresa_id and status in ('pendente','criando') and valor=quero and itens=v_itens and expira_em>now()+interval '5 minutes' order by criado_em desc limit 1;
 if x.id is null then
  update public.app_pix set status='expirado' where cliente_id=a.cliente_id and status in ('pendente','criando');
  insert into public.app_pix(empresa_id,cliente_id,auth_user_id,valor,itens,expira_em)
  values(a.empresa_id,a.cliente_id,auth.uid(),quero,v_itens,greatest((((now() at time zone 'America/Manaus')::date+1)::timestamp at time zone 'America/Manaus'),now()+interval '31 minutes'))
  returning * into x;
 end if;
 select nullif(trim(c.email),''),c.nome_completo into email,nome from public.clientes c where c.id=a.cliente_id;
 return jsonb_build_object('id',x.id,'valor',x.valor,'total',total,'parcial',x.valor<total,'status',x.status,'expira_em',x.expira_em,'mp_id',x.mp_id,'qr_code',x.qr_code,'qr_base64',x.qr_base64,'link',x.link,
  'quantidade',jsonb_array_length(x.itens),'email',email,'nome',nome);
end $$;
revoke all on function public.app_pix_preparar(numeric) from public,anon;
grant execute on function public.app_pix_preparar(numeric) to authenticated;

select 'Pix parcial pronto' as resultado;
