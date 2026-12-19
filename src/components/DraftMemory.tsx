import React,{useContext,useState} from 'react';
import type {Details} from './HomeSheet';
import {DraftCommit} from '@/domain/posting';

function useLocalDraft(){
 const [expr,write]=useState('');
 const [limited,setLimited]=useState(false);
 const [details,edit]=useState<Details>({walletId:'',category:'',note:''});
 const [draft]=useState(()=>({current:new DraftCommit()}));
 return {expr,write,limited,setLimited,details,edit,draft};
}
const Context=React.createContext<ReturnType<typeof useLocalDraft>|null>(null);
export function DraftMemory({children}:{children:React.ReactNode}){
 const draft=useLocalDraft();
 return <Context.Provider value={draft}>{children}</Context.Provider>;
}
export function useDraft(){
 const draft=useContext(Context);
 if(!draft)throw Error('Missing draft provider');
 return draft;
}
