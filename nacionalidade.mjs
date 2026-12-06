// Nacionalidade: lista para escolher (Brasileiro(a), Venezuelano(a), Americano(a)…) e "Outra" para digitar.
// O campo de texto original continua sendo o que vai para o banco e para o contrato; a lista só preenche ele.
export const NACIONALIDADES=['Brasileiro(a)','Venezuelano(a)','Americano(a)','Colombiano(a)','Peruano(a)','Boliviano(a)','Haitiano(a)','Cubano(a)','Argentino(a)','Paraguaio(a)','Uruguaio(a)','Chileno(a)','Equatoriano(a)','Guianense','Português(a)','Espanhol(a)','Italiano(a)','Chinês(a)'];
const OUTRA='__outra__';
const chave=t=>String(t||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z]/g,'');
// "brasileiro", "BRASILEIRA", "Brasileiro(a)" → "brasileiro(a)" (minúsculo, como entra no meio do contrato)
export function opcaoDe(valor){const k=chave(valor);if(!k)return '';
 const achada=NACIONALIDADES.find(n=>{const b=chave(n);if(b===k)return true;const raiz=b.endsWith('a')&&n.endsWith('(a)')?b.slice(0,-1):b;return k===raiz||k===raiz.replace(/o$/,'a')||k===raiz+'a';});return achada?achada.toLowerCase():null;}

export function montarNacionalidade(input,{padrao=''}={}){
 if(!input||input.dataset.nacionalidade)return;input.dataset.nacionalidade='1';
 const select=document.createElement('select');select.setAttribute('aria-label','Nacionalidade');select.className=input.className;
 select.add(new Option('Selecione',''));for(const n of NACIONALIDADES)select.add(new Option(n,n.toLowerCase()));select.add(new Option('Outra (digitar)',OUTRA));
 input.before(select);input.placeholder='Digite a nacionalidade';input.maxLength=input.maxLength>0?input.maxLength:40;
 const desc=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value');
 const mostrarTexto=v=>{input.hidden=!v;input.required=v&&select.required;};
 function sincronizar(){const v=desc.get.call(input),o=opcaoDe(v);
  if(!v){select.value='';mostrarTexto(false);}else if(o){select.value=o;if(v!==o)desc.set.call(input,o);mostrarTexto(false);}else{select.value=OUTRA;mostrarTexto(true);}}
 // Quem preenche o formulário por código (editar cliente, assistente, rascunho) muda input.value: a lista acompanha.
 Object.defineProperty(input,'value',{configurable:true,get(){return desc.get.call(input);},set(v){desc.set.call(input,v);sincronizar();}});
 select.addEventListener('change',()=>{if(select.value===OUTRA){desc.set.call(input,'');mostrarTexto(true);input.focus();}else{desc.set.call(input,select.value);mostrarTexto(false);}input.dispatchEvent(new Event('input',{bubbles:true}));});
 input.form?.addEventListener('reset',()=>setTimeout(()=>{if(padrao&&!desc.get.call(input))desc.set.call(input,padrao);sincronizar();},0));
 if(padrao&&!desc.get.call(input))desc.set.call(input,padrao);
 sincronizar();
 return {select,sincronizar};
}
