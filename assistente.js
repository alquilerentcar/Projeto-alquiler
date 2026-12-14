import {parseClientText,cleanClientDraft} from './assistente-texto.mjs';
import {showAction} from './assistente-actions.mjs?v=20261214';
import {intakeLabels,attachmentKinds,mergeIntake,saveIntake} from './assistente-intake.mjs';
import {getAuthenticatedClient} from './auth-guard.js';
const db=await getAuthenticatedClient();
const page = document.body.dataset.page || location.pathname.replace(/\W/g, '');
const {data:identity,error:identityError}=await db.auth.getSession();
if(identityError||!identity?.session?.user?.id)throw new Error('Entre novamente para usar o assistente.');
const conversationScope=identity.session.user.id+':'+(window.alquilerContext.company?.id||'plataforma');
const key='alquiler-assistente-historico:v2:'+conversationScope;
const openKey='alquiler-assistente-aberto:v2:'+conversationScope;
// Old histories had no account owner and cannot be safely assigned to this user.
try{Object.keys(sessionStorage).filter(k=>k.startsWith('alquiler-assistente-historico:')&&!k.startsWith('alquiler-assistente-historico:v2:')).forEach(k=>sessionStorage.removeItem(k));sessionStorage.removeItem('alquiler-assistente-aberto');}catch{}
db.auth.onAuthStateChange((event,session)=>{if(!session||session.user.id!==identity.session.user.id){document.querySelector('.ai-root')?.remove();try{sessionStorage.removeItem(key);sessionStorage.removeItem(openKey);}catch{}}});
let history = [];
try { history = JSON.parse(sessionStorage.getItem(key) || '[]'); if (!Array.isArray(history)) history = []; } catch { history = []; }

const root = document.createElement('div');
root.className = 'ai-root';
root.innerHTML = `<button class="ai-launch" type="button" aria-label="Abrir assistente" aria-controls="ai-floating-panel" aria-expanded="false">✦ <span>RECRUTA</span></button>
  <section id="ai-floating-panel" class="ai-panel" aria-label="RECRUTA" hidden>
    <header class="ai-header"><div><strong>RECRUTA</strong><small class="ai-company">Empresa</small></div><button class="ai-close" type="button" aria-label="Fechar">×</button></header>
    <div class="ai-messages" role="log" aria-live="polite"></div>
    <div class="ai-setup" hidden><strong>Assistente indisponível</strong><span>A integração precisa ser configurada pelo administrador do sistema.</span></div>
    <div class="ai-actions"><label class="ai-file-button"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-3px;margin-right:6px"><path d="M21 11l-8.5 8.5a5 5 0 0 1-7-7L14 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 7"/></svg> Anexar documentos<input class="ai-file" type="file" multiple accept="application/pdf,image/jpeg,image/png,image/webp" hidden></label></div>
    <form class="ai-form"><input class="ai-input" type="text" maxlength="12000" placeholder="Pergunte sobre os cadastros…" aria-label="Mensagem ao assistente"><button type="submit" aria-label="Enviar mensagem">➤</button></form>
    <small class="ai-footnote">Documentos e consultas são enviados ao provedor de IA configurado somente quando você solicita.</small>
  </section>`;
document.body.append(root);
root.querySelector('.ai-company').textContent=window.alquilerContext.company?.nome_fantasia||'Grupo Alquiler · Selecione uma empresa';
const panel = root.querySelector('.ai-panel');
const launch = root.querySelector('.ai-launch');
const messages = root.querySelector('.ai-messages');
const input = root.querySelector('.ai-input');
const fileInput = root.querySelector('.ai-file');
const sendButton = root.querySelector('.ai-form button');
const setup = root.querySelector('.ai-setup');

function saveHistory() { sessionStorage.setItem(key, JSON.stringify(history.slice(-12))); }
function addMessage(role, content, persist = true) {
  const node = document.createElement('div');
  node.className = `ai-message ai-${role}`;
  node.textContent = content;
  messages.append(node);
  messages.scrollTop = messages.scrollHeight;
  if (persist) { history.push({role: role === 'user' ? 'user' : 'assistant', content}); history = history.slice(-12); saveHistory(); }
  return node;
}
if (history.length) history.forEach(item => addMessage(item.role === 'user' ? 'user' : 'bot', item.content, false));
else addMessage('bot', 'Olá! Posso buscar clientes e preparar cadastros pelos dados escritos ou por documentos anexados. Envie nome, CPF e os demais dados; depois confira e confirme o cadastro.');

