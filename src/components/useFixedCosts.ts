import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { getSyncMeta,setSyncMeta } from '@/data/sqlite';
import { EMPTY_FIXED_COSTS,FixedCostSettingsSchema,fixedCostKey,readFixedCosts,type FixedCostSettings } from '@/domain/fixedCosts';
import type { Wallet } from '@/domain/types';

type Snapshot={raw:string|null;settings:FixedCostSettings;ready:boolean;error:string|null};
const empty:Snapshot={raw:null,settings:EMPTY_FIXED_COSTS,ready:false,error:null};
const snapshots=new Map<string,Snapshot>();
const keyEpoch=new Map<string,number>();
const inflight=new Map<string,Promise<void>>();
const listeners=new Set<()=>void>();
let revision=0;
const subscribe=(listener:()=>void)=>{listeners.add(listener);return()=>{listeners.delete(listener);};};
const getRevision=()=>revision;
function publish(key:string,snapshot:Snapshot){snapshots.set(key,snapshot);keyEpoch.set(key,(keyEpoch.get(key)??0)+1);revision++;listeners.forEach(listener=>listener());}

function load(key:string):Promise<void>{
 const existing=inflight.get(key);if(existing)return existing;
 const epoch=keyEpoch.get(key)??0;
 const task=(async()=>{
   try{
     const raw=typeof getSyncMeta==='function'?await getSyncMeta(key):null;
     if((keyEpoch.get(key)??0)===epoch)publish(key,{raw,settings:readFixedCosts(raw),ready:true,error:null});
   }catch{if((keyEpoch.get(key)??0)===epoch)publish(key,{...(snapshots.get(key)??empty),ready:false,error:'Could not read fixed costs. Reopen to retry.'});}
 })().finally(()=>inflight.delete(key));
 inflight.set(key,task);return task;
}

/** All mounted Personal screens receive the same wallet-scoped state; writes
 * use SQLite/IndexedDB metadata compare-and-swap and are restored offline. */
export function useFixedCostPlans(wallets:readonly Wallet[]){
 const current=useSyncExternalStore(subscribe,getRevision,getRevision);
 const serialized=JSON.stringify(wallets.map(w=>[w.id,fixedCostKey(w)]));
 const pairs=useMemo(()=>JSON.parse(serialized) as Array<[string,string]>,[serialized]);
 useEffect(()=>{for(const [,key] of pairs)void load(key);},[pairs]);
 return useMemo(()=>new Map(pairs.map(([id,key])=>[id,snapshots.get(key)??empty])),[pairs,current]);
}

export async function saveFixedCosts(wallet:Wallet,expected:Snapshot,settings:FixedCostSettings){
 if(!expected.ready)throw Error('Fixed costs not loaded. Reopen to retry.');
 const key=fixedCostKey(wallet),parsed=FixedCostSettingsSchema.parse(settings),raw=JSON.stringify(parsed);
 try{await setSyncMeta(key,raw,expected.raw);publish(key,{raw,settings:parsed,ready:true,error:null});}
 catch(error){await inflight.get(key);await load(key);throw error;}
}
