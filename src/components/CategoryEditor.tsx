import React,{useEffect,useRef,useState} from 'react';
import {Pressable,Text,TextInput,View} from 'react-native';
import {assignCategory,getSyncMeta} from '@/data/sqlite';
import {availableCategories,category,Categories,catalogKey,type Catalog} from '@/domain/categories';
import {useSpendlyTheme} from '@/theme/tokens';
import {useSpendly} from '@/store/SpendlyContext';

export function useCatalog(){
 const {user,transactions}=useSpendly();
 const key=catalogKey(user?.id??null);
 const [value,set]=useState<{raw:string|null;catalog:Catalog}>();
 const [error,fail]=useState('');
 useEffect(()=>{
   let current=true;
   void getSyncMeta(key).then(raw=>{
     if(current)set({raw,catalog:Categories.parse(JSON.parse(raw??'{"custom":[],"archived":[]}'))});
   }).catch(()=>{if(current)fail('Could not load categories.')});
   return ()=>{current=false};
 },[key]);
 return {value,set,error,fail,names:availableCategories(transactions,value?.catalog??{custom:[],archived:[]})};
}

export function CategoryEditor(){
 const {user,transactions,refreshLocal,syncNow}=useSpendly();
 const {value,set,error,fail,names}=useCatalog();
 const t=useSpendlyTheme();
 const [selected,pick]=useState('');
 const [name,change]=useState('');
 const lock=useRef(false);
 if(!value)return <Text style={{color:t.textPrimary}}>{error||'Loading categories…'}</Text>;
 const {catalog,raw}=value;
 const archived=catalog.archived.includes(selected);
 const matching=transactions.filter(t=>!t.deletedAt&&t.type!=='transfer'&&t.category===selected);
 async function save(toggle:boolean){
  if(lock.current)return;
  lock.current=true;
  try{
    const result=category.safeParse(name);
    if(!toggle&&!result.success)return fail('Enter a non-reserved category name.');
    const next=toggle?selected:result.data??'';
    const hidden=new Set(catalog.archived);
    if(toggle&&!archived)hidden.add(selected);
    else {if(!toggle&&selected&&selected!==next)hidden.add(selected);hidden.delete(next)}
    const updated={custom:[...new Set([...catalog.custom,next])],archived:[...hidden]};
    const text=JSON.stringify(updated);
    await assignCategory(user?.id??null,new Map(toggle?[]:matching.map(t=>[t.id,t.updatedAt])),next,{value:text,expected:raw});
    set({catalog:updated,raw:text});pick('');change('');fail('');
    await refreshLocal();void syncNow();
  }catch{fail('Could not confirm changes. Reopen categories to refresh.')}
  finally{lock.current=false}
 }
 const button=(label:string,action:()=>void,active=false)=><Pressable key={label} accessibilityRole="button" onPress={action} style={{minHeight:48,justifyContent:'center',paddingHorizontal:12,backgroundColor:active?t.accent:t.keyBg,borderRadius:12}}><Text style={{color:active?'white':t.textPrimary}}>{label}</Text></Pressable>;
 return <View style={{gap:12}}>
  <Text style={{color:t.textSecondary}}>Archiving hides a choice on this device. Renaming updates matching entries across wallets.</Text>
  <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{[...names,...catalog.archived].map(c=>button(c+(catalog.archived.includes(c)?' · hidden':''),()=>{pick(c===selected?'':c);change(c===selected?'':c)},selected===c))}</View>
  <TextInput accessibilityLabel="Category name" maxLength={40} value={name} onChangeText={change} placeholder="New category" placeholderTextColor={t.textMuted} style={{minHeight:48,padding:12,color:t.textPrimary,backgroundColor:t.keyBg,borderRadius:12}}/>
  {button(selected?(names.includes(name.trim())&&name.trim()!==selected?'Merge':'Rename')+' · '+matching.length+' entries':'Add category',()=>void save(false))}
  {!!selected&&button(archived?'Restore choice':'Archive choice',()=>void save(true))}
  {!!error&&<Text accessibilityRole="alert" style={{color:t.expense}}>{error}</Text>}
 </View>;
}