function toggle(open) { panel.hidden = !open; launch.setAttribute('aria-expanded', String(open)); sessionStorage.setItem(openKey, String(open)); if (open) input.focus(); }
launch.addEventListener('click', () => toggle(panel.hidden));
root.querySelector('.ai-close').addEventListener('click', () => {toggle(false);launch.focus();});
root.addEventListener('keydown',event=>{if(event.key==='Escape'&&!panel.hidden){toggle(false);launch.focus();}});
if (sessionStorage.getItem(openKey) === 'true') toggle(true);

async function post(url, data) {
  const response = await fetch(url, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data)});
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error || 'Não foi possível concluir a solicitação.'),{status:response.status,retryAfterSeconds:result.retryAfterSeconds});
  return result;
}

let aiProvider='gemini',chatBusy=false,cooldownUntil=0;
function releaseChat(){if(chatBusy)return;const remaining=Math.ceil((cooldownUntil-Date.now())/1000);input.disabled=sendButton.disabled=remaining>0;sendButton.title=remaining>0?'Aguarde '+remaining+' segundos.':'';if(remaining>0)setTimeout(releaseChat,1000);}
async function refreshStatus() {
  try {
    const response = await fetch('/api/assistente/status');
    const status = await response.json();
    aiProvider=status.provider||'gemini';
    const assistantName=String(status.name||'RECRUTA').trim().slice(0,60)||'RECRUTA';
    launch.querySelector('span').textContent=assistantName;
    launch.setAttribute('aria-label','Abrir '+assistantName);
    panel.setAttribute('aria-label',assistantName);
    root.querySelector('.ai-header strong').textContent=assistantName;
    setup.hidden = Boolean(status.active);
    setup.querySelector('strong').textContent='Assistente indisponível';
    setup.querySelector('span').textContent='A integração central precisa ser configurada pela Grupo Alquiler. Você não precisa informar uma chave.';
    root.querySelector('.ai-footnote').textContent='Documentos são enviados à '+(aiProvider==='groq'?'Groq':'Gemini')+' quando você solicita.';
    input.disabled = sendButton.disabled = !status.active;
  } catch { setup.hidden = false; }
}
refreshStatus();

root.querySelector('.ai-form').addEventListener('submit', async event => {
  event.preventDefault();
  if(!window.alquilerContext.company?.id){addMessage('bot','Selecione uma empresa na aba Módulos antes de consultar ou cadastrar dados.',false);return;}
  const message = input.value.trim(); if (!message&&!queuedFiles.length) return;
  if(queuedFiles.length){if(intakeBusy)return;addMessage('user',(message||'Ler os documentos anexados')+'\nAnexos: '+queuedFiles.map(file=>file.name).join(', '));input.value='';await readQueuedFiles(message);return;}
  const structured=parseClientText(message);if(structured){addMessage('user',message);input.value='';prepareTextIntake(structured);return;}
  const command=message.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  if(intakeReview&&!/fornecedor|oficina|manuten[cç][aã]o|contrato|loca[cç][aã]o|ve[ií]culo|carro|modelo|documento|recibo|distrato|termo/i.test(message)&&/^(?:(?:pode|quero|vamos|por favor)\s+)?(?:cadastrar|cadastre|salvar|salve|criar|crie)\b/.test(command)){
    addMessage('user',message);input.value='';await commitIntake();return;
  }
  chatBusy=true;const prior = history.slice(-8);
  addMessage('user', message); input.value = ''; input.disabled = sendButton.disabled = true;
  const pending = addMessage('bot', 'Pensando…', false);
  try { const result = await post('/api/assistente/conversar', {message, history: prior, page}); pending.remove(); addMessage('bot', result.reply || 'Não consegui formular uma resposta.'); if(result.action?.tipo==='cliente')prepareTextIntake(cleanClientDraft(result.action.draft));else if(result.action)await showAction({action:result.action,db,context:window.alquilerContext,host:messages,notify:text=>addMessage('bot',text),userId:identity.session.user.id}); }
  catch (error) { pending.remove();addMessage('bot',error.message,false);if(error.status===429){input.value=message;if(Number(error.retryAfterSeconds)>0)cooldownUntil=Date.now()+Math.min(86400,Number(error.retryAfterSeconds))*1000;}}
  finally {chatBusy=false;releaseChat();if(!input.disabled)input.focus();}
});

