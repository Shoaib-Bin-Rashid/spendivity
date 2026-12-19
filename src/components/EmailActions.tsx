import React,{useRef,useState} from 'react';
import {Pressable,Text,TextInput,View} from 'react-native';
import {router} from 'expo-router';
import {finishEmail,requestCode,type EmailAction} from '@/data/account';
import {useSpendly} from '@/store/SpendlyContext';
import {useSpendlyTheme} from '@/theme/tokens';

export function EmailActions({email}:{email:string}){
 const {user,transactions,allWallets,pendingCount,syncState}=useSpendly();
 const theme=useSpendlyTheme();
 const [action,set]=useState<EmailAction>();
 const [code,enter]=useState('');
 const [value,change]=useState('');
 const [status,say]=useState('');
 const [busy,wait]=useState(false);
 const lock=useRef(false);
 const input={color:theme.textPrimary,padding:12,minHeight:48,borderRadius:12,backgroundColor:theme.keyBg};
 function open(next?:EmailAction){set(next);enter('');change('');say('')}
 async function run(confirm:boolean){
   if(!action||lock.current)return;
   if(!email.trim())return say('Enter your email address first.');
   if(action==='delete'&&(pendingCount||syncState!=='idle'))return say('Complete pending sync first.');
   lock.current=true;wait(true);
   try{
     if(!confirm){await requestCode(action,email);say('Check your inbox for a one-time code.');return}
     await finishEmail(action,email,code,value,user?.id);
     open();say('Confirmed.');
   }catch{say('Could not confirm. Check your email, code and connection. Request another code if needed.')}
   finally{lock.current=false;wait(false)}
 }
 const button=(label:string,press:()=>void,danger=false)=><Pressable disabled={busy} accessibilityRole="button" onPress={press} style={{minHeight:48,justifyContent:'center'}}><Text style={{color:danger?theme.expense:theme.textPrimary,fontWeight:'600'}}>{label}</Text></Pressable>;
 if(!action)return user?button('Delete cloud account',()=>open('delete'),true):<View>{button('Forgot password?',()=>open('recovery'))}{button('Verify email',()=>open('signup'))}</View>;
 const removing=action==='delete';
 const label=removing?'Type DELETE':'New password (8+ characters)';
 return <View style={{gap:8}}>
   {removing&&<>
    <Text style={{color:theme.textPrimary}}>Permanently delete {email} and all its cloud data, including {allWallets?.length} visible wallets and {transactions.length} entries. Other devices and local caches keep their copies. Guest data stays separate. This cannot be undone.</Text>
    {button('Export data first',()=>router.navigate({pathname:'/analytics',params:{section:'export'}}))}
   </>}
   {button('Send code to '+(email||'your email'),()=>void run(false))}
   <TextInput accessibilityLabel="Email code" placeholder="Email code" placeholderTextColor={theme.textMuted} value={code} onChangeText={enter} autoComplete="one-time-code" keyboardType="number-pad" style={input}/>
   {action!=='signup'&&<TextInput value={value} onChangeText={change} accessibilityLabel={label} placeholder={label} placeholderTextColor={theme.textMuted} secureTextEntry={!removing} autoCorrect={false} style={input}/>}
   {!!status&&<Text accessibilityLiveRegion="polite" style={{color:theme.textSecondary}}>{status}</Text>}
   {button(removing?'Permanently delete account':action==='signup'?'Verify code':'Set new password',()=>void run(true),removing)}
   {button('Cancel',()=>open())}
 </View>;
}
