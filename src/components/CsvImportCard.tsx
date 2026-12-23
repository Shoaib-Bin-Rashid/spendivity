import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Platform,Pressable,Text,TextInput,View} from 'react-native';
import {listAllLocalTransactionsIncludingDeleted,listLocalWallets} from '@/data/sqlite';
import {CSV_IMPORT_MAX_CHARS,parseImportSource,prepareCsvImport,reviewCsvImport,type CsvImportReview,type CsvImportChoice,type CsvWalletMapping,type CsvImportBatch,type CsvImportIssue} from '@/domain/csvImport';
import {generateUuidV4} from '@/domain/types';
import {formatMinor} from '@/domain/money';
import {useSpendly} from '@/store/SpendlyContext';
import {useSpendlyTheme} from '@/theme/tokens';
import {usePreferences} from '@/components/Preferences';

const issueText:Record<CsvImportIssue,string>={
 'invalid-row':'Invalid date, amount, columns or type',
 'unsupported-movement':'Transfer, charge, adjustment or principal requires its original workflow',
 'unmapped-wallet':'No destination wallet selected','invalid-wallet':'Destination wallet is inactive or unavailable',
 'currency-mismatch':'Currency does not match','date-outside-wallet':'Date is outside this wallet history',
 'invalid-category':'Invalid category','invalid-note':'Note exceeds 240 characters','row-id-conflict':'This row ID already exists',
};
const mapKey=(wallet:string,currency:string)=>JSON.stringify([wallet,currency]);
export function CsvImportCard(){
 const t=useSpendlyTheme(),{user,wallets,importReviewedCsv}=useSpendly(),owner=user?.id??null;
 const {value:{mask}}=usePreferences();
 const [open,setOpen]=useState(false),[source,setSource]=useState('');
 const [parsed,setParsed]=useState<ReturnType<typeof parseImportSource>|null>(null);
 const [mapping,setMapping]=useState<Record<string,string>>({});
 const [review,setReview]=useState<CsvImportReview|null>(null);
 const [choices,setChoices]=useState<Record<number,CsvImportChoice>>({});
 const [page,setPage]=useState(0),[busy,setBusy]=useState(false),[status,setStatus]=useState('');
 const [pending,setPending]=useState<CsvImportBatch|null>(null);
 const lock=useRef(false),alive=useRef(true),session=useRef(generateUuidV4());
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 const eligible=wallets.filter(w=>w.userId===owner&&!w.archived&&!w.deletedAt);
 const sources=useMemo(()=>Array.from(new Map((parsed??[]).filter(row=>row.valid).map(row=>[mapKey(row.wallet,row.currency),{wallet:row.wallet,currency:row.currency}])).values()),[parsed]);
 const selected=review?.rows.filter(row=>row.transaction&&choices[row.source.line]&&choices[row.source.line]!=='skip')??[];
 const safe=review?.rows.filter(row=>row.transaction&&!row.duplicateIds.length&&!row.duplicateLines.length)??[];
 const fmt=(value:number,currency:string)=>mask?'••••':formatMinor(value,currency,{hideZeroDecimals:true});
 function reset(clearSource=true){
   if(clearSource)setSource('');
   setParsed(null);setMapping({});setReview(null);setChoices({});setPending(null);setPage(0);session.current=generateUuidV4();
 }
 function parse(){
   try{setParsed(parseImportSource(source));setMapping({});setReview(null);setChoices({});setPage(0);session.current=generateUuidV4();setStatus('');}
   catch(e){setStatus(e instanceof Error?e.message:'Invalid CSV.');}
 }
 async function buildReview(){
   if(lock.current||!parsed)return;lock.current=true;setBusy(true);setStatus('');
   try{
     const [currentWallets,existing]=await Promise.all([listLocalWallets(owner),listAllLocalTransactionsIncludingDeleted()]);
     const selectedMapping:CsvWalletMapping[]=sources.flatMap(s=>{
       const walletId=mapping[mapKey(s.wallet,s.currency)];
       return walletId?[{sourceWallet:s.wallet,currencyCode:s.currency,walletId}]:[];
     });
     const next=reviewCsvImport({source,sessionId:session.current,owner,nowIso:new Date().toISOString(),wallets:currentWallets,existing,mapping:selectedMapping});
     if(alive.current){setReview(next);setChoices({});setPending(null);setPage(0);}
   }catch(e){if(alive.current)setStatus(e instanceof Error?e.message:'Could not preview CSV.');}
   finally{lock.current=false;if(alive.current)setBusy(false);}
 }
 async function commit(batch:CsvImportBatch){
   if(lock.current)return;lock.current=true;setBusy(true);setStatus('');
   try{
     const result=await importReviewedCsv(batch);
     if(alive.current){
       reset();
       setStatus(result.alreadyCommitted?'This batch was already saved. No duplicate entries added.':(result.count+' entries saved on this device.'));
       if(owner)setStatus(previous=>previous+' Cloud sync uses your normal account sync; remote delivery is not confirmed.');
     }
   }catch(e){if(alive.current)setStatus(e instanceof Error?e.message:'Could not confirm import. Retry this same batch.');}
   finally{lock.current=false;if(alive.current)setBusy(false);}
 }
 const btn=(label:string,action:()=>void,selected=false,disabled=false)=><Pressable accessibilityRole="button" disabled={busy||disabled}
   onPress={action} style={{padding:10,borderRadius:10,backgroundColor:selected?t.accent:t.keyBg,opacity:busy||disabled?0.5:1}}>
   <Text style={{color:selected?t.onAccent:t.textPrimary,fontWeight:'600'}}>{label}</Text></Pressable>;
 return <View style={{gap:8,borderWidth:1,borderColor:t.border,borderRadius:14,padding:12}}>
   <Text style={{color:t.textPrimary,fontWeight:'700',fontSize:16}}>Bulk import CSV</Text>
   <Text style={{color:t.textSecondary,fontSize:12}}>Paste a Spendivity-format CSV. Map wallets, review rows and confirm once. Transfers, opening balances, charges and loan principal must use their original workflow.</Text>
   {!open?btn('Open CSV import',()=>{setOpen(true);setStatus('');}):<>
     {!parsed&&<>
       <TextInput accessibilityLabel="Paste transaction CSV" multiline placeholder="Paste CSV data with headers" placeholderTextColor={t.textMuted}
         value={source} onChangeText={v=>{if(v.length>CSV_IMPORT_MAX_CHARS){setSource('');setStatus('CSV too large. Split it into smaller files; nothing was truncated or imported.');}else setSource(v);}} autoCorrect={false} autoCapitalize="none" spellCheck={false} autoComplete="off" importantForAutofill="no"
         keyboardType={Platform.OS==='android'?'visible-password':'default'}
         style={{color:t.textPrimary,backgroundColor:t.keyBg,borderRadius:10,padding:10,minHeight:104,maxHeight:180,textAlignVertical:'top'}} editable={!busy}/>
       {btn('Read CSV',parse,true,!source.trim())}
     </>}
     {parsed&&!review&&<>
       <Text style={{color:t.textPrimary,fontWeight:'700'}}>{parsed.length} rows · {parsed.filter(r=>!r.valid).length} invalid</Text>
       {sources.map(s=>{
         const k=mapKey(s.wallet,s.currency),options=eligible.filter(w=>w.currencyCode===s.currency);
         return <View key={k} style={{gap:5}}>
           <Text style={{color:t.textSecondary,fontWeight:'600'}}>{s.wallet} · {s.currency} →</Text>
           <View style={{flexDirection:'row',gap:5,flexWrap:'wrap'}}>
             {options.map(w=><React.Fragment key={w.id}>{btn(w.name,()=>setMapping(old=>({...old,[k]:w.id})),mapping[k]===w.id)}</React.Fragment>)}
             {btn('Skip wallet',()=>setMapping(old=>{const next={...old};delete next[k];return next;}),!mapping[k])}
           </View>
         </View>;
       })}
       {btn('Review mapped rows',()=>void buildReview(),true)}
     </>}
     {review&&<>
       <Text style={{color:t.textPrimary,fontWeight:'700'}}>{selected.length} selected · {review.rows.filter(r=>r.issue).length} blocked · {review.rows.filter(r=>r.duplicateIds.length||r.duplicateLines.length).length} potential duplicates</Text>
       {!pending&&<View style={{flexDirection:'row',gap:6,flexWrap:'wrap'}}>
         {btn('Select non-duplicates',()=>setChoices(Object.fromEntries(safe.map(r=>[r.source.line,'import'] as const))))}
         {btn('Clear selection',()=>setChoices({}))}
       </View>}
       {review.rows.slice(page*15,(page+1)*15).map(row=>{
         const {source:s,transaction:tx}=row;
         const duplicate=Boolean(row.duplicateIds.length||row.duplicateLines.length);
         const chosen=choices[s.line]&&choices[s.line]!=='skip';
         return <View key={s.line} style={{borderTopWidth:1,borderColor:t.border,paddingTop:8,gap:5}}>
           <Text style={{color:t.textPrimary,fontWeight:'600'}}>Row {s.line} · {s.date} · {s.type} · {s.amountMinor===null?'Invalid amount':fmt(s.amountMinor,s.currency)}</Text>
           <Text style={{color:t.textSecondary,fontSize:12}}>{s.category} · {review.wallets.find(w=>w.id===tx?.walletId)?.name??s.wallet}{s.note&&!mask?' · '+s.note:''}</Text>
           {row.issue?<Text style={{color:t.expense,fontSize:12}}>{issueText[row.issue]}</Text>:<>
             {duplicate&&<Text style={{color:t.expense,fontSize:12}}>Possible match: {row.duplicateIds.length} prior entries, {row.duplicateLines.length} CSV rows. Import only if these are distinct purchases.</Text>}
             {row.warnings.map(w=><Text key={w} style={{color:t.textSecondary,fontSize:12}}>{w}</Text>)}
             {!pending&&btn(chosen?'Selected · tap to skip':duplicate?'Import as distinct entry':'Select row',()=>setChoices(old=>({...old,[s.line]:chosen?'skip':duplicate?'import-duplicate':'import'})),Boolean(chosen))}
           </>}
         </View>;
       })}
       {review.rows.length>15&&<View style={{flexDirection:'row',gap:6,alignItems:'center'}}>
         {btn('Previous',()=>setPage(p=>p-1),false,page===0)}
         <Text style={{color:t.textSecondary}}>Page {page+1}/{Math.ceil(review.rows.length/15)}</Text>
         {btn('Next',()=>setPage(p=>p+1),false,(page+1)*15>=review.rows.length)}
       </View>}
       {pending?<>
         <Text style={{color:t.textPrimary,fontWeight:'700'}}>Confirm adding {pending.transactions.length} entries to {pending.expectedWallets.length} wallet(s). This changes recorded balances. {owner?'Saved entries join your normal cloud-sync queue.':''}</Text>
         {btn('Confirm CSV import',()=>void commit(pending),true)}
         {btn('Back to review',()=>setPending(null))}
       </>:<>
         {btn('Continue with '+selected.length+' entries',()=>{
           try{setPending(prepareCsvImport(review,choices));setStatus('');}
           catch(e){setStatus(e instanceof Error?e.message:'Check selected rows.');}
         },true,!selected.length)}
         {btn('Change mapping / refresh review',()=>{setReview(null);setChoices({});setPage(0);})}
       </>}
     </>}
     {btn('Cancel CSV import',()=>{reset();setOpen(false);setStatus(pending?'Import review closed. If a previous confirmation was interrupted, check History before importing again.':'Import cancelled. No entries added.');})}
   </>}
   {!!status&&<Text accessibilityRole="alert" style={{color:t.textPrimary,fontSize:13}}>{status}</Text>}
 </View>;
}
