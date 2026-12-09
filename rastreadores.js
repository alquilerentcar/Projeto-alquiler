// Aba Rastreadores: lista da frota com o estado do rastreador (andando, parado, sem sinal), mapa com todos os carros,
// alertas (locado parado 12h+, manutenção parada 48h+, locado sem sinal) e histórico de localização de um período. Só leitura.
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';
import {requireAuth,bindLogout} from './auth-guard.js';
import {montarLinhas,horas} from './rastreadores-core.mjs?v=20261206';
const db=createClient('https://xtelzwclrzzlsqjecscl.supabase.co','sb_publishable_37VAv7_GhtRLum-WVwMv0w_EiD0HqZ3');
await requireAuth(db);bindLogout(db);
const $=s=>document.querySelector(s),company=window.alquilerContext.company;
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const fmtKm=n=>n==null||!Number.isFinite(Number(n))?'—':Math.round(Number(n)).toLocaleString('pt-BR')+' km';
const agoraLocal=()=>new Date(Date.now()-4*3600000).toISOString().slice(0,16);
const paraApi=v=>String(v||'').replace('T',' ').slice(0,16);
let player=null,trajetoNaTela=false,dados={linhas:[],sobra:[]},clientes=new Map(),selecionada=null,filtroMetrica='',mapa=null,camadaCarros=null,camadaTrajeto=null,carregando=false;
const marcadores=new Map();

function notify(t){$('#toast').textContent=t;$('#toast').classList.add('show');setTimeout(()=>$('#toast').classList.remove('show'),5000);}
async function api(q=''){const r=await fetch('/api/rastreadores'+q);const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'A consulta falhou ('+r.status+').');return j;}

function iniciarMapa(){if(mapa||!window.L)return;mapa=L.map('trk-mapa',{zoomControl:true}).setView([-3.1019,-60.025],11);
 L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap'}).addTo(mapa);
 camadaCarros=L.layerGroup().addTo(mapa);camadaTrajeto=L.layerGroup().addTo(mapa);}

async function carregar(){if(carregando)return;carregando=true;$('#trk-erro').textContent='';$('#trk-atualizar').disabled=true;$('#trk-hora').textContent='Atualizando…';
 try{const [painel,cli,r]=await Promise.all([db.rpc('frota_painel',{p_empresa:company.id}),db.from('clientes').select('id,nome_completo'),api()]);
  if(painel.error)throw new Error(painel.error.message);
  clientes=new Map((cli.data||[]).map(c=>[c.id,c.nome_completo]));
  if(!r.ativo){dados={linhas:[],sobra:[]};desenhar();$('#trk-erro').textContent='A Strategia ainda não está ligada: falta a chave STRATEGIA_API_HASH na Vercel (Production) e o Redeploy.';return;}
  const p=painel.data||{},periodos=p.periodos||[];
  const carros=(p.carros||[]).filter(c=>c.empresa_id===company.id||periodos.some(x=>x.carro_id===c.id&&!x.fim)).sort((a,b)=>String(a.placa).localeCompare(String(b.placa)));
  dados=montarLinhas(carros,periodos,r.veiculos||[]);
  $('#trk-hora').textContent='Atualizado às '+new Date(r.agora||Date.now()).toLocaleTimeString('pt-BR',{timeZone:'America/Manaus',hour:'2-digit',minute:'2-digit'});
  desenhar();
  if(selecionada){const l=dados.linhas.find(x=>x.carro.id===selecionada.carro.id);if(l)mostrarDetalhe(l,false);}
 }catch(e){$('#trk-erro').textContent=e.message||'Não foi possível carregar os rastreadores.';$('#trk-hora').textContent='';}
 finally{carregando=false;$('#trk-atualizar').disabled=false;}}

const quem=l=>l.situacao.cliente_id?clientes.get(l.situacao.cliente_id)||'':'';
function passaFiltro(l){const f=filtroMetrica||$('#trk-filtro').value,b=$('#trk-busca').value.trim().toLowerCase();
 if(f==='alerta'&&!l.alertas.length)return false;if(['andando','parado','offline','sem'].includes(f)&&l.estado.codigo!==f)return false;if(['locado','manutencao'].includes(f)&&l.situacao.codigo!==f)return false;
 if(b&&![l.carro.placa,l.carro.modelo,quem(l),l.veiculo?.nome].some(t=>String(t||'').toLowerCase().includes(b)))return false;return true;}

