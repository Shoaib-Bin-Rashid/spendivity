import {it,expect,vi} from 'vitest';
import {DraftCommit} from './posting';
import fixtures from '../../docs/Spendly-Codex/acceptance.json';

it('takes exactly one direction synchronously and allows two intentional identical drafts',async()=>{
 const draft=new DraftCommit();
 const record=vi.fn(async(id:string)=>id);
 const first=draft.post('500','expense',record);
 const duplicate=draft.post('500','expense',record);
 const opposite=draft.post('500','income',record);
 expect(record).toHaveBeenCalledTimes(1);
 const id=await first;
 expect(await duplicate).toBeUndefined();
 expect(await opposite).toBeUndefined();
 expect(await draft.post('500','expense',record)).toBeUndefined();
 draft.reset();
 expect(await draft.post('500','expense',record)).not.toBe(id);
 expect(record).toHaveBeenCalledTimes(2);
});
it('keeps a failed draft ID across retries and never silently flips its direction',async()=>{
 const draft=new DraftCommit();
 const write=vi.fn(async(id:string)=>id).mockRejectedValueOnce(new Error('Disk full'));
 await expect(draft.post('8','income',write)).rejects.toThrow('Disk full');
 await expect(draft.post('8','expense',write)).rejects.toThrow();
 expect(await draft.post('8','income',write)).toBe(write.mock.calls[0]?.[0]);
 expect(write).toHaveBeenCalledTimes(2);
});
it('never sends an invalid fixture to storage',async()=>{
 for(const item of fixtures.expressions){
   const record=vi.fn(async(_id:string,minor:number)=>String(minor));
   const result=await new DraftCommit().post(item.input,'expense',record);
   expect(result??null).toEqual(item.postMinor);
   expect(record).toHaveBeenCalledTimes(item.postMinor===null?0:1);
 }
});

it('requires correction before posting a truncated input and retains the full expression',async()=>{
 const draft=new DraftCommit();
 const record=vi.fn(async(_id:string,minor:number)=>minor);
 const full='1.'+'1'.repeat(12);
 expect(draft.key(full,'2')).toEqual({expression:full,limited:true});
 expect(await draft.post(full,'expense',record)).toBeUndefined();
 expect(record).not.toHaveBeenCalled();
 const corrected=draft.key(full,'BACKSPACE');
 expect(corrected.limited).toBe(false);
 expect(await draft.post(corrected.expression,'expense',record)).toBe(111);
 const limit='1+'.repeat(59)+'10';
 expect(draft.key(limit,'5').limited).toBe(true);
 expect(draft.key(limit,'CLEAR')).toEqual({expression:'',limited:false});
 expect(draft.key('2.3','.')).toEqual({expression:'2.3',limited:false});
});
