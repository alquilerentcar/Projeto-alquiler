// Tela principal: carro atual e quatro abas (Financeiro, Documentos, Histórico, Perfil), como no app web.
import {useCallback,useEffect,useState} from 'react';
import {ActivityIndicator,Alert,Image,Linking,Platform,Pressable,RefreshControl,ScrollView,StyleSheet,Text,View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {db,links,rpc} from './api';
import {NOME,brl,cpfFmt,data,diaSemana,primeiroNome,separar} from './formato';
import {Botao,Cartao,Sub,Titulo,cor} from './ui';

const ABAS=[['financeiro','Financeiro'],['documentos','Documentos'],['historico','Histórico'],['perfil','Perfil']];
const avisar=m=>Platform.OS==='web'?window.alert(m):Alert.alert('Alquiler',m);

export default function Inicio({resumo,nome,sair}){
 const ins=useSafeAreaInsets();const [aba,setAba]=useState('financeiro');
 return <View style={{flex:1,backgroundColor:cor.fundo}}>
  <View style={[t.topo,{paddingTop:ins.top+12}]}>
   <View style={{flex:1}}><Text style={t.ola}>Olá, {primeiroNome(resumo?.locatario?.nome||nome)}</Text>{resumo?.empresa?<Text style={t.empresa}>{resumo.empresa}</Text>:null}</View>
   <Pressable onPress={sair} accessibilityRole="button" style={t.sair}><Text style={{color:'#fff',fontWeight:'600'}}>Sair</Text></Pressable>
  </View>
  <Conteudo key={aba} aba={aba} resumo={resumo}/>
  <View style={[t.abas,{paddingBottom:ins.bottom||8}]} accessibilityRole="tablist">
   {ABAS.map(([k,rot])=><Pressable key={k} onPress={()=>setAba(k)} accessibilityRole="tab" accessibilityState={{selected:aba===k}} style={t.aba}>
    <View style={[t.ponto,aba===k&&{backgroundColor:cor.azul}]}/><Text style={[t.abaTxt,aba===k&&{color:cor.azul,fontWeight:'800'}]}>{rot}</Text></Pressable>)}
  </View></View>;}

// Cada aba busca os próprios dados; puxar para baixo atualiza.
function Conteudo({aba,resumo}){
 const [dados,setDados]=useState(null);const [erro,setErro]=useState('');const [atualizando,setAtualizando]=useState(false);
 const fn={financeiro:'app_financeiro',documentos:'app_documentos',historico:'app_historico',perfil:'app_perfil'}[aba];
 const carregar=useCallback(async()=>{setErro('');try{setDados(await rpc(fn)||{});}catch(e){setErro(e.message);}},[fn]);
 useEffect(()=>{carregar();},[carregar]);
 const puxar=async()=>{setAtualizando(true);await carregar();setAtualizando(false);};
 return <ScrollView contentContainerStyle={{padding:16,paddingBottom:30}} refreshControl={<RefreshControl refreshing={atualizando} onRefresh={puxar}/>}>
  {aba==='financeiro'&&<Carro r={resumo}/>}
  {erro?<Cartao><Text style={{color:cor.ruim}}>{erro}</Text><Botao titulo="Tentar de novo" secundario onPress={carregar}/></Cartao>:
   !dados?<ActivityIndicator style={{marginTop:40}} color={cor.azul}/>:
   aba==='financeiro'?<Financeiro f={dados}/>:aba==='documentos'?<Documentos d={dados} temCarro={!!resumo?.veiculo}/>:aba==='historico'?<Historico h={dados}/>:<Perfil p={dados}/>}
 </ScrollView>;}

function Carro({r}){if(!r)return null;
 if(!r.veiculo)return <Cartao><Titulo>Seu carro</Titulo><Sub>Você não está com carro no momento. Seu histórico, pagamentos e documentos continuam aqui.</Sub></Cartao>;
 return <Cartao><Titulo>Seu carro</Titulo><Text style={t.grande}>{[r.veiculo.marca,r.veiculo.modelo].filter(Boolean).join(' ')} · {r.veiculo.placa}</Text>
  {r.locacao?.diaria?<Text style={t.linha}>Diária: {brl(r.locacao.diaria)}</Text>:null}
  {r.locacao?.inicio?<Sub>Com você desde {data(r.locacao.inicio)}</Sub>:null}
  {r.veiculo.ultimo_km?<Sub>Último KM registrado: {Number(r.veiculo.ultimo_km.km).toLocaleString('pt-BR')} em {data(r.veiculo.ultimo_km.leitura_em)}</Sub>:null}</Cartao>;}

// ===== Financeiro =====
function Financeiro({f}){const x=separar(f);const [todos,setTodos]=useState(false);const [verPagos,setVerPagos]=useState(false);
 const n=x.atraso.length;
 return <View>
  <View style={t.resumo}><Text style={t.resumoRot}>Para ficar em dia hoje</Text><Text style={t.resumoValor}>{brl(x.emDia)}</Text>
   <View style={t.pilulas}>{[['Em atraso',x.soma(x.atraso),n>0],['Vence hoje',x.soma(x.deHoje)],['Próximos 7 dias',x.soma(x.semana)]].map(([rot,v,ruim])=>
    <View key={rot} style={[t.pilula,ruim&&{backgroundColor:'#7f1d1d'}]}><Text style={t.pilRot}>{rot}</Text><Text style={t.pilValor}>{brl(v)}</Text></View>)}</View></View>
  <View style={[t.aviso,{backgroundColor:n?cor.ruimFundo:cor.bomFundo}]}><Text style={{color:n?cor.ruim:cor.bom,fontWeight:'600'}}>
   {n?`Você tem ${n} pagamento${n>1?'s':''} atrasado${n>1?'s':''} (${brl(x.soma(x.atraso))}). Fale com a locadora para regularizar.`:x.deHoje.length?'Nada atrasado. Só falta o que vence hoje.':'Você está em dia. Obrigado!'}</Text></View>
  <Lista titulo="Em atraso" itens={x.atraso} x={x} tipo="atraso"/>
  <Lista titulo="Vence hoje" itens={x.deHoje} x={x} tipo="hoje"/>
  <Lista titulo="Próximos vencimentos" itens={todos?x.proximos:x.proximos.slice(0,8)} total={x.proximos} x={x}/>
  {!todos&&x.proximos.length>8?<Botao secundario titulo={`Ver todos (${x.proximos.length})`} onPress={()=>setTodos(true)}/>:null}
  {(f.parcelamentos||[]).length?<><Secao titulo="O que você está pagando" info={f.parcelamentos.length+(f.parcelamentos.length===1?' parcelamento':' parcelamentos')}/>
   {f.parcelamentos.map((p,i)=><Plano key={i} p={p}/>)}</>:null}
  <Botao secundario titulo={(verPagos?'Esconder':'Ver')+` o que já paguei (${(f.pagos||[]).length})`} onPress={()=>setVerPagos(!verPagos)} style={{marginTop:12}}/>
  {verPagos?<Cartao style={{marginTop:12,padding:0}}>{!(f.pagos||[]).length?<Sub style={{padding:16}}>Nenhum pagamento registrado ainda.</Sub>:
   f.pagos.map((p,i)=><Item key={i} dia={String(p.recebido_em||p.referencia).slice(0,10)} titulo={p.tipo==='diaria'?'Diária · '+(p.descricao||''):(NOME[p.tipo]||'Pagamento')}
    sub={(p.tipo==='diaria'?'referente a '+data(p.referencia):p.descricao)+' · pago em '+data(p.recebido_em)} valor={brl(p.valor)} cor={cor.bom}/>)}</Cartao>:null}
 </View>;}
const Secao=({titulo,info})=><View style={t.secao}><Text style={t.secaoTit}>{titulo}</Text>{info?<Text style={t.secaoInfo}>{info}</Text>:null}</View>;
function Lista({titulo,itens,total,x,tipo}){const todos=total||itens;if(!todos.length)return null;
 return <><Secao titulo={titulo} info={todos.length+(todos.length===1?' item · ':' itens · ')+brl(x.soma(todos))}/>
  <Cartao style={{padding:0}}>{itens.map((it,i)=>{const sub=[];if(it.tipo!=='diaria'&&it.detalhe)sub.push(it.detalhe);
   if(Number(it.recebido)>0)sub.push('já pagou '+brl(it.recebido)+' de '+brl(it.valor));
   sub.push(it.vencimento<x.hoje?'venceu em '+data(it.vencimento):it.vencimento===x.hoje?'vence hoje':'vence em '+data(it.vencimento));
   const tit=(it.tipo==='diaria'?'Diária · '+(it.detalhe||''):(it.titulo||NOME[it.tipo]||'Parcela'))+(it.parcela&&it.parcelas?` · parcela ${it.parcela} de ${it.parcelas}`:'')+(Number(it.multa)>0?' · com multa':'');
   return <Item key={i} dia={it.vencimento} titulo={tit} sub={sub.join(' · ')} valor={brl(x.falta(it))} cor={tipo==='atraso'?cor.ruim:tipo==='hoje'?cor.atencao:cor.texto}/>;})}</Cartao></>;}
const Item=({dia,titulo,sub,valor,cor:c})=><View style={t.item}>
 <View style={t.data}><Text style={t.dataDia}>{String(dia).slice(8,10)}/{String(dia).slice(5,7)}</Text><Text style={t.dataSem}>{diaSemana(dia)}</Text></View>
 <View style={{flex:1}}><Text style={t.itemTit}>{titulo}</Text><Text style={t.itemSub}>{sub}</Text></View><Text style={[t.itemValor,{color:c}]}>{valor}</Text></View>;
function Plano({p}){const falta=Number(p.total)-Number(p.pago),pct=Math.min(100,Math.round(Number(p.pago)/Math.max(1,Number(p.total))*100));
 return <Cartao><View style={{flexDirection:'row'}}><View style={{flex:1}}><Text style={t.itemTit}>{NOME[p.categoria]||'Parcelamento'}</Text><Sub>{p.descricao||''}</Sub></View>
  <View style={{alignItems:'flex-end'}}><Text style={t.grande}>{brl(falta)}</Text><Sub>faltam</Sub></View></View>
  <View style={t.barra}><View style={[t.barraCheia,{width:pct+'%'}]}/></View>
  <Sub>{p.pagas} de {p.parcelas} parcelas pagas · {brl(p.pago)} de {brl(p.total)}</Sub>
  {p.atrasadas>0?<Text style={{color:cor.ruim,fontWeight:'600',marginTop:4}}>{p.atrasadas+(p.atrasadas>1?' parcelas atrasadas':' parcela atrasada')}</Text>:
   p.proxima?<Sub>próxima: {brl(p.valor_proxima)} em {data(p.proxima)}</Sub>:null}</Cartao>;}

// ===== Documentos: abre o arquivo por um link que vale 5 minutos =====
async function abrir(item,setOcupado){setOcupado(true);try{const [u]=await links([item]);if(!u)throw new Error('Arquivo não disponível. Fale com a locadora.');await Linking.openURL(u);}
 catch(e){avisar(e.message);}finally{setOcupado(false);}}
function Documentos({d,temCarro}){
 const grupos=[['Documento do carro',d.veiculo,temCarro?'O documento do carro ainda não foi anexado. Peça à locadora.':'Você não está com carro no momento.',it=>[it.tipo==='crlv'?'CRLV':String(it.tipo||'').toUpperCase(),it.validade?'válido até '+data(it.validade):''].filter(Boolean).join(' · ')],
  ['Minha CNH',d.cnh,'Sua CNH não está anexada no cadastro.',()=>'Foto ou PDF enviado no cadastro'],
  ['Contratos',d.contratos,'Nenhum contrato disponível.',it=>[it.placa,it.data?'início '+data(it.data):'',it.assinado?'assinado':''].filter(Boolean).join(' · ')],
  ['Termos',d.termos,'Nenhum termo disponível.',it=>[it.placa,it.data?data(it.data):''].filter(Boolean).join(' · ')]];
 return <View>{grupos.map(([tit,lista,vazio,desc])=><Cartao key={tit}><Titulo>{tit}</Titulo>
  {!lista?.length?<Sub>{vazio}</Sub>:lista.map((it,i)=><Doc key={i} it={it} desc={desc(it)}/>)}</Cartao>)}</View>;}
function Doc({it,desc}){const [ocupado,setOcupado]=useState(false);
 return <View style={t.doc}><View style={{flex:1}}><Text style={t.itemTit}>{it.nome||'Documento'}</Text><Sub>{desc}</Sub></View>
  <Botao titulo="Abrir" secundario carregando={ocupado} onPress={()=>abrir(it,setOcupado)} style={{marginTop:0,paddingHorizontal:18,paddingVertical:10}}/></View>;}

// ===== Histórico =====
function Historico({h}){const ev=[];
 for(const l of h.locacoes||[])ev.push({quando:l.inicio,titulo:'Contrato · '+(l.veiculo?l.veiculo+' · ':'')+(l.placa||''),sub:'De '+data(l.inicio)+(l.fim?' até '+data(l.fim):' · em andamento')+(l.diaria?' · diária '+brl(l.diaria):''),fotos:l.fotos});
 for(const o of h.ocupacoes||[])ev.push({quando:o.inicio,titulo:'Carro · '+(o.veiculo?o.veiculo+' · ':'')+(o.placa||''),sub:(o.inicio?'De '+data(o.inicio):'')+(o.fim?' até '+data(o.fim):' · em andamento')+(o.diaria?' · diária '+brl(o.diaria):''),fotos:[]});
 for(const x of h.trocas||[])ev.push({quando:x.data,titulo:'Troca de carro · '+data(x.data),sub:[(x.de?.placa||'?')+' → '+(x.para?.placa||'?'),x.tipo==='temporaria'?'temporária':x.tipo==='permanente'?'permanente':'',x.motivo].filter(Boolean).join(' · '),fotos:x.fotos});
 ev.sort((a,b)=>String(b.quando||'').localeCompare(String(a.quando||'')));
 if(!ev.length)return <Sub style={{textAlign:'center',marginTop:30}}>Ainda não há histórico.</Sub>;
 return <Cartao><Titulo>Minha movimentação</Titulo>{ev.map((e,i)=><Evento key={i} e={e}/>)}</Cartao>;}
function Evento({e}){const [fotos,setFotos]=useState(null);const [ocupado,setOcupado]=useState(false);
 const ver=async()=>{if(fotos){setFotos(null);return;}setOcupado(true);try{setFotos((await links(e.fotos)).filter(Boolean));}catch(err){avisar(err.message);}finally{setOcupado(false);}};
 return <View style={t.evento}><Text style={t.itemTit}>{e.titulo}</Text><Sub>{e.sub}</Sub>
  {e.fotos?.length?<Botao secundario titulo={fotos?'Esconder fotos':`Ver fotos (${e.fotos.length})`} carregando={ocupado} onPress={ver} style={{alignSelf:'flex-start',paddingHorizontal:16,paddingVertical:8}}/>:null}
  {fotos?<View style={t.fotos}>{fotos.length?fotos.map((u,i)=><Pressable key={i} onPress={()=>Linking.openURL(u)}><Image source={{uri:u}} style={t.foto} accessibilityLabel="Foto do carro"/></Pressable>):<Sub>Fotos indisponíveis.</Sub>}</View>:null}</View>;}

// ===== Perfil =====
const CAMPOS=[['nome_completo','Nome'],['cpf','CPF'],['data_nascimento','Nascimento'],['rg','RG'],['cnh','CNH'],['cnh_validade','Validade da CNH'],['contato_1_numero','Celular'],['email','E-mail'],
 ['endereco','Endereço'],['bairro','Bairro'],['cidade','Cidade'],['cep','CEP'],['profissao','Profissão'],['estado_civil','Estado civil'],['contato_2_responsavel','Contato 2'],['contato_3_responsavel','Contato 3']];
const fmtCampo=(k,v,p)=>{if(['data_nascimento','cnh_validade'].includes(k))return data(v);if(k==='cpf')return cpfFmt(v);
 if(k==='endereco')return [v,p.numero,p.complemento].filter(Boolean).join(', ');if(k==='cidade')return [v,p.uf].filter(Boolean).join(' - ');
 if(k.startsWith('contato_')&&k.endsWith('_responsavel'))return [v,p[k.replace('responsavel','numero')]].filter(Boolean).join(' · ');return String(v);};
function Perfil({p}){const linhas=CAMPOS.filter(([k])=>p[k]!=null&&p[k]!=='');
 return <Cartao><Titulo>Meus dados</Titulo>{!linhas.length?<Sub>Sem dados no cadastro.</Sub>:linhas.map(([k,rot])=><View key={k} style={t.campo}><Sub>{rot}</Sub><Text style={t.campoVal}>{fmtCampo(k,p[k],p)}</Text></View>)}
  <Sub style={{marginTop:12}}>Algum dado errado? Fale com a locadora para corrigir.</Sub></Cartao>;}

const t=StyleSheet.create({
 topo:{backgroundColor:cor.azul,paddingHorizontal:16,paddingBottom:14,flexDirection:'row',alignItems:'center'},
 ola:{color:'#fff',fontSize:20,fontWeight:'800'},empresa:{color:'#c7d2fe',fontSize:13,marginTop:2},sair:{paddingHorizontal:14,paddingVertical:8,borderRadius:10,borderWidth:1,borderColor:'#3b4f86'},
 abas:{flexDirection:'row',backgroundColor:'#fff',borderTopWidth:1,borderTopColor:cor.borda,paddingTop:8},aba:{flex:1,alignItems:'center',paddingVertical:4},
 ponto:{width:22,height:4,borderRadius:2,backgroundColor:'transparent',marginBottom:6},abaTxt:{fontSize:12,color:cor.sub,fontWeight:'600'},
 grande:{fontSize:17,fontWeight:'700',color:cor.texto,marginBottom:4},linha:{fontSize:15,color:cor.texto,marginBottom:2},
 resumo:{backgroundColor:cor.azul,borderRadius:16,padding:16,marginBottom:12},resumoRot:{color:'#c7d2fe',fontSize:13},resumoValor:{color:'#fff',fontSize:32,fontWeight:'800',marginVertical:6},
 pilulas:{flexDirection:'row',gap:8},pilula:{flex:1,backgroundColor:'#1e3a8a',borderRadius:12,padding:10},pilRot:{color:'#c7d2fe',fontSize:11},pilValor:{color:'#fff',fontWeight:'700',fontSize:14,marginTop:2},
 aviso:{borderRadius:12,padding:12,marginBottom:4},
 secao:{flexDirection:'row',justifyContent:'space-between',alignItems:'baseline',marginTop:16,marginBottom:8},secaoTit:{fontSize:16,fontWeight:'800',color:cor.texto},secaoInfo:{fontSize:12,color:cor.sub},
 item:{flexDirection:'row',alignItems:'center',padding:12,borderBottomWidth:1,borderBottomColor:cor.borda,gap:12},
 data:{width:52,alignItems:'center',backgroundColor:cor.fundo,borderRadius:10,paddingVertical:6},dataDia:{fontWeight:'800',color:cor.texto,fontSize:13},dataSem:{fontSize:11,color:cor.sub},
 itemTit:{fontSize:15,fontWeight:'700',color:cor.texto},itemSub:{fontSize:12,color:cor.sub,marginTop:2},itemValor:{fontSize:15,fontWeight:'800'},
 barra:{height:8,backgroundColor:cor.fundo,borderRadius:4,marginVertical:10,overflow:'hidden'},barraCheia:{height:8,backgroundColor:cor.bom},
 doc:{flexDirection:'row',alignItems:'center',gap:12,paddingVertical:10,borderTopWidth:1,borderTopColor:cor.borda},
 evento:{paddingVertical:12,borderTopWidth:1,borderTopColor:cor.borda},fotos:{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:8},foto:{width:96,height:96,borderRadius:10,backgroundColor:cor.fundo},
 campo:{paddingVertical:8,borderTopWidth:1,borderTopColor:cor.borda},campoVal:{fontSize:15,color:cor.texto,marginTop:2},
});
