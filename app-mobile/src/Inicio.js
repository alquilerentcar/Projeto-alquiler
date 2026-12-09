// Tela principal igual ao app web: "Olá, nome · empresa" e quatro abas com a barra embaixo (Perfil, Financeiro, Documentos, Histórico).
import {useCallback,useEffect,useState} from 'react';
import {ActivityIndicator,Alert,Image,Linking,Platform,Pressable,RefreshControl,ScrollView,Text,View} from 'react-native';
import {LinearGradient} from 'expo-linear-gradient';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {links,rpc} from './api';
import {NOME,brl,cpfFmt,data,diaSemana,primeiroNome,separar} from './formato';
import Pix from './Pix';
import Topo from './Topo';
import {Botao,Cartao,H2,Icone,SOMBRA,Sub,Txt,useTema} from './ui';

const ABAS=[['perfil','Perfil'],['financeiro','Financeiro'],['documentos','Documentos'],['historico','Histórico']];
const avisar=m=>Platform.OS==='web'?window.alert(m):Alert.alert('Alquiler',m);

export default function Inicio({resumo,nome,sair}){const {c}=useTema();const ins=useSafeAreaInsets();const [aba,setAba]=useState('financeiro');
 const ola='Olá, '+primeiroNome(resumo?.locatario?.nome||nome)+(resumo?.empresa?' · '+resumo.empresa:'');
 return <View style={{flex:1,backgroundColor:c.fundo}}><Topo sair={sair}/>
  <Conteudo key={aba} aba={aba} resumo={resumo} ola={ola}/>
  <View accessibilityRole="tablist" style={[{flexDirection:'row',backgroundColor:c.cartao,borderTopWidth:1,borderTopColor:c.linha,paddingTop:6,paddingHorizontal:4,paddingBottom:6+ins.bottom},!c.escuro&&SOMBRA]}>
   {ABAS.map(([k,rot])=>{const on=aba===k,cor=on?c.royal:c.suave;
    return <Pressable key={k} onPress={()=>setAba(k)} accessibilityRole="tab" accessibilityState={{selected:on}} style={{flex:1,alignItems:'center',paddingVertical:6,gap:3}}>
     <View style={{width:34,height:28,borderRadius:10,alignItems:'center',justifyContent:'center',backgroundColor:on?c.royalClaro:'transparent'}}><Icone nome={k} cor={cor}/></View>
     <Text style={{fontSize:12,fontWeight:'600',color:cor}}>{rot}</Text></Pressable>;})}
  </View></View>;}

// Cada aba busca os próprios dados; puxar para baixo atualiza.
function Conteudo({aba,resumo,ola}){const {c}=useTema();
 const [dados,setDados]=useState(null);const [erro,setErro]=useState('');const [atualizando,setAtualizando]=useState(false);
 const fn={financeiro:'app_financeiro',documentos:'app_documentos',historico:'app_historico',perfil:'app_perfil'}[aba];
 const carregar=useCallback(async()=>{setErro('');try{setDados(await rpc(fn)||{});}catch(e){setErro(e.message);}},[fn]);
 useEffect(()=>{carregar();},[carregar]);
 const puxar=async()=>{setAtualizando(true);await carregar();setAtualizando(false);};
 return <ScrollView contentContainerStyle={{padding:16,paddingBottom:24,maxWidth:560,width:'100%',alignSelf:'center'}} refreshControl={<RefreshControl refreshing={atualizando} onRefresh={puxar}/>}>
  <Text style={{fontSize:18.5,fontWeight:'700',color:c.texto,marginTop:2,marginBottom:14,marginHorizontal:2}}>{ola}</Text>
  {aba==='perfil'&&<Carro r={resumo}/>}
  {erro?<Text style={{color:c.erro,fontWeight:'600',marginBottom:10}}>{erro}</Text>:null}
  {erro?<Botao tipo="secundario" titulo="Tentar de novo" onPress={carregar}/>:
   !dados?<Sub style={{textAlign:'center'}}>Carregando…</Sub>:
   aba==='financeiro'?<Financeiro f={dados} recarregar={carregar}/>:aba==='documentos'?<Documentos d={dados} temCarro={!!resumo?.veiculo}/>:aba==='historico'?<Historico h={dados}/>:<Perfil p={dados}/>}
 </ScrollView>;}

