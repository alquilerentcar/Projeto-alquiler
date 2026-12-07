import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';
import {requireAuth,bindLogout} from './auth-guard.js';import {minhaTelaInicial} from './tela-inicial.mjs?v=20261127';
import {lerPadrao} from './empresa-padrao.mjs?v=20261207';
const db=createClient('https://xtelzwclrzzlsqjecscl.supabase.co','sb_publishable_37VAv7_GhtRLum-WVwMv0w_EiD0HqZ3');
await requireAuth(db);bindLogout(db);
const c=window.alquilerContext,params=new URLSearchParams(location.search);
// Entrada direta (ex.: depois de trocar de empresa): tela inicial do usuário ou o único módulo.
if(params.has('entrar')&&!c.developer&&c.company?.id){const inicial=await minhaTelaInicial(db,c.company.id);if(inicial){location.replace(inicial);await new Promise(()=>{});}
 if(c.modules.length===1){location.replace(c.modules[0]==='oficina'?'oficina.html?secao=manutencoes':'dashboard.html');await new Promise(()=>{});}}

const MODULOS={locacao:{nome:'Locação',texto:'Cadastros, locações, documentos e financeiro.',url:'dashboard.html',icone:'M5 17h14M6 17l1.5-5h9L18 17M7 20v-3M17 20v-3M8 12l1.5-4h5L16 12'},
 oficina:{nome:'Oficina',texto:'Manutenções, peças, estoque e orçamentos.',url:'oficina.html?secao=manutencoes',icone:'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z'}};
const el=(t,txt,cls)=>{const n=document.createElement(t);if(txt!=null)n.textContent=txt;if(cls)n.className=cls;return n;};
const iniciais=n=>String(n||'').trim().split(/\s+/).filter(w=>w.length>2).slice(0,2).map(w=>w[0]).join('').toUpperCase()||'?';
const marca=id=>{try{return JSON.parse(sessionStorage.getItem('bgsys:brand:'+id)||'null');}catch{return null;}};
const grade=document.querySelector('#em-empresas'),msg=document.querySelector('#module-message'),dica=document.querySelector('#em-dica');
msg.textContent=params.has('acesso')?'Você não possui permissão para essa área.':'';

// Abre a empresa no módulo escolhido, com uma transição curta.
function entrar(empresa,modulo){
 sessionStorage.setItem('bgsys:empresa-id',empresa.id);
 const v=el('div',null,'em-transicao');v.setAttribute('role','status');const b=el('div',null,'em-transicao-caixa');
 b.append(el('span',null,'em-girando'),el('strong','Entrando em '+empresa.nome_fantasia),el('small',MODULOS[modulo].nome));v.append(b);document.body.append(v);
 requestAnimationFrame(()=>v.classList.add('on'));setTimeout(()=>location.assign(MODULOS[modulo].url),260);}

const padrao=await lerPadrao(db);
const empresas=[...(c.companies||[])].sort((a,b)=>(b.id===padrao)-(a.id===padrao)||(b.id===c.company?.id)-(a.id===c.company?.id)||a.nome_fantasia.localeCompare(b.nome_fantasia));
const cartoes=new Map();
for(const e of empresas){
 const card=el('article',null,'em-card');card.dataset.empresa=e.id;
 const topo=el('div',null,'em-card-topo'),av=el('span',null,'em-avatar'),m=marca(e.id);
 if(m?.logo_url){const img=el('img');img.src=m.logo_url;img.alt='';av.classList.add('com-logo');av.append(img);}else av.textContent=iniciais(e.nome_fantasia);
 const nome=el('div',null,'em-nome');nome.append(el('strong',e.nome_fantasia));
 const selos=el('span',null,'em-selos');if(e.id===padrao)selos.append(el('span','Padrão','em-selo padrao'));if(e.id===c.company?.id)selos.append(el('span','Atual','em-selo atual'));nome.append(selos);
 topo.append(av,nome);const mods=el('div',null,'em-mods');mods.append(el('span','Carregando módulos…','em-carregando'));
 card.append(topo,mods);grade.append(card);cartoes.set(e.id,{card,mods});}

// Módulos de cada empresa (licença + permissões do usuário).
await Promise.all(empresas.map(async e=>{const {mods}=cartoes.get(e.id);
 const {data,error}=await db.rpc('acessos_contexto',{p_empresa:e.id});const lista=error||data?.accessDenied?[]:(data.modules||[]).filter(x=>MODULOS[x]);
 mods.replaceChildren();
 if(!lista.length){mods.append(el('span','Nenhum módulo liberado para você nesta empresa.','em-carregando'));return;}
 for(const k of lista){const b=el('button',null,'em-mod');b.type='button';b.dataset.modulo=k;
  b.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${MODULOS[k].icone}"/></svg>`;const t=el('span');t.append(el('strong',MODULOS[k].nome),el('small',MODULOS[k].texto));b.append(t,el('span','→','em-seta'));
  b.setAttribute('aria-label',`${MODULOS[k].nome} em ${e.nome_fantasia}`);b.onclick=()=>entrar(e,k);mods.append(b);}}));
if(empresas.length>1)dica.textContent=padrao?'Você entra direto na empresa marcada como Padrão depois do login. Para trocar, vá em Meu perfil.':'Dica: escolha uma empresa padrão em Meu perfil para entrar direto nela depois do login.';
