import {it,expect,vi,beforeEach} from 'vitest';
const api=vi.hoisted(()=>({auth:{verifyOtp:vi.fn(),updateUser:vi.fn(),signOut:vi.fn(),signInWithOtp:vi.fn(),resetPasswordForEmail:vi.fn(),resend:vi.fn()},rpc:vi.fn()}));
vi.mock('./supabase',()=>({getSupabaseClient:()=>api}));
import {requestCode,finishEmail} from './account';
const email='synthetic@example.org';
beforeEach(()=>{vi.resetAllMocks();api.auth.verifyOtp.mockResolvedValue({data:{user:{id:'A'},session:{}},error:null})});
it('prevents deletion without explicit confirmation, matching owner and server result',async()=>{
 await expect(finishEmail('delete',email,'123456','', 'A')).rejects.toThrow();
 expect(api.auth.verifyOtp).not.toHaveBeenCalled();
 await expect(finishEmail('delete',email,'123456','DELETE','B')).rejects.toThrow();
 expect(api.rpc).not.toHaveBeenCalled();
 api.rpc.mockResolvedValueOnce({data:false}).mockResolvedValueOnce({data:true});
 await expect(finishEmail('delete',email,'123456','DELETE','A')).rejects.toThrow();
 expect(api.auth.signOut).not.toHaveBeenCalled();
 api.auth.signOut.mockResolvedValue({});
 await finishEmail('delete',email,'123456','DELETE','A');
 expect(api.auth.signOut).toHaveBeenCalledWith({scope:'local'});
});
it('does not change password on expired recovery, requires a new code',async()=>{
 api.auth.verifyOtp.mockResolvedValueOnce({error:{},data:{}});
 await expect(finishEmail('recovery',email,'123456','synthetic')).rejects.toThrow();
 expect(api.auth.updateUser).not.toHaveBeenCalled();
 api.auth.updateUser.mockResolvedValue({});
 await finishEmail('recovery',email,'123456','synthetic');
 expect(api.auth.updateUser).toHaveBeenCalledOnce();
});
it('routes each email operation to its provider method',async()=>{
 api.auth.resend.mockResolvedValue({});api.auth.signInWithOtp.mockResolvedValue({});api.auth.resetPasswordForEmail.mockResolvedValue({});
 for(const action of ['signup','recovery','delete'] as const)await requestCode(action,email);
 expect(api.auth.resend).toHaveBeenCalledWith({type:'signup',email});
 expect(api.auth.resetPasswordForEmail).toHaveBeenCalledWith(email);
 expect(api.auth.signInWithOtp).toHaveBeenCalledWith({email,options:{shouldCreateUser:false}});
});