function Carro({r}){if(!r)return null;
 if(!r.veiculo)return <Cartao><H2>Seu carro</H2><Sub>Você não está com carro no momento. Seu histórico, pagamentos e documentos continuam aqui.</Sub></Cartao>;
 return <Cartao><H2>Seu carro</H2><Txt style={{fontWeight:'800',fontSize:17.5,marginVertical:2}}>{[r.veiculo.marca,r.veiculo.modelo].filter(Boolean).join(' ')} · {r.veiculo.placa}</Txt>
  {r.locacao?.diaria?<Txt>Diária: {brl(r.locacao.diaria)}</Txt>:null}
  {r.locacao?.inicio?<Sub>Com você desde {data(r.locacao.inicio)}</Sub>:null}
  {r.veiculo.ultimo_km?<Sub>Último KM registrado: {Number(r.veiculo.ultimo_km.km).toLocaleString('pt-BR')} em {data(r.veiculo.ultimo_km.leitura_em)}</Sub>:null}</Cartao>;}

// ===== Financeiro: o que está atrasado, o que vence, o que está pagando e o que já pagou =====
function Financeiro({f,recarregar}){const {c}=useTema();const x=separar(f);const [todos,setTodos]=useState(false);const [pagando,setPagando]=useState(false);const devido=x.soma(x.atraso)+x.soma(x.deHoje);const [verPagos,setVerPagos]=useState(false);const n=x.atraso.length;
 return <View>
  <LinearGradient colors={['#0b1f4d','#1d3fd0']} start={{x:0,y:0}} end={{x:1,y:1}} style={{borderRadius:16,padding:18,marginBottom:14}}>
   <Text style={{color:'#fff',opacity:.9,fontSize:14.5}}>Para ficar em dia hoje</Text>
   <Text style={{color:'#fff',fontSize:33,fontWeight:'800',marginTop:2,marginBottom:12,letterSpacing:-.5}}>{brl(x.emDia)}</Text>
   <View style={{flexDirection:'row',gap:8}}>{[['Em atraso',x.soma(x.atraso),n>0],['Vence hoje',x.soma(x.deHoje)],['Próximos 7 dias',x.soma(x.semana)]].map(([rot,v,ruim])=>
    <View key={rot} style={{flex:1,borderRadius:12,paddingVertical:8,paddingHorizontal:10,backgroundColor:ruim?'rgba(255,120,120,.25)':'rgba(255,255,255,.13)'}}>
     <Text style={{color:'#fff',opacity:.9,fontSize:11.5}}>{rot}</Text><Text style={{color:'#fff',fontWeight:'700',fontSize:15}}>{brl(v)}</Text></View>)}</View>
   {devido>0?<Pressable onPress={()=>setPagando(true)} accessibilityRole="button" style={({pressed})=>({marginTop:14,backgroundColor:'#fff',borderRadius:12,paddingVertical:13,alignItems:'center',flexDirection:'row',justifyContent:'center',gap:8,opacity:pressed?.85:1})}>
    <Text style={{color:'#0b1f4d',fontWeight:'800',fontSize:16}}>Pagar com Pix · {brl(devido)}</Text></Pressable>:null}
   <Text style={{color:'#fff',opacity:.85,fontSize:12.5,marginTop:10}}>Diária paga até {f.multa_ate||'00:00'} não tem multa.</Text>
  </LinearGradient>
  <Pix aberto={pagando} total={devido} atrasado={x.soma(x.atraso)} fechar={()=>{setPagando(false);recarregar&&recarregar();}} pago={()=>recarregar&&recarregar()}/>
  {f.caucao?<Caucao k={f.caucao}/>:null}
  <View style={{flexDirection:'row',gap:10,alignItems:'flex-start',paddingVertical:12,paddingHorizontal:14,borderRadius:14,marginBottom:14,backgroundColor:n?c.erroFundo:c.okFundo}}>
   <Icone nome={n?'alerta':'ok'} cor={n?c.erro:c.ok}/>
   <Text style={{flex:1,fontWeight:'600',fontSize:15,color:n?c.erro:c.ok}}>{n?`Você tem ${n} pagamento${n>1?'s':''} atrasado${n>1?'s':''} (${brl(x.soma(x.atraso))}). Pague pelo Pix aqui no app ou fale com a locadora.`:x.deHoje.length?'Nada atrasado. Só falta o que vence hoje.':'Você está em dia. Obrigado!'}</Text></View>
  <Lista titulo="Em atraso" itens={x.atraso} x={x} tipo="atrasado"/>
  <Lista titulo="Vence hoje" itens={x.deHoje} x={x} tipo="hoje"/>
  <Lista titulo="Próximos vencimentos" itens={todos?x.proximos:x.proximos.slice(0,8)} total={x.proximos} x={x}/>
  {!todos&&x.proximos.length>8?<Botao tipo="secundario" titulo={`Ver todos (${x.proximos.length})`} onPress={()=>setTodos(true)} style={{marginTop:8}}/>:null}
  {(f.parcelamentos||[]).length?<><Secao titulo="O que você está pagando" info={f.parcelamentos.length+(f.parcelamentos.length===1?' parcelamento':' parcelamentos')}/>
   {f.parcelamentos.map((p,i)=><Plano key={i} p={p}/>)}</>:null}
  <Pressable onPress={()=>setVerPagos(!verPagos)} accessibilityRole="button" accessibilityState={{expanded:verPagos}} style={{paddingVertical:14,paddingHorizontal:2}}>
   <Text style={{color:c.royal,fontWeight:'700',fontSize:16}}>{verPagos?'▾':'▸'} Ver o que já paguei ({(f.pagos||[]).length})</Text></Pressable>
  {verPagos?<Caixa>{!(f.pagos||[]).length?<Sub style={{padding:14}}>Nenhum pagamento registrado ainda.</Sub>:
   f.pagos.map((p,i)=><Item key={i} primeiro={i===0} tipo="pago" dia={String(p.recebido_em||p.referencia).slice(0,10)} titulo={p.tipo==='diaria'?'Diária · '+(p.descricao||''):(NOME[p.tipo]||'Pagamento')}
    sub={(p.tipo==='diaria'?'referente a '+data(p.referencia):p.descricao)+' · pago em '+data(p.recebido_em)} valor={brl(p.valor)}/>)}</Caixa>:null}
 </View>;}
