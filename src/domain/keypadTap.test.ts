import { describe, expect, it } from 'vitest';
import { KeypadTapGate, usesImmediateTouch } from './keypadTap';
import { DraftCommit, DraftInput } from './posting';

describe('native keypad touch delivery', () => {
 it('uses immediate touch-down only for arithmetic keys, never financial or clear actions', () => {
   for(const key of '0123456789.+-*/') expect(usesImmediateTouch(key,true)).toBe(true);
   for(const key of ['Spend','Income','Transfer','CLEAR','BACKSPACE']) expect(usesImmediateTouch(key,true)).toBe(false);
   for(const key of '0123456789.+-*/') expect(usesImmediateTouch(key,false)).toBe(false);
 });
 it('accepts each of five rapid touch-downs without counting their releases twice', () => {
   const input = new DraftInput(new DraftCommit());
   const keys=['1','2','3','4','5'] as const;
   const gates=keys.map(()=>new KeypadTapGate());
   keys.forEach((key,i)=>{
     const gate=gates[i]!;
     gate.start(0);
     input.key(key);
     if(gate.release('0')) input.key(key);
   });
   expect(input.read().expression).toBe('12345');
 });
 it('accepts repeated native touches that reuse the Android identifier', () => {
   const gate=new KeypadTapGate();
   for(let i=0;i<10;i++){gate.start(0);expect(gate.release(0)).toBe(false);}
 });
 it('accepts a press-only activation and a release after a missing touch-down', () => {
   const gate=new KeypadTapGate();
   expect(gate.release(null)).toBe(true);
   expect(gate.release(0)).toBe(true);
 });
 it('does not suppress accessibility activation after a canceled touch', () => {
   const gate=new KeypadTapGate();
   gate.start(0);gate.cancel();
   expect(gate.release(null)).toBe(true);
   expect(gate.release(0)).toBe(true);
 });
});
