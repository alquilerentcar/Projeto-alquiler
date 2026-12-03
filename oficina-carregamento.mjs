// Carrega categorias e painel em paralelo. A proteção de acesso é sempre conferida pelo banco.
export async function carregarBaseOficina(rpc,empresa,secao){
 const categorias=rpc('oficina_categorias_listar',{p_empresa:empresa}).then(data=>({data})).catch(error=>({error}));
 let painel;
 try{painel=await rpc('oficina_painel_secao',{p_empresa:empresa,p_secao:secao});}
 catch(e){if(e.code!=='PGRST202'&&!/Could not find the function|PGRST202|schema cache|function .* does not exist/i.test(e.message||''))throw e;painel=await rpc('oficina_painel',{p_empresa:empresa});}
 return {painel,categorias:await categorias};
}