function desenhar(){const L_=dados.linhas,cont=c=>L_.filter(l=>l.estado.codigo===c).length,alertas=L_.filter(l=>l.alertas.length);
 const met=[['','Carros',L_.length],['andando','Andando',cont('andando')],['parado','Parados',cont('parado')],['offline','Sem sinal',cont('offline')],['sem','Sem rastreador',cont('sem')],['alerta','Com alerta',alertas.length]];
 $('#trk-metricas').replaceChildren(...met.map(([k,t,n])=>{const d=el('div',null,'metric'+(filtroMetrica===k&&k?' on':''));d.dataset.filtro=k;d.append(el('span',t),el('strong',String(n)));d.onclick=()=>{filtroMetrica=filtroMetrica===k?'':k;$('#trk-filtro').value='';desenhar();};return d;}));
 const box=$('#trk-alertas');box.replaceChildren();box.hidden=!alertas.length;
 for(const l of alertas)for(const a of l.alertas){const d=el('div',null,'trk-alerta');d.append(el('b',l.carro.placa),el('span',a.texto),el('small',a.dica));d.onclick=()=>mostrarDetalhe(l,true);box.append(d);}
 const lista=$('#trk-lista');lista.replaceChildren();const vis=L_.filter(passaFiltro);
 if(!vis.length)lista.append(el('p',L_.length?'Nenhum carro com esse filtro.':'Nenhum carro para mostrar.','trk-nota'));
 for(const l of vis){const b=el('button',null,'trk-item'+(selecionada?.carro.id===l.carro.id?' sel':''));b.type='button';b.setAttribute('role','listitem');b.dataset.placa=l.carro.placa;
  const extra=l.estado.codigo==='parado'&&l.veiculo?.parado_seg!=null?' há '+horas(l.veiculo.parado_seg/3600):'';
  b.append(el('span',null,'trk-ponto '+l.estado.codigo),el('strong',`${l.carro.placa} · ${l.carro.modelo||''}`),el('span',l.estado.texto+extra,'trk-selo '+l.estado.codigo),
   el('small',[l.situacao.texto,quem(l)].filter(Boolean).join(' · ')));
  for(const a of l.alertas)b.append(el('span','⚠ '+a.texto,'trk-alerta-tag'));
  b.onclick=()=>mostrarDetalhe(l,true);lista.append(b);}
 desenharMapa(vis);}

function desenharMapa(vis){iniciarMapa();if(!mapa)return;camadaCarros.clearLayers();marcadores.clear();const pts=[];
 // Carro escolhido: só ele no mapa. Com o trajeto na tela, o trajeto ocupa o mapa (sem os outros carros).
 const noMapa=selecionada?(trajetoNaTela?[]:dados.linhas.filter(l=>l.carro.id===selecionada.carro.id)):vis;
 for(const l of noMapa){const v=l.veiculo;if(v?.lat==null||v?.lng==null)continue;
  const cls=l.alertas.length?'alerta':l.estado.codigo;
  const m=L.marker([v.lat,v.lng],{icon:L.divIcon({className:'',html:`<div class="trk-marcador ${cls}">${String(l.carro.placa).slice(-4)}</div>`,iconSize:[30,30],iconAnchor:[15,15]}),title:l.carro.placa});
  m.bindTooltip(`${l.carro.placa} · ${l.estado.texto}`);m.on('click',()=>mostrarDetalhe(l,false));m.addTo(camadaCarros);marcadores.set(l.carro.id,m);pts.push([v.lat,v.lng]);}
 if(!selecionada&&pts.length)mapa.fitBounds(pts,{padding:[30,30],maxZoom:14});}

