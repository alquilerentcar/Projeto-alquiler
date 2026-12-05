// Conferência do KM de toda a frota: a equipe digita o KM do painel de cada carro e salva tudo de uma vez.
// Vira a base exata para o rastreador calcular KM diário, troca de óleo e tempo parado.
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const km=n=>Number(n).toLocaleString('pt-BR')+' km';
const dia=v=>v?new Date(v).toLocaleDateString('pt-BR',{timeZone:'America/Manaus'}):'sem data';
const agoraManaus=()=>new Date(Date.now()-4*3600000).toISOString().slice(0,16);

export function openKmConference(db,company,carros,aoSalvar){
 let dialog=document.querySelector('#fleet-km-conference');
 if(!dialog){dialog=el('dialog',null,'client-dialog km-conf');dialog.id='fleet-km-conference';document.body.append(dialog);}
 dialog.replaceChildren();
 const topo=el('div',null,'dialog-header'),fechar=el('button','×','icon-button');fechar.type='button';fechar.setAttribute('aria-label','Fechar');fechar.onclick=()=>dialog.close();
 topo.append(el('h2','Conferir KM da frota'),fechar);
 const corpo=el('div',null,'dialog-body');
 corpo.append(el('p','Digite o KM que está no painel de cada carro agora. Deixe em branco o carro que não conferiu. Esse KM vira a base exata para o rastreador calcular o KM diário, a troca de óleo e o tempo parado.','km-conf-ajuda'));
 const quando=el('label','Data e hora da conferência'),momento=el('input');momento.type='datetime-local';momento.required=true;momento.value=agoraManaus();momento.max=agoraManaus();quando.append(momento);
 const busca=el('input');busca.type='search';busca.placeholder='Buscar placa, modelo ou locatário';busca.setAttribute('aria-label','Buscar carro');
 const barra=el('div',null,'km-conf-barra');barra.append(quando,busca);corpo.append(barra);
 const tabela=el('table',null,'km-conf-tabela'),cab=el('thead'),linhaCab=el('tr');for(const t of ['Carro','Com quem','Último KM','KM do painel agora',''])linhaCab.append(el('th',t));cab.append(linhaCab);
 const tbody=el('tbody');tabela.append(cab,tbody);const rolagem=el('div',null,'km-conf-rolagem');rolagem.append(tabela);corpo.append(rolagem);
 const linhas=new Map();
 for(const c of carros){
  const tr=el('tr');tr.dataset.busca=`${c.placa} ${c.modelo||''} ${c.quem||''}`.toLocaleLowerCase('pt-BR');
  const carro=el('td');carro.append(el('strong',c.placa),el('small',c.modelo||''));
  const ultimo=el('td');ultimo.append(el('strong',c.km==null?'Não informado':km(c.km)),el('small',c.km==null?'':dia(c.data)));
  const campo=el('input');campo.inputMode='numeric';campo.placeholder=c.km==null?'KM':String(c.km);campo.setAttribute('aria-label','KM do painel '+c.placa);campo.maxLength=9;
  const aviso=el('td',null,'km-conf-aviso');
  campo.oninput=()=>{campo.value=campo.value.replace(/\D/g,'');aviso.textContent='';tr.classList.remove('erro','ok');
   const v=Number(campo.value);if(campo.value&&c.km!=null&&v<c.km){aviso.textContent='Menor que o último KM';tr.classList.add('erro');}
   else if(campo.value&&c.km!=null&&v-c.km>20000)aviso.textContent='+'+km(v-c.km)+'. Confira';
   contar();};
  const td=el('td');td.append(campo);tr.append(carro,el('td',c.quem||'Livre'),ultimo,td,aviso);tbody.append(tr);linhas.set(c.id,{tr,campo,aviso,carro:c});
 }
 if(!carros.length)tbody.append(Object.assign(el('tr'),{innerHTML:'<td colspan="5">Nenhum carro na frota.</td>'}));
 busca.oninput=()=>{const q=busca.value.toLocaleLowerCase('pt-BR');for(const {tr} of linhas.values())tr.hidden=!tr.dataset.busca.includes(q);};
 const rodape=el('div',null,'km-conf-rodape'),contador=el('span'),erro=el('p',null,'erro'),salvar=el('button','Salvar KM conferido','btn btn-primary');salvar.type='button';erro.setAttribute('role','alert');
 rodape.append(contador,salvar);corpo.append(erro,rodape);
 function preenchidos(){return [...linhas.entries()].filter(([,l])=>l.campo.value&&!l.tr.classList.contains('ok'));}
 function contar(){const n=preenchidos().length;contador.textContent=n?`${n} carro(s) para salvar`:'Nenhum KM digitado';salvar.disabled=!n;}
 contar();
 salvar.onclick=async()=>{
  erro.textContent='';const itens=preenchidos();if(!itens.length)return;
  if(!momento.value){erro.textContent='Informe a data e hora da conferência.';return;}
  const leitura=new Date(momento.value+':00-04:00');if(leitura>new Date()){erro.textContent='A data da conferência não pode ser no futuro.';return;}
  salvar.disabled=true;salvar.textContent='Salvando…';
  try{
   const {data,error}=await db.rpc('frota_conferir_km',{p_empresa:company.id,p_leitura:leitura.toISOString(),p_itens:itens.map(([id,l])=>({carro_id:id,km:l.campo.value}))});
   if(error)throw new Error(error.code==='PGRST202'?'Rode sql/frota_km_conferencia.sql no Supabase para ativar a conferência.':error.message);
   let ok=0,falha=0;
   for(const r of data||[]){const l=linhas.get(r.carro_id);if(!l)continue;l.tr.classList.remove('erro','ok');if(r.ok){ok++;l.tr.classList.add('ok');l.aviso.textContent='Salvo';l.campo.disabled=true;}else{falha++;l.tr.classList.add('erro');l.aviso.textContent=r.erro;}}
   erro.textContent=falha?`${ok} salvo(s). ${falha} com problema: veja a linha em vermelho.`:'';
   if(ok&&typeof aoSalvar==='function')aoSalvar(ok,falha);
  }catch(e){erro.textContent=e.message;}
  finally{salvar.textContent='Salvar KM conferido';contar();}
 };
 dialog.append(topo,corpo);if(!dialog.open)dialog.showModal();
}
