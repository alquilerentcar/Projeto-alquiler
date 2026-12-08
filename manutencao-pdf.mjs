import {companyStationery} from './empresa-branding.js';

// Relatório das manutenções parceladas, no papel timbrado: o que foi feito, em quantas vezes ficou e os vencimentos.
const brl=v=>Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const data=v=>v?String(v).slice(0,10).split('-').reverse().join('/'):'—';
const seguro=t=>String(t??'').replace(/[–—]/g,'-').replace(/[^\x20-\x7e\xa0-\xff]/g,'');
const qtd=q=>{const n=Number(q||1);return n===1?'':(Number.isInteger(n)?n:n.toLocaleString('pt-BR'))+' x ';};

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
  // O que foi feito.
  w('O QUE FOI FEITO',left,y,8,bold,azul);y-=13;
  const itens=m.itens||[];
  if(!itens.length){w('Sem serviços ou peças registrados.',left+8,y,9,regular,cinza);y-=13;}
  for(const i of itens){
   const rotulo=(i.tipo==='peca'?'Peça: ':'Serviço: ')+qtd(i.quantidade)+i.descricao;
   for(const [k,l] of linhas(rotulo,content-20,9).entries()){await garantir(14);if(!k)page.drawCircle({x:left+4,y:y+3,size:1.6,color:azul});w(l,left+12,y,9);y-=12;}
  }
  y-=6;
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
