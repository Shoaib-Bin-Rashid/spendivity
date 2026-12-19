import {vi,it,expect} from 'vitest';
const store=vi.hoisted(()=>new Map<string,string>());
vi.mock('react-native',()=>({Platform:{OS:'android'}}));
vi.mock('expo-secure-store',()=>({
  getItemAsync:vi.fn(async(key:string)=>store.get(key)??null),
  setItemAsync:async(key:string,value:string)=>{store.set(key,value)},
  deleteItemAsync:async(key:string)=>{store.delete(key)}
}));
import * as secure from 'expo-secure-store';
import {hasStoredPin,savePin,verifyStoredPin,clearStoredPin} from './pinStorage';
it('distinguishes unreadable secure storage from a disabled lock',async()=>{
 expect(await hasStoredPin()).toBe(false);
 await savePin('4071');
 expect(await verifyStoredPin('4071')).toBe(true);
 expect(await verifyStoredPin('1234')).toBe(false);
 vi.mocked(secure.getItemAsync).mockRejectedValueOnce(new Error('Locked'));
 await expect(hasStoredPin()).rejects.toThrow();
 expect(await hasStoredPin()).toBe(true);
 await clearStoredPin();
 expect(await hasStoredPin()).toBe(false);
});
