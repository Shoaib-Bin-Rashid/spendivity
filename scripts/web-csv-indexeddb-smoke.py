"""Opt-in real IndexedDB CSV smoke. No app build, real data, owner profile, or network endpoints."""
from functools import partial
from http.server import HTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
import json
import os
import subprocess
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ENTRY = r"""
import * as storage from '@/data/sqlite.web';
import {reviewCsvImport,prepareCsvImport,csvRowId} from '@/domain/csvImport';
import {csvReceiptKey} from '@/data/csvCommit';

const owner=null;
const created='2025-08-01T02:00:00.000Z';
const now='2025-08-03T04:00:00.000Z';
const wallet={id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',userId:owner,name:'QA Synthetic A',currencyCode:'BDT',kind:'cash',timeZone:'Asia/Dhaka',budgetStartDate:'2025-08-01',budgetEndDate:'2025-08-31',isDefault:true,createdAt:created,updatedAt:now,deletedAt:null,syncStatus:'pending'};
const other={...wallet,id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',name:'QA Synthetic B',isDefault:false};
const session=(n)=>`aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12,'0')}`;
const source='Date,Type,Wallet,TransferTo,Category,Amount,NetCashflow,Currency,Expression,Note\n'+
 '2025-08-02,expense,QA_SOURCE,,Food,7.19,-7.19,BDT,7.19,QA coffee\n'+
 '2025-08-02,expense,QA_SOURCE,,Food,7.19,-7.19,BDT,7.19,QA coffee\n';
const review=(sessionId,w,existing)=>reviewCsvImport({source,sessionId,owner,nowIso:now,wallets:[w,other],existing,mapping:[{sourceWallet:'QA_SOURCE',currencyCode:'BDT',walletId:w.id}]});
const prepare=(sessionId,w,existing)=>prepareCsvImport(review(sessionId,w,existing),{2:'import-duplicate',3:'import-duplicate'});
const check=(condition,message)=>{if(!condition)throw Error(message);};
const equal=(a,b,message)=>check(JSON.stringify(a)===JSON.stringify(b),message+' (expected '+JSON.stringify(b)+', got '+JSON.stringify(a)+')');
const ids=rows=>rows.map(x=>x.id).sort();
async function rejected(operation,match){
 let error;
 try{await operation();}catch(e){error=e;}
 check(error!==undefined,'Expected rejected operation');
 if(match)check(String(error).includes(match),'Unexpected failure: '+String(error));
 return error;
}
const results=[];
const pass=label=>results.push(label);
async function checkNoReceipt(batch){equal(await storage.getSyncMeta(csvReceiptKey(owner,batch.sessionId)),null,'No receipt after rejected batch');}

window.runScenario=async()=>{
 check('indexedDB' in window,'No IndexedDB');
 equal(await storage.listLocalWallets(owner),[],'Fresh ephemeral database');
 await storage.createWalletAtomically(wallet,null);
 await storage.createWalletAtomically(other,null);
 pass('fresh isolated real IndexedDB, two synthetic guest wallets');
 const r=review(session(1),wallet,[]);
 equal(r.rows.map(row=>row.duplicateLines),[[3],[2]],'Two identical purchases require explicit choice');
 await rejected(()=>prepareCsvImport(r,{2:'import'}),'duplicates');
 const first=prepare(session(1),wallet,[]);
 equal(await storage.listLocalTransactions(owner),[],'Review performs no writes');
 pass('preview did not post; identical records require explicit opt-in');
 const commits=await Promise.all([storage.commitCsvImport(first,owner),storage.commitCsvImport(first,owner)]);
 equal(commits.map(x=>x.alreadyCommitted).sort(),[false,true],'Concurrent same batch has one commit and one historical retry');
 equal(ids(await storage.listLocalTransactions(owner)),ids(first.transactions),'Both legitimate identical records preserved exactly once');
 equal(first.transactions.map(tx=>tx.amountMinor),[719,719],'Exact minor values');
 equal(await storage.commitCsvImport(first,owner),{count:2,alreadyCommitted:true},'Same intent retry');
 await rejected(()=>storage.commitCsvImport({...first,transactions:first.transactions.slice(0,1)},owner),'different choices');
 pass('two distinct equal records; concurrent/serial retry and changed-receipt guard');
 const stale=prepare(session(2),wallet,await storage.listAllLocalTransactionsIncludingDeleted());
 await storage.commitTransaction({...first.transactions[0],id:'dddddddd-dddd-4ddd-8ddd-dddddddddddd',note:'QA independent transaction'});
 const afterIndependent=ids(await storage.listLocalTransactions(owner));
 await rejected(()=>storage.commitCsvImport(stale,owner),'History changed');
 equal(ids(await storage.listLocalTransactions(owner)),afterIndependent,'Stale history left original IDs intact');
 await checkNoReceipt(stale);
 pass('stale history rejects before mutation and creates no receipt');
 const staleWallet=prepare(session(3),wallet,await storage.listAllLocalTransactionsIncludingDeleted());
 const changed={...wallet,name:'QA renamed A',updatedAt:'2025-08-03T04:00:01.000Z'};
 equal(await storage.updateLocalWalletIfActive(changed,wallet.updatedAt),true,'Concurrent wallet revision changed');
 await rejected(()=>storage.commitCsvImport(staleWallet,owner),'Wallet changed');
 equal(ids(await storage.listLocalTransactions(owner)),afterIndependent,'Stale wallet left original IDs intact');
 await checkNoReceipt(staleWallet);
 pass('stale wallet mapping rejects before mutation and creates no receipt');
 const collision=prepare(session(4),changed,await storage.listAllLocalTransactionsIncludingDeleted());
 // Ordinary collision on independent synthetic guest wallet after review,
 // so the second IndexedDB add fails while the first is still in the transaction.
 await storage.commitTransaction({...first.transactions[0],id:csvRowId(collision.sessionId,3),walletId:other.id,note:'QA independent collision fixture'});
 const before=await storage.listLocalTransactions(owner);
 await rejected(()=>storage.commitCsvImport(collision,owner));
 const after=await storage.listLocalTransactions(owner);
 equal(ids(after),ids(before),'Second-row conflict rolls back all batch writes');
 check(!after.some(tx=>tx.id===collision.transactions[0].id),'First imported row did not survive abort');
 await checkNoReceipt(collision);
 equal(after.find(tx=>tx.id===csvRowId(collision.sessionId,3))?.walletId,other.id,'Existing separate-wallet row intact');
 pass('actual second-row IndexedDB constraint abort rolls back first row and receipt');
 return {checks:results,finalRows:after.length,finalWallets:(await storage.listLocalWallets(owner)).length};
};
window.verifyAfterReload=async()=>{
 const first=prepare(session(1),wallet,[]);
 equal((await storage.listLocalTransactions(owner)).length,4,'Four known synthetic records after reload');
 equal(await storage.commitCsvImport(first,owner),{count:2,alreadyCommitted:true},'Persisted historical receipt remains retry safe after reload');
 equal((await storage.listLocalTransactions(owner)).length,4,'Persisted retry did not add rows');
 equal(await storage.getSyncMeta(csvReceiptKey(owner,session(4))),null,'Failed batch receipt absent after reload');
 return {checks:['fresh page retained exact four rows, same-batch receipt retry and absent failed receipt']};
};
"""
BUILD = """import {build} from 'vite';
import path from 'node:path';
const temp=process.env.IDB_SMOKE_ROOT;
await build({configFile:false,envDir:false,root:temp,resolve:{alias:{'@':path.join(process.cwd(),'src')}},
 build:{outDir:path.join(temp,'dist'),emptyOutDir:true,target:'es2022',minify:false,sourcemap:false}});
"""