function verTodos(){pararPlayer();selecionada=null;trajetoNaTela=false;camadaTrajeto?.clearLayers();$('#trk-detalhe').hidden=true;desenhar();}
function pararPlayer(){if(player){player.parar();player=null;}}
function mostrarDetalhe(l,centralizar){const outro=selecionada?.carro.id!==l.carro.id;selecionada=l;if(outro){pararPlayer();trajetoNaTela=false;camadaTrajeto?.clearLayers();}document.querySelectorAll('.trk-item').forEach(b=>b.classList.toggle('sel',b.dataset.placa===l.carro.placa));
 const d=$('#trk-detalhe');d.hidden=false;d.replaceChildren();const v=l.veiculo;
 const cab=el('header'),todos=el('button','← Ver todos os carros','btn btn-quiet trk-todos');todos.type='button';todos.onclick=verTodos;
 cab.append(el('h2',`${l.carro.placa} · ${l.carro.modelo||''}`),el('span',l.estado.texto,'trk-selo '+l.estado.codigo),todos);d.append(cab);
 if(!v){d.append(el('p','Nenhum rastreador da Strategia com essa placa. Confira se a placa está cadastrada no aparelho.','trk-nota'));desenharMapa([]);return;}
 const dados_=el('div',null,'trk-dados'),item=(t,val)=>{const x=el('div');x.append(el('span',t),document.createTextNode(val||'—'));dados_.append(x);};
 item('Situação no sistema',[l.situacao.texto,quem(l)].filter(Boolean).join(' · '));item('Rastreador',v.nome);item('Última comunicação',v.ultima_comunicacao||'');
 item('Velocidade',v.velocidade!=null?Math.round(v.velocidade)+' km/h':'');item('Parado há',v.parado_seg!=null&&l.estado.codigo!=='andando'?horas(v.parado_seg/3600):(v.parado_txt||''));
 item('Ignição',v.ignicao==null?'':v.ignicao?'Ligada':'Desligada');item('KM do rastreador',fmtKm(v.sensor?.km??v.total_distance));
 d.append(dados_);for(const a of l.alertas)d.append(el('div','⚠ '+a.texto+' — '+a.dica,'trk-alerta'));
 if(v.lat!=null){const a=el('a','Abrir no Google Maps');a.href=`https://www.google.com/maps?q=${v.lat},${v.lng}`;a.target='_blank';a.rel='noopener';a.className='btn btn-quiet';d.append(a);}
 // Histórico de localização
 const hist=el('div',null,'trk-hist'),de=el('input'),ate=el('input'),ver=el('button','Ver trajeto','btn btn-primary');ver.type='button';
 de.type=ate.type='datetime-local';de.value=agoraLocal().slice(0,10)+'T00:00';ate.value=agoraLocal();
 const lab=(t,i)=>{const x=el('label',t);x.append(i);return x;};hist.append(lab('De',de),lab('Até',ate),ver);
 const resumo=el('div',null,'trk-resumo');d.append(el('h3','Histórico de localização'),hist,resumo);
 ver.onclick=()=>trajeto(l,paraApi(de.value),paraApi(ate.value),resumo,ver);
 if(outro||centralizar)desenharMapa([]);
 if((outro||centralizar)&&mapa&&v.lat!=null&&!trajetoNaTela)mapa.setView([v.lat,v.lng],15);
 marcadores.get(l.carro.id)?.openTooltip();}

async function trajeto(l,de,ate,resumo,botao){const v=l.veiculo;if(!de||!ate||de>=ate)return notify('Escolha o período (início antes do fim).');pararPlayer();
 botao.disabled=true;resumo.replaceChildren(el('p','Buscando o trajeto na Strategia…','trk-nota'));
 try{const {trajeto:t}=await api(`?veiculo=${encodeURIComponent(v.id)}&de=${encodeURIComponent(de)}&ate=${encodeURIComponent(ate)}`);
  camadaTrajeto.clearLayers();resumo.replaceChildren();
  if(!t.pontos.length){trajetoNaTela=false;desenharMapa([]);resumo.append(el('p','Sem posições nesse período (carro parado o tempo todo ou rastreador sem sinal).','trk-nota'));return;}
  trajetoNaTela=true;desenharMapa([]);
  const linha=L.polyline(t.pontos.map(p=>[p[0],p[1]]),{color:'#2563eb',weight:4,opacity:.85}).addTo(camadaTrajeto);
  L.circleMarker(t.pontos[0].slice(0,2),{radius:7,color:'#fff',weight:2,fillColor:'#10b981',fillOpacity:1}).bindTooltip('Início · '+t.pontos[0][2]).addTo(camadaTrajeto);
  const fim=t.pontos[t.pontos.length-1];L.circleMarker(fim.slice(0,2),{radius:7,color:'#fff',weight:2,fillColor:'#ef4444',fillOpacity:1}).bindTooltip('Fim · '+fim[2]).addTo(camadaTrajeto);
  for(const p of t.paradas)if(p.lat!=null&&p.lng!=null)L.circleMarker([p.lat,p.lng],{radius:5,color:'#fff',weight:1.5,fillColor:'#f59e0b',fillOpacity:1}).bindTooltip(`Parado ${p.duracao||''} · ${p.inicio||''}`).addTo(camadaTrajeto);
  mapa.fitBounds(linha.getBounds(),{padding:[30,30]});
  resumo.append(montarPlayer(l,t.pontos));
  resumo.append(el('p',`Rodou ${t.distancia||fmtKm(t.km)} · andando ${t.tempo_andando||'—'} · parado ${t.tempo_parado||'—'} · velocidade máxima ${t.velocidade_maxima||'—'}`));
  if(t.paradas.length){resumo.append(el('strong',`Paradas (${t.paradas.length})`));const ol=el('ol',null,'trk-paradas');
   for(const p of t.paradas){const li=el('li',`${p.inicio||''} · ${p.duracao||''}`);if(p.lat!=null)li.onclick=()=>mapa.setView([p.lat,p.lng],17);ol.append(li);}resumo.append(ol);}
 }catch(e){resumo.replaceChildren(el('p',e.message||'Não foi possível buscar o trajeto.','trk-nota'));}
 finally{botao.disabled=false;}}

