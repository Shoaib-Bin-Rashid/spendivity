import React,{createContext,useContext,useEffect,useRef,useState} from 'react';
import {Pressable,Switch,Text,View} from 'react-native';
import {z} from 'zod';
import {getSyncMeta,setSyncMeta} from '@/data/sqlite';
import {useSpendlyTheme} from '@/theme/tokens';

const schema=z.object({
  haptics:z.boolean(),mask:z.boolean(),currency:z.enum(['BDT','USD','EUR','GBP']),
  language:z.enum(['English','Banglish']),showPace:z.boolean()
});
const initial={haptics:true,mask:false,currency:'BDT',language:'English',showPace:false} satisfies z.infer<typeof schema>;
type Settings=z.infer<typeof schema>;
const ctx=createContext<{value:Settings;save:(next:Partial<Settings>)=>void;error:string}|null>(null);
export function Preferences({children,owner}:{children:React.ReactNode;owner:string}){
 const [value,set]=useState<Settings>(initial);
 const [error,fail]=useState('');
 const [loaded,ready]=useState(false);
 const pending=useRef(false);
 const key='settings_v1_'+owner;
 useEffect(()=>{
  let mounted=true;
  void getSyncMeta(key).then(raw=>{
    if(mounted&&raw)set(schema.parse(JSON.parse(raw)));
  }).catch(()=>{if(mounted){fail('Preferences unavailable. Amounts hidden.');set({...initial,mask:true})}}).finally(()=>{if(mounted)ready(true)});
  return ()=>{mounted=false};
 },[key]);
 function save(next:Partial<Settings>){
   if(pending.current)return;
   pending.current=true;
   const updated={...value,...next};
   void setSyncMeta(key,JSON.stringify(updated)).then(()=>{set(updated);fail('')})
     .catch(()=>fail('Could not save preferences. Retry.')).finally(()=>{pending.current=false});
 }
 if(!loaded)return null;
 return <ctx.Provider value={{value,save,error}}>{children}</ctx.Provider>;
}
export function usePreferences(){
 const context=useContext(ctx);
 if(!context)throw Error('Preferences provider required');
 return context;
}
export function PreferencesForm(){
 const {value,save,error}=usePreferences();
 const t=useSpendlyTheme();
 return <View style={{gap:8}}>
  {([['mask','Hide amounts on wallet cards'],['haptics','Haptic after posting'],['showPace','Show pace and streak in Insights']] as const).map(([key,label])=>
   <View key={key} style={{minHeight:48,flexDirection:'row',alignItems:'center'}}>
    <Text style={{color:t.textPrimary,flex:1}}>{label}</Text><Switch value={value[key]} onValueChange={v=>save({[key]:v})} accessibilityLabel={label}/>
   </View>)}
  <Text style={{color:t.textSecondary}}>Calculator language</Text>
  <View style={{flexDirection:'row',gap:8}}>{(['English','Banglish'] as const).map(language=>
    <Pressable key={language} accessibilityRole="button" accessibilityState={{selected:language===value.language}} style={{padding:14,minHeight:48,borderRadius:12,backgroundColor:language===value.language?t.accent:t.keyBg}} onPress={()=>save({language})}><Text style={{color:language===value.language?'white':t.textPrimary}}>{language}</Text></Pressable>)}</View>
  <Text style={{color:t.textSecondary}}>New wallet currency</Text>
  <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
    {schema.shape.currency.options.map(currency=><Pressable key={currency} accessibilityRole="button" accessibilityState={{selected:currency===value.currency}}
      onPress={()=>save({currency})} style={{padding:14,minHeight:48,borderRadius:12,backgroundColor:currency===value.currency?t.accent:t.keyBg}}>
      <Text style={{color:currency===value.currency?'white':t.textPrimary}}>{currency}</Text></Pressable>)}
  </View>
  <Text style={{color:t.textSecondary}}>Your PIN covers the interface. Protect the device and exported files separately. Back up from More → Export data before clearing storage.</Text>
  {!!error&&<Text accessibilityRole="alert" style={{color:t.expense}}>{error}</Text>}
 </View>
}
