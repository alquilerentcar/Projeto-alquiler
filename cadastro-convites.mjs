// Locatários: gerar o link de cadastro e conferir os cadastros que chegaram por ele.
// O link só aparece uma vez (o banco guarda só o resumo do código). Aprovar abre o formulário de sempre já preenchido;
// ao salvar, os documentos enviados vão para o cadastro do locatário e o convite fica ligado a ele.
import {formatPhone,normalizePhone,validPhone} from './cadastro-core.mjs';
const BUCKET='cadastro-convites';
export const DOC_INPUT={cnh:'#file-cnh',rg:'#file-rg',comprovante:'#file-comprovante'};
const NOME_DOC={cnh:'CNH',rg:'RG',comprovante:'Comprovante'};
const el=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e;};
const data=v=>v?new Date(v).toLocaleString('pt-BR',{timeZone:'America/Manaus',dateStyle:'short',timeStyle:'short'}):'';

export function linkCadastro(token){return location.origin+'/cadastro#c='+token;}
export function linkFixo(codigo){return location.origin+'/cadastro?l='+codigo;}
export function mensagemWhatsapp(empresa,link){return `Olá! Para agilizar sua locação na ${empresa}, preencha seu cadastro e envie as fotos dos documentos por este link (vale 7 dias): ${link}`;}

