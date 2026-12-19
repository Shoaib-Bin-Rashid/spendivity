import {CategoryEditor,useCatalog} from './CategoryEditor';
import {suggestCategory} from '@/domain/categories';
import {dayInZone,wallTime,instantInZone} from '@/domain/calendar';
import {isReserved} from '@/domain/effects';
import React,{useState} from 'react';
import {Modal,Pressable,ScrollView,Text,TextInput,View,KeyboardAvoidingView,Platform} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {router} from 'expo-router';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useSpendly} from '@/store/SpendlyContext';
import {useSpendlyTheme} from '@/theme/tokens';
import {isValidCalendarIsoDate, toLocalIsoDate} from '@/domain/money';
import {EXPENSE_CATEGORIES, INCOME_CATEGORIES} from '@/domain/types';
import {MoneyTools} from './MoneyTools';

export type Details={walletId:string;note:string;category:string;occurredAt?:string};
const groups=[
 ['Money',['Transfers','swap-horizontal-outline'],['Budgets','pie-chart-outline'],['Recurring payments','calendar-outline'],['Goals','flag-outline'],['Debt and lending','people-outline']],
 ['Organize',['Categories','pricetag-outline'],['Templates','copy-outline'],['Export data','share-outline']],
 ['App',['Account and sync','person-circle-outline'],['Settings','settings-outline']]
] as const;
type Section='Categories'|'More'|'Details'|'Goals'|'Templates'|'Recurring payments'|'Debt and lending';
export function HomeSheet({initial,details,apply,close,load,amount}:{amount:number;initial:'Details'|'More';details:Details;apply:(v:Details)=>void;close:()=>void;load:(expr:string)=>void}){
 const t=useSpendlyTheme();
 const {wallets,transactions}=useSpendly();
 const insets=useSafeAreaInsets();
 const [section,set]=useState<Section>(initial);
 const [draft,change]=useState(details);
 const [error,fail]=useState('');
 const date=details.occurredAt?new Date(details.occurredAt):new Date();
 const [when,setWhen]=useState(()=>wallTime(date.toISOString(),wallets.find(w=>w.id===details.walletId)?.timeZone));
 const [manual,mark]=useState(Boolean(details.occurredAt));
 const input={color:t.textPrimary,backgroundColor:t.keyBg,padding:14,borderRadius:12,minHeight:48};
 function save(){
   const wallet=wallets.find(w=>w.id===draft.walletId);
   const instant=instantInZone(when,wallet?.timeZone);
   if(!wallet) return fail('Choose an active wallet.');
   if(manual&&(!instant||Date.parse(instant)>Date.now()||when.slice(0,10)<dayInZone(wallet.createdAt,wallet.timeZone))) return fail('Use a date from wallet creation through now.');
   if(isReserved(draft.category.trim())) return fail('Choose a different category.');
   apply({...draft,occurredAt:manual?instant??undefined:undefined});
 }
 const dismiss=()=>section===initial?close():set(initial);
 const {names:categories}=useCatalog();
 const suggestion=suggestCategory(transactions,draft.walletId,draft.note,amount);
 return <Modal transparent animationType="none" onRequestClose={dismiss}>
  <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={{flex:1,backgroundColor:'#00000065',justifyContent:'flex-end',alignItems:'center'}}>
   <Pressable accessibilityLabel="Dismiss" onPress={close} style={{position:'absolute',inset:0}}/>
   <View accessibilityViewIsModal style={{backgroundColor:t.surface,borderTopLeftRadius:28,borderTopRightRadius:28,paddingHorizontal:20,paddingBottom:Math.max(insets.bottom,16),maxHeight:'89%',width:'100%',maxWidth:540}}>
    <View style={{alignSelf:'center',width:42,borderRadius:3,height:4,backgroundColor:t.textMuted,marginTop:10}}/>
    <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}>
     <Text accessibilityRole="header" style={{color:t.textPrimary,fontSize:22,fontWeight:'600'}}>{section}</Text>
     <Pressable accessibilityLabel="Close" accessibilityRole="button" onPress={dismiss} style={{padding:13}}><Ionicons name="close" size={24} color={t.textPrimary}/></Pressable>
    </View>
    <ScrollView key={section} keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:10}}>
     {section==='More'?groups.map(([title,...rows])=><View key={title}>
      <Text style={{color:t.isDark?'#A4F2BF':'#076444',fontSize:12,fontWeight:'700',marginVertical:6}}>{title.toUpperCase()}</Text>
      {rows.map(([label,icon])=><Pressable key={label} accessibilityRole="button" onPress={()=>{
       if(label==='Categories'||label==='Goals'||label==='Templates'||label==='Recurring payments'||label==='Debt and lending') return set(label);
       close();
       if(label==='Transfers'||label==='Budgets') router.navigate({pathname:'/wallets',params:{action:label}});
       else router.navigate({pathname:'/analytics',params:{section:label==='Settings'?'settings':label==='Export data'?'export':'account'}});
      }} style={{flexDirection:'row',alignItems:'center',gap:14,minHeight:50,borderBottomWidth:1,borderColor:t.border}}>
       <Ionicons name={icon} size={21} color={t.textPrimary}/><Text style={{color:t.textPrimary,fontSize:16,flex:1}}>{label}</Text><Ionicons name="chevron-forward" size={18} color={t.textMuted}/>
      </Pressable>)}
     </View>):section==='Categories'?<CategoryEditor/>:section==='Details'?<>
      <TextInput accessibilityLabel="Note" style={input} value={draft.note} placeholder="Optional note" placeholderTextColor={t.textMuted} maxLength={240} onChangeText={note=>change({...draft,note})}/>
      {suggestion&&!draft.category&&categories.includes(suggestion)&&<Pressable style={input} onPress={()=>change({...draft,category:suggestion})}><Text style={{color:t.textPrimary}}>Use previous category · {suggestion}</Text></Pressable>}
      <TextInput accessibilityLabel="Category"  style={input} value={draft.category} placeholder="Uncategorized" placeholderTextColor={t.textMuted} maxLength={40} onChangeText={category=>change({...draft,category})}/>
      <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{Array.from(categories).filter(c=>!isReserved(c)).slice(0,24).map(c=><Pressable key={c} onPress={()=>change({...draft,category:c})} style={input}><Text style={{color:t.textPrimary}}>{c}</Text></Pressable>)}</View>
      <Text style={{color:t.textSecondary}}>{wallets.find(w=>w.id===draft.walletId)?.timeZone??'Local'} · YYYY-MM-DD HH:mm</Text>
      <TextInput accessibilityLabel="Date and time" style={input} value={when} onChangeText={v=>{mark(true);setWhen(v)}}/>
      {wallets.map(w=><Pressable key={w.id} onPress={()=>change({...draft,walletId:w.id})} style={input}><Text style={{color:t.textPrimary}}>{draft.walletId===w.id?'✓ ':''}{w.name} · {w.currencyCode}</Text></Pressable>)}
      {!!error&&<Text style={{color:t.expense}}>{error}</Text>}
      <Pressable onPress={save} style={{...input,backgroundColor:'#A4F2BF'}}><Text style={{color:'#101010',fontWeight:'700',textAlign:'center'}}>Apply details</Text></Pressable>
     </>:<MoneyTools section={section} onClose={close} onLoad={load}/>}
    </ScrollView>
   </View>
  </KeyboardAvoidingView>
 </Modal>;
}
