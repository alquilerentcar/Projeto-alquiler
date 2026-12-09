// Entrar com CPF + senha. Primeiro acesso (ou esqueci a senha): CPF + nascimento → código no e-mail → senha nova.
import {useState} from 'react';
import {Image,KeyboardAvoidingView,Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {db,servidor} from './api';
import {cpfFmt,nascFmt,nascIso,senhaValida} from './formato';
import {Botao,Campo,Cartao,Erro,Sub,cor} from './ui';

// O servidor devolve a sessão; o Supabase guarda no aparelho. Erro aqui não lança: precisa conferir.
async function abrirSessao(sessao){const {error}=await db.auth.setSession(sessao);if(error)throw new Error('Não foi possível entrar agora ('+error.message+'). Tente de novo.');}

export default function Entrar(){
 const [tela,setTela]=useState('entrar');const [cpf,setCpf]=useState('');const [senha,setSenha]=useState('');const [nasc,setNasc]=useState('');
 const [codigo,setCodigo]=useState('');const [senha2,setSenha2]=useState('');const [aviso,setAviso]=useState('');const [erro,setErro]=useState('');const [ocupado,setOcupado]=useState(false);
 const ir=t=>{setErro('');setTela(t);};
 async function fazer(fn){if(ocupado)return;setErro('');setOcupado(true);try{await fn();}catch(e){setErro(e.message);}finally{setOcupado(false);}}
 const entrar=()=>fazer(async()=>{if(cpf.replace(/\D/g,'').length!==11)throw new Error('Informe os 11 números do CPF.');if(!senha)throw new Error('Informe a senha.');
  const r=await servidor({acao:'entrar',cpf,senha});await abrirSessao(r.sessao);});
 const pedirCodigo=()=>fazer(async()=>{const n=nascIso(nasc);if(cpf.replace(/\D/g,'').length!==11)throw new Error('Informe os 11 números do CPF.');if(!n)throw new Error('Informe a data de nascimento (dia/mês/ano).');
  const r=await servidor({acao:'codigo',cpf,nascimento:n});
  setAviso(`${r.nome?r.nome+', m':'M'}andamos um código para o e-mail ${r.email} (confira também o spam). Ele vale 10 minutos.${r.ja_tem_senha?' A senha nova vai substituir a antiga.':''}`);
  setCodigo('');setSenha('');setSenha2('');ir('senha');});
 const criarSenha=()=>fazer(async()=>{if(!/^\d{6}$/.test(codigo))throw new Error('O código tem 6 números.');if(senha!==senha2)throw new Error('As duas senhas não são iguais.');
  if(!senhaValida(senha))throw new Error('A senha precisa ter pelo menos 12 caracteres, com letras e números.');
  const r=await servidor({acao:'senha',cpf,codigo,senha});await abrirSessao(r.sessao);});

 return <KeyboardAvoidingView style={{flex:1,backgroundColor:cor.azul}} behavior={Platform.OS==='ios'?'padding':undefined}>
  <ScrollView contentContainerStyle={e.tela} keyboardShouldPersistTaps="handled">
   <View style={e.topo}><Image source={require('../assets/logo.png')} style={e.logo} resizeMode="contain" accessibilityLabel="Alquiler"/>
    <Text style={e.marca}>App do locatário</Text></View>
   <Cartao style={{padding:20}}>
    {tela==='entrar'&&<>
     <Text style={e.h1}>Entrar</Text>
     <Campo rotulo="CPF" value={cpf} onChangeText={v=>setCpf(cpfFmt(v))} keyboardType="number-pad" placeholder="000.000.000-00" autoComplete="off"/>
     <Campo rotulo="Senha" value={senha} onChangeText={setSenha} secureTextEntry autoCapitalize="none" autoComplete="password" onSubmitEditing={entrar}/>
     <Erro texto={erro}/><Botao titulo="Entrar" onPress={entrar} carregando={ocupado}/>
     <Botao titulo="Primeiro acesso ou esqueci a senha" secundario onPress={()=>ir('cpf')} style={{marginTop:12}}/>
    </>}
    {tela==='cpf'&&<>
     <Text style={e.h1}>Primeiro acesso</Text>
     <Sub style={{marginBottom:14}}>Informe seu CPF e a data de nascimento. Vamos mandar um código para o e-mail do seu cadastro.</Sub>
     <Campo rotulo="CPF" value={cpf} onChangeText={v=>setCpf(cpfFmt(v))} keyboardType="number-pad" placeholder="000.000.000-00"/>
     <Campo rotulo="Data de nascimento" value={nasc} onChangeText={v=>setNasc(nascFmt(v))} keyboardType="number-pad" placeholder="dd/mm/aaaa" onSubmitEditing={pedirCodigo}/>
     <Erro texto={erro}/><Botao titulo="Receber código" onPress={pedirCodigo} carregando={ocupado}/>
     <Voltar onPress={()=>ir('entrar')}/>
    </>}
    {tela==='senha'&&<>
     <Text style={e.h1}>Criar senha</Text><Sub style={{marginBottom:14}}>{aviso}</Sub>
     <Campo rotulo="Código (6 números)" value={codigo} onChangeText={v=>setCodigo(v.replace(/\D/g,'').slice(0,6))} keyboardType="number-pad" autoComplete="one-time-code"/>
     <Campo rotulo="Senha nova" value={senha} onChangeText={setSenha} secureTextEntry autoCapitalize="none" autoComplete="new-password"/>
     <Campo rotulo="Repita a senha" value={senha2} onChangeText={setSenha2} secureTextEntry autoCapitalize="none" onSubmitEditing={criarSenha}/>
     <Sub style={{marginBottom:8}}>Pelo menos 12 caracteres, com letras e números.</Sub>
     <Erro texto={erro}/><Botao titulo="Salvar senha e entrar" onPress={criarSenha} carregando={ocupado}/>
     <Voltar onPress={()=>ir('cpf')}/>
    </>}
   </Cartao>
   <Text style={e.rodape}>Só entra quem a locadora liberou. Dúvidas? Fale com a locadora.</Text>
  </ScrollView></KeyboardAvoidingView>;}

const Voltar=({onPress})=><Pressable onPress={onPress} accessibilityRole="button" style={{alignItems:'center',padding:12,marginTop:6}}><Text style={{color:cor.azul2,fontWeight:'600'}}>Voltar</Text></Pressable>;
const e=StyleSheet.create({
 tela:{flexGrow:1,justifyContent:'center',padding:20,paddingTop:60},
 topo:{alignItems:'center',marginBottom:24},logo:{width:180,height:60},marca:{color:'#c7d2fe',marginTop:8,fontSize:15},
 h1:{fontSize:22,fontWeight:'800',color:cor.texto,marginBottom:14},rodape:{color:'#c7d2fe',textAlign:'center',marginTop:8,fontSize:13},
});
