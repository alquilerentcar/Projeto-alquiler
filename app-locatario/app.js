// App do locatário: entrar com CPF + senha; primeiro acesso com CPF + nascimento + código no e-mail.
// Os dados vêm só pelas funções app_* do banco, que mostram apenas o que é deste locatário.
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.45.4';
const db=createClient('https://xtelzwclrzzlsqjecscl.supabase.co','sb_publishable_37VAv7_GhtRLum-WVwMv0w_EiD0HqZ3',{auth:{storageKey:'alquiler-app-locatario',persistSession:true,autoRefreshToken:true}});
const $=s=>document.querySelector(s);
const telas=['t-entrar','t-cpf','t-senha','t-inicio'];
function mostrar(id){for(const t of telas)$('#'+t).hidden=t!==id;$('#carregando').hidden=true;$('#sair').hidden=id!=='t-inicio';$('#abas').hidden=id!=='t-inicio';document.body.classList.toggle('logado',id==='t-inicio');window.scrollTo(0,0);
 const campo=id==='t-inicio'?null:$('#'+id+' input');if(campo)setTimeout(()=>campo.focus(),50);}
const brl=v=>(Number(v)||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const data=d=>d?String(d).slice(0,10).split('-').reverse().join('/'):'';
const cpfFmt=v=>{const d=String(v).replace(/\D/g,'').slice(0,11);return d.replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d{1,2})$/,'$1-$2');};
for(const i of document.querySelectorAll('input[name=cpf]'))i.addEventListener('input',e=>{e.target.value=cpfFmt(e.target.value);});
for(const b of document.querySelectorAll('[data-ir]'))b.addEventListener('click',()=>mostrar(b.dataset.ir));
// Tema claro/escuro (lembrado no aparelho).
const escuroAgora=()=>{const t=document.documentElement.dataset.tema;return t?t==='escuro':matchMedia('(prefers-color-scheme: dark)').matches;};
function pintarTema(){const e=escuroAgora();$('#tema').innerHTML=e?'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
 document.querySelector('meta[name=theme-color]').content=e?'#0a1124':'#0b1f4d';}
$('#tema').addEventListener('click',()=>{const novo=escuroAgora()?'claro':'escuro';document.documentElement.dataset.tema=novo;try{localStorage.setItem('alquiler-tema',novo);}catch{}pintarTema();});
pintarTema();

async function servidor(corpo){
 let r,j;try{r=await fetch('/api/acesso',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(corpo)});j=await r.json().catch(()=>({}));}
 catch{throw new Error('Sem internet. Confira a conexão e tente de novo.');}
 if(!r.ok)throw new Error(j.error||'Não foi possível concluir. Tente de novo.');return j;}
function enviar(form,fn){form.addEventListener('input',()=>{form.querySelector('.erro').textContent='';});form.addEventListener('submit',async e=>{e.preventDefault();const erro=form.querySelector('.erro'),botao=form.querySelector('button[type=submit]');if(botao.disabled)return;
 erro.textContent='';botao.disabled=true;const texto=botao.textContent;botao.textContent='Aguarde…';
 try{await fn(Object.fromEntries(new FormData(form)));}catch(err){erro.textContent=err.message;}finally{botao.disabled=false;botao.textContent=texto;}});}

let cpfPrimeiroAcesso='';
enviar($('#f-entrar'),async d=>{const r=await servidor({acao:'entrar',cpf:d.cpf,senha:d.senha});await db.auth.setSession(r.sessao);$('#f-entrar').reset();await abrirInicio();});
enviar($('#f-cpf'),async d=>{if(!d.nascimento)throw new Error('Informe a data de nascimento.');
 const r=await servidor({acao:'codigo',cpf:d.cpf,nascimento:d.nascimento});cpfPrimeiroAcesso=d.cpf;
 const onde='o e-mail '+r.email+' (confira também a caixa de spam)';
 $('#senha-sub').textContent=`${r.nome?r.nome+', m':'M'}andamos um código para ${onde}. Ele vale 10 minutos.${r.ja_tem_senha?' A senha nova vai substituir a antiga.':''}`;
 $('#f-senha').reset();mostrar('t-senha');});
enviar($('#f-senha'),async d=>{if(d.senha!==d.senha2)throw new Error('As duas senhas não são iguais.');
 if(String(d.senha).length<12||!/[A-Za-z]/.test(d.senha)||!/\d/.test(d.senha))throw new Error('A senha precisa ter pelo menos 12 caracteres, com letras e números.');
 const r=await servidor({acao:'senha',cpf:cpfPrimeiroAcesso,codigo:d.codigo,senha:d.senha});await db.auth.setSession(r.sessao);$('#f-senha').reset();await abrirInicio();});
