import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';
import {requireAuth,bindLogout} from './auth-guard.js';
import {mountInfracoes} from './infracoes.mjs?v=20261216b';
const db=createClient('https://xtelzwclrzzlsqjecscl.supabase.co','sb_publishable_37VAv7_GhtRLum-WVwMv0w_EiD0HqZ3');
await requireAuth(db);bindLogout(db);
const t=document.querySelector('#toast');let timer;
const toast=(m,erro=false)=>{if(!t)return;t.textContent=m;t.classList.toggle('error',erro);t.classList.add('show');clearTimeout(timer);timer=setTimeout(()=>t.classList.remove('show'),3500);};
await mountInfracoes({db,company:window.alquilerContext.company,host:document.querySelector('#infracoes-host'),toast});
