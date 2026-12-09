// Entrar com CPF + senha. Primeiro acesso (ou esqueci a senha): CPF + nascimento → código no e-mail → senha nova.
// Mesmas telas e textos do app web.
import {useState} from 'react';
import {Image,KeyboardAvoidingView,Platform,ScrollView,View} from 'react-native';
import {db,servidor} from './api';
import {cpfFmt,nascFmt,nascIso,senhaValida} from './formato';
import Topo from './Topo';
import {Botao,Campo,Cartao,Erro,H1,Sub,useTema} from './ui';

// O servidor devolve a sessão; o Supabase guarda no aparelho. Erro aqui não lança: precisa conferir.
async function abrirSessao(sessao){const {error}=await db.auth.setSession(sessao);if(error)throw new Error('Não foi possível entrar agora ('+error.message+'). Tente de novo.');}

export default function Entrar(){const {c}=useTema();
 const [tela,setTela]=useState('entrar');const [cpf,setCpf]=useState('');const [senha,setSenha]=useState('');const [nasc,setNasc]=useState('');
 const [codigo,setCodigo]=useState('');const [senha2,setSenha2]=useState('');const [aviso,setAviso]=useState('');const [erro,setErro]=useState('');const [ocupado,setOcupado]=useState(false);
 const ir=t=>{setErro('');setTela(t);};
 async function fazer(fn){if(ocupado)return;setErro('');setOcupado(true);try{await fn();}catch(e){setErro(e.message);}finally{setOcupado(false);}}
 const cpfOk=()=>{if(cpf.replace(/\D/g,'').length!==11)throw new Error('Informe os 11 números do CPF.');};
 const entrar=()=>fazer(async()=>{cpfOk();if(!senha)throw new Error('Informe a senha.');const r=await servidor({acao:'entrar',cpf,senha});await abrirSessao(r.sessao);});
 const pedirCodigo=()=>fazer(async()=>{cpfOk();const n=nascIso(nasc);if(!n)throw new Error('Informe a data de nascimento.');
  const r=await servidor({acao:'codigo',cpf,nascimento:n});
  setAviso(`${r.nome?r.nome+', m':'M'}andamos um código para o e-mail ${r.email} (confira também a caixa de spam). Ele vale 10 minutos.${r.ja_tem_senha?' A senha nova vai substituir a antiga.':''}`);
  setCodigo('');setSenha('');setSenha2('');ir('senha');});
 const criarSenha=()=>fazer(async()=>{if(senha!==senha2)throw new Error('As duas senhas não são iguais.');
  if(!senhaValida(senha))throw new Error('A senha precisa ter pelo menos 12 caracteres, com letras e números.');
  if(!/^\d{6}$/.test(codigo))throw new Error('O código tem 6 números.');
  const r=await servidor({acao:'senha',cpf,codigo,senha});await abrirSessao(r.sessao);});

 return <View style={{flex:1,backgroundColor:c.fundo}}><Topo/>
  <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':undefined}>
   <ScrollView contentContainerStyle={{padding:16,paddingTop:28,maxWidth:560,width:'100%',alignSelf:'center'}} keyboardShouldPersistTaps="handled">
    <Cartao>
     <Image source={require('../assets/logo.png')} resizeMode="contain" accessibilityLabel="Alquiler Rent a Car"
      style={[{width:'85%',maxWidth:280,height:74,alignSelf:'center',marginTop:4,marginBottom:16},c.escuro&&{backgroundColor:'#fff',borderRadius:14}]}/>
     {tela==='entrar'&&<>
      <H1>Minha locação</H1><Sub>Acompanhe suas diárias, parcelas, documentos e o histórico do seu carro.</Sub>
      <View style={{marginTop:14}}>
       <Campo rotulo="CPF" value={cpf} onChangeText={v=>setCpf(cpfFmt(v))} keyboardType="number-pad" placeholder="000.000.000-00" autoComplete="username"/>
       <Campo rotulo="Senha" value={senha} onChangeText={setSenha} secureTextEntry autoCapitalize="none" autoComplete="current-password" onSubmitEditing={entrar}/>
       <Erro texto={erro}/><Botao titulo="Entrar" onPress={entrar} carregando={ocupado}/>
      </View>
      <Botao tipo="link" titulo="Primeiro acesso ou esqueci a senha" onPress={()=>ir('cpf')}/>
     </>}
     {tela==='cpf'&&<>
      <H1>Primeiro acesso</H1><Sub>Confira seus dados. Vamos mandar um código para o e-mail do seu cadastro.</Sub>
      <View style={{marginTop:14}}>
       <Campo rotulo="CPF" value={cpf} onChangeText={v=>setCpf(cpfFmt(v))} keyboardType="number-pad" placeholder="000.000.000-00"/>
       <Campo rotulo="Data de nascimento" value={nasc} onChangeText={v=>setNasc(nascFmt(v))} keyboardType="number-pad" placeholder="dd/mm/aaaa" onSubmitEditing={pedirCodigo}/>
       <Erro texto={erro}/><Botao titulo="Receber código" onPress={pedirCodigo} carregando={ocupado}/>
      </View>
      <Botao tipo="link" titulo="Já tenho senha" onPress={()=>ir('entrar')}/>
     </>}
     {tela==='senha'&&<>
      <H1>Crie sua senha</H1><Sub>{aviso}</Sub>
      <View style={{marginTop:14}}>
       <Campo rotulo="Código recebido" value={codigo} onChangeText={v=>setCodigo(v.replace(/\D/g,'').slice(0,6))} keyboardType="number-pad" placeholder="000000" autoComplete="one-time-code"/>
       <Campo rotulo="Nova senha" value={senha} onChangeText={setSenha} secureTextEntry autoCapitalize="none" autoComplete="new-password"/>
       <Campo rotulo="Repita a senha" value={senha2} onChangeText={setSenha2} secureTextEntry autoCapitalize="none" onSubmitEditing={criarSenha}/>
       <Sub style={{marginTop:-4,marginBottom:10}}>Pelo menos 12 caracteres, com letras e números.</Sub>
       <Erro texto={erro}/><Botao titulo="Salvar senha e entrar" onPress={criarSenha} carregando={ocupado}/>
      </View>
      <Botao tipo="link" titulo="Não chegou? Pedir outro código" onPress={()=>ir('cpf')}/>
     </>}
    </Cartao>
   </ScrollView></KeyboardAvoidingView></View>;}
