// Pagamento por Pix dentro do app: mostra o QR Code, o copia e cola e o link do Mercado Pago,
// e confere sozinho a cada 5 segundos se o pagamento caiu.
import {useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Image,Linking,Modal,Platform,Pressable,ScrollView,Text,TextInput,View} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import {gerarPix,situacaoPix} from './api';
import {brl} from './formato';
import {Botao,Erro,H2,Icone,Sub,useTema} from './ui';

// "150,50" ou "1.234,56" → 150.5 / 1234.56
const lerValor=t=>{let s=String(t||'').replace(/[^\d,.]/g,'');s=s.includes(',')?s.replace(/\./g,'').replace(',','.'):/\.\d{1,2}$/.test(s)?s.replace(/\.(?=.*\.)/g,''):s.replace(/\./g,'');
 const n=Number(s);return Number.isFinite(n)?Math.round(n*100)/100:0;};
const mostrar=n=>n.toFixed(2).replace('.',',');

const hora=iso=>{const d=new Date(iso);return d.toLocaleString('pt-BR',{timeZone:'America/Manaus',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});};

export default function Pix({aberto,fechar,pago,total=0,atrasado=0}){const {c}=useTema();
 const [etapa,setEtapa]=useState('valor');const [texto,setTexto]=useState('');const [foco,setFoco]=useState(false);
 const [pix,setPix]=useState(null);const [erro,setErro]=useState('');const [copiado,setCopiado]=useState(false);const [status,setStatus]=useState('');const vivo=useRef(true);
 useEffect(()=>{if(!aberto)return;vivo.current=true;setPix(null);setErro('');setStatus('');setCopiado(false);
  setEtapa('valor');setTexto(mostrar(total));return ()=>{vivo.current=false;};},[aberto]);
 const valor=lerValor(texto);const valido=valor>=1&&valor<=total+0.001;
 const gerar=()=>{if(!valido)return;setEtapa('pix');setErro('');setPix(null);
  gerarPix(Math.abs(valor-total)<0.005?null:valor).then(p=>vivo.current&&setPix(p)).catch(e=>vivo.current&&setErro(e.message));};
 useEffect(()=>{if(!pix?.id||status==='pago')return;const t=setInterval(async()=>{try{const s=await situacaoPix(pix.id);if(!vivo.current)return;setStatus(s.status);
   if(s.status==='pago'){clearInterval(t);pago&&pago();}}catch{}},5000);return ()=>clearInterval(t);},[pix?.id,status]);
 const copiar=async()=>{await Clipboard.setStringAsync(pix.qr_code);setCopiado(true);setTimeout(()=>vivo.current&&setCopiado(false),2500);};
 return <Modal visible={aberto} animationType="slide" transparent onRequestClose={fechar}>
  <View style={{flex:1,backgroundColor:'rgba(0,0,0,.45)',justifyContent:'flex-end'}}>
   <View style={{backgroundColor:c.cartao,borderTopLeftRadius:22,borderTopRightRadius:22,maxHeight:'92%'}}>
    <ScrollView contentContainerStyle={{padding:20,paddingBottom:32}}>
     <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:6}}>
      <H2 style={{margin:0}}>Pagar com Pix</H2>
      <Pressable onPress={fechar} accessibilityRole="button" accessibilityLabel="Fechar" hitSlop={10}><Text style={{fontSize:26,color:c.suave}}>×</Text></Pressable></View>
     {status==='pago'?<View style={{alignItems:'center',paddingVertical:24,gap:10}}>
       <View style={{backgroundColor:c.okFundo,borderRadius:999,padding:14}}><Icone nome="ok" cor={c.ok} tamanho={36}/></View>
       <Text style={{fontSize:20,fontWeight:'800',color:c.ok}}>Pagamento recebido!</Text>
       <Sub style={{textAlign:'center'}}>Já demos baixa no seu financeiro. Obrigado!</Sub>
       <Botao titulo="Fechar" onPress={fechar} style={{alignSelf:'stretch',marginTop:8}}/></View>:
     etapa==='valor'?<>
      <Sub>Vence até hoje: <Text style={{fontWeight:'700',color:c.texto}}>{brl(total)}</Text>. Pague tudo ou só uma parte.</Sub>
      <View style={{flexDirection:'row',gap:8,marginTop:12,flexWrap:'wrap'}}>
       {[['Tudo',total],...(atrasado>0&&atrasado<total-0.005?[['Só o atrasado',atrasado]]:[])].map(([rot,v])=>{const ativo=Math.abs(valor-v)<0.005;
        return <Pressable key={rot} onPress={()=>setTexto(mostrar(v))} accessibilityRole="button" style={{paddingVertical:8,paddingHorizontal:12,borderRadius:999,borderWidth:1,borderColor:ativo?c.royal:c.linha,backgroundColor:ativo?c.royalClaro:'transparent'}}>
         <Text style={{color:ativo?c.royal:c.texto,fontWeight:'700',fontSize:14}}>{rot} · {brl(v)}</Text></Pressable>;})}</View>
      <Text style={{fontWeight:'700',color:c.texto,marginTop:16,marginBottom:6}}>Quanto você quer pagar?</Text>
      <View style={{flexDirection:'row',alignItems:'center',borderWidth:1.5,borderColor:foco?c.royal:c.linha,borderRadius:12,paddingHorizontal:12,backgroundColor:c.fundo}}>
       <Text style={{fontSize:22,fontWeight:'700',color:c.suave,marginRight:6}}>R$</Text>
       <TextInput value={texto} onChangeText={t=>setTexto(t.replace(/[^\d,.]/g,''))} onFocus={()=>setFoco(true)} onBlur={()=>setFoco(false)} keyboardType="decimal-pad" accessibilityLabel="Valor do Pix"
        selectTextOnFocus style={{flex:1,minWidth:0,fontSize:24,fontWeight:'800',color:c.texto,paddingVertical:10,outlineStyle:'none'}}/></View>
      {texto&&!valido?<Text style={{color:c.erro,fontWeight:'600',marginTop:6}}>{valor<1?'O valor mínimo é R$ 1,00.':'O valor passa do que vence até hoje ('+brl(total)+').'}</Text>:null}
      <Sub style={{marginTop:10}}>O valor abate da cobrança mais antiga para a mais nova. Diária paga só em parte ainda tem multa se não for quitada até 00:00.</Sub>
      <Botao titulo={valido?'Gerar Pix de '+brl(valor):'Gerar Pix'} onPress={gerar} desativado={!valido} style={{marginTop:14,opacity:valido?1:.5}}/>
     </>:
     erro?<><Erro texto={erro}/><Botao tipo="secundario" titulo="Voltar" onPress={()=>setEtapa('valor')} style={{marginTop:12}}/></>:
     !pix?<View style={{paddingVertical:40,alignItems:'center',gap:12}}><ActivityIndicator color={c.royal}/><Sub>Gerando o Pix…</Sub></View>:
     <>
      <Sub>{pix.parcial?'Pagamento parcial · abate '+(pix.quantidade===1?'1 cobrança':pix.quantidade+' cobranças'):(pix.quantidade===1?'1 cobrança':pix.quantidade+' cobranças')+' que vencem até hoje'}</Sub>
      <Text style={{fontSize:32,fontWeight:'800',color:c.texto,marginTop:2}}>{brl(pix.valor)}</Text>
      {pix.qr_base64?<View style={{alignItems:'center',marginVertical:14}}>
       <View style={{backgroundColor:'#fff',padding:10,borderRadius:14}}><Image source={{uri:'data:image/png;base64,'+pix.qr_base64}} style={{width:220,height:220}} accessibilityLabel="QR Code do Pix"/></View></View>:null}
      {pix.qr_code?<>
       <Text style={{fontWeight:'700',color:c.texto,marginBottom:6}}>Pix copia e cola</Text>
       <View style={{borderWidth:1,borderColor:c.linha,borderRadius:12,padding:10,backgroundColor:c.fundo}}>
        <Text selectable numberOfLines={3} style={{fontSize:12.5,color:c.suave,fontFamily:Platform.OS==='ios'?'Menlo':'monospace'}}>{pix.qr_code}</Text></View>
       <Botao titulo={copiado?'Código copiado ✓':'Copiar código Pix'} onPress={copiar} style={{marginTop:10}}/></>:null}
      {pix.link?<Botao tipo="secundario" titulo="Abrir link de pagamento" onPress={()=>Linking.openURL(pix.link)} style={{marginTop:10}}/>:null}
      <View style={{flexDirection:'row',alignItems:'center',gap:8,marginTop:16}}><ActivityIndicator size="small" color={c.royal}/>
       <Sub style={{flex:1}}>Aguardando o pagamento. Assim que cair, a baixa é automática.</Sub></View>
      <Sub style={{marginTop:8}}>Válido até {hora(pix.expira_em)}. Pagando até 00:00 não tem multa.</Sub>
     </>}
    </ScrollView>
   </View></View></Modal>;}