$('#sair').addEventListener('click',async()=>{await db.auth.signOut().catch(()=>{});mostrar('t-entrar');});

const el=(tag,cls,texto)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(texto!=null)n.textContent=texto;return n;};
let resumo=null;const carregadas=new Set();
async function abrirInicio(){
 const ent=await db.rpc('app_entrar');if(ent.error){await db.auth.signOut().catch(()=>{});mostrar('t-entrar');$('#f-entrar .erro').textContent=ent.error.message;return;}
 const {data:r,error}=await db.rpc('app_resumo');if(error){mostrar('t-entrar');$('#f-entrar .erro').textContent=error.message;return;}
 resumo=r;carregadas.clear();
 $('#ola').textContent='Olá, '+String(r.locatario?.nome||ent.data.nome||'').split(' ')[0].toLowerCase().replace(/^./,c=>c.toUpperCase())+(r.empresa?' · '+r.empresa:'');
 desenharCarro(r);
 mostrar('t-inicio');abrirAba(sessionStorage.getItem('aba')||'financeiro');}

// ===== Barra de baixo =====
for(const b of document.querySelectorAll('[data-aba]'))b.addEventListener('click',()=>abrirAba(b.dataset.aba));
function abrirAba(nome){if(!['perfil','financeiro','documentos','historico'].includes(nome))nome='financeiro';
 try{sessionStorage.setItem('aba',nome);}catch{}
 for(const b of document.querySelectorAll('[data-aba]')){const on=b.dataset.aba===nome;b.classList.toggle('ativa',on);b.setAttribute('aria-current',on?'page':'false');}
 for(const a of document.querySelectorAll('.aba'))a.hidden=a.id!=='aba-'+nome;window.scrollTo(0,0);
 if(!carregadas.has(nome)){carregadas.add(nome);({perfil:carregarPerfil,financeiro:carregarFinanceiro,documentos:carregarDocumentos,historico:carregarHistorico})[nome]().catch(e=>{carregadas.delete(nome);aviso('#aba-'+nome,e.message);});}}
const aviso=(sel,msg)=>{const n=$(sel);n.prepend(el('p','erro',msg||'Não foi possível carregar. Tente de novo.'));};
async function rpc(nome){const {data,error}=await db.rpc(nome);if(error)throw new Error(/não liberado/i.test(error.message)?error.message:'Não foi possível carregar agora. Puxe para atualizar ou tente de novo.');return data;}

// ===== Arquivos: link temporário pelo servidor do app =====
async function links(itens){const {data:{session}}=await db.auth.getSession();if(!session)throw new Error('Entre de novo no app.');
 let r,j;try{r=await fetch('/api/acesso',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify({acao:'arquivos',itens:itens.map(x=>({bucket:x.bucket,path:x.path}))})});j=await r.json().catch(()=>({}));}
 catch{throw new Error('Sem internet. Confira a conexão.');}
 if(!r.ok)throw new Error(j.error||'Não foi possível abrir.');return j.urls||[];}
async function abrirArquivo(item,botao){const w=window.open('about:blank','_blank');botao.disabled=true;
 try{const [u]=await links([item]);if(!u)throw new Error('Arquivo não disponível. Fale com a locadora.');if(w)w.location.href=u;else location.href=u;}
 catch(e){w?.close();alert(e.message);}finally{botao.disabled=false;}}

// ===== Perfil =====
function desenharCarro(r){const cv=$('#c-veiculo');cv.replaceChildren();cv.hidden=false;if(!r.veiculo){cv.append(el('h2',null,'Seu carro'),el('p','sub','Você não está com carro no momento. Seu histórico, pagamentos e documentos continuam aqui.'));return;}
 cv.append(el('h2',null,'Seu carro'),el('p','grande',[r.veiculo.marca,r.veiculo.modelo].filter(Boolean).join(' ')+' · '+r.veiculo.placa));
 if(r.locacao?.diaria)cv.append(el('p',null,'Diária: '+brl(r.locacao.diaria)));
 if(r.locacao?.inicio)cv.append(el('p','sub','Com você desde '+data(r.locacao.inicio)));
 if(r.veiculo.ultimo_km)cv.append(el('p','sub','Último KM registrado: '+Number(r.veiculo.ultimo_km.km).toLocaleString('pt-BR')+' em '+data(r.veiculo.ultimo_km.leitura_em)));}
