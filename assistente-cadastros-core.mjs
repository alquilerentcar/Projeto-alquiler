// Regras puras do RECRUTA para cadastrar carro pelo CRLV e montar orçamento da Oficina pela mensagem.
const txt=v=>typeof v==='string'?v.trim():v==null?'':String(v).trim();
const MARCAS={CHEV:'CHEVROLET',GM:'CHEVROLET','GM/CHEVROLET':'CHEVROLET',VOLKSWAGEN:'VW','VW/VOLKSWAGEN':'VW',FIAT:'FIAT',FORD:'FORD',HONDA:'HONDA',TOYOTA:'TOYOTA',HYUNDAI:'HYUNDAI',RENAULT:'RENAULT',NISSAN:'NISSAN',JEEP:'JEEP',PEUGEOT:'PEUGEOT',CITROEN:'CITROEN'};
export const sem_acento=t=>txt(t).normalize('NFD').replace(/\p{M}/gu,'').toUpperCase();

// Dados lidos do CRLV no formato da Frota: marca por extenso, modelo sem marca, ano = ano modelo.
export function normalizarVeiculo(v={}){
 const placa=sem_acento(v.placa).replace(/[^A-Z0-9]/g,'');
 let marca=sem_acento(v.marca).replace(/\s+/g,' '),modelo=sem_acento(v.modelo).replace(/\s+/g,' ');
 // "CHEV/ONIX 10MT LT1" ou "VW/GOL" juntos num campo só.
 if(!modelo&&marca.includes('/')){const [a,...b]=marca.split('/');marca=a;modelo=b.join('/');}
 if(modelo.includes('/')&&MARCAS[modelo.split('/')[0]]){const [a,...b]=modelo.split('/');marca=marca||a;modelo=b.join('/');}
 marca=MARCAS[marca]||marca;
 if(marca&&modelo.startsWith(marca+' '))modelo=modelo.slice(marca.length+1);
 const ano=s=>{const m=txt(s).match(/\b(19[5-9]\d|20[0-4]\d)\b/);return m?m[1]:'';};
 const doc=txt(v.proprietario_documento).replace(/\D/g,'');
 return {placa:/^[A-Z0-9]{7}$/.test(placa)?placa:'',renavam:txt(v.renavam).replace(/\D/g,'').slice(0,11),chassi:sem_acento(v.chassi).replace(/[^A-Z0-9]/g,'').slice(0,17),
  marca,modelo,ano_fabricacao:ano(v.ano_fabricacao),ano_modelo:ano(v.ano_modelo)||ano(v.ano_fabricacao),cor:sem_acento(v.cor),combustivel:sem_acento(v.combustivel),motor:sem_acento(v.motor).replace(/\s+/g,''),
  proprietario_nome:sem_acento(v.proprietario_nome).replace(/\s+/g,' '),proprietario_documento:[11,14].includes(doc.length)?doc:'',exercicio:ano(v.exercicio),observacao_detran:txt(v.observacao_detran).slice(0,300)};
}
// Observações no mesmo estilo dos carros já cadastrados.
export function observacoesVeiculo(v){
 return [v.ano_fabricacao&&v.ano_modelo?'Fabricação/modelo '+v.ano_fabricacao+'/'+v.ano_modelo+'.':'',v.motor?'Motor '+v.motor+'.':'',v.combustivel?'Combustível: '+v.combustivel.toLowerCase()+'.':'',
  v.observacao_detran?'Observação do Detran: '+v.observacao_detran+'.':'',v.exercicio?'Cadastrado pelo RECRUTA a partir do CRLV '+v.exercicio+'.':'Cadastrado pelo RECRUTA a partir do CRLV.'].filter(Boolean).join(' ');
}
// Linha do carro para gravar (só o que veio do documento + o que a pessoa completou).
export function carroPayload(v,extra={}){
 const placa=sem_acento(v.placa).replace(/[^A-Z0-9]/g,'');if(!/^[A-Z0-9]{7}$/.test(placa))throw Error('Confira a placa (7 letras e números).');
 const num=x=>x===''||x==null?null:Number(x);const diaria=num(extra.valor_diaria),caucao=num(extra.caucao);
 if(diaria!=null&&!(diaria>0))throw Error('A diária precisa ser maior que zero.');if(caucao!=null&&!(caucao>=0))throw Error('Caução inválida.');
 return {placa,marca:v.marca||null,modelo:v.modelo||null,ano:v.ano_modelo?Number(v.ano_modelo):null,cor:v.cor||null,renavam:v.renavam||null,chassi:v.chassi||null,
  proprietario_nome:v.proprietario_nome||null,proprietario_documento:v.proprietario_documento||null,responsavel_adm:extra.responsavel_adm||null,valor_diaria:diaria,caucao,
  situacao:'Disponível',observacoes:observacoesVeiculo(v)||null};
}
// Carro já existe: completa só o que está vazio, nunca sobrescreve.
export function camposVazios(existente,novo){const out={};for(const [k,v] of Object.entries(novo)){if(['placa','situacao'].includes(k))continue;if(v!=null&&v!==''&&(existente[k]==null||existente[k]===''))out[k]=v;}return out;}

