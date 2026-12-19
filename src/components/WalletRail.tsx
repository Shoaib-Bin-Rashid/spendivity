import {usePreferences} from '@/components/Preferences';
import {dayInZone} from '@/domain/calendar';
import React,{useEffect,useRef} from 'react';
import {Pressable,ScrollView,Text,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useSpendly} from '@/store/SpendlyContext';
import {computeWalletMetrics} from '@/domain/ledger';
import {formatMinor} from '@/domain/money';
import {useSpendlyTheme} from '@/theme/tokens';

export const WalletRail=React.memo(function WalletRail({width,open,lock,disabled}:{width:number;open:()=>void;lock:(busy:boolean)=>void;disabled:boolean}){
  const {wallets,activeWallet,transactions,todayIso,setActiveWalletId}=useSpendly();
  const theme=useSpendlyTheme();
  const {value:{mask,language}}=usePreferences();
  const bn=language==="Banglish";
  const rail=useRef<React.ComponentRef<typeof ScrollView>>(null);
  const selected=Math.max(0,wallets.findIndex(w=>w.id===activeWallet?.id));
  const multiple=wallets.length>1;
  const size=multiple? Math.round(width*.84):width;
  const stride=size+10;
  const accent=theme.isDark?'#A4F2BF':'#101D16';
  const settle=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  useEffect(()=>{
    lock(false);
    rail.current?.scrollTo({x:selected*stride,animated:false});
    return ()=>clearTimeout(settle.current);
  },[selected,stride,lock,multiple]);
  function finish(offset:number){
    clearTimeout(settle.current);
    const index=Math.min(wallets.length-1,Math.max(0,Math.round(offset/stride)));
    const wallet=wallets[index];
    if(wallet && !disabled && index!==selected) setActiveWalletId(wallet.id);
    rail.current?.scrollTo({x:index*stride,animated:false});
    lock(false);
  }
  return <View>
    <ScrollView ref={rail} horizontal scrollEnabled={multiple&&!disabled} snapToInterval={stride}
      showsHorizontalScrollIndicator={false} decelerationRate="fast" style={{width,flexGrow:0}}
      contentContainerStyle={{gap:10,paddingRight:width-size}}
      onScrollBeginDrag={()=>lock(true)} onScroll={event=>{
        if(!multiple||disabled) return;
        const offset=event.nativeEvent.contentOffset.x;
        clearTimeout(settle.current);
        if(Math.abs(offset-selected*stride)>1) lock(true);
        settle.current=setTimeout(()=>finish(offset),160);
      }} scrollEventThrottle={16} onMomentumScrollEnd={event=>finish(event.nativeEvent.contentOffset.x)}
      onScrollEndDrag={event=>{
        const x=event.nativeEvent.contentOffset.x;
        clearTimeout(settle.current);
        settle.current=setTimeout(()=>finish(x),180);
      }}>
      {wallets.map((w,i)=>{
        const m=computeWalletMetrics(w,transactions,dayInZone(new Date().toISOString(),w.timeZone));
        const fmt=(n:number)=>mask?"••••":formatMinor(n,w.currencyCode,{hideZeroDecimals:true});
        const current=i===selected;
        const ink=current?accent:theme.textPrimary;
        return <Pressable key={w.id} testID={'wallet-'+i} accessibilityRole="button" accessibilityState={{selected:current}}
          accessibilityHint={current?'Open wallet details':'Select wallet'} disabled={disabled}
          onPress={()=>current?open():setActiveWalletId(w.id)}
          style={({pressed})=>({width:size,opacity:pressed?0.86:1,paddingHorizontal:16,paddingVertical:12,borderRadius:22,gap:5,backgroundColor:current?theme.walletBg:theme.keyBg})}>
          <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
            <Ionicons name={w.kind==='bank'?'business-outline':'wallet-outline'} size={22} color={ink}/>
            <Text numberOfLines={1} style={{flex:1,fontWeight:'600',fontSize:17,color:ink}}>{w.name}</Text>
            <Text style={{color:ink,fontSize:13}}>{m.isPeriodEnded?'Period ended · Renew':m.remainingDays+(m.remainingDays===1?' day left':' days left')}</Text>
          </View>
          <Text testID={'balance-'+i} numberOfLines={1} adjustsFontSizeToFit style={{letterSpacing:-0.6,fontSize:32,fontWeight:'600',fontVariant:['tabular-nums'],color:ink}}>{fmt(m.balanceMinor)}</Text>
          <View style={{flexDirection:'row',justifyContent:'space-between',flexWrap:'wrap',gap:4}}>
            <Text style={{color:ink,fontSize:13}}>{bn?'Ajker khoroch':'Spent today'} <Text style={{fontWeight:'600'}}>{fmt(m.todayExpenseMinor)}</Text></Text>
            <Text style={{color:ink,fontSize:13}}>{m.balanceMinor<0?'Shortfall '+fmt(-m.balanceMinor):m.isPeriodEnded?'Renew budget':<>{bn?'Protidin':'Avg/day'} <Text style={{fontWeight:'600'}}>{fmt(m.avgDailyBudgetLeftMinor)}</Text></>}</Text>
          </View>
        </Pressable>;
      })}
    </ScrollView>
    {multiple&&<View accessible accessibilityLabel={activeWallet?.name+', wallet '+(selected+1)+' of '+wallets.length} style={{flexDirection:'row',justifyContent:'center',gap:6,paddingTop:9}}>
      {wallets.map((w,i)=><View key={w.id} style={{width:8,height:8,borderRadius:4,backgroundColor:i===selected?(theme.isDark?'#A4F2BF':'#148458'):theme.border}}/>)}
    </View>}
  </View>;
});
