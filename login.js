import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';
import {entryDestination} from './access-policy.js';import {minhaTelaInicial} from './tela-inicial.mjs?v=20261127';
import {destinoDaEmpresa} from './empresa-padrao.mjs?v=20261207';
const db=createClient('https://xtelzwclrzzlsqjecscl.supabase.co','sb_publishable_37VAv7_GhtRLum-WVwMv0w_EiD0HqZ3');
const form=document.querySelector('#system-login-form'),message=document.querySelector('#login-message'),button=document.querySelector('#system-login-button'),senha=document.querySelector('#system-password'),caps=document.querySelector('#lg-caps');
// Aviso de Caps Lock enquanto digita a senha.
const verCaps=e=>{if(typeof e.getModifierState==='function')caps.hidden=!e.getModifierState('CapsLock');};
senha.addEventListener('keydown',verCaps);senha.addEventListener('keyup',verCaps);senha.addEventListener('blur',()=>{caps.hidden=true;});
const carregando=on=>{button.disabled=on;button.classList.toggle('carregando',on);button.setAttribute('aria-busy',String(on));};
form.addEventListener('submit',async event=>{
 event.preventDefault();if(button.disabled)return;message.textContent='';
 const usuario=form.elements.usuario.value.trim().toLowerCase(),password=senha.value;
 if(!usuario||!password){message.textContent=!usuario?'Digite seu e-mail ou usuário.':'Digite sua senha.';(!usuario?form.elements.usuario:senha).focus();return;}
 carregando(true);
 try {
  let error;
  if(usuario.includes('@'))({error}=await db.auth.signInWithPassword({email:usuario,password}));
  else {const response=await fetch('/api/login/usuario',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({usuario,password})});const result=await response.json().catch(()=>{throw new Error('Não foi possível entrar agora. Tente novamente em instantes.');});if(!response.ok)throw new Error(result.error||'Usuário ou senha incorretos.');({error}=await db.auth.setSession(result));}
  if(error)throw new Error('E-mail/usuário ou senha incorretos.');
  sessionStorage.removeItem('bgsys:empresa-id');
  const {data:context,error:contextError}=await db.rpc('acessos_contexto',{p_empresa:null});
  if(contextError||context?.schemaVersion!==2)throw new Error('Não foi possível carregar seu acesso. Tente novamente; se continuar, fale com o administrador.');
  if(context.accessDenied)throw new Error('Esta conta não possui vínculo ativo com uma empresa.');
  localStorage.removeItem('bgsys:empresa-cache');localStorage.removeItem('bgsys:usuario-cache');localStorage.removeItem('bgsys:empresa-cnpj');
  let destino=null;
  if(context.company?.id&&context.companies.length===1){sessionStorage.setItem('bgsys:empresa-id',context.company.id);destino=!context.developer?await minhaTelaInicial(db,context.company.id):null;}
  // Mais de uma empresa: entra direto na empresa padrão escolhida em Meu perfil.
  else destino=await destinoDaEmpresa(db,context);
  document.querySelector('.lg-card')?.classList.add('saindo');
  location.replace(destino||entryDestination(context));
 }catch(error){await db.auth.signOut();message.textContent=error.message||'Não foi possível entrar. Tente novamente.';carregando(false);senha.value='';senha.focus();}
});