const CAMPOS=[['nome_completo','Nome'],['cpf','CPF'],['data_nascimento','Nascimento'],['rg','RG'],['cnh','CNH'],['cnh_validade','Validade da CNH'],['contato_1_numero','Celular'],['email','E-mail'],
 ['endereco','Endereço'],['bairro','Bairro'],['cidade','Cidade'],['cep','CEP'],['profissao','Profissão'],['estado_civil','Estado civil'],['contato_2_responsavel','Contato 2'],['contato_3_responsavel','Contato 3']];
const fmtCampo=(k,v,p)=>{if(['data_nascimento','cnh_validade'].includes(k))return data(v);if(k==='cpf')return cpfFmt(v);
 if(k==='endereco')return [v,p.numero,p.complemento].filter(Boolean).join(', ');if(k==='cidade')return [v,p.uf].filter(Boolean).join(' - ');
 if(k==='contato_2_responsavel'||k==='contato_3_responsavel'){const n=p[k.replace('responsavel','numero')];return [v,n].filter(Boolean).join(' · ');}return String(v);};
async function carregarPerfil(){const p=await rpc('app_perfil')||{};const dl=$('#perfil-dados');dl.replaceChildren();
 for(const [k,rot] of CAMPOS){const v=p[k];if(v==null||v==='')continue;dl.append(el('dt',null,rot),el('dd',null,fmtCampo(k,v,p)));}
 if(!dl.children.length)dl.append(el('dd','sub','Sem dados no cadastro.'));}

// ===== Financeiro: o que está atrasado, o que vence, o que está pagando e o que já pagou =====
const DIAS=['dom','seg','ter','qua','qui','sex','sáb'];
const dataChip=d=>{const [a,m,dd]=String(d).slice(0,10).split('-');const w=new Date(Date.UTC(+a,+m-1,+dd)).getUTCDay();const c=el('div','data');c.append(el('b',null,dd+'/'+m),el('small',null,DIAS[w]));return c;};
const NOME={diaria:'Diária',caucao:'Caução',manutencao:'Manutenção',multa:'Multa',outro:'Outro'};
const ICONE_ALERTA='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/></svg>',ICONE_OK='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg>';
function itemAberto(it,classe,hoje){const li=el('li',classe);const falta=Number(it.valor)-Number(it.recebido);
 const meio=el('div','meio');const t=el('strong',null,it.tipo==='diaria'?'Diária · '+(it.detalhe||''):(it.titulo||NOME[it.tipo]||'Parcela'));
 if(it.parcela&&it.parcelas)t.append(el('span','etiqueta','parcela '+it.parcela+' de '+it.parcelas));
 if(Number(it.multa)>0)t.append(el('span','etiqueta multa','com multa'));
 meio.append(t);
 const sub=[];if(it.tipo!=='diaria'&&it.detalhe)sub.push(it.detalhe);
 if(Number(it.recebido)>0)sub.push('já pagou '+brl(it.recebido)+' de '+brl(it.valor));
 sub.push(it.vencimento<hoje?'venceu em '+data(it.vencimento):it.vencimento===hoje?'vence hoje':'vence em '+data(it.vencimento));
 meio.append(el('span','sub',sub.join(' · ')));
 li.append(dataChip(it.vencimento),meio,el('div','valor-item',brl(falta)));return li;}
function listaCom(titulo,itens,classe,hoje,limite){const box=document.createDocumentFragment();if(!itens.length)return box;
 const total=itens.reduce((s,x)=>s+Number(x.valor)-Number(x.recebido),0);
 const h=el('div','secao');h.append(el('h2',null,titulo),el('span',null,itens.length+(itens.length===1?' item · ':' itens · ')+brl(total)));box.append(h);
 const ul=el('ul','lista');itens.slice(0,limite||itens.length).forEach(it=>ul.append(itemAberto(it,classe,hoje)));box.append(ul);
 if(limite&&itens.length>limite){const b=el('button','secundario mais','Ver todos ('+itens.length+')');b.type='button';b.onclick=()=>{ul.replaceChildren(...itens.map(it=>itemAberto(it,classe,hoje)));b.remove();};box.append(b);}
 return box;}