// Reprodução do trajeto como um vídeo: o carro anda pela rota, com hora, velocidade, pausa e barra para avançar/voltar.
function montarPlayer(l,pontos){
 const box=el('div',null,'trk-player'),play=el('button','▶ Reproduzir','btn btn-primary'),barra=el('input'),vel=el('select'),info=el('span','','trk-player-info'),seguir=el('label',null,'trk-seguir'),chk=el('input');
 play.type='button';barra.type='range';barra.min='0';barra.max=String(Math.max(pontos.length-1,0));barra.step='any';barra.value='0';barra.setAttribute('aria-label','Posição no trajeto');
 for(const [s,t] of [['900','Bem devagar (15 min)'],['600','Muito lento (10 min)'],['300','Lento (5 min)'],['120','Médio (2 min)'],['60','Normal (1 min)'],['30','Rápido (30 s)'],['12','Muito rápido (12 s)']])vel.add(new Option(t,s));vel.value='300';
 // Trocar a velocidade no meio não pula: continua do ponto onde está.
 vel.onchange=()=>{ultimo=0;};vel.setAttribute('aria-label','Velocidade da reprodução');
 chk.type='checkbox';chk.checked=true;seguir.append(chk,document.createTextNode(' Seguir o carro'));
 box.append(play,barra,vel,seguir,info);
 const rastro=L.polyline([],{color:'#22d3ee',weight:6,opacity:.95}).addTo(camadaTrajeto);
 const carro=L.marker(pontos[0].slice(0,2),{icon:L.divIcon({className:'',html:`<div class="trk-marcador andando trk-carro-anim">${String(l.carro.placa).slice(-4)}</div>`,iconSize:[30,30],iconAnchor:[15,15]}),zIndexOffset:1000}).addTo(camadaTrajeto);
 let pos=0,rodando=false,raf=0,ultimo=0;
 const ponto=f=>{const i=Math.min(Math.floor(f),pontos.length-1),j=Math.min(i+1,pontos.length-1),k=f-i,a=pontos[i],b=pontos[j];return {lat:a[0]+(b[0]-a[0])*k,lng:a[1]+(b[1]-a[1])*k,i:k<.5?i:j};};
 function mostrar(){const p=ponto(pos),atual=pontos[p.i];carro.setLatLng([p.lat,p.lng]);
  rastro.setLatLngs([...pontos.slice(0,Math.floor(pos)+1).map(x=>[x[0],x[1]]),[p.lat,p.lng]]);barra.value=String(pos);
  info.textContent=`${atual[2]||''}${atual[3]!=null?' · '+Math.round(atual[3])+' km/h':''}`;
  if(chk.checked&&rodando&&!mapa.getBounds().pad(-.2).contains([p.lat,p.lng]))mapa.panTo([p.lat,p.lng],{animate:true});}
 function quadro(ts){if(!rodando)return;const dt=ultimo?(ts-ultimo)/1000:0;ultimo=ts;pos=Math.min(pos+dt*(pontos.length-1)/Number(vel.value),pontos.length-1);mostrar();
  if(pos>=pontos.length-1){pausar();play.textContent='↺ Ver de novo';return;}raf=requestAnimationFrame(quadro);}
 function tocar(){if(pos>=pontos.length-1)pos=0;rodando=true;ultimo=0;play.textContent='⏸ Pausar';raf=requestAnimationFrame(quadro);}
 function pausar(){rodando=false;cancelAnimationFrame(raf);play.textContent='▶ Continuar';}
 play.onclick=()=>rodando?pausar():tocar();
 barra.oninput=()=>{pos=Number(barra.value);mostrar();};
 mostrar();player={parar(){rodando=false;cancelAnimationFrame(raf);},estado:()=>({pos,rodando})};box.dataset.pontos=String(pontos.length);
 return box;}

