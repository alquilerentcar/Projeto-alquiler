// Locatários → "App do locatário": a equipe vê quem pode entrar no app e o administrador libera ou bloqueia.
// Para liberar, o cadastro precisa de CPF, data de nascimento e e-mail (o código do primeiro acesso vai por e-mail).
const el=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e;};
const data=v=>v?new Date(v).toLocaleString('pt-BR',{timeZone:'America/Manaus',dateStyle:'short',timeStyle:'short'}):'';
const CSS=`.app-loc-lista{display:grid;gap:8px;margin-top:10px}
.app-loc-item{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:10px 14px;border:1px solid var(--ui-border,#e1e6ef);border-radius:12px;background:#fff}
.app-loc-item.liberado{border-color:#7fd1a6;background:#f3fbf6}
.app-loc-item>div:first-child{display:flex;flex-direction:column;gap:2px;min-width:0}
.app-loc-info{font-size:12.5px;color:var(--ui-muted,#5b6577)}
.app-loc-falta{font-size:12.5px;color:#b42318;font-weight:600}
.app-loc-busca{width:100%;box-sizing:border-box;padding:10px;border:1px solid #cfd6e2;border-radius:10px}`;
export function situacaoApp(x){
 if(x.liberado&&x.senha_criada_em)return 'Liberado · senha criada em '+data(x.senha_criada_em)+(x.ultimo_acesso_em?' · último acesso '+data(x.ultimo_acesso_em):'');
 if(x.liberado)return 'Liberado · ainda não fez o primeiro acesso';
 return x.vinculado?'Bloqueado':'Não liberado';}
export function montarAppLocatario({supabase,company,botaoHost,notify}){
 if(!document.getElementById('app-loc-css')){const s=el('style');s.id='app-loc-css';s.textContent=CSS;document.head.append(s);}
 const abrir=el('button',null,'btn btn-quiet');abrir.innerHTML='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-3px;margin-right:6px"><path d="M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18h2"/></svg>App do locatário';abrir.type='button';abrir.id='app-locatario-button';botaoHost.after(abrir);
 const dlg=el('dialog',null,'client-dialog app-loc-dialog');document.body.append(dlg);
 let itens=[];
 async function carregar(){const {data:l,error}=await supabase.rpc('app_locatarios_lista',{p_empresa:company.id});if(error)throw error;itens=l||[];}
 function desenhar(lista,busca){
  lista.replaceChildren();const q=busca.value.trim().toLowerCase();
  const vis=itens.filter(x=>!q||String(x.nome||'').toLowerCase().includes(q)||String(x.placas||'').toLowerCase().includes(q)||String(x.celular||'').replace(/\D/g,'').includes(q.replace(/\D/g,'')||'#'));
  if(!vis.length)lista.append(el('p','Nenhum locatário encontrado.','app-loc-info'));
  for(const x of vis){const linha=el('div',null,'app-loc-item'+(x.liberado?' liberado':'')),info=el('div');
   info.append(el('strong',x.nome||'Sem nome'),el('span',[x.placas||(x.com_carro===false?'sem carro agora':''),situacaoApp(x)].filter(Boolean).join(' · '),'app-loc-info'));
   if(!x.liberado&&x.faltando?.length)info.append(el('span','Falta no cadastro: '+x.faltando.join(', '),'app-loc-falta'));
   const b=el('button',x.liberado?'Bloquear':'Liberar no app',x.liberado?'btn btn-quiet':'btn btn-primary');b.type='button';b.disabled=!x.liberado&&Boolean(x.faltando?.length);
   b.onclick=async()=>{if(x.liberado&&!await (window.bgConfirmar||confirm)(`Bloquear o app para ${x.nome}? Ele não consegue mais entrar até ser liberado de novo.`))return;
    b.disabled=true;const {error}=await supabase.rpc('app_locatario_liberar',{p_empresa:company.id,p_cliente:x.cliente_id,p_liberado:!x.liberado});
    if(error){notify(error.message,true);b.disabled=false;return;}
    notify(x.liberado?'App bloqueado.':'Liberado. No primeiro acesso, ele usa CPF + data de nascimento e recebe um código no e-mail.');await carregar();desenhar(lista,busca);};
   linha.append(info,b);lista.append(linha);}}
 abrir.onclick=async()=>{dlg.replaceChildren();const head=el('div',null,'dialog-header'),corpo=el('div',null,'dialog-body'),fechar=el('button','Fechar','btn btn-quiet');fechar.type='button';fechar.onclick=()=>dlg.close();
  head.append(el('h2','App do locatário'),fechar);
  const busca=el('input',null,'app-loc-busca');busca.type='search';busca.placeholder='Buscar por nome, placa ou celular';busca.setAttribute('aria-label','Buscar locatário');
  const lista=el('div',null,'app-loc-lista');lista.append(el('p','Carregando…','app-loc-info'));
  corpo.append(el('p','Aparecem todos os locatários, também os antigos (sem carro agora). Só entra no app quem estiver liberado aqui. No primeiro acesso, o locatário informa CPF e data de nascimento, recebe um código no e-mail do cadastro e cria a senha. Depois entra com CPF e senha e vê o que tem a pagar.','section-note'),busca,lista);
  dlg.append(head,corpo);if(!dlg.open)dlg.showModal();
  try{await carregar();desenhar(lista,busca);busca.oninput=()=>desenhar(lista,busca);}catch(e){lista.replaceChildren(el('p',/function|schema cache|PGRST202/i.test(e.message||'')?'O app do locatário ainda não foi ativado no banco (sql/app_locatario.sql).':e.message,'app-loc-falta'));}};
 return {abrir};}
