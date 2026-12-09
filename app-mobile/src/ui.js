// Visual igual ao app web (app-locatario/app.css): claro = branco + azul-marinho; escuro = marinho profundo.
// O tema segue o celular e pode ser trocado no botão do topo (fica lembrado no aparelho).
import {createContext,useContext,useEffect,useState} from 'react';
import {ActivityIndicator,Pressable,Text,TextInput,View,useColorScheme} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Svg,{Circle,Path} from 'react-native-svg';

const CLARO={marinho:'#0b1f4d',royal:'#1d3fd0',royalClaro:'#e8edff',fundo:'#f4f6fb',cartao:'#ffffff',texto:'#0f1a33',suave:'#5b6680',linha:'#e3e7f0',
 erro:'#c0262d',erroFundo:'#fdecec',alerta:'#b45309',alertaFundo:'#fff5e6',ok:'#0e7a45',okFundo:'#e7f6ee',topo:'#ffffff',topoTexto:'#0b1f4d',botao:'#0b1f4d',botaoTexto:'#ffffff',escuro:false};
const ESCURO={...CLARO,royal:'#7c96ff',royalClaro:'#1b2a55',fundo:'#0a1124',cartao:'#121b35',texto:'#e9eefc',suave:'#9aa6c4',linha:'#22305a',
 erro:'#ff8a8f',erroFundo:'#3a1620',alerta:'#ffc069',alertaFundo:'#3a2a12',ok:'#5fd59a',okFundo:'#123526',topo:'#0b1f4d',topoTexto:'#ffffff',botao:'#7c96ff',botaoTexto:'#0a1124',escuro:true};

const Tema=createContext({c:CLARO,trocar:()=>{}});
export function TemaProvider({children}){const sistema=useColorScheme();const [escolha,setEscolha]=useState(null);
 useEffect(()=>{AsyncStorage.getItem('alquiler-tema').then(t=>{if(t==='claro'||t==='escuro')setEscolha(t);}).catch(()=>{});},[]);
 const escuro=escolha?escolha==='escuro':sistema==='dark';
 const trocar=()=>{const novo=escuro?'claro':'escuro';setEscolha(novo);AsyncStorage.setItem('alquiler-tema',novo).catch(()=>{});};
 return <Tema.Provider value={{c:escuro?ESCURO:CLARO,trocar}}>{children}</Tema.Provider>;}
export const useTema=()=>useContext(Tema);

// Ícones de linha (os mesmos desenhos do app web).
export function Icone({nome,cor,tamanho=22}){const p={stroke:cor,strokeWidth:1.8,strokeLinecap:'round',strokeLinejoin:'round',fill:'none'};
 const d={lua:<Path {...p} d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>,
  sol:<><Circle {...p} cx="12" cy="12" r="4"/><Path {...p} d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></>,
  perfil:<><Circle {...p} cx="12" cy="8" r="4"/><Path {...p} d="M4 21c0-4 4-6 8-6s8 2 8 6"/></>,
  financeiro:<><Path {...p} d="M12 2.5v19"/><Path {...p} d="M16.5 6.5c-.8-1.3-2.4-2-4.5-2-2.8 0-4.5 1.4-4.5 3.4 0 4.6 9.3 2.6 9.3 7.6 0 2.1-1.9 3.5-4.8 3.5-2.3 0-4-.8-4.9-2.3"/></>,
  documentos:<><Path {...p} d="M6 2.5h8l4.5 4.5v14.5H6z"/><Path {...p} d="M14 2.5V7h4.5M9 12h6M9 16h6"/></>,
  historico:<><Circle {...p} cx="12" cy="12" r="9"/><Path {...p} d="M12 7v5l3 2"/></>,
  alerta:<><Path {...p} d="M12 3 2 20h20z"/><Path {...p} d="M12 10v4M12 17h.01"/></>,
  ok:<><Circle {...p} cx="12" cy="12" r="9"/><Path {...p} d="m8 12 3 3 5-6"/></>}[nome];
 return <Svg width={tamanho} height={tamanho} viewBox="0 0 24 24">{d}</Svg>;}

export function Cartao({children,style}){const {c}=useTema();
 return <View style={[{backgroundColor:c.cartao,borderWidth:1,borderColor:c.linha,borderRadius:16,padding:18,marginBottom:14},!c.escuro&&SOMBRA,style]}>{children}</View>;}
export const SOMBRA={shadowColor:'#0b1f4d',shadowOpacity:.06,shadowRadius:16,shadowOffset:{width:0,height:4},elevation:1};

// primario = botão cheio; secundario = contorno azul; link = texto sublinhado.
export function Botao({titulo,onPress,carregando,tipo='primario',style,desativado}){const {c}=useTema();
 const st=tipo==='primario'?{backgroundColor:c.botao,borderRadius:12,paddingVertical:14,alignItems:'center'}:
  tipo==='secundario'?{borderWidth:1,borderColor:c.royal,borderRadius:10,paddingVertical:8,paddingHorizontal:14,alignItems:'center'}:{paddingTop:12,alignItems:'center'};
 const tx=tipo==='primario'?{color:c.botaoTexto,fontWeight:'700',fontSize:16}:tipo==='secundario'?{color:c.royal,fontWeight:'600',fontSize:14}:{color:c.royal,fontSize:16,textDecorationLine:'underline'};
 return <Pressable accessibilityRole="button" onPress={onPress} disabled={carregando||desativado} style={({pressed})=>[st,(pressed||carregando||desativado)&&{opacity:.6},style]}>
  {carregando?<ActivityIndicator color={tx.color}/>:<Text style={tx}>{titulo}</Text>}</Pressable>;}
export function Campo({rotulo,...p}){const {c}=useTema();const [foco,setFoco]=useState(false);
 return <View style={{marginBottom:12}}><Text style={{fontWeight:'600',fontSize:15,color:c.texto,marginBottom:6}}>{rotulo}</Text>
  <TextInput placeholderTextColor={c.suave} accessibilityLabel={rotulo} onFocus={()=>setFoco(true)} onBlur={()=>setFoco(false)}
   style={{borderWidth:1,borderColor:foco?c.royal:c.linha,borderRadius:12,paddingHorizontal:14,paddingVertical:13,fontSize:16,color:c.texto,backgroundColor:c.cartao}} {...p}/></View>;}
export function Erro({texto}){const {c}=useTema();return texto?<Text accessibilityRole="alert" style={{color:c.erro,fontWeight:'600',marginBottom:10}}>{texto}</Text>:null;}
export function H1({children}){const {c}=useTema();return <Text style={{fontSize:23,fontWeight:'700',color:c.texto,marginBottom:4}}>{children}</Text>;}
export function H2({children,style}){const {c}=useTema();return <Text style={[{fontSize:16,fontWeight:'700',color:c.texto,marginBottom:10},style]}>{children}</Text>;}
export function Sub({children,style}){const {c}=useTema();return <Text style={[{color:c.suave,fontSize:14.5,marginVertical:3},style]}>{children}</Text>;}
export function Txt({children,style}){const {c}=useTema();return <Text style={[{color:c.texto,fontSize:16},style]}>{children}</Text>;}