function Caucao({k}){const {c}=useTema();const tot=Number(k.total)||0,pg=Number(k.pago)||0,falta=Number(k.falta)||0;const pct=tot>0?Math.min(100,pg/tot*100):0;
 return <View style={[{backgroundColor:c.cartao,borderWidth:1,borderColor:c.linha,borderRadius:16,padding:16,marginBottom:14},!c.escuro&&SOMBRA]}>
  <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'baseline'}}><Text style={{fontSize:16,fontWeight:'700',color:c.texto}}>Sua caução</Text>
   <Text style={{color:falta>0?c.alerta:c.ok,fontWeight:'700',fontSize:13.5}}>{falta>0?'faltam '+brl(falta):'completa'}</Text></View>
  <Text style={{fontSize:26,fontWeight:'800',color:c.texto,marginTop:4}}>{brl(pg)}<Text style={{fontSize:15,fontWeight:'600',color:c.suave}}> de {brl(tot)}</Text></Text>
  <View style={{height:8,borderRadius:99,backgroundColor:c.royalClaro,marginTop:10,overflow:'hidden'}}><View style={{width:pct+'%',height:8,borderRadius:99,backgroundColor:falta>0?c.royal:c.ok}}/></View>
  <Sub style={{marginTop:8}}>Valor guardado com a locadora, devolvido no fim do contrato conforme as regras.</Sub></View>;}
function Secao({titulo,info}){const {c}=useTema();return <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'baseline',marginTop:18,marginBottom:8,marginHorizontal:2}}>
 <Text style={{fontSize:16,fontWeight:'700',color:c.texto}}>{titulo}</Text>{info?<Text style={{color:c.suave,fontSize:14,fontWeight:'600'}}>{info}</Text>:null}</View>;}
