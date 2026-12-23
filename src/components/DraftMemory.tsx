import React,{useCallback,useContext,useState} from 'react';
import type {Details} from './HomeSheet';
import {DraftCommit,DraftInput} from '@/domain/posting';
import type {CalcToken} from '@/domain/calculator';

function useLocalDraft(){
 const [draft]=useState(()=>({current:new DraftCommit()}));
 const [input]=useState(()=>new DraftInput(draft.current));
 const [{expression:expr,limited},renderInput]=useState(()=>input.read());
 const [details,edit]=useState<Details>({walletId:'',category:'',note:''});
 const write=useCallback((expression:string)=>renderInput(input.write(expression)),[input]);
 const setLimited=useCallback((value:boolean)=>renderInput(input.setLimited(value)),[input]);
 const pressKey=useCallback((key:CalcToken)=>renderInput(input.key(key)),[input]);
 const readInput=useCallback(()=>input.read(),[input]);
 return {expr,write,limited,setLimited,details,edit,draft,pressKey,readInput};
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
