import {beforeEach,expect,it,vi} from 'vitest';
import {signInWithSupabaseOAuth} from './oauth';

const mock=vi.hoisted(()=>({
  platform:{OS:'android'},browser:vi.fn(),start:vi.fn(),exchange:vi.fn()
}));
const callback='spendly-development://auth/callback';
vi.mock('react-native',()=>({Platform:mock.platform}));
vi.mock('expo-linking',()=>({createURL:(path:string)=>'spendly-development://'+path}));
vi.mock('expo-web-browser',()=>({maybeCompleteAuthSession:vi.fn(),openAuthSessionAsync:mock.browser}));
vi.mock('./supabase',()=>({getSupabaseClient:()=>({auth:{
  signInWithOAuth:mock.start,exchangeCodeForSession:mock.exchange
}})}));
beforeEach(()=>{
  vi.resetAllMocks();
  mock.platform.OS='android';
  mock.start.mockResolvedValue({data:{url:'https://example.invalid/login'},error:null});
  mock.exchange.mockResolvedValue({error:null});
});
it.each(['google','apple'] as const)('completes native %s PKCE via the development callback',async provider=>{
  mock.browser.mockResolvedValue({type:'success',url:callback+'?code=example%2Bcode'});
  expect(await signInWithSupabaseOAuth(provider)).toBeNull();
  expect(mock.start).toHaveBeenCalledWith({provider,options:{redirectTo:callback,skipBrowserRedirect:true}});
  expect(mock.exchange).toHaveBeenCalledExactlyOnceWith('example+code');
});
it.each(['other://auth/callback?code=example',callback+'?code=a&code=b',callback+'#code=example',callback+'?error=cancelled'])('stops incomplete or unexpected callback %s',async url=>{
  mock.browser.mockResolvedValue({type:'success',url});
  expect(await signInWithSupabaseOAuth('google')).toBeTruthy();
  expect(mock.exchange).not.toHaveBeenCalled();
});
it('allows retry after cancellation',async()=>{
  mock.browser.mockResolvedValue({type:'cancel'});
  expect(await signInWithSupabaseOAuth('apple')).toBe('Sign-in cancelled.');
  expect(mock.exchange).not.toHaveBeenCalled();
});
it('leaves web navigation to the SDK',async()=>{
  mock.platform.OS='web';
  expect(await signInWithSupabaseOAuth('google')).toBeNull();
  expect(mock.browser).not.toHaveBeenCalled();
});