function Caixa({children}){const {c}=useTema();return <View style={[{backgroundColor:c.cartao,borderWidth:1,borderColor:c.linha,borderRadius:16,overflow:'hidden'},!c.escuro&&SOMBRA]}>{children}</View>;}
function Etiqueta({texto,ruim}){const {c}=useTema();return <Text style={{fontSize:11.5,fontWeight:'700',paddingHorizontal:8,paddingVertical:1,borderRadius:999,overflow:'hidden',backgroundColor:ruim?c.erroFundo:c.royalClaro,color:ruim?c.erro:c.royal}}> {texto} </Text>;}
function Lista({titulo,itens,total,x,tipo}){const todos=total||itens;if(!todos.length)return null;
 return <><Secao titulo={titulo} info={todos.length+(todos.length===1?' item · ':' itens · ')+brl(x.soma(todos))}/>
  <Caixa>{itens.map((it,i)=>{const sub=[];if(it.tipo!=='diaria'&&it.detalhe)sub.push(it.detalhe);
   if(Number(it.recebido)>0)sub.push('já pagou '+brl(it.recebido)+' de '+brl(it.valor));
   sub.push(it.vencimento<x.hoje?'venceu em '+data(it.vencimento):it.vencimento===x.hoje?'vence hoje':'vence em '+data(it.vencimento));
   const et=[];if(it.parcela&&it.parcelas)et.push(<Etiqueta key="p" texto={`parcela ${it.parcela} de ${it.parcelas}`}/>);if(Number(it.multa)>0)et.push(<Etiqueta key="m" texto="com multa" ruim/>);
   return <Item key={i} primeiro={i===0} tipo={tipo} dia={it.vencimento} titulo={it.tipo==='diaria'?'Diária · '+(it.detalhe||''):(it.titulo||NOME[it.tipo]||'Parcela')} etiquetas={et} sub={sub.join(' · ')} valor={brl(x.falta(it))}/>;})}</Caixa></>;}
function Item({dia,titulo,etiquetas,sub,valor,tipo,primeiro}){const {c}=useTema();
 const [fundo,frente]=tipo==='atrasado'?[c.erroFundo,c.erro]:tipo==='hoje'?[c.alertaFundo,c.alerta]:tipo==='pago'?[c.okFundo,c.ok]:[c.royalClaro,c.royal];
 return <View style={{flexDirection:'row',alignItems:'center',gap:12,paddingVertical:12,paddingHorizontal:14,borderTopWidth:primeiro?0:1,borderTopColor:c.linha}}>
  <View style={{width:52,alignItems:'center',borderRadius:12,backgroundColor:fundo,paddingVertical:6}}>
   <Text style={{fontSize:18,fontWeight:'700',color:frente}}>{String(dia).slice(8,10)}/{String(dia).slice(5,7)}</Text>
   <Text style={{fontSize:11,fontWeight:'700',color:frente,textTransform:'uppercase'}}>{diaSemana(dia)}</Text></View>
  <View style={{flex:1,minWidth:0}}><Text style={{fontSize:15.5,fontWeight:'700',color:c.texto}}>{titulo}{etiquetas?.length?' ':''}{etiquetas}</Text><Sub style={{marginVertical:0}}>{sub}</Sub></View>
  <Text style={{fontWeight:'800',fontSize:16,color:tipo==='atrasado'?c.erro:tipo==='pago'?c.ok:c.texto}}>{valor}</Text></View>;}
