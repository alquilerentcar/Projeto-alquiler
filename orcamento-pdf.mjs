import {companyStationery} from './empresa-branding.js';
import {montarOrdemOrcamento,seguro} from './orcamento-core.mjs?v=20261221';

// Ordem de orçamento no papel timbrado da empresa: locatário, veículo, itens, totais e,
// quando houver ocorrência, ressalvas ou fotos, a página "Registro de sinistro e ressalvas".
export async function gerarOrcamentoPdf({db,company,orcamento}){
 const {PDFDocument,StandardFonts,rgb}=await import('https://esm.sh/pdf-lib@1.17.1');
 const o=montarOrdemOrcamento(orcamento),timbrado=await companyStationery(db,company,PDFDocument),pdf=await PDFDocument.create();
 const regular=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const azul=rgb(.11,.25,.66),marinho=rgb(.07,.14,.33),cinza=rgb(.35,.37,.42),claro=rgb(.95,.96,.98),preto=rgb(.09,.1,.12),branco=rgb(1,1,1);
 let page,width,height,y;const left=56,right=56,paginas=[];
 const novaPagina=async()=>{[page]=await pdf.copyPages(timbrado,[0]);pdf.addPage(page);paginas.push(page);({width,height}=page.getSize());y=height-150;};
 await novaPagina();const content=width-left-right;
 const escrever=(t,x,yy,size=9,font=regular,color=preto)=>page.drawText(seguro(t),{x,y:yy,size,font,color});
 const direita=(t,xFim,yy,size,font,color)=>{const w=font.widthOfTextAtSize(seguro(t),size);escrever(t,xFim-w,yy,size,font,color);};
 const quebrar=(t,size,font,max)=>{const out=[];for(const par of seguro(t).split(/\r?\n/)){let linha='';for(const w of par.split(/\s+/).filter(Boolean)){const n=linha?linha+' '+w:w;if(font.widthOfTextAtSize(n,size)<=max)linha=n;else{if(linha)out.push(linha);linha=w;}}out.push(linha);}return out.length?out:[''];};
 const garantir=async alt=>{if(y-alt<90)await novaPagina();};

 // Cabeçalho
 const emitente=[o.emitente.nome,...o.emitente.linhas];
 escrever(o.titulo,left,y,20,bold,marinho);direita(o.emissao,left+content,y,9,bold,azul);y-=16;
 direita(o.numero,left+content,y,9,regular,cinza);
 for(const l of quebrar(o.subtitulo||'',10.5,regular,content*.7)){escrever(l,left,y,10.5,regular,cinza);y-=14;}
 if(o.emitente.nome){escrever('Em nome de '+emitente.filter(Boolean).slice(0,2).join(' · '),left,y,8.5,regular,cinza);y-=14;}
 y-=8;
 // Blocos: locatário e veículo
 for(const b of o.blocos){const ls=b.linhas.flatMap(l=>quebrar(l,9,regular,content-24)),alt=34+ls.length*12;await garantir(alt+10);
  page.drawRectangle({x:left,y:y-alt+14,width:content,height:alt,color:claro});escrever(b.titulo,left+12,y,7.5,bold,azul);y-=15;
  for(const l of quebrar(b.nome,11,bold,content-24)){escrever(l,left+12,y,11,bold);y-=14;}for(const l of ls){escrever(l,left+12,y,9);y-=12;}y-=18;}
 // Itens
 await garantir(60);escrever('Peças, serviços e remoção',left,y,11,bold,azul);y-=16;
 const cab=async()=>{await garantir(26);page.drawRectangle({x:left,y:y-6,width:content,height:20,color:marinho});escrever('ITEM',left+8,y,8,bold,branco);escrever('DESCRIÇÃO',left+48,y,8,bold,branco);direita('VALOR',left+content-8,y,8,bold,branco);y-=22;};
 await cab();
 for(const [i,l] of o.itens.entries()){const ls=quebrar(l.descricao,9,regular,content-48-100),alt=ls.length*12+4;
  if(y-alt<90){await novaPagina();await cab();}
  if(i%2)page.drawRectangle({x:left,y:y-alt+10,width:content,height:alt,color:claro});
  escrever(l.n,left+8,y,9,regular,cinza);ls.forEach((t,j)=>escrever(t,left+48,y-j*12,9));direita(l.valor,left+content-8,y,9,regular,preto);y-=alt;}
 if(!o.itens.length){escrever('Nenhuma peça ou serviço lançado.',left+8,y,9,regular,cinza);y-=16;}
 y-=4;page.drawLine({start:{x:left,y:y+8},end:{x:left+content,y:y+8},thickness:.5,color:cinza});y-=6;
 await garantir(o.subtotais.length*14+80);
 for(const [k,v] of o.subtotais){escrever(k,left+8,y,9.5);direita(v,left+content-8,y,9.5,bold,preto);y-=14;}
 y-=14;page.drawRectangle({x:left,y:y-12,width:content,height:32,color:marinho});escrever(o.totalRotulo,left+14,y,10,bold,branco);direita(o.total,left+content-14,y-2,16,bold,branco);y-=40;
 if(o.rateio){for(const l of quebrar(o.rateio,8.5,regular,content)){escrever(l,left,y,8.5,regular,cinza);y-=11;}y-=2;}
 for(const l of quebrar(o.nota.replace('{pag}',String(paginas.length+1)),8.5,regular,content)){await garantir(12);escrever(l,left,y,8.5,regular,cinza);y-=11;}

 // Página de sinistro, ressalvas e fotos
 const p2=o.pagina2;
 if(p2){await novaPagina();escrever('REGISTRO DE SINISTRO E RESSALVAS',left,y,16,bold,marinho);y-=26;
  const secao=async(titulo,texto)=>{if(!texto)return;await garantir(40);escrever(titulo,left,y,11,bold,azul);y-=16;for(const l of quebrar(texto,9.5,regular,content)){await garantir(14);escrever(l,left,y,9.5);y-=13.5;}y-=10;};
  let n=1;if(p2.ocorrencia)await secao(`${n++}. Ocorrência`,p2.ocorrencia);if(p2.ressalvas)await secao(`${n++}. Ressalvas e valores não incluídos`,p2.ressalvas);
  if(p2.fotos.length){await garantir(40);escrever(`${n}. Registro fotográfico`,left,y,11,bold,azul);y-=14;
   const imagens=[];for(const f of p2.fotos){try{const r=await db.storage.from('oficina-fotos').download(f.path);if(r.error)throw r.error;const bytes=new Uint8Array(await r.data.arrayBuffer());
     const img=bytes[0]===0x89?await pdf.embedPng(bytes):await pdf.embedJpg(bytes);imagens.push({img,legenda:f.legenda});}catch{imagens.push({img:null,legenda:f.legenda});}}
   const gap=12,colW=(content-gap)/2,maxH=240;
   for(let i=0;i<imagens.length;i+=2){const par=imagens.slice(i,i+2),dims=par.map(p=>{if(!p.img)return {w:colW,h:60};const s=Math.min(colW/p.img.width,maxH/p.img.height,1);return {w:p.img.width*s,h:p.img.height*s};}),alt=Math.max(...dims.map(d=>d.h))+34;
    await garantir(alt);const topo=y;
    par.forEach((p,k)=>{const x=left+k*(colW+gap);page.drawRectangle({x,y:topo-alt+14,width:colW,height:alt-6,color:claro});
     if(p.img)page.drawImage(p.img,{x:x+(colW-dims[k].w)/2,y:topo-dims[k].h-2,width:dims[k].w,height:dims[k].h});else escrever('Foto indisponível',x+10,topo-30,9,regular,cinza);
     quebrar(p.legenda||'',8.5,bold,colW-12).slice(0,2).forEach((t,j)=>escrever(t,x+6,topo-Math.max(...dims.map(d=>d.h))-16-j*10,8.5,bold,cinza));});
    y-=alt+4;}}
 }
 // Local, data e assinaturas
 await garantir(90);y-=6;escrever(o.local,left,y,9.5,regular,cinza);y-=44;
 const larg=(content-40)/2;o.assinaturas.forEach((t,i)=>{const x=left+i*(larg+40);page.drawLine({start:{x,y},end:{x:x+larg,y},thickness:.6,color:cinza});escrever(t,x,y-12,8.5,bold,preto);});
 // Rodapé com a numeração das páginas
 paginas.forEach((pg,i)=>{pg.drawText(seguro(o.rodape),{x:left,y:48,size:8,font:regular,color:cinza});const t=`${i+1} / ${paginas.length}`;pg.drawText(t,{x:pg.getSize().width-right-bold.widthOfTextAtSize(t,8),y:48,size:8,font:bold,color:cinza});});
 return pdf.save();
}
