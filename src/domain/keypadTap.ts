/** Only reversible expression entry fires immediately on native touch-down.
 * Income, Spend, Transfer and Clear retain the usual press-release semantics.
 * Web and non-touch accessibility activation use the normal Pressable path. */
export function usesImmediateTouch(key:string,native:boolean){
 return native && /^[0-9.+*/-]$/.test(key);
}

/** A physical tap produces both touch-start and press-release callbacks.
 * Track the last accepted touch for this key to prevent double entry, while
 * retaining press-only accessibility and touch-start-missing fallback. */
export class KeypadTapGate {
 private accepted:string|null=null;
 start(identifier:string|number){this.accepted=String(identifier);}
 release(identifier:string|number|null){
   const duplicate=identifier!==null&&this.accepted===String(identifier);
   this.accepted=null;
   return !duplicate;
 }
 cancel(){this.accepted=null;}
}