function Plano({p}){const {c}=useTema();const falta=Number(p.total)-Number(p.pago),pct=Math.min(100,Math.round(Number(p.pago)/Math.max(1,Number(p.total))*100));
 return <Cartao style={{marginBottom:10}}><View style={{flexDirection:'row',justifyContent:'space-between',gap:10}}>
   <View style={{flex:1}}><Txt style={{fontWeight:'700',fontSize:15.5}}>{NOME[p.categoria]||'Parcelamento'}</Txt><Sub>{p.descricao||''}</Sub></View>
   <View style={{alignItems:'flex-end'}}><Txt style={{fontWeight:'800'}}>{brl(falta)}</Txt><Sub>faltam</Sub></View></View>
  <View style={{height:10,borderRadius:999,backgroundColor:c.royalClaro,overflow:'hidden',marginTop:10,marginBottom:6}}><View style={{height:10,borderRadius:999,backgroundColor:c.royal,width:pct+'%'}}/></View>
  <View style={{flexDirection:'row',justifyContent:'space-between',flexWrap:'wrap',gap:8}}>
   <Text style={{fontSize:13.5,color:c.suave}}>{p.pagas} de {p.parcelas} parcelas pagas · {brl(p.pago)} de {brl(p.total)}</Text>
   {p.atrasadas>0?<Text style={{fontSize:13.5,color:c.erro,fontWeight:'700'}}>{p.atrasadas+(p.atrasadas>1?' parcelas atrasadas':' parcela atrasada')}</Text>:
    p.proxima?<Text style={{fontSize:13.5,color:c.suave}}>próxima: {brl(p.valor_proxima)} em {data(p.proxima)}</Text>:null}</View></Cartao>;}

// ===== Documentos: abre o arquivo por um link que vale 5 minutos =====
async function abrir(item,setOcupado){setOcupado(true);try{const [u]=await links([item]);if(!u)throw new Error('Arquivo não disponível. Fale com a locadora.');await Linking.openURL(u);}
 catch(e){avisar(e.message);}finally{setOcupado(false);}}
function Documentos({d,temCarro}){
 const grupos=[['Documento do carro',d.veiculo,temCarro?'O documento do carro ainda não foi anexado. Peça à locadora.':'Você não está com carro no momento.',it=>[it.tipo==='crlv'?'CRLV':String(it.tipo||'').toUpperCase(),it.validade?'válido até '+data(it.validade):''].filter(Boolean).join(' · ')],
  ['Minha CNH',d.cnh,'Sua CNH não está anexada no cadastro.',()=>'Foto ou PDF enviado no cadastro'],
  ['Contratos',d.contratos,'Nenhum contrato disponível.',it=>[it.placa,it.data?'início '+data(it.data):'',it.assinado?'assinado':''].filter(Boolean).join(' · ')],
  ['Termos',d.termos,'Nenhum termo disponível.',it=>[it.placa,it.data?data(it.data):''].filter(Boolean).join(' · ')]];
 return <View>{grupos.map(([tit,lista,vazio,desc])=><Cartao key={tit}><H2>{tit}</H2>
  {!lista?.length?<Sub>{vazio}</Sub>:lista.map((it,i)=><Doc key={i} it={it} desc={desc(it)} primeiro={i===0}/>)}</Cartao>)}</View>;}
function Doc({it,desc,primeiro}){const {c}=useTema();const [ocupado,setOcupado]=useState(false);
 return <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:12,paddingVertical:11,borderTopWidth:primeiro?0:1,borderTopColor:c.linha}}>
  <View style={{flex:1,minWidth:0}}><Txt style={{fontWeight:'700'}}>{it.nome||'Documento'}</Txt><Sub style={{marginVertical:0}}>{desc}</Sub></View>
  <Botao tipo="secundario" titulo="Abrir" carregando={ocupado} onPress={()=>abrir(it,setOcupado)}/></View>;}

// ===== Histórico: linha do tempo =====
function Historico({h}){const {c}=useTema();const ev=[];
 for(const l of h.locacoes||[])ev.push({quando:l.inicio,titulo:'Contrato · '+(l.veiculo?l.veiculo+' · ':'')+(l.placa||''),sub:'De '+data(l.inicio)+(l.fim?' até '+data(l.fim):' · em andamento')+(l.diaria?' · diária '+brl(l.diaria):''),fotos:l.fotos});
 for(const o of h.ocupacoes||[])ev.push({quando:o.inicio,titulo:'Carro · '+(o.veiculo?o.veiculo+' · ':'')+(o.placa||''),sub:(o.inicio?'De '+data(o.inicio):'')+(o.fim?' até '+data(o.fim):' · em andamento')+(o.diaria?' · diária '+brl(o.diaria):''),fotos:[]});
 for(const x of h.trocas||[])ev.push({quando:x.data,titulo:'Troca de carro · '+data(x.data),sub:[(x.de?.placa||'?')+' → '+(x.para?.placa||'?'),x.tipo==='temporaria'?'temporária':x.tipo==='permanente'?'permanente':'',x.motivo].filter(Boolean).join(' · '),fotos:x.fotos,troca:true});
 ev.sort((a,b)=>String(b.quando||'').localeCompare(String(a.quando||'')));
 if(!ev.length)return <Sub style={{textAlign:'center'}}>Ainda não há histórico.</Sub>;
 return <Cartao><H2>Minha movimentação</H2><View style={{borderLeftWidth:2,borderLeftColor:c.linha,marginLeft:14,paddingLeft:12}}>{ev.map((e,i)=><Evento key={i} e={e}/>)}</View></Cartao>;}
