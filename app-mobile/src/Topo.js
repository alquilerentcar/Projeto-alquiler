// Topo igual ao app web: ícone + "Alquiler / Minha locação", botão de tema e (logado) Sair.
import {Image,Pressable,Text,View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Icone,useTema} from './ui';

export default function Topo({sair}){const {c,trocar}=useTema();const ins=useSafeAreaInsets();
 return <View style={{backgroundColor:c.topo,borderBottomWidth:1,borderBottomColor:c.linha,paddingHorizontal:16,paddingBottom:10,paddingTop:Math.max(10,ins.top),flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}>
  <View style={{flexDirection:'row',alignItems:'center',gap:10}}>
   <Image source={require('../assets/icone-192.png')} style={{width:34,height:34,borderRadius:9,backgroundColor:'#fff'}} accessibilityIgnoresInvertColors/>
   <View><Text style={{color:c.topoTexto,fontWeight:'700',fontSize:17,letterSpacing:.3}}>Alquiler</Text><Text style={{color:c.topoTexto,opacity:.75,fontSize:12.5}}>Minha locação</Text></View>
  </View>
  <View style={{flexDirection:'row',alignItems:'center',gap:6}}>
   <Pressable onPress={trocar} accessibilityRole="button" accessibilityLabel="Trocar tema claro/escuro"
    style={{width:40,height:40,borderRadius:12,borderWidth:1,borderColor:c.linha,alignItems:'center',justifyContent:'center'}}>
    <Icone nome={c.escuro?'sol':'lua'} cor={c.topoTexto}/></Pressable>
   {sair?<Pressable onPress={sair} accessibilityRole="button" style={{paddingVertical:8,paddingHorizontal:10}}><Text style={{color:c.topoTexto,fontWeight:'600',fontSize:16}}>Sair</Text></Pressable>:null}
  </View></View>;}
