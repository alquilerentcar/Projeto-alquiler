import {companyStationery} from './empresa-branding.js';

// Relatório das manutenções parceladas, no papel timbrado: o que foi feito, em quantas vezes ficou e os vencimentos.
const brl=v=>Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const data=v=>v?String(v).slice(0,10).split('-').reverse().join('/'):'—';
const seguro=t=>String(t??'').replace(/[–—]/g,'-').replace(/[^\x20-\x7e\xa0-\xff]/g,'');
const fmtQtd=q=>Number(q||0).toLocaleString('pt-BR',{maximumFractionDigits:3});
const pct=v=>Number(v||0).toLocaleString('pt-BR',{maximumFractionDigits:2})+'%';
const cent=v=>Math.round(Number(v||0)*100);

// Demonstrativo: soma da parte do locatário nas peças e serviços e a diferença para o valor aprovado na cobrança.
export function demonstrativo(d){
 const itens=(d.manutencao?.itens||[]).map(i=>({...i,quantidade:Number(i.quantidade),custo_unitario:Number(i.custo_unitario||0),margem:Number(i.margem||0),valor_unitario:Number(i.valor_unitario||0),total:Number(i.total||0),pct:Number(i.pct||0),valor_locatario:Number(i.valor_locatario||0)}));
 const soma=itens.reduce((s,i)=>s+cent(i.valor_locatario),0)/100,cobrado=Number(d.valor_manutencao??(Number(d.valor_total)-Number(d.juros||0)));
 const r=d.manutencao?.rateio||{},margens=[...new Set(itens.filter(i=>i.margem>0).map(i=>i.margem))];
 const partes=[];if(margens.length)partes.push('peças corretivas pelo custo da nota + '+margens.map(pct).join('/')+' de margem');
 if(r.corretiva!=null)partes.push(`corretiva: ${pct(r.corretiva)} do locatário`);if(itens.some(i=>i.natureza==='avaria'))partes.push('avaria: 100% do locatário');if(itens.some(i=>i.natureza==='preventiva'))partes.push(`preventiva: ${pct(r.preventiva??0)} do locatário`);
 return {itens,soma,ajuste:(cent(cobrado)-cent(soma))/100,regra:partes.length?'Regra: '+partes.join(' · ')+'.':''};
}

// Situação de cada parcela e o resumo do parcelamento.
export function montarManutencao(d,hoje){
 const parcelas=(d.parcelas||[]).map(p=>{const saldo=Math.max(0,Math.round((Number(p.valor)-Number(p.recebido||0))*100)/100);
  return {...p,saldo,situacao:saldo<=0?'Paga':p.vencimento<hoje?'Vencida':p.vencimento===hoje?'Vence hoje':'A vencer'};});
 const valores=[...new Set(parcelas.map(p=>Number(p.valor).toFixed(2)))];
 const vezes=parcelas.length;
 const resumo=!vezes?'Sem parcelas':valores.length===1?`${vezes}x de ${brl(valores[0])}`:
  `${vezes}x de ${brl(parcelas[0].valor)} (última ${brl(parcelas.at(-1).valor)})`;
 const pagas=parcelas.filter(p=>p.situacao==='Paga').length,vencidas=parcelas.filter(p=>p.situacao==='Vencida');
 return {parcelas,resumo,pagas,vencidas:vencidas.length,valorVencido:vencidas.reduce((s,p)=>s+p.saldo,0),
  emAberto:parcelas.reduce((s,p)=>s+p.saldo,0),de:parcelas[0]?.vencimento,ate:parcelas.at(-1)?.vencimento};
}

