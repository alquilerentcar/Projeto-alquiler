// Relatório de manutenções parceladas: resumo das parcelas (n x valor, vencidas, pagas) e o PDF gerado no papel timbrado.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');const {chromium}=require('playwright');const root=path.resolve(__dirname,'..');
const branding=`export async function companyStationery(db,company,PDFDocument){const d=await PDFDocument.create();d.addPage([595.28,841.89]);return d;}`;
const parcelas=(n,valor,ultimo,inicio)=>Array.from({length:n},(_,i)=>{const d=new Date(inicio+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+i);return {numero:i+1,vencimento:d.toISOString().slice(0,10),valor:i===n-1?ultimo:valor,recebido:i<2?valor:0};});
const debitos=[
 {id:'d1',cliente:'LOCATARIO TESTE',descricao:'Manutenção #5 · ABC1D23',valor_total:263.15,pago_anterior:0,juros:0,
  manutencao:{numero:5,placa:'ABC1D23',veiculo:'VW GOL MPI',motivo:'Manutenção para troca de correia e tensor',tipo:'corretiva',km:270251,entrada_em:'2026-11-23T15:19:51Z',concluida_em:'2026-11-23T16:25:03Z',
   itens:[{tipo:'servico',natureza:'corretiva',descricao:'SERVIÇO DO MECÂNICO',quantidade:1},{tipo:'peca',natureza:'corretiva',descricao:'TENSOR TENSIONADOR CORREIA AUXILIAR',quantidade:1},{tipo:'peca',natureza:'corretiva',descricao:'CORREIA ALTERNADOR',quantidade:2}]},
  parcelas:parcelas(26,10.12,10.15,'2026-11-23')},
 {id:'d2',cliente:'LOCATARIO TESTE',descricao:'Manutenção #22 · ABC1D23 · juros R$ 0,43',valor_total:750,pago_anterior:0,juros:0.43,
  manutencao:{numero:22,placa:'ABC1D23',veiculo:'VW GOL MPI',motivo:'Manutenção do Veículo',tipo:'corretiva',km:null,itens:[{tipo:'servico',natureza:'corretiva',descricao:'LIMPEZA DE BICO',quantidade:1}]},
  parcelas:parcelas(15,50,50,'2026-12-19').map(p=>({...p,recebido:0}))}];
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.TEST_BROWSER_PATH?{executablePath:process.env.TEST_BROWSER_PATH}:process.platform==='win32'?{executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}:{})});
 try{const page=await browser.newPage();const erros=[];page.on('pageerror',e=>erros.push(e.message));
  await page.route('https://qa.test/**',r=>{const f=new URL(r.request().url()).pathname.slice(1);
   if(f==='empresa-branding.js')return r.fulfill({contentType:'text/javascript',body:branding});
   if(!f)return r.fulfill({contentType:'text/html',body:'<!doctype html><title>t</title>'});
   return r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,f))});});
  await page.goto('https://qa.test/');
  const res=await page.evaluate(async debitos=>{const m=await import('/manutencao-pdf.mjs');
   const r1=m.montarManutencao(debitos[0],'2026-12-07'),r2=m.montarManutencao(debitos[1],'2026-12-07');
   const bytes=await m.gerarManutencaoPdf({db:null,company:{id:'a'},debitos,hoje:'2026-12-07'});
   const {PDFDocument}=await import('https://esm.sh/pdf-lib@1.17.1');const doc=await PDFDocument.load(bytes);
   return {r1:{resumo:r1.resumo,pagas:r1.pagas,vencidas:r1.vencidas,emAberto:r1.emAberto,hoje:r1.parcelas[14].situacao},r2:{resumo:r2.resumo,vencidas:r2.vencidas},paginas:doc.getPageCount(),b64:btoa(String.fromCharCode(...bytes))};},debitos);
  assert.match(res.r1.resumo,/^26x de R\$\s10,12 \(última R\$\s10,15\)$/);
  assert.equal(res.r1.pagas,2);assert.equal(res.r1.vencidas,12);assert.equal(res.r1.hoje,'Vence hoje');assert.equal(Math.round(res.r1.emAberto*100),24291);
  assert.match(res.r2.resumo,/^15x de R\$\s50,00$/);assert.equal(res.r2.vencidas,0);
  assert.ok(res.paginas>=1);
  fs.mkdirSync(path.join(root,'tests','prints'),{recursive:true});fs.writeFileSync(path.join(root,'tests','prints','manutencoes-parceladas.pdf'),Buffer.from(res.b64,'base64'));
  assert.deepEqual(erros,[]);console.log('browser ok: relatório de manutenções parceladas ('+res.paginas+' página(s))');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
