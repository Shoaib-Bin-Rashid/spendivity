import {generateUuidV4} from './types';
import {evaluatePost,appendDraftToken,type CalcToken} from './calculator';

type Direction='income'|'expense';
export class DraftCommit {
 private limited=false;
 key(current:string,token:CalcToken){
   const expression=appendDraftToken(current,token);
   const changed=expression!==current;
   if(changed||token==='CLEAR')this.reset();
   else if((token==='.'&&!current.split(/[+*/-]/).at(-1)?.includes('.'))||
     (/^[0-9]$/.test(token)&&!(token==='0'&&/(^|[+*/-])0$/.test(current)))||
     (current.length===120&&token!==current.at(-1)))this.limited=true;
   return {expression,limited:this.limited};
 }
 private phase:'ready'|'saving'|'saved'='ready';
 private intent?:{id:string;direction:Direction;expression:string};
 reset(){
   if(this.phase==='saving')return;
   this.phase='ready';
   this.intent=undefined;this.limited=false;
 }
 async post<T>(expression:string,direction:Direction,write:(id:string,minor:number)=>Promise<T>):Promise<T|undefined>{
   if(this.limited||this.phase!=='ready')return;
   const amount=evaluatePost(expression);
   if(!amount.ok)return;
   this.intent??={id:generateUuidV4(),expression,direction};
   if(this.intent.direction!==direction||this.intent.expression!==expression)throw Error('Retry the original draft.');
   this.phase='saving';
   try{
     const saved=await write(this.intent.id,amount.minor);
     this.phase='saved';
     return saved;
   }catch(error){
     this.phase='ready';
     throw error;
   }
 }
}

/** Event-time draft input. React renders a snapshot, but consecutive button
 * events (or a final digit followed immediately by Spend) must read the
 * latest accepted input, even when React batches or defers a render. Keep
 * DraftCommit mutations outside React state updaters, which may run twice. */
export class DraftInput {
 private state:Readonly<{expression:string;limited:boolean}>={expression:'',limited:false};
 constructor(private readonly commit:DraftCommit){}
 read(){return this.state;}
 write(expression:string){
   return this.state={...this.state,expression};
 }
 setLimited(limited:boolean){
   return this.state={...this.state,limited};
 }
 key(token:CalcToken){
   return this.state=this.commit.key(this.state.expression,token);
 }
}
