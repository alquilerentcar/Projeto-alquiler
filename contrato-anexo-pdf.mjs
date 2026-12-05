// Anexos do contrato (CNH, comprovante, RG): PDF protegido ou que o pdf-lib não abre vira imagem de cada página (pdf.js lê PDF protegido sem senha de abertura).
import {getDocument,GlobalWorkerOptions} from './pdfjs/pdf.mjs';
GlobalWorkerOptions.workerSrc=new URL('./pdfjs/pdf.worker.mjs',import.meta.url).href;

export async function pdfPaginasComoImagem(bytes,{maxEdge=2200,quality=.9,maxPaginas=10}={}){
 const task=getDocument({data:new Uint8Array(bytes).slice(),useSystemFonts:true});
 try{
  const pdf=await task.promise,saida=[];
  for(let n=1;n<=Math.min(pdf.numPages,maxPaginas);n++){
   const page=await pdf.getPage(n),base=page.getViewport({scale:1}),scale=Math.min(3,maxEdge/Math.max(base.width,base.height)),vp=page.getViewport({scale});
   const canvas=document.createElement('canvas');canvas.width=Math.ceil(vp.width);canvas.height=Math.ceil(vp.height);
   const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
   await page.render({canvasContext:ctx,viewport:vp}).promise;
   saida.push(await new Promise((ok,falha)=>canvas.toBlob(b=>b?ok(b):falha(new Error('Falha ao converter a página.')),'image/jpeg',quality)));
  }
  return saida;
 }finally{task.destroy().catch(()=>{});}
}

// Junta um anexo ao PDF do contrato. copiarPdf: (bytes)=>Promise (pdf-lib); imagem: (item,blob)=>Promise.
export async function anexarNoContrato(item,blob,{copiarPdf,imagem}){
 const nome=String(item.path||'').toLowerCase(),ehPdf=nome.endsWith('.pdf')||String(blob.type||'').includes('pdf');
 if(ehPdf){
  const bytes=await blob.arrayBuffer();
  try{await copiarPdf(bytes);return 'pdf';}catch{}
  let paginas;
  try{paginas=await pdfPaginasComoImagem(bytes);}catch(e){
   throw new Error(`${item.title||'Anexo'}: o PDF está protegido por senha ou danificado. Anexe uma foto ou outro PDF no cadastro do locatário.`);}
  for(const [i,pagina] of paginas.entries())await imagem({...item,title:(item.title||'Anexo')+(paginas.length>1?` (página ${i+1})`:'')},pagina);
  return 'pdf-como-imagem';
 }
 try{await imagem(item,blob);return 'imagem';}catch(e){
  throw new Error(`${item.title||'Anexo'}: não foi possível ler a imagem (formato não aceito). Anexe em JPG, PNG ou PDF no cadastro do locatário.`);}
}
