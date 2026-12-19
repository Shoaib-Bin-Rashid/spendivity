import {homeLayout} from '@/theme/homeLayout';
import {usePreferences} from '@/components/Preferences';
import React,{useEffect,useRef,useState} from 'react';
import {Platform,Pressable,ScrollView,Text,View,useWindowDimensions} from 'react-native';
import {SafeAreaView,useSafeAreaInsets} from 'react-native-safe-area-context';
import {Ionicons} from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import {router,useLocalSearchParams,usePathname} from 'expo-router';
import {HomeSheet,type Details} from '@/components/HomeSheet';
import {WalletRail} from '@/components/WalletRail';
import {useSpendly} from '@/store/SpendlyContext';
import {useSpendlyTheme} from '@/theme/tokens';
import {evaluatePost} from '@/domain/calculator';
import {formatMinor} from '@/domain/money';
import {useDraft} from '@/components/DraftMemory';

const rows=[['CLEAR','BACKSPACE','Note','/'],['7','8','9','*'],['4','5','6','-'],['1','2','3','+'],['Income','0','.','Spend']] as const;
type Key=typeof rows[number][number];
const labels:Partial<Record<Key,string>>={CLEAR:'AC',BACKSPACE:'Backspace',Note:'Note and category','/':'÷','*':'×','-':'−'};
const nav=[['History','time-outline','/history'],['Wallets','wallet-outline','/wallets'],['Insights','bar-chart-outline','/analytics'],['More','ellipsis-horizontal',null]] as const;
const errors={empty:'Enter an amount',invalid:'Finish the calculation',overflow:'Amount exceeds the limit',non_positive:'Enter a positive amount of at least 0.01',divide_by_zero:'Cannot divide by zero'};
const blank=(walletId:string):Details=>({walletId,note:'',category:''});

export default function Home(){
  const {user}=useSpendly();
  return <Calculator key={user?.id??'local'}/>;
}

