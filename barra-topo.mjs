// Barra superior da moldura (app.html): recolher menu, logo e nome da empresa, tema (claro/escuro/misto),
// "Informar erro" (chat com o suporte, grava em sistema_relatos) e o usuário (Meu perfil / Sair).
const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!=null)n.textContent=txt;return n;};
const svg=d=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const ICONES={menu:'M4 6h16M4 12h16M4 18h16',sol:'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8',lua:'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',misto:'M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18',chat:'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12zM8 11h.01M12 11h.01M16 11h.01',fechar:'M6 6l12 12M18 6 6 18'};
const TEMAS=[['claro','Claro','sol'],['escuro','Escuro','lua'],['misto','Misto','misto']];
const dataHora=v=>v?new Date(v).toLocaleString('pt-BR',{timeZone:'America/Manaus',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'';
const iniciais=n=>String(n||'').trim().split(/\s+/).filter(Boolean).slice(0,2).map(p=>p[0]).join('').toUpperCase()||'?';

export function iniciarBarraTopo({db,host=document.querySelector('.shell-main'),antes=document.querySelector('#shell-content')}={}){
 if(!host||document.querySelector('.bt'))return null;
 document.documentElement.classList.add('com-barra-topo');
 const barra=el('header','bt');barra.setAttribute('role','banner');
 // Recolher menu
 const recolher=el('button','bt-btn bt-recolher');recolher.type='button';recolher.innerHTML=svg(ICONES.menu);recolher.title='Recolher ou abrir o menu';recolher.setAttribute('aria-label','Recolher ou abrir o menu');
 recolher.onclick=()=>{const celular=matchMedia('(max-width:850px)').matches;document.querySelector(celular?'.mobile-menu-toggle':'.sidebar .menu-recolher')?.click();};
 // Empresa
 const marca=el('div','bt-marca'),logo=el('div','bt-logo'),nome=el('div','bt-nome'),empresa=el('strong',null,'Grupo Alquiler'),sub=el('small',null,'Sistema de gestão');nome.append(empresa,sub);marca.append(logo,nome);
 // Tema
 const temas=el('div','bt-temas');temas.setAttribute('role','group');temas.setAttribute('aria-label','Tema');const pilula=el('span','bt-pilula');temas.append(pilula);
 const botoesTema=TEMAS.map(([v,rot,ic],i)=>{const b=el('button');b.type='button';b.dataset.tema=v;b.innerHTML=svg(ICONES[ic])+`<span>${rot}</span>`;b.title='Tema '+rot.toLowerCase();b.onclick=()=>window.bgTema?.definir(v);temas.append(b);return b;});
 const marcarTema=()=>{const atual=window.bgTema?.atual()||document.documentElement.dataset.tema||'misto';botoesTema.forEach((b,i)=>{const on=b.dataset.tema===atual;b.setAttribute('aria-pressed',String(on));if(on)pilula.style.transform=`translateX(${i*100}%)`;});};
 window.addEventListener('bg-tema',marcarTema);window.addEventListener('storage',e=>{if(e.key?.startsWith('bgsys:tema'))setTimeout(marcarTema,0);});
 // Chat
 const chat=el('button','bt-btn bt-chat');chat.type='button';chat.innerHTML=svg(ICONES.chat);chat.title='Informar erro';chat.setAttribute('aria-label','Informar erro');const bolinha=el('span','bt-bolinha');bolinha.hidden=true;chat.append(bolinha);
 // Usuário
 const usuario=el('div','bt-usuario'),quem=el('button','bt-quem'),avatar=el('span','bt-avatar','?'),nomeUsuario=el('span',null,'');quem.type='button';quem.setAttribute('aria-haspopup','true');quem.setAttribute('aria-expanded','false');quem.append(avatar,nomeUsuario);
 const menu=el('div','bt-menu');menu.hidden=true;const email=el('small');const perfil=el('a',null,'Meu perfil');perfil.href='perfil.html';const empresas=el('a',null,'Empresas e módulos');empresas.href='/modulos';const sair=el('button',null,'Sair');sair.type='button';
 sair.onclick=()=>{const b=document.querySelector('.global-logout');if(b)b.click();else db?.auth.signOut().finally(()=>location.replace('/login'));};
 menu.append(email,perfil,empresas,sair);usuario.append(quem,menu);
 menu.addEventListener("click",e=>{if(e.target.closest("a"))menu.hidden=true;});quem.onclick=e=>{e.stopPropagation();menu.hidden=!menu.hidden;quem.setAttribute('aria-expanded',String(!menu.hidden));};
 document.addEventListener('click',e=>{if(!usuario.contains(e.target)){menu.hidden=true;quem.setAttribute('aria-expanded','false');}});
 barra.append(recolher,marca,el('div','bt-espaco'),temas,chat,usuario);
 // Barra na largura toda (acima do menu lateral); sem a moldura, fica dentro do conteúdo.
 const shell=host.closest('.app-shell');if(shell)shell.before(barra);else host.insertBefore(barra,antes||host.firstChild);marcarTema();

 function contexto(c){if(!c)return;const co=c.company||{},nomeEmpresa=co.nome_fantasia||co.razao_social||'Grupo Alquiler';empresa.textContent=nomeEmpresa;empresa.title=nomeEmpresa;
  const url=String(co.logo_url||'');logo.classList.toggle('com-logo',!!url);logo.style.backgroundImage=url?`url("${url.replace(/"/g,'%22')}")`:'';logo.textContent=url?'':nomeEmpresa.charAt(0).toUpperCase();
  const u=c.user||{};nomeUsuario.textContent=u.nome||'';avatar.textContent=iniciais(u.nome);email.textContent=[u.nome,u.email||u.usuario].filter(Boolean).join(' · ');painel.dev=!!c.developer;}
 window.addEventListener('app-context-ready',e=>contexto(e.detail));

 // ===== Painel do chat =====
 const painel=el('section','bt-painel');painel.hidden=true;painel.setAttribute('aria-label','Informar erro');
 const topo=el('header');const fechar=el('button','bt-btn');fechar.type='button';fechar.innerHTML=svg(ICONES.fechar);fechar.setAttribute('aria-label','Fechar');topo.append(el('strong',null,'Informar erro'),fechar);
 const conversa=el('div','bt-conversa');conversa.setAttribute('aria-live','polite');
 const envio=el('form','bt-envio'),texto=el('textarea');texto.placeholder='Conte o que aconteceu: o que você fez, o que esperava e o que apareceu.';texto.maxLength=4000;texto.setAttribute('aria-label','Descreva o erro');
 const linha=el('div'),aviso=el('small',null,'A tela atual e o navegador vão junto.'),enviar=el('button','btn btn-primary','Enviar');enviar.type='submit';linha.append(aviso,enviar);envio.append(texto,linha);
 painel.append(topo,conversa,envio);document.body.append(painel);
 fechar.onclick=()=>{painel.hidden=true;chat.focus();};
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!painel.hidden)painel.hidden=true;});
 chat.onclick=()=>{painel.hidden=!painel.hidden;if(!painel.hidden){carregar();setTimeout(()=>texto.focus(),50);}};
 const telaAtual=()=>{try{const f=[...document.querySelectorAll('#shell-content iframe')].find(x=>!x.classList.contains('shell-pending')&&x.offsetParent!==null);const l=f?.contentWindow?.location;if(l)return l.pathname+l.search;}catch{}return new URLSearchParams(location.search).get('rota')||location.pathname;};
 const bolha=(cls,txt)=>{const b=el('div','bt-bolha '+cls);b.textContent=txt;return b;};
 function boasVindas(){conversa.append(bolha('sistema','Olá! Encontrou algum erro ou algo estranho no sistema? Conte aqui embaixo o que aconteceu. A gente recebe com a tela em que você está e responde por aqui.'));}
 async function carregar(){conversa.replaceChildren();boasVindas();if(!db)return;
  const {data,error}=await db.rpc('sistema_relatos_listar');if(error){conversa.append(bolha('sistema',error.code==='PGRST202'?'O chat de erros ainda não foi ativado no banco.':'Não foi possível carregar suas mensagens: '+error.message));return;}
  const lista=(data||[]).slice().reverse();let abertos=0;
  for(const r of lista){if(r.status==='aberto')abertos++;
   const b=bolha(r.meu?'eu':'sistema',r.mensagem);const info=el('span','bt-info',[painel.dev&&!r.meu?(r.usuario_nome||'Usuário')+(r.empresa?' · '+r.empresa:''):'',r.tela,dataHora(r.criado_em)].filter(Boolean).join(' · '));
   const tag=el('span','bt-tag'+(r.status==='resolvido'?' ok':''),r.status==='resolvido'?'Resolvido':'Em análise');b.append(info,document.createElement('br'),tag);conversa.append(b);
   if(r.resposta){const resp=el('div','bt-resposta');resp.append(el('b',null,'Suporte · '+dataHora(r.respondido_em)),document.createTextNode(r.resposta));conversa.append(resp);}
   if(painel.dev)conversa.append(blocoDev(r));}
  bolinha.hidden=!painel.dev||!abertos;bolinha.textContent=String(abertos);conversa.scrollTop=conversa.scrollHeight;}
 function blocoDev(r){const box=el('div','bt-dev'),resp=el('textarea');resp.placeholder='Responder…';resp.value=r.resposta||'';resp.setAttribute('aria-label','Resposta do suporte');
  const salvar=(status)=>async()=>{const {error}=await db.rpc('sistema_relato_responder',{p_id:r.id,p_resposta:resp.value,p_status:status});if(error){aviso.textContent=error.message;aviso.className='erro';return;}carregar();};
  const b1=el('button','btn btn-quiet','Responder');b1.type='button';b1.onclick=salvar('aberto');const b2=el('button','btn btn-primary','Responder e resolver');b2.type='button';b2.onclick=salvar('resolvido');box.append(resp,b1,b2);return box;}
 envio.onsubmit=async e=>{e.preventDefault();const msg=texto.value.trim();aviso.className='';if(msg.length<3){aviso.textContent='Escreva o que aconteceu.';aviso.className='erro';return;}
  enviar.disabled=true;enviar.textContent='Enviando…';
  let erros=[];try{erros=JSON.parse(sessionStorage.getItem('bgsys:erros')||'[]');}catch{}
  const detalhes={navegador:navigator.userAgent,tela_tamanho:innerWidth+'x'+innerHeight,tema:document.documentElement.dataset.tema,erros:erros.slice(-10),url:location.href};
  try{const {error}=await db.rpc('sistema_relato_enviar',{p_empresa:window.alquilerContext?.company?.id||null,p_tela:telaAtual(),p_mensagem:msg,p_detalhes:detalhes});
   if(error)throw new Error(error.code==='PGRST202'?'O chat de erros ainda não foi ativado no banco.':error.message);
   texto.value='';aviso.textContent='Recebido! Vamos olhar e responder por aqui.';await carregar();}
  catch(err){aviso.textContent=err.message;aviso.className='erro';}
  finally{enviar.disabled=false;enviar.textContent='Enviar';}};
 texto.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey))envio.requestSubmit();});

 if(window.alquilerContext)contexto(window.alquilerContext);
 return {barra,painel,carregar};
}
