// App do locatário (React Native / Expo): mesma conta e mesmos dados do app web (alquiler-app-locatario.vercel.app).
import {useEffect,useState} from 'react';
import {ActivityIndicator,AppState,View} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {StatusBar} from 'expo-status-bar';
import {db,ligarRenovacao} from './src/api';
import Entrar from './src/Entrar';
import Inicio from './src/Inicio';
import {cor} from './src/ui';

export default function App(){
 const [estado,setEstado]=useState({fase:'carregando'});
 useEffect(()=>ligarRenovacao(AppState),[]);
 useEffect(()=>{let vivo=true;
  // Com sessão: confere se o acesso continua liberado (app_entrar) e busca o resumo; sem: tela de entrar.
  async function abrir(session){if(!session){if(vivo)setEstado({fase:'entrar'});return;}
   const ent=await db.rpc('app_entrar');if(ent.error){await db.auth.signOut().catch(()=>{});if(vivo)setEstado({fase:'entrar'});return;}
   const {data:resumo}=await db.rpc('app_resumo');if(vivo)setEstado({fase:'inicio',resumo,nome:ent.data?.nome});}
  db.auth.getSession().then(({data})=>abrir(data.session));
  const {data:sub}=db.auth.onAuthStateChange((ev,session)=>{if(ev==='SIGNED_IN'||ev==='SIGNED_OUT')setTimeout(()=>abrir(session),0);});
  return ()=>{vivo=false;sub.subscription.unsubscribe();};},[]);
 return <SafeAreaProvider><StatusBar style="light"/>
  {estado.fase==='carregando'?<View style={{flex:1,backgroundColor:cor.azul,justifyContent:'center'}}><ActivityIndicator color="#fff" size="large"/></View>:
   estado.fase==='entrar'?<Entrar/>:<Inicio resumo={estado.resumo} nome={estado.nome} sair={()=>db.auth.signOut()}/>}
 </SafeAreaProvider>;}
