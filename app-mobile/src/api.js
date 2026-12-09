// Conexão do app com o mesmo Supabase e o mesmo servidor do app do locatário (alquiler-app-locatario.vercel.app).
// Os dados vêm só pelas funções app_* do banco, que mostram apenas o que é do locatário logado.
// A chave abaixo é a publicável (a mesma do app web); nenhuma chave secreta fica no app.
import AsyncStorage from '@react-native-async-storage/async-storage';
import {createClient} from '@supabase/supabase-js';
import {Platform} from 'react-native';

export const SUPABASE_URL='https://xtelzwclrzzlsqjecscl.supabase.co';
const PUBLICAVEL='sb_publishable_37VAv7_GhtRLum-WVwMv0w_EiD0HqZ3';
export const SERVIDOR='https://alquiler-app-locatario.vercel.app/api/acesso';

export const db=createClient(SUPABASE_URL,PUBLICAVEL,{auth:{storage:AsyncStorage,storageKey:'alquiler-app-locatario',persistSession:true,autoRefreshToken:true,detectSessionInUrl:false},global:{fetch:(...a)=>fetch(...a)}});

// Mantém a sessão viva só com o app aberto (recomendação do Supabase para React Native).
export function ligarRenovacao(AppState){if(Platform.OS==='web')return ()=>{};
 const s=AppState.addEventListener('change',e=>{if(e==='active')db.auth.startAutoRefresh();else db.auth.stopAutoRefresh();});return ()=>s.remove();}

export async function servidor(corpo,token){
 let r,j;try{r=await fetch(SERVIDOR,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(corpo)});j=await r.json().catch(()=>({}));}
 catch{throw new Error('Sem internet. Confira a conexão e tente de novo.');}
 if(!r.ok)throw new Error(j.error||'Não foi possível concluir. Tente de novo.');return j;}

export async function rpc(nome){const {data,error}=await db.rpc(nome);
 if(error)throw new Error(/não liberado/i.test(error.message)?error.message:'Não foi possível carregar agora. Puxe para atualizar ou tente de novo.');return data;}

// Arquivos (CNH, contrato, CRLV, fotos): o servidor confere se são do locatário e devolve links que valem 5 minutos.
export async function links(itens){const {data:{session}}=await db.auth.getSession();if(!session)throw new Error('Entre de novo no app.');
 const j=await servidor({acao:'arquivos',itens:itens.map(x=>({bucket:x.bucket,path:x.path}))},session.access_token);return j.urls||[];}

// Pix (Mercado Pago): o servidor gera a cobrança do que vence até hoje e devolve QR Code, copia e cola e link.
async function tokenAtual(){const {data:{session}}=await db.auth.getSession();if(!session)throw new Error('Entre de novo no app.');return session.access_token;}
export async function gerarPix(valor){const j=await servidor(valor==null?{acao:'pix'}:{acao:'pix',valor},await tokenAtual());return j.pix;}
export async function situacaoPix(id){return servidor({acao:'pix_situacao',id},await tokenAtual());}