const CSS=`.cadastro-convites-lista{display:grid;gap:8px}
.cadastro-convite{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:10px 14px;border:1px solid var(--ui-border,#e1e6ef);border-radius:12px;background:#fff}
.cadastro-convite.preenchido{border-color:#f0b35a;background:#fffaf2}
.cadastro-convite.vencido{opacity:.65}
.cadastro-convite>div:first-child{display:flex;flex-direction:column;gap:2px;min-width:0}
.cadastro-convite-info{font-size:12.5px;color:var(--ui-muted,#5b6577)}
.cadastro-link-campo{width:100%;box-sizing:border-box;font-size:13px;padding:10px;border:1px solid #cfd6e2;border-radius:10px;margin:6px 0 10px}
.cadastro-link-acoes{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.cadastro-link-erro{color:#b42318;font-weight:600;min-height:1em}
.cadastro-convite-docs{display:flex;flex-direction:column;gap:8px;padding:12px 14px;margin:0 0 14px;border:1px solid #f0b35a;border-radius:12px;background:#fffaf2;font-size:13px}`;
export const estilo=()=>{if(document.getElementById('cadastro-convites-css'))return;const s=el('style');s.id='cadastro-convites-css';s.textContent=CSS;document.head.append(s);};
export function montarConvites({supabase,company,host,botaoHost,notify,aprovar}){
 estilo();let itens=[];
 // Botão "Link de cadastro" ao lado de "Novo cliente".
 const gerar=el('button',null,'btn btn-quiet');gerar.innerHTML='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-3px;margin-right:6px"><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/></svg>Link de cadastro';gerar.type='button';gerar.id='cadastro-link-button';botaoHost.after(gerar);
 const dlg=el('dialog',null,'client-dialog cadastro-link-dialog');document.body.append(dlg);
 gerar.onclick=()=>abrirGerar();
 function abrirGerar(){dlg.replaceChildren();const head=el('div',null,'dialog-header'),body=el('div',null,'dialog-body'),foot=el('div',null,'dialog-footer');
  const fechar=el('button','Fechar','btn btn-quiet');fechar.type='button';fechar.onclick=()=>dlg.close();head.append(el('h2','Link de cadastro do locatário'));
  const nome=el('input'),tel=el('input');nome.maxLength=160;tel.inputMode='tel';tel.placeholder='(92) 99999-9999';nome.setAttribute('aria-label','Nome do locatário');tel.setAttribute('aria-label','WhatsApp do locatário');
  const g=el('div',null,'form-grid');const l1=el('label');l1.append(el('span','Nome (opcional)'),nome);const l2=el('label');l2.append(el('span','WhatsApp (opcional)'),tel);g.append(l1,l2);
  const res=el('div'),erro=el('p',null,'cadastro-link-erro');
  body.append(caixaFixo(),el('h3','Link para uma pessoa'),el('p','A pessoa preenche os dados e manda as fotos da CNH, do RG e do comprovante pelo celular. O link vale 7 dias e só pode ser usado uma vez. O cadastro chega aqui para vocês conferirem antes de virar locatário.','section-note'),g,erro,res);
  const ok=el('button','Gerar link','btn btn-primary');ok.type='button';foot.append(fechar,ok);dlg.append(head,body,foot);
  ok.onclick=async()=>{erro.textContent='';const t=normalizePhone(tel.value);if(t&&!validPhone(t)){erro.textContent='Confira o WhatsApp com DDD.';return;}ok.disabled=true;
   try{const {data:c,error}=await supabase.rpc('cadastro_convite_criar',{p_empresa:company.id,p_nome:nome.value.trim()||null,p_telefone:t||null});if(error)throw error;
    const link=linkCadastro(c.token),msg=mensagemWhatsapp(company.nome_fantasia||company.razao_social||'locadora',link);ok.hidden=true;g.hidden=true;
    const campo=el('input',null,'cadastro-link-campo');campo.readOnly=true;campo.value=link;campo.setAttribute('aria-label','Link de cadastro');
    const copiar=el('button','Copiar link','btn btn-primary');copiar.type='button';copiar.onclick=async()=>{try{await navigator.clipboard.writeText(msg);copiar.textContent='Copiado (com a mensagem)';}catch{campo.select();copiar.textContent='Selecione e copie';}};
    const acoes=el('div',null,'cadastro-link-acoes');acoes.append(copiar);
    if(t){const wa=el('a','Enviar no WhatsApp','btn btn-quiet');wa.href='https://wa.me/55'+t+'?text='+encodeURIComponent(msg);wa.target='_blank';wa.rel='noopener noreferrer';acoes.append(wa);}
    res.append(el('p','Link criado. Ele só aparece agora: copie e envie para '+(nome.value.trim()||'o locatário')+'.','section-note'),campo,acoes);campo.select();await carregar();}
   catch(e){erro.textContent=e.message||'Não foi possível gerar o link.';}finally{ok.disabled=false;}};
  dlg.showModal();nome.focus();}

 // Link fixo da empresa: o mesmo link para todos (IA da Meta, WhatsApp, Instagram). Cada pessoa ganha um cadastro próprio.
 function caixaFixo(){const box=el('div',null,'cadastro-convite-docs cadastro-link-fixo');box.append(el('strong','Link fixo da empresa (para a IA do WhatsApp, Instagram, site)'),
  el('span','É sempre o mesmo link: pode deixar nas respostas automáticas. Cada pessoa que abrir faz o próprio cadastro, que chega aqui para conferência. Se começar a chegar cadastro estranho, troque o link.'));
  const campo=el('input',null,'cadastro-link-campo');campo.readOnly=true;campo.value='Carregando…';campo.setAttribute('aria-label','Link fixo de cadastro');
  const copiar=el('button','Copiar link fixo','btn btn-primary'),trocar=el('button','Trocar link','btn btn-quiet'),info=el('span',null,'cadastro-convite-info'),er=el('span',null,'cadastro-link-erro');copiar.type=trocar.type='button';copiar.disabled=trocar.disabled=true;
  const acoes=el('div',null,'cadastro-link-acoes');acoes.append(copiar,trocar,info);box.append(campo,acoes,er);
  const mostrar=r=>{campo.value=linkFixo(r.codigo);info.textContent=r.cadastros?r.cadastros+' cadastro(s) já chegaram por este link.':'';copiar.disabled=trocar.disabled=false;};
  supabase.rpc('cadastro_link_fixo',{p_empresa:company.id}).then(({data:r,error})=>{if(error){campo.value='';er.textContent=error.message||'Não foi possível carregar o link fixo.';return;}mostrar(r);});
  copiar.onclick=async()=>{try{await navigator.clipboard.writeText(campo.value);copiar.textContent='Copiado';}catch{campo.select();copiar.textContent='Selecione e copie';}};
  trocar.onclick=async()=>{if(!await (window.bgConfirmar||confirm)('Trocar o link fixo? O link atual para de funcionar na hora e você vai precisar colar o novo na IA do WhatsApp.'))return;trocar.disabled=true;er.textContent='';
   const {data:r,error}=await supabase.rpc('cadastro_link_trocar',{p_empresa:company.id});if(error){er.textContent=error.message;trocar.disabled=false;return;}mostrar(r);copiar.textContent='Copiar link fixo';notify('Link trocado. Atualize o link na IA do WhatsApp.');};
  return box;}

 // Lista: cadastros aguardando conferência e links ainda abertos.
 async function carregar(){const {data:l,error}=await supabase.rpc('cadastro_convites_listar',{p_empresa:company.id});itens=error?[]:(l||[]);desenhar();}
 function desenhar(){host.replaceChildren();if(!itens.length){host.hidden=true;return;}host.hidden=false;
  const pend=itens.filter(i=>i.status==='preenchido').length;
  host.append(el('h2','Cadastros pelo link'),el('p',pend?`${pend} cadastro(s) aguardando conferência.`:'Links enviados que ainda não foram preenchidos.','section-note'));
  const lista=el('div',null,'cadastro-convites-lista');
  for(const c of itens){const linha=el('div',null,'cadastro-convite '+c.status),info=el('div'),acoes=el('div',null,'table-actions');
   const st={preenchido:'Aguardando conferência',aberto:'Link enviado · aguardando a pessoa',vencido:'Link vencido'}[c.status]||c.status;
   info.append(el('strong',c.nome||'Sem nome'),el('span',[c.telefone?formatPhone(c.telefone):'',st,c.pelo_link_fixo?'pelo link fixo':'',c.status==='preenchido'?'enviado em '+data(c.preenchido_em):'criado em '+data(c.criado_em)].filter(Boolean).join(' · '),'cadastro-convite-info'));
   if(c.status==='preenchido'){const conf=el('button','Conferir e aprovar','btn btn-primary');conf.type='button';conf.onclick=()=>aprovar(c);acoes.append(conf);}
   const canc=el('button',c.status==='preenchido'?'Recusar':'Cancelar link','btn btn-quiet');canc.type='button';
   canc.onclick=async()=>{if(!await (window.bgConfirmar||confirm)(c.status==='preenchido'?'Recusar este cadastro? Ele não vira locatário (fica registrado).':'Cancelar este link? Ele para de funcionar.'))return;
    const {error}=await supabase.rpc('cadastro_convite_cancelar',{p_empresa:company.id,p_id:c.id});if(error)return notify(error.message,true);notify('Feito.');carregar();};
   acoes.append(canc);linha.append(info,acoes);lista.append(linha);}
  host.append(lista);}

 // Documentos do convite: ver e baixar para o cadastro.
 async function baixar(caminho){const {data:b,error}=await supabase.storage.from(BUCKET).download(caminho);if(error)throw error;const ext=caminho.split('.').pop();
  const tipo=b.type||{jpg:'image/jpeg',png:'image/png',webp:'image/webp',pdf:'application/pdf'}[ext]||'application/octet-stream';return new File([b],caminho.split('/').pop(),{type:tipo});}
 function painelDocs(c){const box=el('div',null,'cadastro-convite-docs');box.append(el('strong','Enviado pelo link em '+data(c.preenchido_em)+'. Confira os dados e os documentos antes de salvar.'));
  const linha=el('div',null,'cadastro-link-acoes');for(const [k,caminho] of Object.entries(c.arquivos||{})){const b=el('button','Ver '+(NOME_DOC[k]||k),'btn btn-quiet');b.type='button';
   b.onclick=async()=>{const w=window.open('about:blank','_blank');try{const f=await baixar(caminho);const u=URL.createObjectURL(f);if(w)w.location.href=u;else location.href=u;setTimeout(()=>URL.revokeObjectURL(u),120000);}catch(e){w?.close();notify(e.message,true);}};linha.append(b);}
  if(!linha.children.length)linha.append(el('span','Sem documentos anexados.'));box.append(linha);return box;}
 async function arquivos(c){const out={};for(const [k,caminho] of Object.entries(c.arquivos||{}))if(DOC_INPUT[k])out[DOC_INPUT[k]]=await baixar(caminho);return out;}
 async function concluir(c,cliente){const {error}=await supabase.rpc('cadastro_convite_aprovar',{p_empresa:company.id,p_id:c.id,p_cliente:cliente.id});if(error)throw error;await carregar();}

 carregar();
 return {carregar,painelDocs,arquivos,concluir};
}
