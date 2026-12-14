import {companyStationery} from './empresa-branding.js';
import {seguro} from './orcamento-core.mjs?v=20261212';

// Relatório da Agenda em papel timbrado: tabela como numa planilha (data, hora, placa, o quê, detalhes, responsável, situação).
export const COLUNAS_AGENDA_PDF=[['data','Data',.09],['hora','Hora',.06],['placa','Placa',.09],['tipo','Tipo',.13],['titulo','O quê',.25],['detalhe','Detalhes',.2],['responsavel','Responsável',.1],['situacao','Situação',.08]];
const SIT={agendado:'Pendente',feito:'Feito',cancelado:'Cancelado',rascunho:'Rascunho',confirmada:'Confirmada'};
export function linhasAgendaPdf(eventos,CATEGORIAS,TIPOS){
 const br=s=>s?String(s).split('-').reverse().join('/'):'';
 return eventos.map(e=>({data:br(e.data),hora:e.hora||'',placa:e.placa||'',tipo:(CATEGORIAS[e.categoria]?.nome||e.categoria)+(e.categoria==='agendado'&&TIPOS[e.subtipo]?' · '+TIPOS[e.subtipo]:''),
  titulo:e.titulo||'',detalhe:e.detalhe||'',responsavel:e.responsavel||'',situacao:SIT[e.status]||(e.categoria.startsWith('manutencao')?({aberta:'Aberta',aguardando_pecas:'Aguard. peças',concluida:'Concluída',cancelada:'Cancelada'}[e.status]||''):'')}));
}
export async function gerarAgendaPdf({db,company,linhas,periodo,filtro,resumo=[]}){
 const {PDFDocument,StandardFonts,rgb}=await import('https://esm.sh/pdf-lib@1.17.1');
 const timbrado=await companyStationery(db,company,PDFDocument),pdf=await PDFDocument.create();
 const regular=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const azul=rgb(.11,.25,.66),cinza=rgb(.35,.37,.42),claro=rgb(.93,.94,.96),preto=rgb(.09,.1,.12),linhaCor=rgb(.82,.84,.88);
 let page,width,height,y;const left=36,right=36;
 const novaPagina=async()=>{[page]=await pdf.copyPages(timbrado,[0]);pdf.addPage(page);({width,height}=page.getSize());y=height-150;};
 await novaPagina();const content=width-left-right;
 const escrever=(t,x,yy,size=9,font=regular,color=preto)=>page.drawText(seguro(t),{x,y:yy,size,font,color});
 const quebrar=(t,size,font,max)=>{const out=[];let l='';for(const w of seguro(t).split(/\s+/)){const n=l?l+' '+w:w;if(font.widthOfTextAtSize(n,size)<=max)l=n;else{if(l)out.push(l);l=w;while(font.widthOfTextAtSize(l,size)>max&&l.length>4){let k=l.length-1;while(k>1&&font.widthOfTextAtSize(l.slice(0,k),size)>max)k--;out.push(l.slice(0,k));l=l.slice(k);}}}if(l)out.push(l);return out.length?out.slice(0,8):[''];};
 const cols=COLUNAS_AGENDA_PDF.map(([k,t,w])=>({k,t,w:w*content}));
 const agora=new Date().toLocaleString('pt-BR',{timeZone:'America/Manaus',dateStyle:'short',timeStyle:'short'});
 escrever('AGENDA · RELATÓRIO',left,y,15,bold,azul);y-=16;
 escrever(`Período ${periodo} · emitido em ${agora} · ${linhas.length} registro(s)`,left,y,8.5,regular,cinza);y-=12;
 if(filtro){for(const l of quebrar(filtro,8.5,regular,content)){escrever(l,left,y,8.5,regular,cinza);y-=11;}}y-=10;
 const cabecalho=async()=>{if(y<120)await novaPagina();page.drawRectangle({x:left,y:y-6,width:content,height:20,color:azul});let x=left;for(const c of cols){escrever(c.t,x+3,y,7.5,bold,rgb(1,1,1));x+=c.w;}y-=22;};
 await cabecalho();let dia=null;
 for(const [i,l] of linhas.entries()){
  const partes=cols.map(c=>quebrar(l[c.k]??'',7.3,c.k==='placa'?bold:regular,c.w-6)),alt=Math.max(...partes.map(p=>p.length))*9.5+6;
  if(y-alt<90){await novaPagina();await cabecalho();dia=null;}
  if(dia!==null&&l.data!==dia)page.drawLine({start:{x:left,y:y+10},end:{x:left+content,y:y+10},thickness:.8,color:azul});dia=l.data;
  if(i%2)page.drawRectangle({x:left,y:y-alt+9.5,width:content,height:alt,color:claro});
  let x=left;partes.forEach((p,k)=>{p.forEach((t,j)=>escrever(t,x+3,y-j*9.5,7.3,cols[k].k==='placa'?bold:regular));x+=cols[k].w;});
  page.drawLine({start:{x:left,y:y-alt+9.5},end:{x:left+content,y:y-alt+9.5},thickness:.3,color:linhaCor});y-=alt;
 }
 if(!linhas.length){escrever('Nada registrado no período.',left,y,9,regular,cinza);y-=16;}
 if(resumo.length){if(y<70+resumo.length*13)await novaPagina();y-=6;for(const t of resumo){escrever(t,left,y,8.5,regular,cinza);y-=12;}}
 return pdf.save();
}