function Evento({e}){const {c}=useTema();const [fotos,setFotos]=useState(null);const [ocupado,setOcupado]=useState(false);
 const ver=async()=>{if(fotos){setFotos(null);return;}setOcupado(true);try{setFotos((await links(e.fotos)).filter(Boolean));}catch(err){avisar(err.message);}finally{setOcupado(false);}};
 return <View style={{paddingBottom:16,gap:4}}>
  <View style={{position:'absolute',left:-21,top:4,width:12,height:12,borderRadius:6,backgroundColor:e.troca?'#f0a23a':c.royal}}/>
  <Txt style={{fontWeight:'700'}}>{e.titulo}</Txt><Sub style={{marginVertical:0}}>{e.sub}</Sub>
  {e.fotos?.length?<Botao tipo="secundario" titulo={fotos?'Esconder fotos':`Ver fotos (${e.fotos.length})`} carregando={ocupado} onPress={ver} style={{alignSelf:'flex-start',marginTop:4}}/>:null}
  {fotos?<View style={{flexDirection:'row',flexWrap:'wrap',gap:6,marginTop:6}}>{fotos.length?fotos.map((u,i)=><Pressable key={i} onPress={()=>Linking.openURL(u)}>
   <Image source={{uri:u}} style={{width:88,height:88,borderRadius:10,backgroundColor:c.linha}} accessibilityLabel="Foto do carro"/></Pressable>):<Sub>Fotos indisponíveis.</Sub>}</View>:null}</View>;}

// ===== Perfil =====
const CAMPOS=[['nome_completo','Nome'],['cpf','CPF'],['data_nascimento','Nascimento'],['rg','RG'],['cnh','CNH'],['cnh_validade','Validade da CNH'],['contato_1_numero','Celular'],['email','E-mail'],
 ['endereco','Endereço'],['bairro','Bairro'],['cidade','Cidade'],['cep','CEP'],['profissao','Profissão'],['estado_civil','Estado civil'],['contato_2_responsavel','Contato 2'],['contato_3_responsavel','Contato 3']];
const fmtCampo=(k,v,p)=>{if(['data_nascimento','cnh_validade'].includes(k))return data(v);if(k==='cpf')return cpfFmt(v);
 if(k==='endereco')return [v,p.numero,p.complemento].filter(Boolean).join(', ');if(k==='cidade')return [v,p.uf].filter(Boolean).join(' - ');
 if(k.startsWith('contato_')&&k.endsWith('_responsavel'))return [v,p[k.replace('responsavel','numero')]].filter(Boolean).join(' · ');return String(v);};
function Perfil({p}){const {c}=useTema();const linhas=CAMPOS.filter(([k])=>p[k]!=null&&p[k]!=='');
 return <><Cartao><H2>Meus dados</H2>{!linhas.length?<Sub>Sem dados no cadastro.</Sub>:linhas.map(([k,rot])=><View key={k} style={{flexDirection:'row',gap:14,marginBottom:8}}>
   <Text style={{color:c.suave,fontSize:14.5,width:118}}>{rot}</Text><Text style={{flex:1,color:c.texto,fontWeight:'600',fontSize:15.5}}>{fmtCampo(k,p[k],p)}</Text></View>)}</Cartao>
  <Sub style={{textAlign:'center'}}>Algum dado errado? Fale com a locadora para corrigir.</Sub></>;}
