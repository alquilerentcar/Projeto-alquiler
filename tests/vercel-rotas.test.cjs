// A Vercel recusa a publicação inteira se uma rota tiver grupo dentro de grupo, ex.: /(a|b/(.*)). Use /(a|b/.*).
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const v=JSON.parse(fs.readFileSync(path.resolve(__dirname,'..','vercel.json'),'utf8'));
for(const k of ['redirects','rewrites','headers'])for(const {source} of v[k]||[]){let n=0;const s=source.replace(/\\./g,'');for(let i=0;i<s.length;i++){if(s[i]==='('){assert.ok(n===0||s[i+1]==='?',`vercel.json: grupo dentro de grupo em ${source}`);n++;}else if(s[i]===')')n--;}assert.equal(n,0,`vercel.json: parênteses em ${source}`);}
console.log('PASS: rotas do vercel.json aceitas pela Vercel.');
