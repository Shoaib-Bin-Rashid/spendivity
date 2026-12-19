import {z} from 'zod';
import {getSupabaseClient} from './supabase';
export type EmailAction='recovery'|'signup'|'delete';
const address=z.email();
function client(){
 const value=getSupabaseClient();
 if(!value)throw Error('Offline installation.');
 return value;
}
export async function requestCode(action:EmailAction,raw:string){
 const email=address.parse(raw.trim());
 const auth=client().auth;
 const response=action==='signup'?await auth.resend({type:'signup',email}):
   action==='delete'?await auth.signInWithOtp({email,options:{shouldCreateUser:false}}):
   await auth.resetPasswordForEmail(email);
 if(response.error)throw Error('Could not request code.');
}
export async function finishEmail(action:EmailAction,raw:string,code:string,password:string,owner?:string){
 const email=address.parse(raw.trim());
 const token=z.string().regex(/^\d{6,10}$/).parse(code.trim());
 if(action==='recovery'&&password.length<8)throw Error('Choose a longer password.');
 if(action==='delete'&&(!owner||password!=='DELETE'))throw Error('Confirmation required.');
 const api=client();
 const {data,error}=await api.auth.verifyOtp({email,token,type:action==='delete'?'email':action});
 if(error||!data.user||!data.session)throw Error('Invalid or expired code.');
 if(action==='recovery'){
   const result=await api.auth.updateUser({password});
   if(result.error)throw Error('Password change failed.');
 }
 if(action==='delete'){
   if(data.user.id!==owner)throw Error('Account changed.');
   const result=await api.rpc('delete_spendly_account',{expected_owner:owner});
   if(result.error||result.data!==true)throw Error('Deletion not confirmed.');
   const signedOut=await api.auth.signOut({scope:'local'});
   if(signedOut.error)throw Error('Clear this device session.');
 }
}
