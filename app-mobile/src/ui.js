// Peças visuais comuns: cores, cartão, botão, campo e aviso.
import {ActivityIndicator,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';

export const cor={azul:'#0b1f4d',azul2:'#1d4ed8',fundo:'#f3f6fb',cartao:'#ffffff',texto:'#0f1a33',sub:'#5b6680',borda:'#dfe5ef',ruim:'#b91c1c',ruimFundo:'#fdecec',bom:'#15803d',bomFundo:'#e8f6ee',atencao:'#b45309'};

export function Cartao({children,style}){return <View style={[s.cartao,style]}>{children}</View>;}
export function Botao({titulo,onPress,carregando,secundario,style,desativado}){
 return <Pressable accessibilityRole="button" onPress={onPress} disabled={carregando||desativado}
  style={({pressed})=>[s.botao,secundario&&s.botao2,(pressed||carregando||desativado)&&{opacity:.7},style]}>
  {carregando?<ActivityIndicator color={secundario?cor.azul:'#fff'}/>:<Text style={[s.botaoTxt,secundario&&{color:cor.azul}]}>{titulo}</Text>}</Pressable>;}
export function Campo({rotulo,...p}){return <View style={{marginBottom:14}}><Text style={s.rotulo}>{rotulo}</Text>
 <TextInput placeholderTextColor="#94a0b8" style={s.campo} accessibilityLabel={rotulo} {...p}/></View>;}
export function Erro({texto}){return texto?<Text accessibilityRole="alert" style={s.erro}>{texto}</Text>:null;}
export function Titulo({children}){return <Text style={s.titulo}>{children}</Text>;}
export function Sub({children,style}){return <Text style={[s.sub,style]}>{children}</Text>;}

export const s=StyleSheet.create({
 cartao:{backgroundColor:cor.cartao,borderRadius:16,padding:16,marginBottom:12,borderWidth:1,borderColor:cor.borda},
 botao:{backgroundColor:cor.azul,borderRadius:12,paddingVertical:14,alignItems:'center',marginTop:6},
 botao2:{backgroundColor:'transparent',borderWidth:1,borderColor:cor.borda},
 botaoTxt:{color:'#fff',fontWeight:'700',fontSize:16},
 rotulo:{fontSize:13,fontWeight:'600',color:cor.sub,marginBottom:6},
 campo:{borderWidth:1,borderColor:cor.borda,borderRadius:12,paddingHorizontal:14,paddingVertical:12,fontSize:17,color:cor.texto,backgroundColor:'#fff'},
 erro:{color:cor.ruim,marginVertical:8,fontSize:14},
 titulo:{fontSize:18,fontWeight:'700',color:cor.texto,marginBottom:6},
 sub:{fontSize:14,color:cor.sub},
});
