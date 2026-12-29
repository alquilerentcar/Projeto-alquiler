// RECRUTA: cadastrar carro pelo CRLV, abrir orçamento na Oficina pela mensagem do mecânico e registrar KM com data e hora.
// Ele só prepara: a pessoa confere o formulário e clica para gravar.
import {limparItensAgenda,prepararItens,chaveItem,resumoAgenda} from './assistente-agenda-core.mjs?v=20261227';
import {carroPayload,camposVazios,limparItens,totalItens,acharServico,avisoTotal,brl,arred,soPlaca,lerKm,limparRegistrosKm,agoraManaus,conferirKm} from './assistente-cadastros-core.mjs?v=20261216';
const RESPONSAVEIS=['Augusto','Leonardo','Marcos Paulo'];
const EXT={'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};

function montarForm(host,titulo){host.querySelector('.ai-operation')?.remove();const form=el('form',null,'ai-operation ai-intake');form.noValidate=true;form.append(el('strong',titulo));
 const field=(name,label,type='text',value='')=>{const wrap=el('label'),input=el(type==='select'?'select':type==='textarea'?'textarea':'input');wrap.append(el('span',label));input.name=name;if(!['select','textarea'].includes(type))input.type=type;if(type==='textarea'){input.rows=6;input.maxLength=2000;}if(type!=='select')input.value=value??'';wrap.append(input);form.append(wrap);return input;};
 return {form,field};}
async function conferirSessao(db,userId){const s=await db.auth.getSession();if(s.error||s.data?.session?.user.id!==userId)throw Error('Sua conta mudou. Prepare o pedido novamente.');}
const rpc=async(db,f,a)=>{const r=await db.rpc(f,a);if(r.error)throw Error(r.error.message);return r.data;};

export async function showCadastroAction({action,db,context,host,notify,userId}){
 if(action?.tipo==='carro'){await carro({action,db,context,host,notify,userId});return true;}
 if(action?.tipo==='orcamento'){await orcamento({action,db,context,host,notify,userId});return true;}
 if(action?.tipo==='km'){await registrarKm({action,db,context,host,notify,userId});return true;}
 if(action?.tipo==='agenda'){await registrarAgenda({action,db,context,notify,userId});return true;}
 return false;
}

// ---------- Carro pelo CRLV ----------
async function carro({action,db,context,host,notify,userId}){
 const v=action.veiculo||{},arquivo=action.arquivo||null;
 const emps=await db.from('empresas').select('id,nome_fantasia').order('nome_fantasia');if(emps.error)throw emps.error;
 const {form,field}=montarForm(host,'Cadastrar carro pelo CRLV');
 const empresa=field('empresa','Empresa dona do carro na Frota','select');for(const e of emps.data||[])empresa.add(new Option(e.nome_fantasia,e.id));
 empresa.value=context.modules?.includes('locacao')&&context.company?.id?context.company.id:((emps.data||[]).find(e=>/ALQUILER/i.test(e.nome_fantasia))||emps.data?.[0]||{}).id||'';
 const placa=field('placa','Placa','text',v.placa);placa.required=true;placa.maxLength=8;
 field('marca','Marca','text',v.marca);field('modelo','Modelo','text',v.modelo);
 field('ano_fabricacao','Ano de fabricação','text',v.ano_fabricacao);field('ano_modelo','Ano do modelo','text',v.ano_modelo);field('cor','Cor','text',v.cor);
 field('renavam','Renavam','text',v.renavam);field('chassi','Chassi','text',v.chassi);field('motor','Motor','text',v.motor);field('combustivel','Combustível','text',v.combustivel);
 field('proprietario_nome','Proprietário (no documento)','text',v.proprietario_nome);field('proprietario_documento','CPF/CNPJ do proprietário','text',v.proprietario_documento);
 const resp=field('responsavel_adm','Responsável (ADM)','select');resp.add(new Option('Sem responsável',''));for(const r of RESPONSAVEIS)resp.add(new Option(r,r));
 const diaria=field('valor_diaria','Diária (R$, opcional)','number');diaria.min='0.01';diaria.step='0.01';const caucao=field('caucao','Caução (R$, opcional)','number');caucao.min='0';caucao.step='0.01';
 field('validade','Validade do licenciamento (opcional)','date');
 form.append(el('p',(arquivo?'O CRLV ('+arquivo.name+') fica anexado ao carro. ':'')+'Se a placa já existir, só os campos vazios são completados. Confira tudo antes de gravar.'));
 const status=el('p');status.setAttribute('role','status');const save=el('button','Cadastrar carro','btn btn-primary');save.type='submit';const cancel=el('button','Cancelar');cancel.type='button';cancel.onclick=()=>form.remove();form.append(status,save,cancel);host.append(form);placa.focus();
 let busy=false,done=false;
 form.onsubmit=async e=>{e.preventDefault();if(busy||done)return;busy=true;save.disabled=true;status.textContent='Salvando…';try{
  await conferirSessao(db,userId);const f=Object.fromEntries(new FormData(form));const emp=f.empresa;if(!emp)throw Error('Escolha a empresa.');
  const payload=carroPayload({...v,...f,observacao_detran:v.observacao_detran,exercicio:v.exercicio},f);
  const ex=await db.from('carros').select('*').eq('empresa_id',emp).eq('placa',payload.placa).maybeSingle();if(ex.error)throw ex.error;
  let carroId,msg;
  if(ex.data){const upd=camposVazios(ex.data,payload);carroId=ex.data.id;if(Object.keys(upd).length){const r=await db.from('carros').update(upd).eq('id',carroId);if(r.error)throw r.error;}msg='A placa '+payload.placa+' já estava cadastrada: '+(Object.keys(upd).length?'completei '+Object.keys(upd).length+' campo(s) vazio(s).':'nada para completar.');}
  else{const r=await db.from('carros').insert({...payload,empresa_id:emp,situacao_confirmada_em:new Date().toISOString()}).select('id').single();if(r.error)throw r.error;carroId=r.data.id;msg='Carro '+payload.placa+' cadastrado na Frota.';}
  if(arquivo&&EXT[arquivo.type]){status.textContent='Anexando o CRLV…';const id=crypto.randomUUID(),path=emp+'/'+carroId+'/'+id+'.'+EXT[arquivo.type];
   try{const up=await db.storage.from('documentos-veiculos').upload(path,arquivo,{upsert:false,contentType:arquivo.type});if(up.error)throw up.error;
    await rpc(db,'carro_documento_registrar',{p_empresa:emp,p_carro:carroId,p_id:id,p_tipo:'crlv',p_nome:'CRLV '+(v.exercicio||new Date().getFullYear())+' · '+payload.placa,p_path:path,p_validade:f.validade||null});msg+=' CRLV anexado.';}
   catch(err){msg+=' O CRLV não foi anexado ('+err.message+'): anexe pela Frota.';}}
  done=true;status.textContent=msg;save.textContent='Pronto';cancel.remove();form.querySelectorAll('input,select,textarea').forEach(n=>n.disabled=true);window.bgClearListCache?.();
  const a=el('a','Abrir a Frota','btn btn-primary');a.href='/carros.html';form.append(a);notify(msg);
 }catch(err){status.textContent=err.message||'Não foi possível salvar.';}finally{busy=false;save.disabled=done;}};
}

// ---------- Orçamento pela mensagem ----------
async function empresasOficina(db,context){
 const emps=await db.from('empresas').select('id,nome_fantasia').order('nome_fantasia');if(emps.error)throw emps.error;
 const ok=[];for(const e of emps.data||[]){const r=await db.rpc('oficina_veiculos',{p_empresa:e.id});if(!r.error)ok.push({...e,veiculos:r.data||[]});}
 if(!ok.length)throw Error('Você não tem acesso à Oficina.');
 ok.sort((a,b)=>(b.id===context.company?.id)-(a.id===context.company?.id));return ok;}
async function orcamento({action,db,context,host,notify,userId}){
 const oficinas=await empresasOficina(db,context);
 const {form,field}=montarForm(host,'Abrir orçamento na Oficina');
 const emp=field('empresa','Oficina','select');for(const o of oficinas)emp.add(new Option(o.nome_fantasia,o.id));
 const placa=field('placa','Placa','text',action.placa);placa.required=true;placa.maxLength=8;
 const info=el('p');form.append(info);
 const cliente=field('cliente','Cliente (veículo de fora)','text',action.cliente);const veiculo=field('veiculo','Veículo (modelo e cor)','text',action.veiculo);
 const tipo=field('tipo','Tipo','select');tipo.add(new Option('Corretiva','corretiva'));tipo.add(new Option('Preventiva','preventiva'));tipo.value=action.tipo_manutencao==='preventiva'?'preventiva':'corretiva';
 const motivo=field('motivo','Relato que sai no orçamento','textarea',action.motivo);motivo.required=true;
 // Linhas cobradas.
 let itens=limparItens(action.itens);if(!itens.length)itens=[{descricao:'',quantidade:1,valor_unitario:0,tipo:'servico'}];
 const tabela=el('div');tabela.style.cssText='display:grid;gap:6px;margin:6px 0';const totalEl=el('strong'),aviso=el('p');aviso.style.color='#b45309';
 const desenhar=()=>{tabela.replaceChildren();const cab=el('div');cab.style.cssText='display:grid;grid-template-columns:1fr 64px 92px 28px;gap:6px;font-size:12px;font-weight:600';['Descrição','Qtd','Valor (R$)',''].forEach(t=>cab.append(el('span',t)));tabela.append(cab);
  itens.forEach((it,k)=>{const row=el('div');row.style.cssText='display:grid;grid-template-columns:1fr 64px 92px 28px;gap:6px';const d=el('input'),q=el('input'),v=el('input'),x=el('button','×');d.value=it.descricao;d.setAttribute('aria-label','Descrição da linha '+(k+1));q.type=v.type='number';q.step='0.01';q.min='0.01';v.step='0.01';v.min='0';q.value=it.quantidade;v.value=it.valor_unitario;q.setAttribute('aria-label','Quantidade da linha '+(k+1));v.setAttribute('aria-label','Valor da linha '+(k+1));x.type='button';x.title='Tirar linha';
   d.oninput=()=>{it.descricao=d.value;somar();};q.oninput=()=>{it.quantidade=Number(q.value);somar();};v.oninput=()=>{it.valor_unitario=Number(v.value);somar();};x.onclick=()=>{itens.splice(k,1);desenhar();};row.append(d,q,v,x);tabela.append(row);});somar();};
 const somar=()=>{totalEl.textContent='Total: '+brl(totalItens(itens));aviso.textContent=avisoTotal(itens,action.total_informado);};
 const mais=el('button','+ Linha');mais.type='button';mais.onclick=()=>{itens.push({descricao:'',quantidade:1,valor_unitario:0,tipo:'servico'});desenhar();};
 form.append(el('span','Peças e serviços cobrados'),tabela,mais,totalEl,aviso,el('p','Tudo entra como serviço do orçamento (o serviço do catálogo é ligado pelo nome, ex.: TROCA DE OLEO). Peça que sai do estoque continua pela Retirada.'));desenhar();
 let doCliente=null;
 const achar=()=>{const o=oficinas.find(x=>x.id===emp.value),p=placa.value.toUpperCase().replace(/[^A-Z0-9]/g,'');const frota=(o?.veiculos||[]).find(v=>String(v.placa).replace(/[^A-Z0-9]/g,'')===p);
  cliente.closest('label').hidden=veiculo.closest('label').hidden=Boolean(frota);info.textContent=frota?'Carro da frota: '+frota.veiculo+' · '+frota.empresa:p.length>=7?'Veículo de fora da frota: o orçamento fica em nome do cliente.':'';return frota;};
 placa.oninput=emp.onchange=achar;achar();
 db.rpc('oficina_veiculos_clientes_listar',{p_empresa:emp.value}).then(r=>{doCliente=r.data||[];});
 const status=el('p');status.setAttribute('role','status');const save=el('button','Abrir orçamento na Oficina','btn btn-primary');save.type='submit';const cancel=el('button','Cancelar');cancel.type='button';cancel.onclick=()=>form.remove();form.append(status,save,cancel);host.append(form);
 let busy=false,done=false,operacao=crypto.randomUUID(),aberta=null;const lancadas=new Set();
 form.onsubmit=async e=>{e.preventDefault();if(busy||done)return;status.textContent='';
  const linhas=limparItens(itens).filter(i=>i.valor_unitario>0);if(!linhas.length)return status.textContent='Inclua ao menos uma linha com valor.';
  const frota=achar(),p=placa.value.toUpperCase().replace(/[^A-Z0-9]/g,'');if(!/^[A-Z0-9]{7,8}$/.test(p))return status.textContent='Informe a placa.';
  if(!frota&&cliente.value.trim().length<2)return status.textContent='Informe o cliente do veículo de fora.';if(motivo.value.trim().length<3)return status.textContent='Informe o relato.';
  busy=true;save.disabled=true;status.textContent='Abrindo…';const E=emp.value;try{await conferirSessao(db,userId);
   if(!aberta){aberta=await rpc(db,'oficina_manutencao_abrir',{p_empresa:E,p_operacao:operacao,p_dados:{carro_id:frota?.carro_id||null,placa:p,tipo:tipo.value,km:null,motivo:motivo.value.trim(),cliente_externo:frota?null:cliente.value.trim(),veiculo:frota?null:veiculo.value.trim()}});
    if(!frota&&!(doCliente||[]).some(v=>v.placa===p))try{await rpc(db,'oficina_veiculo_cliente_salvar',{p_empresa:E,p_id:null,p_dados:{placa:p,modelo:veiculo.value.trim(),proprietario_nome:cliente.value.trim()}});}catch{}}
   const cat=await db.from('oficina_servicos').select('id,descricao,categoria,ativo').eq('empresa_id',E);const catalogo=cat.data||[];
   for(const [k,l] of linhas.entries()){if(lancadas.has(k))continue;const sv=acharServico(l.descricao,catalogo);status.textContent='Lançando linha '+(k+1)+' de '+linhas.length+'…';
    await rpc(db,'oficina_servico_lancar',{p_empresa:E,p_operacao:crypto.randomUUID(),p_manutencao:aberta.id,p_dados:{servico_id:sv?.id||null,descricao:l.descricao,categoria:sv?.categoria||'mecanica',natureza:null,quantidade:l.quantidade,valor_unitario:arred(l.valor_unitario),externo:false,fornecedor:''}});lancadas.add(k);}
   done=true;const msg='Orçamento #'+aberta.numero+' aberto na Oficina para '+p+': '+brl(totalItens(linhas))+'. Falta aprovar'+(frota?'.':' e gerar a conta a receber.');status.textContent=msg;save.textContent='Pronto';cancel.remove();form.querySelectorAll('input,select,textarea,button:not(.btn-primary)').forEach(n=>n.disabled=true);
   const a=el('a','Abrir na Oficina','btn btn-primary');a.href='/oficina.html';form.append(a);notify(msg);
  }catch(err){status.textContent=(aberta?'A manutenção #'+aberta.numero+' já foi aberta; clique de novo para lançar as linhas que faltam. ':'')+(err.message||'Não foi possível salvar.');}finally{busy=false;save.disabled=done;}};
}

// ---------- KM com data e hora ----------
// Grava na mesma leitura da Frota (frota_registrar_km), que liga o KM a quem estava com o carro naquela hora.
async function empresaDaFrota(db,context){
 if(context.modules?.includes('locacao')&&context.company?.id)return context.company.id;
 const r=await db.from('empresas').select('id,nome_fantasia').order('nome_fantasia');if(r.error)throw r.error;
 for(const e of [...r.data||[]].sort((a,b)=>/ALQUILER/i.test(b.nome_fantasia)-/ALQUILER/i.test(a.nome_fantasia))){const a=await db.rpc('acesso_modulo',{p_empresa:e.id,p_modulo:'locacao'});if(!a.error&&a.data)return e.id;}
 throw Error('Você não tem acesso à Frota para registrar KM.');}
async function registrarKm({action,db,context,host,notify,userId}){
 const E=await empresaDaFrota(db,context),painel=await rpc(db,'frota_painel',{p_empresa:E});
 const carros=new Map();for(const c of painel?.carros||[]){const p=soPlaca(c.placa);if(!carros.has(p)||c.empresa_id===E)carros.set(p,c);}
 const agora=agoraManaus(),linhas=limparRegistrosKm(action.registros).map(r=>({...r,semHorario:!r.data&&!r.hora}));
 for(const l of linhas)if(l.semHorario){l.data=agora.data;l.hora=agora.hora;}else if(!l.data)l.data=agora.data;
 const ultimas=new Map();
 const buscarUltima=async c=>{if(!c||ultimas.has(c.id))return;const r=await db.from('frota_km').select('km,leitura_em').eq('carro_id',c.id).order('leitura_em',{ascending:false}).limit(1);ultimas.set(c.id,r.error?null:r.data?.[0]||null);};
 await Promise.all(linhas.map(l=>buscarUltima(carros.get(l.placa))));
 const {form}=montarForm(host,linhas.length===1?'Registrar KM':'Registrar KM de '+linhas.length+' carros');
 const status=el('p');status.setAttribute('role','status');const save=el('button','Registrar KM','btn btn-primary');save.type='submit';const cancel=el('button','Cancelar');cancel.type='button';cancel.onclick=()=>form.remove();
 for(const [i,l] of linhas.entries()){
  const box=el('fieldset');box.style.cssText='border:1px solid var(--ui-border,#d6dbe4);border-radius:10px;padding:10px;margin:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;min-width:0';
  const campo=(nome,rot,tipo,valor)=>{const w=el('label'),n=el('input');w.style.minWidth='0';n.type=tipo;n.name=nome+i;n.value=valor??'';n.style.width='100%';w.append(el('span',rot),n);box.append(w);return n;};
  const placa=campo('placa','Placa','text',l.placa),km=campo('km','KM','text',l.km==null?'':l.km.toLocaleString('pt-BR')),data=campo('data','Data','date',l.data),hora=campo('hora','Hora','time',l.hora);placa.maxLength=8;km.inputMode='numeric';data.max=agora.data;
  const info=el('small'),aviso=el('small');info.style.gridColumn=aviso.style.gridColumn='1/-1';aviso.setAttribute('role','alert');box.append(info,aviso);form.append(box);
  const tirar=el('button','Tirar este carro');tirar.type='button';tirar.style.gridColumn='1/-1';tirar.onclick=()=>{l.fora=true;box.remove();if(linhas.every(x=>x.fora))form.remove();};if(linhas.length>1)box.append(tirar);
  l.ver=()=>{status.textContent='';const c=carros.get(l.placa),u=c&&ultimas.get(c.id);l.carro=c;l.res=conferirKm(l,c,u);
   info.textContent=c?[c.modelo,u?'último KM: '+Number(u.km).toLocaleString('pt-BR')+' em '+new Date(u.leitura_em).toLocaleString('pt-BR',{timeZone:'America/Manaus',dateStyle:'short',timeStyle:'short'}):'sem KM registrado'].filter(Boolean).join(' · '):'';
   aviso.style.color=l.res.erro?'#b91c1c':'#b45309';aviso.textContent=l.res.erro||[l.semHorario?'A mensagem não tinha data nem hora: usei agora. Confira.':'',l.res.aviso||''].filter(Boolean).join(' ');};
  placa.oninput=async()=>{l.placa=soPlaca(placa.value);await buscarUltima(carros.get(l.placa));l.ver();};
  km.oninput=()=>{l.km=lerKm(km.value);l.ver();};data.oninput=()=>{l.data=data.value;l.semHorario=false;l.ver();};hora.oninput=()=>{l.hora=hora.value;l.semHorario=false;l.ver();};
  l.gravado=()=>{l.ok=true;aviso.style.color='#15803d';aviso.textContent='Registrado.';box.querySelectorAll('input').forEach(n=>n.disabled=true);tirar.remove();};
  l.falhou=m=>{aviso.style.color='#b91c1c';aviso.textContent=m;};l.ver();
 }
 form.append(status,save,cancel);host.append(form);
 let busy=false;
 form.onsubmit=async e=>{e.preventDefault();if(busy)return;const falta=linhas.filter(l=>!l.fora&&!l.ok);if(!falta.length)return;falta.forEach(l=>l.ver());
  if(falta.some(l=>l.res.erro))return status.textContent='Corrija o que está em vermelho antes de registrar.';
  busy=true;save.disabled=true;status.textContent='Registrando…';try{await conferirSessao(db,userId);
   // Leituras mais antigas primeiro, para a mesma placa poder vir mais de uma vez.
   for(const l of [...falta].sort((a,b)=>a.res.leitura.localeCompare(b.res.leitura))){
    const r=await db.rpc('frota_registrar_km',{p_empresa:E,p_carro:l.carro.id,p_leitura:l.res.leitura,p_km:l.km,p_observacoes:'Registrado pelo RECRUTA'});
    if(r.error)l.falhou(r.error.code==='23505'?'Já existe um KM deste carro nesse mesmo horário.':r.error.message);else l.gravado();}
   const ativos=linhas.filter(l=>!l.fora),ok=ativos.filter(l=>l.ok),ruins=ativos.length-ok.length;if(ok.length)window.bgClearListCache?.();
   if(ruins){status.textContent=ok.length+' registrado(s). '+ruins+' com problema: veja em vermelho.';return;}
   const msg='KM registrado: '+ok.map(l=>l.placa+' '+l.km.toLocaleString('pt-BR')+' km em '+l.data.split('-').reverse().join('/')+' às '+l.hora).join('; ')+'.';status.textContent=msg;save.textContent='Pronto';cancel.remove();notify(msg);
  }catch(err){status.textContent=err.message||'Não foi possível registrar.';}finally{busy=false;save.disabled=linhas.every(l=>l.fora||l.ok);}};
}

// ---------- Agenda: grava sozinho, sem pedir confirmação ----------
// Pedido do dono: o RECRUTA lê o relatório, decide e registra. O que merece conferência aparece no aviso depois, não antes.
export async function registrarAgenda({action,db,context,notify,userId}){
 await conferirSessao(db,userId);
 const itens=limparItensAgenda(action.itens,{hoje:agoraManaus().data});
 if(!itens.length){notify('Não achei nenhum item com data para colocar na Agenda.');return;}
 const car=await db.from('carros').select('placa,empresa_id').range(0,1999);
 const frota=(car.data||[]).map(c=>({placa:String(c.placa||'').toUpperCase().replace(/[^A-Z0-9]/g,''),empresa_id:c.empresa_id}));
 const prontos=prepararItens(itens,frota,context.company?.id);
 const jaTem=new Set();
 try{const datas=prontos.map(i=>i.data).sort();const r=await db.rpc('agenda_eventos',{p_de:datas[0],p_ate:datas[datas.length-1]});
  for(const e of r.data?.eventos||[])if(e.item_id&&e.status!=='cancelado')jaTem.add(chaveItem({data:e.data,placa:e.placa,titulo:e.titulo}));}catch{}
 const gravados=[],repetidos=[],erros=[];
 for(const i of prontos){
  if(jaTem.has(chaveItem(i))){repetidos.push(i);continue;}
  try{
   if(!i.empresa_id)throw Error('sem empresa');
   const salvo=await rpc(db,'agenda_salvar',{p_id:null,p_dados:{empresa_id:i.empresa_id,data:i.data,hora:i.hora,tipo:i.tipo,titulo:i.titulo,descricao:i.descricao,placa:i.placa,responsavel:i.responsavel}});
   if(i.status==='feito')await rpc(db,'agenda_status',{p_id:salvo.id,p_status:'feito'});
   jaTem.add(chaveItem(i));gravados.push(i);
  }catch(e){erros.push({titulo:i.titulo,motivo:String(e.message||e).slice(0,80)});}
 }
 notify(resumoAgenda({gravados,repetidos,erros}));
}