export async function gerarManutencaoPdf({db,company,debitos,hoje}){
 const {PDFDocument,StandardFonts,rgb}=await import('https://esm.sh/pdf-lib@1.17.1');
 const timbrado=await companyStationery(db,company,PDFDocument),pdf=await PDFDocument.create();
 const regular=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const azul=rgb(.11,.25,.66),cinza=rgb(.35,.37,.42),claro=rgb(.93,.94,.96),preto=rgb(.09,.1,.12),vermelho=rgb(.75,.21,.17),verde=rgb(.02,.47,.34),branco=rgb(1,1,1);
 let page,width,height,y;const left=52,right=52;
 const nova=async()=>{[page]=await pdf.copyPages(timbrado,[0]);pdf.addPage(page);({width,height}=page.getSize());y=height-150;};
 await nova();const content=width-left-right;
 const w=(t,x,yy,s=9,f=regular,c=preto)=>page.drawText(seguro(t),{x,y:yy,size:s,font:f,color:c});
 const dir=(t,x,larg,yy,s=9,f=regular,c=preto)=>w(t,x+larg-4-f.widthOfTextAtSize(seguro(t),s),yy,s,f,c);
 const garantir=async alt=>{if(y-alt<90)await nova();};
 // Quebra o texto em linhas que cabem na largura.
 const linhas=(t,larg,s,f=regular)=>{const out=[];let atual='';for(const p of seguro(t).split(/\s+/)){const teste=atual?atual+' '+p:p;if(f.widthOfTextAtSize(teste,s)>larg&&atual){out.push(atual);atual=p;}else atual=teste;}if(atual)out.push(atual);return out;};
 const agora=new Date().toLocaleString('pt-BR',{timeZone:'America/Manaus',dateStyle:'short',timeStyle:'short'});
 const clientes=[...new Set(debitos.map(d=>d.cliente))];
 w('MANUTENÇÕES PARCELADAS',left,y,15,bold,azul);y-=16;
 w((clientes.length===1?clientes[0]+' · ':'')+'Emitido em '+agora,left,y,8.5,regular,cinza);y-=24;
 if(!debitos.length){w('Nenhuma manutenção parcelada encontrada.',left,y,10,regular,cinza);return pdf.save();}
 for(const d of debitos){
  const m=d.manutencao||{},r=montarManutencao(d,hoje);
  await garantir(150);
  // Cabeçalho da manutenção.
  page.drawRectangle({x:left,y:y-8,width:content,height:24,color:azul});
  w(`Manutenção #${m.numero??'—'}${m.placa?' · '+m.placa:''}${m.veiculo?' · '+m.veiculo:''}`,left+10,y,11,bold,branco);
  if(clientes.length>1)dir(d.cliente,left,content,y,9,bold,branco);
  y-=30;
  const info=[m.entrada_em?'Entrada '+data(m.entrada_em):null,m.concluida_em?'Concluída '+data(m.concluida_em):null,m.km?'KM '+Number(m.km).toLocaleString('pt-BR'):null,m.tipo?(m.tipo==='corretiva'?'Corretiva':m.tipo==='preventiva'?'Preventiva':m.tipo):null].filter(Boolean).join(' · ');
  if(info){w(info,left,y,8.5,regular,cinza);y-=14;}
  if(m.motivo){for(const l of linhas('Motivo: '+m.motivo,content,9)){await garantir(14);w(l,left,y,9);y-=12;}y-=2;}
  // Demonstrativo: cada peça e serviço, o valor, a parte do locatário e como se chegou ao valor da parcela.
  const dm=demonstrativo(d);
  w('DEMONSTRATIVO DO VALOR',left,y,8,bold,azul);y-=14;
  const cols=[{t:'Item',w:.40},{t:'Qtd',w:.07,d:1},{t:'Valor unit.',w:.14,d:1},{t:'Total',w:.13,d:1},{t:'Locatário',w:.11,d:1},{t:'Parte dele',w:.15,d:1}].map(c=>({...c,w:c.w*content}));
  const cabD=async()=>{page.drawRectangle({x:left,y:y-5,width:content,height:16,color:azul});let x=left;for(const c of cols){if(c.d)dir(c.t,x,c.w,y,7.5,bold,branco);else w(c.t,x+4,y,7.5,bold,branco);x+=c.w;}y-=18;};
  await garantir(40);await cabD();
  if(!dm.itens.length){w('Sem serviços ou peças registrados.',left+4,y,9,regular,cinza);y-=14;}
  for(const [k,i] of dm.itens.entries()){
   const nome=linhas((i.tipo==='peca'?'Peça: ':'Serviço: ')+i.descricao,cols[0].w-8,8);
   const alt=12*nome.length+(i.margem>0?10:0);if(y-alt<90){await nova();await cabD();}
   if(k%2)page.drawRectangle({x:left,y:y-alt+8,width:content,height:alt+2,color:claro});
   nome.forEach((l,j)=>w(l,left+4,y-j*12,8));
   let x=left+cols[0].w;const vals=[fmtQtd(i.quantidade),brl(i.valor_unitario),brl(i.total),pct(i.pct),brl(i.valor_locatario)];
   vals.forEach((v,j)=>{dir(v,x,cols[j+1].w,y,8,j===4?bold:regular);x+=cols[j+1].w;});
   if(i.margem>0)w(`custo ${brl(i.custo_unitario)} + ${pct(i.margem)} de margem`,left+4,y-12*nome.length,7,regular,cinza);
   y-=alt+2;
  }
  y-=4;
  // Do total das peças e serviços até o valor da parcela.
  const conta=[['Parte do locatário (soma acima)',dm.soma]];
  if(Math.abs(dm.ajuste)>=0.01)conta.push(['Ajuste do orçamento aprovado',dm.ajuste]);
  if(Number(d.juros)>0)conta.push(['Juros do parcelamento',Number(d.juros)]);
  conta.push(['Total cobrado',Number(d.valor_total)]);
  await garantir(16*conta.length+30);
  for(const [k,[t,v]] of conta.entries()){const ult=k===conta.length-1;if(ult)page.drawLine({start:{x:left+content*.5,y:y+10},end:{x:left+content,y:y+10},thickness:.6,color:cinza});
   dir(t,left,content*.82,y,ult?9.5:8.5,ult?bold:regular,ult?preto:cinza);dir(brl(v),left,content,y,ult?9.5:8.5,ult?bold:regular);y-=14;}
  dir(`÷ ${r.parcelas.length} parcela(s) = ${r.resumo}`,left,content,y,9,bold,azul);y-=12;
  if(dm.regra)w(dm.regra,left,y,7.5,regular,cinza);
  y-=14;
  // Valor e parcelamento.
  await garantir(50);
  page.drawRectangle({x:left,y:y-26,width:content,height:38,color:claro});
  w('Valor cobrado',left+10,y,7.5,regular,cinza);w(brl(d.valor_total),left+10,y-15,12,bold);
  w('Parcelado em',left+140,y,7.5,regular,cinza);w(r.resumo,left+140,y-15,11,bold,azul);
  dir('Em aberto',left,content-6,y,7.5,regular,cinza);dir(brl(r.emAberto),left,content-6,y-15,12,bold,r.vencidas?vermelho:preto);
  y-=40;
  const extra=[r.de?`Vencimentos de ${data(r.de)} a ${data(r.ate)}`:null,`${r.pagas} paga(s)`,r.vencidas?`${r.vencidas} vencida(s) (${brl(r.valorVencido)})`:null,Number(d.juros)>0?'juros incluídos '+brl(d.juros):null,Number(d.pago_anterior)>0?'entrada '+brl(d.pago_anterior):null].filter(Boolean).join(' · ');
  w(extra,left,y,8.5,regular,cinza);y-=18;
  // Vencimentos em colunas (4 por linha), para caber muitas parcelas.
  const colunas=4,cw=content/colunas,cab=async()=>{page.drawRectangle({x:left,y:y-5,width:content,height:16,color:azul});for(let c=0;c<colunas;c++){w('Nº  Vencimento',left+c*cw+4,y,7.5,bold,branco);dir('Valor',left+c*cw,cw,y,7.5,bold,branco);}y-=18;};
  await garantir(40);await cab();
  for(let i=0;i<r.parcelas.length;i+=colunas){
   if(y-14<90){await nova();await cab();}
   if((i/colunas)%2)page.drawRectangle({x:left,y:y-4,width:content,height:14,color:claro});
   r.parcelas.slice(i,i+colunas).forEach((p,c)=>{const x=left+c*cw,cor=p.situacao==='Paga'?verde:p.situacao==='Vencida'?vermelho:preto;
    w(String(p.numero).padStart(2,'0')+'  '+data(p.vencimento),x+4,y,8,regular,cor);dir((p.situacao==='Paga'?'pago ':'')+brl(p.valor),x,cw,y,8,p.situacao==='Vencida'?bold:regular,cor);});
   y-=14;
  }
  y-=22;
 }
 if(y<72)await nova();
 w('Vermelho: parcela vencida e não paga. Verde: parcela paga. Parcelas de manutenção não têm multa.',left,y,8,regular,cinza);
 return pdf.save();
}