function Calculator(){
  const t=useSpendlyTheme();
  const {value:{haptics,language}}=usePreferences();
  const label=(key:Key)=>language==='Banglish'&&key==='Income'?'Ay':language==='Banglish'&&key==='Spend'?'Khoroch':labels[key]??key;
  const {activeWallet:w,setActiveWalletId,transactions,addTransaction,deleteTransaction,wallets}=useSpendly();
  const {width,height}=useWindowDimensions();
  const inset=useSafeAreaInsets();
  const {body,pad,wide,gap,size}=homeLayout(width-inset.left-inset.right,height-inset.top-inset.bottom,wallets.length>1);
  const openWallet=React.useCallback(()=>router.navigate({pathname:'/wallets',params:{action:'Budgets'}}),[]);
  const {expr,write,details,edit,limited,setLimited,draft}=useDraft();
  const [sheet,show]=useState<'More'|'Details'|null>(null);

  const [message,say]=useState('');
  const [receipt,notify]=useState<{id:string;label:string}|null>(null);
  const [switching,switchWallet]=useState(false);
  const [busy,wait]=useState(false);
  const lock=useRef(false);

  const scroll=useRef<React.ComponentRef<typeof ScrollView>>(null);
  const params=useLocalSearchParams<{repeatId?:string}>();
  const path=usePathname();
  const result=evaluatePost(expr);
  const color=t.isDark?'#A4F2BF':'#08774A';
  const meta=details.walletId===w?.id?details:blank(w?.id??'');
  useEffect(()=>{
    if(w&&w.id!==details.walletId)edit(blank(w.id));
  },[w?.id,details.walletId,edit]);
  useEffect(()=>{
    if(!receipt) return;
    const handle=setTimeout(()=>notify(null),6000);
    return ()=>clearTimeout(handle);
  },[receipt]);
  useEffect(()=>{
    if(!params.repeatId||path!=='/')return;
    const tx=transactions.find(x=>x.id===params.repeatId);
    if(tx&&tx.type!=='transfer'&&tx.category!=='Opening Balance'&&wallets.some(wallet=>wallet.id===tx.walletId)){
      setActiveWalletId(tx.walletId);
      const previous=evaluatePost(tx.expression??'');
      write(previous.ok&&previous.minor===tx.amountMinor?previous.cleanedExpression:formatMinor(tx.amountMinor,'BDT',{includeCurrency:false}).replace(/,/g,''));
      edit({walletId:tx.walletId,note:tx.note,category:tx.category});
      draft.current.reset();setLimited(false);
    }
    router.setParams({repeatId:undefined});
  },[params.repeatId,path,transactions,wallets,setActiveWalletId]);

  async function post(type:'income'|'expense'){
    if(!w||lock.current||switching||limited)return;
    if(!result.ok){say(errors[result.error]);return}
    lock.current=true;wait(true);

    try{
      const tx=await draft.current.post(expr,type,(draftId,amountMinor)=>addTransaction({...meta,type,draftId,amountMinor,expression:expr,category:meta.category.trim()||'Uncategorized'}));
      if(!tx)return;
      write('');edit(blank(w.id));say('');
      notify({id:tx.id,label:(type==='expense'?'−':'+')+formatMinor(tx.amountMinor,w.currencyCode,{hideZeroDecimals:true})+' · '+w.name});
      if(haptics&&Platform.OS!=='web')void Haptics.selectionAsync().catch(()=>undefined);
    }catch{say('Could not confirm. Tap the same action to retry.')}
    finally{wait(false);lock.current=false}
  }
  async function undo(){
    if(!receipt||lock.current)return;
    lock.current=true;wait(true);
    try{await deleteTransaction(receipt.id);notify(null);say('Entry removed')}
    catch{say('Could not undo. Check History.')}
    finally{lock.current=false;wait(false)}
  }
  function press(key:Key){
    if(lock.current||sheet)return;
    say('');
    if(key==='Income'||key==='Spend')return void post(key==='Income'?'income':'expense');
    if(key==='Note')return show('Details');
    if(key==='CLEAR')edit(blank(w?.id??''));
    const next=draft.current.key(expr,key);
    setLimited(next.limited);
    write(next.expression);
  }
  useEffect(()=>{
    if(Platform.OS!=='web'||path!=='/'||sheet)return;
    function handle(e:KeyboardEvent){
      if(e.ctrlKey||e.metaKey||e.altKey||e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement||document.querySelector('[aria-modal=true]'))return;
      const key=rows.flat().find(k=>k===e.key||labels[k]===e.key||(k==='CLEAR'&&e.key==='Escape'));
      if(key){e.preventDefault();press(key)}
    }
    window.addEventListener('keydown',handle);
    return ()=>window.removeEventListener('keydown',handle);
  });
  if(!w)return <Pressable onPress={()=>router.navigate('/wallets')} style={{padding:48}}><Text style={{color:t.textPrimary}}>Create a wallet</Text></Pressable>;
  const preview=result.ok&&result.hasOperator&&!limited;
  const overview=<View style={{width:body,gap:8}}>
    <WalletRail width={body} disabled={busy} lock={switchWallet} open={openWallet}/>
    <View style={{minHeight:82,alignItems:'flex-end',justifyContent:'flex-end'}}>
      <ScrollView ref={scroll} horizontal style={{flexGrow:0,maxWidth:body}} showsHorizontalScrollIndicator={false} onContentSizeChange={()=>scroll.current?.scrollToEnd({animated:false})}>
        <Text testID="expression" style={{letterSpacing:-0.6,fontSize:preview?28:40,fontWeight:'600',fontVariant:['tabular-nums'],color:t.textPrimary}}>
          {(expr||'0').split(/([+*/-])/).map((piece,i)=><Text key={i} style={{color:i%2?color:t.textPrimary}}>{piece==='*'?'×':piece==='/'?'÷':piece==='-'?'−':piece}</Text>)}
        </Text>
      </ScrollView>
      {preview&&<Text testID="result" numberOfLines={1} adjustsFontSizeToFit style={{fontSize:36,color:t.textPrimary,fontWeight:'600'}}>{formatMinor(result.minor,w.currencyCode,{hideZeroDecimals:true})}</Text>}
    </View>
    <View accessibilityLiveRegion="polite" style={{height:48,flexDirection:'row',alignItems:'center',gap:8}}>
      {receipt&&!message&&!limited?<><Text testID="receipt" numberOfLines={1} style={{color:t.textPrimary,flex:1,fontWeight:'600'}}>{receipt.label}</Text>
      <Pressable accessibilityRole="button" style={{padding:12,minHeight:48}} onPress={()=>router.navigate({pathname:'/history',params:{editId:receipt.id}})}><Text style={{color:color}}>Edit</Text></Pressable>
      <Pressable accessibilityRole="button" style={{padding:12,minHeight:48}} onPress={()=>void undo()}><Text style={{color:color}}>Undo</Text></Pressable></>:<Text numberOfLines={2} style={{color:t.textSecondary}}>{limited?'Limit reached. Use backspace or AC.':message||(!result.ok&&expr?errors[result.error]:meta.category||meta.note||'')}</Text>}
    </View>
  </View>;
  const keypad=<View style={{width:pad,gap}}>
    <View style={{flexDirection:'row',borderTopWidth:1,borderColor:t.border}}>
      {nav.map(([name,icon,url])=><Pressable key={name} testID={'nav-'+name} accessibilityLabel={name} accessibilityRole="button" disabled={busy} onPress={()=>url==='/analytics'?router.navigate({pathname:url,params:{section:'insights'}}):url?router.navigate(url):show('More')} style={({pressed})=>({backgroundColor:pressed?t.keyBg:undefined,borderRadius:12,flex:1,minHeight:54,alignItems:'center',justifyContent:'center',gap:3})}>
        <Ionicons name={icon} size={22} color={t.textPrimary}/><Text style={{fontSize:12,fontWeight:'500',color:t.textPrimary}}>{name}</Text>
      </Pressable>)}
    </View>
    {rows.map(row=><View key={row[0]} style={{flexDirection:'row',justifyContent:'space-around'}}>
      {row.map((key,i)=>{
        const action=key==='Spend'||key==='Income';
        const bg=key==='Spend'?'#FF947F':key==='Income'?'#A4F2BF':i===3?t.keyOpBg:t.keyBg;
        return <Pressable key={key} accessibilityRole="button" accessibilityLabel={key==='CLEAR'?'Clear all':key==='/'?'Divide':key==='*'?'Multiply':key==='-'?'Subtract':key==='+'?'Add':label(key)} testID={'key-'+key}
          disabled={busy||(action&&(switching||limited))} onPress={()=>press(key)}
          style={({pressed})=>({width:size,height:size,borderRadius:size/2,alignItems:'center',justifyContent:'center',backgroundColor:bg,opacity:pressed||busy||action&&(switching||limited)?.55:1})}>
          {key==='BACKSPACE'||key==='Note'?<Ionicons name={key==='Note'?'create-outline':'backspace-outline'} size={size*.43} color={key==='Note'&&(meta.category||meta.note||meta.occurredAt)?color:t.textPrimary}/>:<Text numberOfLines={1} adjustsFontSizeToFit style={{fontSize:size*(action?.218:key==='CLEAR'?.35:.48),fontWeight:action?'600':'500',color:action?'#101010':i===3||key==='CLEAR'?color:t.textPrimary}}>{label(key)}</Text>}
        </Pressable>
      })}
    </View>)}
  </View>;
  return <SafeAreaView style={{flex:1,backgroundColor:t.bg}}>
    <ScrollView contentContainerStyle={{flexGrow:1,paddingVertical:12,alignItems:'center',flexDirection:wide?'row':'column',justifyContent:wide?'center':'space-between',gap:wide?32:0}}>
      {overview}{keypad}
    </ScrollView>
    {sheet&&<HomeSheet amount={result.ok?result.minor:0} initial={sheet} details={meta} close={()=>show(null)} apply={v=>{setActiveWalletId(v.walletId);edit(v);show(null)}} load={v=>{write(v);edit(blank(w.id));draft.current.reset();setLimited(false);show(null)}}/>}
  </SafeAreaView>;
}