// ---------- Orçamento ----------
export const brl=n=>'R$ '+Number(n||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
export const arred=n=>Math.round(Number(n||0)*100)/100;
export function limparItens(itens=[]){return (Array.isArray(itens)?itens:[]).map(i=>({descricao:txt(i.descricao).slice(0,180),quantidade:Number(i.quantidade)>0?Number(i.quantidade):1,valor_unitario:Number(i.valor_unitario)>=0?Number(i.valor_unitario):0,tipo:i.tipo==='peca'?'peca':'servico'})).filter(i=>i.descricao);}
export const totalItens=itens=>arred(limparItens(itens).reduce((s,i)=>s+arred(i.quantidade*i.valor_unitario),0));
// Liga a linha ao serviço do catálogo quando o nome do serviço aparece na descrição (ex.: TROCA DE OLEO).
export function acharServico(descricao,catalogo=[]){const d=' '+sem_acento(descricao).replace(/[^A-Z0-9]+/g,' ')+' ';let melhor=null;
 for(const s of catalogo){if(s.ativo===false)continue;const n=sem_acento(s.descricao).replace(/[^A-Z0-9]+/g,' ').trim();if(n.length>=4&&d.includes(' '+n+' ')&&(!melhor||n.length>melhor.n.length))melhor={n,s};}return melhor?.s||null;}
export function avisoTotal(itens,informado){if(informado==null||!Number.isFinite(Number(informado)))return '';const t=totalItens(itens);return Math.abs(t-Number(informado))>=0.01?'A mensagem dizia total de '+brl(informado)+', mas a soma das linhas dá '+brl(t)+'. Confira antes de abrir.':'';}

// ---------- KM pela mensagem ----------
export const soPlaca=v=>sem_acento(v).replace(/[^A-Z0-9]/g,'');
// "15.010", "15010 km" e "15.010,5" viram 15010.
export function lerKm(v){const d=txt(v).replace(/,\d{1,2}(?!\d)/,'').replace(/\D/g,'');return /^\d{1,7}$/.test(d)?Number(d):null;}
export function limparRegistrosKm(lista=[]){return (Array.isArray(lista)?lista:[]).slice(0,100).map(r=>{const data=txt(r?.data),hora=txt(r?.hora).padStart(5,'0');
 return {placa:soPlaca(r?.placa).slice(0,8),km:lerKm(r?.km),data:/^\d{4}-\d{2}-\d{2}$/.test(data)?data:'',hora:/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)?hora:''};}).filter(r=>r.placa||r.km!=null);}
export const agoraManaus=(agora=Date.now())=>{const s=new Date(agora-4*3600000).toISOString();return {data:s.slice(0,10),hora:s.slice(11,16)};};
// Confere uma linha antes de gravar. ultima = {km,leitura_em} mais recente do carro.
export function conferirKm(r,carro,ultima,agora=Date.now()){
 if(!carro)return {erro:r.placa?'Não achei a placa '+r.placa+' na Frota.':'Informe a placa.'};
 if(r.km==null)return {erro:'Informe o KM.'};if(!r.data||!r.hora)return {erro:'Informe a data e a hora.'};
 const quando=new Date(r.data+'T'+r.hora+':00-04:00');if(!Number.isFinite(quando.getTime()))return {erro:'Confira a data e a hora.'};
 if(quando.getTime()>agora)return {erro:'A data e a hora não podem ser no futuro.'};
 const saida={leitura:quando.toISOString()};
 if(ultima){const depois=quando.getTime()>Date.parse(ultima.leitura_em),dif=r.km-Number(ultima.km);
  if(depois&&dif<0||!depois&&quando.getTime()<Date.parse(ultima.leitura_em)&&dif>0)return {erro:'Não combina com o último KM registrado. Confira o KM e a data.'};
  if(depois&&dif>20000)saida.aviso='São '+dif.toLocaleString('pt-BR')+' km a mais que o último. Confira.';}
 return saida;}
