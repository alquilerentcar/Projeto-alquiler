// Recursos compartilhados aceitam um dos módulos; APIs financeiras/contratuais continuam Locação.
const shared=new Set(['/api/assistente/conversar','/api/assistente/extrair','/api/assistente/status','/api/whatsapp-status','/api/whatsapp/status','/api/whatsapp-enviar','/api/whatsapp/enviar']);
function modulosDaRota(route){return shared.has(route)?['locacao','oficina']:['locacao'];}
async function exigirModuloDaRota(request,route,check){const empresa=request.headers['x-empresa-id'];if(!empresa)throw Object.assign(Error('Selecione a empresa.'),{status:403});for(const module of modulosDaRota(route))if(await check(empresa,module))return;throw Object.assign(Error('Empresa, licença ou módulo sem acesso.'),{status:403});}
module.exports={modulosDaRota,exigirModuloDaRota};
