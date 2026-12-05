// Contrato: CNH/comprovante em PDF que o pdf-lib não abre (protegido) vira imagem; PDF ilegível e imagem ruim dão mensagem clara.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');const {chromium}=require('playwright');const root=path.resolve(__dirname,'..');
// PDF mínimo de 1 página (texto), escrito à mão.
function pdfSimples(){const objs=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',null,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
 const stream='BT /F1 24 Tf 40 100 Td (CNH TESTE) Tj ET';objs[3]=`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
 let out='%PDF-1.4\n';const offs=[];objs.forEach((o,i)=>{offs.push(out.length);out+=`${i+1} 0 obj\n${o}\nendobj\n`;});const x=out.length;
 out+=`xref\n0 ${objs.length+1}\n0000000000 65535 f \n`+offs.map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<< /Size ${objs.length+1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;return out;}
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.TEST_BROWSER_PATH?{executablePath:process.env.TEST_BROWSER_PATH}:process.platform==='win32'?{executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}:{})});
 try{const page=await browser.newPage();const erros=[];page.on('pageerror',e=>erros.push(e.message));
  await page.route('https://qa.test/**',r=>{const f=new URL(r.request().url()).pathname.slice(1);
   if(f==='t')return r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><body>ok</body>'});
   if(f==='cnh.pdf')return r.fulfill({contentType:'application/pdf',body:pdfSimples()});
   if(f.startsWith('pdfjs/')||f==='contrato-anexo-pdf.mjs')return r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,f))});
   return r.fulfill({status:404,body:''});});
  await page.goto('https://qa.test/t');
  const r=await page.evaluate(async()=>{const {anexarNoContrato}=await import('/contrato-anexo-pdf.mjs');const pdf=await (await fetch('/cnh.pdf')).blob();const res={};
   // pdf-lib recusa (como num PDF protegido): vira imagem.
   const imgs=[];res.protegido=await anexarNoContrato({title:'Carteira de habilitação',path:'c/cnh/x.pdf'},pdf,{copiarPdf:async()=>{throw new Error('Input document to `PDFDocument.load` is encrypted')},imagem:async(it,b)=>imgs.push({t:it.title,type:b.type,size:b.size})});res.imgs=imgs;
   // pdf-lib abre: copia normal, sem imagem.
   let copiou=0;res.normal=await anexarNoContrato({title:'Comprovante de residência',path:'c/comprovante/y.pdf'},pdf,{copiarPdf:async()=>{copiou++},imagem:async()=>{throw new Error('não deveria')}});res.copiou=copiou;
   // PDF ilegível.
   try{await anexarNoContrato({title:'Comprovante de residência',path:'c/comprovante/z.pdf'},new Blob(['lixo'],{type:'application/pdf'}),{copiarPdf:async()=>{throw new Error('x')},imagem:async()=>{}});}catch(e){res.lixo=e.message}
   // Imagem que o navegador não lê.
   try{await anexarNoContrato({title:'Carteira de habilitação',path:'c/cnh/w.jpg'},new Blob(['x'],{type:'image/jpeg'}),{copiarPdf:async()=>{},imagem:async()=>{throw new Error('decode')}});}catch(e){res.img=e.message}
   return res;});
  assert.equal(r.protegido,'pdf-como-imagem');assert.equal(r.imgs.length,1);assert.equal(r.imgs[0].type,'image/jpeg');assert.ok(r.imgs[0].size>1000,'página desenhada');assert.equal(r.imgs[0].t,'Carteira de habilitação');
  assert.equal(r.normal,'pdf');assert.equal(r.copiou,1);
  assert.match(r.lixo,/^Comprovante de residência: o PDF está protegido por senha ou danificado/);
  assert.match(r.img,/^Carteira de habilitação: não foi possível ler a imagem/);
  assert.deepEqual(erros,[]);console.log('browser ok: anexos do contrato (PDF protegido vira imagem, mensagens claras)');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
