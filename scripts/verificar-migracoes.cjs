const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),m=JSON.parse(fs.readFileSync(root+'/sql/melhorias-20261203.manifest.json','utf8'));
for(const f of m.migracoes){const s=fs.readFileSync(root+'/'+f.arquivo,'utf8').replace(/\r\n/g,'\n');if(crypto.createHash('sha256').update(s).digest('hex')!==f.sha256)throw Error('Migração mudou: revise a versão e o manifesto de '+f.arquivo);}
console.log('Manifesto local íntegro. A aplicação na produção deve ser conferida em sistema_migracoes.');
