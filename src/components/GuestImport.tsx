import React,{useRef,useState} from 'react';
import {Text,Pressable,View} from 'react-native';
import {importGuest,listLocalWallets,listLocalTransactions} from '@/data/sqlite';
import {useSpendly} from '@/store/SpendlyContext';
import {useSpendlyTheme} from '@/theme/tokens';
import type {Wallet,Transaction} from '@/domain/types';

export function GuestImport(){
 const {user,refreshLocal,syncNow}=useSpendly();
 const [source,set]=useState<{wallets:Wallet[];transactions:Transaction[]}|null>(null);
 const [message,say]=useState('');
 const lock=useRef(false);
 const t=useSpendlyTheme();
 if(!user)return null;
 const owner=user.id;
 async function handle(){
  if(lock.current)return;
  lock.current=true;
  try{
    if(!source){
      const [wallets,transactions]=await Promise.all([listLocalWallets(),listLocalTransactions()]);
      if(!wallets.length){say('No guest wallets on this device.');return}
      set({wallets,transactions});
      const wWord = wallets.length === 1 ? 'wallet' : 'wallets';
      const eWord = transactions.length === 1 ? 'entry' : 'entries';
      say('Copy '+wallets.length+' '+wWord+' and up to '+transactions.length+' '+eWord+' to your account? This includes notes. Existing device copies and later edits are skipped. Plans stay local. The original guest ledger stays separate.');
    }else{
      await importGuest(source.wallets,source.transactions,owner);
      set(null);
      await refreshLocal();
      say('Local copy saved. Check sync status before changing devices.');
      await syncNow();
    }
  }catch{say('Could not confirm import. Refresh and retry on this device.')}
  finally{lock.current=false}
 }
 return <View style={{gap:6}}>
  {!!message&&<Text style={{color:t.textSecondary}}>{message}</Text>}
  <Pressable accessibilityRole="button" style={{minHeight:48,justifyContent:'center'}} onPress={()=>void handle()}><Text style={{color:t.textPrimary,fontWeight:'600'}}>{source?'Copy to account':'Preview guest import'}</Text></Pressable>
  {source&&<Pressable accessibilityRole="button" style={{minHeight:48}} onPress={()=>{if(!lock.current){set(null);say('Kept separate.')}}}><Text style={{color:t.textSecondary}}>Keep separate</Text></Pressable>}
 </View>
}
