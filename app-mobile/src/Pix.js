// Pagamento por Pix dentro do app: mostra o QR Code, o copia e cola e o link do Mercado Pago,
// e confere sozinho a cada 5 segundos se o pagamento caiu.
import {useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Image,Linking,Modal,Platform,Pressable,ScrollView,Text,View} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import {gerarPix,situacaoPix} from './api';
import {brl} from './formato';
import {Botao,Erro,H2,Icone,Sub,useTema} from './ui';

const hora=iso=>{const d=new Date(iso);return d.toLocaleString('pt-BR',{timeZone:'America/Manaus',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});};

export default function Pix({aberto,fechar,pago}){const {c}=useTema();
 const [pix,setPix]=useState(null);const [erro,setErro]=useState('');const [copiado,setCopiado]=useState(false);const [status,setStatus]=useState('');const vivo=useRef(true);
 useEffect(()=>{if(!aberto)return;vivo.current=true;setPix(null);setErro('');setStatus('');setCopiado(false);
  gerarPix().then(p=>vivo.current&&setPix(p)).catch(e=>vivo.current&&setErro(e.message));return ()=>{vivo.current=false;};},[aberto]);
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
     erro?<><Erro texto={erro}/><Botao tipo="secundario" titulo="Fechar" onPress={fechar} style={{marginTop:12}}/></>:
     !pix?<View style={{paddingVertical:40,alignItems:'center',gap:12}}><ActivityIndicator color={c.royal}/><Sub>Gerando o Pix…</Sub></View>:
     <>
      <Sub>{pix.quantidade===1?'1 cobrança':pix.quantidade+' cobranças'} que vencem até hoje</Sub>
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
