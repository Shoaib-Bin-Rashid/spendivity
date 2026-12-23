import React,{useEffect,useRef,useState} from 'react';
import {Pressable,Text,TextInput,View} from 'react-native';
import {getSyncMeta,setSyncMeta} from '@/data/sqlite';
import {deviceZone,wallTime} from '@/domain/calendar';
import {CustomRemindersSchema,fireDueReminders,makeCustomReminder,reminderKey,type CustomReminder} from '@/domain/reminders';
import {generateUuidV4,type Wallet} from '@/domain/types';
import {useSpendlyTheme} from '@/theme/tokens';

export function CustomReminders({wallet}:{wallet:Wallet}){
 const t=useSpendlyTheme(),key=reminderKey(wallet);
 const [rows,setRows]=useState<CustomReminder[]|null>(null),raw=useRef<string|null>(null);
 const [editing,setEditing]=useState<string|null>(null),[title,setTitle]=useState(''),[when,setWhen]=useState('');
 const [zone,setZone]=useState(wallet.timeZone??deviceZone());
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),lock=useRef(false);
 useEffect(()=>{
   let active=true;
   async function refresh(){
     if(!active||lock.current)return;lock.current=true;
     try{
       const saved=await getSyncMeta(key),old=CustomRemindersSchema.parse(JSON.parse(saved??'[]'));
       const due=fireDueReminders(old),next=JSON.stringify(due);
       if(next!==JSON.stringify(old))await setSyncMeta(key,next,saved);
       if(active){raw.current=next===JSON.stringify(old)?saved:next;setRows(due);}
     }catch{if(active)setError('Could not refresh local reminders. Reopen Goals to retry.');}
     finally{lock.current=false;}
   }
   void refresh();const timer=setInterval(()=>void refresh(),30000);
   return()=>{active=false;clearInterval(timer);};
 },[key]);
 async function update(fn:(prev:CustomReminder[])=>CustomReminder[]){
   if(lock.current||!rows)return;
   lock.current=true;setBusy(true);setError('');
   try{
     const next=CustomRemindersSchema.parse(fn(rows)),text=JSON.stringify(next);
     await setSyncMeta(key,text,raw.current);raw.current=text;setRows(next);setEditing(null);
   }catch(e){setError(e instanceof Error?e.message:'Could not save reminder.');}
   finally{lock.current=false;setBusy(false);}
 }
 function begin(row?:CustomReminder){
   setError('');setTitle(row?.title??'');setZone(row?.zone??wallet.timeZone??deviceZone());
   setWhen(row?.wall??wallTime(new Date(Date.now()+3600000).toISOString(),wallet.timeZone??deviceZone()));
   setEditing(row?.id??generateUuidV4());
 }
 const button=(label:string,action:()=>void)=><Pressable accessibilityRole="button" disabled={busy} onPress={action} style={{padding:10,borderRadius:10,backgroundColor:t.keyBg}}><Text style={{color:t.textPrimary,fontWeight:'600'}}>{label}</Text></Pressable>;
 const field=(label:string,value:string,onChange:(v:string)=>void,maxLength:number)=><TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor={t.textMuted} value={value} onChangeText={onChange} maxLength={maxLength} editable={!busy} style={{color:t.textPrimary,padding:12,borderRadius:10,backgroundColor:t.keyBg}}/>;
 return <View style={{gap:8,borderWidth:1,borderColor:t.border,borderRadius:12,padding:10}}>
   <Text style={{color:t.textPrimary,fontWeight:'700'}}>Custom reminders</Text>
   <Text style={{color:t.textSecondary,fontSize:12}}>In-app only. Due reminders appear when Goals is open; background or lock-screen notifications are not supported in this build.</Text>
   {!!error&&<Text accessibilityRole="alert" style={{color:t.expense}}>{error}</Text>}
   {!rows?<Text style={{color:t.textSecondary}}>Loading reminders…</Text>:editing?<>
     {field('Reminder title',title,setTitle,80)}
     {field('Date and time (YYYY-MM-DD HH:mm)',when,setWhen,16)}
     <Text style={{color:t.textSecondary,fontSize:12}}>{zone} · stored as an exact time.</Text>
     {button('Save in-app reminder',()=>void update(prev=>[makeCustomReminder(editing,title,when,zone),...prev.filter(r=>r.id!==editing)]))}
     {button('Cancel',()=>setEditing(null))}
   </>:<>
     {button('Add custom reminder',()=>begin())}
     {rows.map(r=><View key={r.id} style={{gap:5}}>
       <Text accessibilityRole={r.state==='fired'?'alert':undefined} style={{color:r.state==='fired'?t.income:t.textPrimary,fontWeight:'600'}}>{r.title} · {r.state==='fired'?'Due now':r.state==='armed'?'Armed':'Acknowledged'}</Text>
       <Text style={{color:t.textSecondary}}>{r.wall} · {r.zone}</Text>
       <View style={{flexDirection:'row',gap:6,flexWrap:'wrap'}}>
         {r.state==='fired'&&button('Acknowledge',()=>void update(prev=>prev.map(v=>v.id===r.id?{...v,state:'acknowledged'}:v)))}
         {button('Edit',()=>begin(r))}
         {button('Cancel reminder',()=>void update(prev=>prev.filter(v=>v.id!==r.id)))}
       </View>
     </View>)}
   </>}
 </View>;
}
