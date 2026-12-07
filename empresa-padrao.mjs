// Empresa padrão: escolhida em Meu perfil; quem tem mais de uma empresa entra direto nela depois do login.
import {minhaTelaInicial} from './tela-inicial.mjs?v=20261127';
export async function lerPadrao(db){try{const {data,error}=await db.rpc('minha_empresa_padrao');return error?null:(data||null);}catch{return null;}}
export async function salvarPadrao(db,empresa){const {data,error}=await db.rpc('definir_empresa_padrao',{p_empresa:empresa||null});if(error)throw new Error(error.code==='PGRST202'?'Falta rodar sql/empresa_padrao.sql no Supabase.':error.message);return data;}
// Primeira tela da empresa: a tela inicial escolhida pelo administrador; senão Locação; senão Oficina.
export function telaDosModulos(modulos){if(modulos?.includes('locacao'))return 'dashboard.html';if(modulos?.includes('oficina'))return 'oficina.html?secao=manutencoes';return null;}
// Destino depois do login para quem tem várias empresas. null = sem padrão (segue o fluxo normal).
export async function destinoDaEmpresa(db,context){
 const padrao=await lerPadrao(db);if(!padrao||!context?.companies?.some(c=>c.id===padrao))return null;
 const {data:c,error}=await db.rpc('acessos_contexto',{p_empresa:padrao});if(error||!c||c.accessDenied)return null;
 sessionStorage.setItem('bgsys:empresa-id',padrao);
 return await minhaTelaInicial(db,padrao)||telaDosModulos(c.modules)||'modulos.html';}