async function carregarFinanceiro(){const f=await rpc('app_financeiro')||{};const box=$('#fin');box.replaceChildren();
 const hoje=String(f.hoje||'').slice(0,10),aberto=f.aberto||[];const soma=l=>l.reduce((s,x)=>s+Number(x.valor)-Number(x.recebido),0);
 const atraso=aberto.filter(x=>x.vencimento<hoje),deHoje=aberto.filter(x=>x.vencimento===hoje),limite=new Date(Date.parse(hoje+'T12:00:00Z')+7*86400000).toISOString().slice(0,10);
 const proximos=aberto.filter(x=>x.vencimento>hoje),semana=proximos.filter(x=>x.vencimento<=limite);
 // Resumo
 const r=el('div','cartao resumo');r.append(el('span','rotulo','Para ficar em dia hoje'),el('strong','valor',brl(soma(atraso)+soma(deHoje))));
 const pl=el('div','pilulas');const pil=(cls,rot,v)=>{const p=el('div','pilula '+cls);p.append(el('span',null,rot),el('strong',null,v));return p;};
 pl.append(pil(atraso.length?'atraso':'','Em atraso',brl(soma(atraso))),pil('','Vence hoje',brl(soma(deHoje))),pil('','Próximos 7 dias',brl(soma(semana))));r.append(pl);box.append(r);
 const av=el('div','aviso '+(atraso.length?'ruim':'bom'));av.innerHTML=atraso.length?ICONE_ALERTA:ICONE_OK;
 av.append(el('span',null,atraso.length?`Você tem ${atraso.length} pagamento${atraso.length>1?'s':''} atrasado${atraso.length>1?'s':''} (${brl(soma(atraso))}). Fale com a locadora para regularizar.`:(deHoje.length?'Nada atrasado. Só falta o que vence hoje.':'Você está em dia. Obrigado!')));box.append(av);
 box.append(listaCom('Em atraso',atraso,'atrasado',hoje),listaCom('Vence hoje',deHoje,'hoje',hoje),listaCom('Próximos vencimentos',proximos,'',hoje,8));
 // O que está pagando (parcelamentos)
 const planos=f.parcelamentos||[];
 if(planos.length){const h=el('div','secao');h.append(el('h2',null,'O que você está pagando'),el('span',null,planos.length+(planos.length===1?' parcelamento':' parcelamentos')));box.append(h);
  for(const p of planos){const c=el('div','cartao plano');const topo=el('div','plano-topo');const esq=el('div');esq.append(el('strong',null,NOME[p.categoria]||'Parcelamento'),el('div','sub',p.descricao||''));
   const falta=Number(p.total)-Number(p.pago);const dir=el('div','plano-valor');dir.append(el('div',null,brl(falta)),el('div','sub','faltam'));topo.append(esq,dir);c.append(topo);
   const barra=el('div','barra');const i=el('i');i.style.width=Math.min(100,Math.round(Number(p.pago)/Math.max(1,Number(p.total))*100))+'%';barra.append(i);c.append(barra);
   const rod=el('div','plano-rodape');rod.append(el('span',null,`${p.pagas} de ${p.parcelas} parcelas pagas · ${brl(p.pago)} de ${brl(p.total)}`));
   if(p.atrasadas>0)rod.append(el('span','ruim',p.atrasadas+(p.atrasadas>1?' parcelas atrasadas':' parcela atrasada')));
   else if(p.proxima)rod.append(el('span',null,'próxima: '+brl(p.valor_proxima)+' em '+data(p.proxima)));
   c.append(rod);box.append(c);}}
 // Já pago
 const pagos=f.pagos||[];const d=document.createElement('details');d.className='pagos';d.append(el('summary',null,'Ver o que já paguei ('+pagos.length+')'));
 const ul=el('ul','lista');if(!pagos.length)ul.append(el('li','vazio','Nenhum pagamento registrado ainda.'));
 for(const p of pagos){const li=el('li','pago');const meio=el('div','meio');meio.append(el('strong',null,p.tipo==='diaria'?'Diária · '+(p.descricao||''):(NOME[p.tipo]||'Pagamento')),el('span','sub',(p.tipo==='diaria'?'referente a '+data(p.referencia):p.descricao)+' · pago em '+data(p.recebido_em)));
  li.append(dataChip(String(p.recebido_em||p.referencia).slice(0,10)),meio,el('div','valor-item',brl(p.valor)));ul.append(li);}
 d.append(ul);box.append(d);}