let intakeTextDraft=null,intakeRecords=[],intakeReview=null,intakeSaved={},intakeBusy=false,queuedFiles=[];
const queuedHost=document.createElement('div');queuedHost.className='ai-pending-attachments';root.querySelector('.ai-actions').append(queuedHost);
function renderQueuedFiles(){queuedHost.replaceChildren();for(const file of queuedFiles){const row=document.createElement('div'),name=document.createElement('span'),remove=document.createElement('button');name.textContent=file.name;remove.type='button';remove.textContent='×';remove.setAttribute('aria-label','Remover anexo '+file.name);remove.disabled=intakeBusy;remove.onclick=()=>{queuedFiles=queuedFiles.filter(item=>item!==file);renderQueuedFiles();};row.append(name,remove);queuedHost.append(row);}if(queuedFiles.length){const note=document.createElement('small');note.textContent='Prontos para enviar. Escreva sua orientação e clique em Enviar.';queuedHost.append(note);}}
const intakeCompany=window.alquilerContext.company?.id||'plataforma';
function intakeReadReview(){const draft={};for(const field of Object.keys(intakeLabels)){const control=intakeReview?.querySelector(`[name="${field}"]`);if(control)draft[field]=control.value;}return draft;}
function prepareTextIntake(result){if(intakeBusy){addMessage('bot','Aguarde a leitura ou gravação em andamento.',false);return;}if(intakeSaved.clientId){addMessage('bot','Conclua ou descarte os anexos do cadastro já salvo antes de preparar outra pessoa.',false);return;}intakeTextDraft=result.draft;intakeReview?.remove();intakeReview=null;showIntakeReview();for(const warning of result.warnings||[])addMessage('bot',warning,false);addMessage('bot','Dados preparados. Confira os campos e clique em Cadastrar cliente ou escreva “pode cadastrar”. Anexos são opcionais.',false);}
function showIntakeReview(){
 const edited=Object.fromEntries([...(intakeReview?.querySelectorAll('input[data-user-edited="true"]')||[])].map(input=>[input.name,input.value]));intakeReview?.remove();
 const fields=mergeIntake([...intakeRecords,...(intakeTextDraft?[{file:{name:'Mensagem informada'},draft:intakeTextDraft}]:[])]),form=document.createElement('form');form.className='ai-intake';form.noValidate=true;
 const title=document.createElement('strong');title.textContent=intakeRecords.length?'Confira os dados e os anexos':'Confira o cadastro pelos dados informados';form.append(title);
 const info=document.createElement('p');info.textContent='Empresa: '+window.alquilerContext.company.nome_fantasia+'. Campos ausentes podem ser preenchidos abaixo. Os documentos anexados ficam em armazenamento privado.';form.append(info);
 for(const record of intakeRecords){const box=document.createElement('div');box.className='ai-intake-file';const name=document.createElement('strong');name.textContent=record.file.name;const select=document.createElement('select');select.setAttribute('aria-label','Tipo do arquivo '+record.file.name);select.add(new Option('Escolha o tipo de documento',''));for(const [kind,value] of Object.entries(attachmentKinds))select.add(new Option(value.label,kind));select.value=record.kind||'';select.onchange=()=>{record.kind=select.value;showIntakeReview();};box.append(name,select);const summary=document.createElement('small');summary.textContent=Object.entries(record.draft||{}).filter(([,v])=>v).map(([key,value])=>(intakeLabels[key]||key)+': '+value).join(' · ')||'Leitura indisponível: preencha os campos manualmente.';box.append(summary);if(record.warnings?.length){const warning=document.createElement('p');warning.textContent=record.warnings.join(' ');box.append(warning);}const original=document.createElement('a');original.textContent='Abrir documento original para conferir';record.originalUrl||=URL.createObjectURL(record.file);original.href=record.originalUrl;original.target='_blank';original.rel='noopener';box.append(original);const remove=document.createElement('button');remove.type='button';remove.textContent='Remover arquivo';remove.onclick=()=>{intakeRecords=intakeRecords.filter(item=>item!==record);if(record.originalUrl)URL.revokeObjectURL(record.originalUrl);showIntakeReview();};box.append(remove);form.append(box);}
 const contactGroups=new Map();
 for(const field of Object.keys(intakeLabels)){
  const label=document.createElement('label'),caption=document.createElement('span');caption.textContent=intakeLabels[field];const control=document.createElement('input');control.name=field;control.maxLength=200;control.autocomplete='off';control.value=Object.hasOwn(edited,field)?edited[field]:fields[field]?.length>1?'':fields[field]?.[0]?.value||'';if(Object.hasOwn(edited,field))control.dataset.userEdited='true';control.addEventListener('input',()=>control.dataset.userEdited='true');label.append(caption,control);
  if(fields[field]?.length>1){const warning=document.createElement('small');warning.textContent='Valores diferentes nos documentos. Escolha ou corrija:';const select=document.createElement('select');select.add(new Option('Escolher dado',''));for(const item of fields[field])select.add(new Option(item.value+' — '+item.source,item.value));select.onchange=()=>{control.value=select.value;control.dataset.userEdited='true';};label.append(warning,select);control.dataset.conflict='true';}
  const contact=field.match(/^contato_([1-4])_(numero|responsavel)$/);if(contact){let group=contactGroups.get(contact[1]);if(!group){group=document.createElement('fieldset');group.className='ai-contact-group';const legend=document.createElement('legend');legend.textContent='Contato '+contact[1];group.append(legend);contactGroups.set(contact[1],group);form.append(group);}caption.textContent=contact[2]==='numero'?'Número com DDD':'Responsável (nome e vínculo)';control.setAttribute('aria-label',intakeLabels[field]);if(contact[2]==='numero'){control.type='tel';control.inputMode='tel';}group.append(label);}else form.append(label);
 }
 const submit=document.createElement('button');submit.type='submit';submit.className='ai-review';submit.textContent=intakeSaved.clientId?'Concluir anexos pendentes':intakeRecords.length?'Cadastrar e anexar documentos':'Cadastrar cliente';form.append(submit);
 const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Descartar cadastro em preparação';cancel.onclick=()=>{intakeTextDraft=null;for(const record of intakeRecords)if(record.originalUrl)URL.revokeObjectURL(record.originalUrl);intakeRecords=[];intakeSaved={};form.remove();intakeReview=null;};form.append(cancel);
 form.addEventListener('submit',event=>{event.preventDefault();commitIntake();});intakeReview=form;messages.append(form);messages.scrollTop=messages.scrollHeight;
}
async function commitIntake(){
 if(queuedFiles.length)return addMessage('bot','Você tem arquivos ainda não enviados. Envie a mensagem com os anexos antes de concluir o cadastro.',false);
 if(intakeBusy)return addMessage('bot','Aguarde a leitura ou gravação em andamento.',false);
 if(!intakeRecords.length&&!intakeTextDraft)return addMessage('bot','Envie nome, CPF e os demais dados por escrito, ou anexe os documentos, para preparar o cadastro.',false);
 const draft=intakeReadReview();
 for(const control of intakeReview.querySelectorAll('input[data-conflict]'))if(!control.value.trim())return addMessage('bot','Confira os valores diferentes antes de cadastrar: '+intakeLabels[control.name]+'.',false);
 intakeBusy=true;fileInput.disabled=true;intakeReview.querySelectorAll('input,select,button').forEach(control=>control.disabled=true);
 const progress=addMessage('bot',intakeRecords.length?'Salvando o cadastro e os documentos originais…':'Salvando o cadastro…',false);
 try{
  const result=await saveIntake(db,intakeCompany,draft,intakeRecords,intakeSaved);progress.remove();
  addMessage('bot',(result.created?'Cliente cadastrado':'Cadastro existente localizado e campos vazios completados')+': '+result.client.nome_completo+(intakeRecords.length?'. Documentos vinculados ao cadastro.':'. Cadastro salvo com os dados informados; nenhum documento anexado.')+(result.skipped.length?' Anexos anteriores preservados: '+result.skipped.join(', ')+'. Os arquivos novos desses tipos não foram substituídos.':''),false);
  const link=document.createElement('a');link.href='/cadastros/clientes';link.textContent='Ver cadastro em Clientes';link.className='ai-review';messages.append(link);
  intakeTextDraft=null;for(const record of intakeRecords)if(record.originalUrl)URL.revokeObjectURL(record.originalUrl);intakeRecords=[];intakeSaved={};intakeReview.remove();intakeReview=null;
 }catch(error){progress.remove();addMessage('bot',(intakeSaved.clientId?'O cadastro já foi salvo. Parte dos anexos pode estar vinculada. Corrija o problema e clique em Concluir anexos pendentes; não será criado outro cliente. ':'Não foi possível cadastrar. ')+(error.message||'Falha na gravação.'),false);if(intakeReview){intakeReview.querySelectorAll('input,select,button').forEach(control=>control.disabled=false);if(intakeSaved.clientId)intakeReview.querySelector('button[type=submit]').textContent='Concluir anexos pendentes';}}
 finally{intakeBusy=false;fileInput.disabled=false;}
}
function fileAsDataUrl(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('Falha ao ler o arquivo.'));reader.readAsDataURL(file);});}
async function intakeExtraction(file,instruction=''){
 const dataUrl=await fileAsDataUrl(file);let images,textLayer='';
 if(aiProvider==='groq'&&file.type==='application/pdf'){
  const {getDocument,GlobalWorkerOptions}=await import('./pdfjs/pdf.mjs');GlobalWorkerOptions.workerSrc=new URL('./pdfjs/pdf.worker.mjs',import.meta.url).href;
  const task=getDocument({data:new Uint8Array(await file.arrayBuffer()),useSystemFonts:true});
  try{const pdf=await task.promise;if(pdf.numPages>3)throw Error('Envie um PDF de até três páginas para leitura. O original pode ser anexado com preenchimento manual.');images=[];
   for(let i=1;i<=pdf.numPages;i++){const page=await pdf.getPage(i);const content=await page.getTextContent();textLayer+=content.items.map(item=>item.str+(item.hasEOL?'\n':' ')).join('')+'\n';const base=page.getViewport({scale:1}),viewport=page.getViewport({scale:Math.min(2,2200/Math.max(base.width,base.height))}),canvas=document.createElement('canvas');canvas.width=viewport.width;canvas.height=viewport.height;await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;images.push(canvas.toDataURL('image/jpeg',.9));canvas.width=canvas.height=0;}
  }finally{await task.destroy();}
 }
 return post('/api/assistente/extrair',{instruction,textLayer,filename:file.name,mime:images?'image/jpeg':file.type,dataUrl:images?images[0]:dataUrl,...(images?{images}:{})});
}
fileInput.addEventListener('change',()=>{
 const files=Array.from(fileInput.files);fileInput.value='';if(!files.length||intakeBusy)return;
 if(intakeRecords.length+queuedFiles.length+files.length>3)return addMessage('bot','Envie até três arquivos por vez: CNH, RG e comprovante, ou o CRLV do carro.',false);
 if(files.some(file=>!['application/pdf','image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024))return addMessage('bot','Use PDF, JPG, PNG ou WebP de até 8 MB por arquivo.',false);
 queuedFiles.push(...files);renderQueuedFiles();input.focus();
});
async function readQueuedFiles(instruction){
 const files=queuedFiles;queuedFiles=[];intakeBusy=true;fileInput.disabled=true;input.disabled=sendButton.disabled=true;renderQueuedFiles();
 if(intakeReview)intakeReview.querySelectorAll('input,select,button').forEach(control=>control.disabled=true);
 const progress=addMessage('bot','Lendo '+files.length+' documento(s)…',false);
 try{for(let fileIndex=0;fileIndex<files.length;fileIndex++){const file=files[fileIndex],record={file,draft:{},kind:''};intakeRecords.push(record);try{const result=await intakeExtraction(file,instruction);if(result.documentType==='crlv'){intakeRecords.pop();addMessage('bot',file.name+': é o documento de um veículo. Confira o cadastro do carro abaixo.',false);await showAction({action:{tipo:'carro',veiculo:result.vehicle||{},arquivo:file},db,context:window.alquilerContext,host:messages,notify:text=>addMessage('bot',text),userId:identity.session.user.id});continue;}record.draft=result.draft||{};record.warnings=result.warnings||[];record.kind=attachmentKinds[result.documentType]?result.documentType:'';}catch(error){addMessage('bot',file.name+': '+error.message,false);if(error.status===429){intakeRecords.pop();queuedFiles=files.slice(fileIndex).concat(queuedFiles);renderQueuedFiles();if(Number(error.retryAfterSeconds)>0)cooldownUntil=Date.now()+Number(error.retryAfterSeconds)*1000;addMessage('bot','Os documentos pendentes foram preservados. Envie novamente quando o provedor liberar.',false);break;}}}progress.remove();if(!intakeRecords.length&&!intakeTextDraft)return;showIntakeReview();addMessage('bot','Confira os dados acima. Você pode clicar em Cadastrar e anexar documentos ou escrever “pode cadastrar”. Os arquivos só serão salvos ao concluir.',false);}
 finally{intakeBusy=false;fileInput.disabled=false;releaseChat();if(!input.disabled)input.focus();}
}

window.addEventListener('pagehide',()=>{for(const record of intakeRecords)if(record.originalUrl)URL.revokeObjectURL(record.originalUrl);});