// Quem recebe o e-mail diário dos alertas (06:00). Sem lista, vai para o e-mail da empresa.
async function abrirEmail(){const dlg=$('#trk-email-dialog'),corpo=$('#trk-email-corpo');corpo.replaceChildren(el('p','Carregando…','trk-nota'));if(!dlg.open)dlg.showModal();
 const {data:c,error}=await db.rpc('rastreador_config_ler',{p_empresa:company.id});
 if(error){corpo.replaceChildren(el('p',error.code==='PGRST202'?'Falta rodar sql/rastreador_avisos.sql no Supabase.':error.message,'trk-nota'));return;}
 corpo.replaceChildren();
 corpo.append(el('p','Todo dia às 06:00 (Manaus) o sistema manda a lista de alertas da tela — locado parado há 12h ou mais, em manutenção parado há 48h ou mais, locado sem sinal — e coloca os mesmos avisos no sino de Notificações. Sem alertas, não manda e-mail.','trk-nota'));
 const area=el('textarea');area.rows=4;area.placeholder='Um e-mail por linha';area.value=(c.emails||[]).join('\n');area.disabled=!c.pode_editar;area.setAttribute('aria-label','E-mails que recebem');
 const lab=el('label','Quem recebe');lab.className='trk-email-lab';lab.append(area);corpo.append(lab);
 const padrao=el('p',(c.emails||[]).length?'':(c.email_empresa?`Lista vazia: vai para o e-mail da empresa (${c.email_empresa}).`:'Lista vazia e a empresa não tem e-mail cadastrado: ninguém recebe.'),'trk-nota');corpo.append(padrao);
 const msg=el('p','','trk-nota'),acoes=el('div',null,'trk-email-acoes');
 if(c.pode_editar){const salvar=el('button','Salvar','btn btn-primary'),agora=el('button','Enviar agora','btn btn-quiet');salvar.type=agora.type='button';
  salvar.onclick=async()=>{salvar.disabled=true;const lista=area.value.split(/[\s,;]+/).map(s=>s.trim()).filter(Boolean);const {data:n,error:er}=await db.rpc('rastreador_config_salvar',{p_empresa:company.id,p_emails:lista});salvar.disabled=false;
   if(er){msg.textContent=er.message;return;}area.value=(n.emails||[]).join('\n');padrao.textContent=(n.emails||[]).length?'':(n.email_empresa?`Lista vazia: vai para o e-mail da empresa (${n.email_empresa}).`:'Lista vazia e a empresa não tem e-mail cadastrado: ninguém recebe.');msg.textContent='Salvo.';};
  agora.onclick=async()=>{agora.disabled=true;msg.textContent='Enviando…';try{const r=await fetch('/api/rastreadores-avisos',{method:'POST'});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'Falhou ('+r.status+').');
   msg.textContent=j.alertas?`${j.alertas} alerta(s) · ${j.emails} e-mail(s) enviado(s).`+(j.erros?.length?' Problemas: '+j.erros.join('; '):''):'Nenhum alerta agora: nada foi enviado.';}catch(e){msg.textContent=e.message;}finally{agora.disabled=false;}};
  acoes.append(salvar,agora);}else corpo.append(el('p','Somente o administrador da empresa altera quem recebe.','trk-nota'));
 corpo.append(acoes,msg);}
$('#trk-email').onclick=abrirEmail;$('#trk-email-fechar').onclick=()=>$('#trk-email-dialog').close();
$('#trk-atualizar').onclick=carregar;$('#trk-busca').oninput=()=>desenhar();$('#trk-filtro').onchange=()=>{filtroMetrica='';desenhar();};
iniciarMapa();await carregar();
// Atualiza sozinho a cada 2 minutos com a aba aberta.
setInterval(()=>{if(!document.hidden)carregar();},120000);