// ===== Documentos =====
async function carregarDocumentos(){const d=await rpc('app_documentos')||{};const box=$('#docs');box.replaceChildren();
 const grupo=(titulo,lista,vazio,desc)=>{const c=el('div','cartao');c.append(el('h2',null,titulo));const ul=el('ul','docs');
  if(!lista?.length)ul.append(el('li','vazio',vazio));
  for(const it of lista||[]){const li=el('li');const esq=el('div');esq.append(el('strong',null,it.nome||'Documento'),el('span','sub',desc(it)));
   const b=el('button','secundario','Abrir');b.type='button';b.onclick=()=>abrirArquivo(it,b);li.append(esq,b);ul.append(li);}
  c.append(ul);box.append(c);};
 grupo('Documento do carro',d.veiculo,resumo?.veiculo?'O documento do carro ainda não foi anexado. Peça à locadora.':'Você não está com carro no momento.',it=>[it.tipo==='crlv'?'CRLV':String(it.tipo||'').toUpperCase(),it.validade?'válido até '+data(it.validade):''].filter(Boolean).join(' · '));
 grupo('Minha CNH',d.cnh,'Sua CNH não está anexada no cadastro.',()=>'Foto ou PDF enviado no cadastro');
 grupo('Contratos',d.contratos,'Nenhum contrato disponível.',it=>[it.placa,it.data?'início '+data(it.data):'',it.assinado?'assinado':''].filter(Boolean).join(' · '));
 grupo('Termos',d.termos,'Nenhum termo disponível.',it=>[it.placa,it.data?data(it.data):''].filter(Boolean).join(' · '));}

// ===== Histórico =====
async function carregarHistorico(){const h=await rpc('app_historico')||{};const box=$('#hist');box.replaceChildren();
 const ev=[];
 for(const l of h.locacoes||[])ev.push({quando:l.inicio,titulo:'Contrato · '+(l.veiculo?l.veiculo+' · ':'')+(l.placa||''),sub:'De '+data(l.inicio)+(l.fim?' até '+data(l.fim):' · em andamento')+(l.diaria?' · diária '+brl(l.diaria):''),fotos:l.fotos});
 for(const o of h.ocupacoes||[])ev.push({quando:o.inicio,titulo:'Carro · '+(o.veiculo?o.veiculo+' · ':'')+(o.placa||''),sub:(o.inicio?'De '+data(o.inicio):'')+(o.fim?' até '+data(o.fim):' · em andamento')+(o.diaria?' · diária '+brl(o.diaria):''),fotos:[]});
 for(const t of h.trocas||[])ev.push({quando:t.data,titulo:'Troca de carro · '+data(t.data),sub:[(t.de?.placa||'?')+' → '+(t.para?.placa||'?'),t.tipo==='temporaria'?'temporária':t.tipo==='permanente'?'permanente':'',t.motivo].filter(Boolean).join(' · '),fotos:t.fotos,troca:true});
 ev.sort((a,b)=>String(b.quando||'').localeCompare(String(a.quando||'')));
 if(!ev.length){box.append(el('p','sub centro','Ainda não há histórico.'));return;}
 const ul=el('ul','linha-tempo');
 for(const e of ev){const li=el('li',e.troca?'troca':'');li.append(el('strong',null,e.titulo),el('span','sub',e.sub));
  if(e.fotos?.length){const b=el('button','secundario',`Ver fotos (${e.fotos.length})`);b.type='button';const g=el('div','fotos');
   b.onclick=async()=>{if(g.childElementCount){g.replaceChildren();b.textContent=`Ver fotos (${e.fotos.length})`;return;}b.disabled=true;b.textContent='Carregando…';
    try{const us=await links(e.fotos);e.fotos.forEach((f,i)=>{if(!us[i])return;const a=el('a');a.href=us[i];a.target='_blank';a.rel='noopener';const im=el('img');im.src=us[i];im.alt=f.descricao||'Foto do carro';im.loading='lazy';a.append(im);g.append(a);});
     b.textContent='Esconder fotos';if(!g.childElementCount)g.append(el('p','sub','Fotos indisponíveis.'));}
    catch(err){b.textContent=`Ver fotos (${e.fotos.length})`;alert(err.message);}finally{b.disabled=false;}};
   li.append(b,g);}
  ul.append(li);}
 const c=el('div','cartao');c.append(el('h2',null,'Minha movimentação'),ul);box.append(c);}

(async()=>{const {data:{session}}=await db.auth.getSession();if(session)await abrirInicio();else mostrar('t-entrar');})();
if('serviceWorker' in navigator)navigator.serviceWorker.getRegistrations().then(()=>{}).catch(()=>{});