class Static(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass

def main():
    with TemporaryDirectory(prefix='spendivity-idb-smoke-') as work:
        temp = Path(work)
        (temp / 'index.html').write_text('<!doctype html><title>Disposable local ledger QA</title><script type="module" src="/entry.js"></script>')
        (temp / 'entry.js').write_text(ENTRY)
        subprocess.run(['node','--input-type=module','-e',BUILD], cwd=ROOT, env={**os.environ,'IDB_SMOKE_ROOT':str(temp)}, check=True)
        with HTTPServer(('127.0.0.1',0),partial(Static,directory=str(temp/'dist'))) as server:
            origin='http://127.0.0.1:'+str(server.server_port)
            thread=Thread(target=server.serve_forever,daemon=True)
            thread.start()
            try:
                with sync_playwright() as pw:
                    browser=pw.chromium.launch(channel='chrome',headless=True,args=['--disable-crash-reporter','--disable-background-networking','--no-first-run','--renderer-process-limit=1'])
                    try:
                        context=browser.new_context(timezone_id='Asia/Dhaka',service_workers='block')
                        context.route('**/*',lambda route: route.continue_() if route.request.url.startswith(origin+'/') else route.abort())
                        page=context.new_page()
                        page.set_default_timeout(10000)
                        page.goto(origin)
                        page.wait_for_function('window.runScenario !== undefined')
                        initial=page.evaluate('Promise.race([window.runScenario(),new Promise((_,reject)=>setTimeout(()=>reject(Error("Scenario timeout")),10000))])')
                        print(json.dumps(initial,ensure_ascii=False),flush=True)
                        page.reload()
                        page.wait_for_function('window.verifyAfterReload !== undefined')
                        restarted=page.evaluate('Promise.race([window.verifyAfterReload(),new Promise((_,reject)=>setTimeout(()=>reject(Error("Reload verification timeout")),10000))])')
                        print(json.dumps(restarted,ensure_ascii=False),flush=True)
                        context.close()
                    finally:
                        browser.close()
            finally:
                server.shutdown()
                thread.join()
    print('PASS: isolated real Chromium IndexedDB reviewed CSV acceptance; temporary profile and build closed.')

if __name__=='__main__':
    main()
