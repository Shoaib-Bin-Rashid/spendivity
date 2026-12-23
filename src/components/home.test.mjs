import {DraftMemory} from './DraftMemory';
import {expect,it,vi,afterEach} from 'vitest';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {LIGHT_PALETTE,DARK_PALETTE,ThemePreferenceContext,deriveSpendlyTheme} from '@/theme/tokens';
import Home from '../../app/(tabs)/index';
import History from '../../app/(tabs)/history';
import {HomeSheet} from './HomeSheet';
import {AppearancePicker} from './AppearancePicker';
import {OnboardingSetup} from './OnboardingSetup';
const data=vi.hoisted(()=>({dark:false,width:360,height:640,entries:[]}));
vi.mock('react-native', async()=>{
 const web=await import('react-native-web');
 return {...web,Modal:web.View,useColorScheme:()=>data.dark?'dark':'light',useWindowDimensions:()=>data};
});
vi.mock('expo-router',()=>({router:{},usePathname:()=>'/',useLocalSearchParams:()=>({}),useNavigation:()=>({addListener:()=>()=>{}})}));
vi.mock('expo-haptics',()=>({}));
vi.mock('@expo/vector-icons',()=>({Ionicons:()=>null}));
vi.mock('react-native-safe-area-context',async()=>({SafeAreaView:(await import('react-native-web')).View,useSafeAreaInsets:()=>({top:0,left:0,right:0,bottom:0})}));
vi.mock('@/components/Preferences',async(importOriginal)=>({...(await importOriginal()),usePreferences:()=>({value:{language:'English'}})}));
vi.mock('@/data/account',()=>({}));
vi.mock('@/data/sqlite',()=>({}));
vi.mock('@/store/SpendlyContext',()=>({useSpendly:()=>({wallets:data.wallet?[data.wallet]:[],allWallets:data.wallet?[data.wallet]:[],activeWallet:data.wallet,transactions:data.entries,todayIso:'2026-12-18',isCloudConfigured:false})}));
afterEach(()=>{vi.useRealTimers();data.wallet=null;data.entries=[]});
it('renders guest welcome without cloud configuration',()=>{
 expect(renderToStaticMarkup(React.createElement(OnboardingSetup))).toContain('Get Started');
});
it.each([[360,640,false],[412,915,true],[1024,768,true],[1440,900,false]])('renders calculator and More at %i x %i, dark %s',(width,height,dark)=>{
 vi.useFakeTimers();vi.setSystemTime(new Date('2026-12-18T06:00:00Z'));
 Object.assign(data,{width,height,dark,wallet:{name:'Cash',kind:'cash',id:'w',currencyCode:'BDT',timeZone:'Asia/Dhaka',budgetStartDate:'2026-12-18',budgetEndDate:'2026-12-27'}});
 const entry={walletId:'w',deletedAt:null,category:'General',occurredAt:'2026-12-18T06:00:00Z',effectiveDate:'2026-12-18'};
 data.entries=[{...entry,type:'income',amountMinor:325000},{...entry,type:'expense',amountMinor:25000}];
 const render=()=>renderToStaticMarkup(React.createElement(DraftMemory,null,React.createElement(Home)));
 const html=render();
 expect(html).toContain('Tk 3,000');
 expect(html).toContain('Tk 250');
 expect(html).toContain('Tk 300');
 expect(html).toContain('10 days left');
 expect([...html.matchAll(/data-testid="key-([^"]+)"/g)].map(x=>x[1])).toEqual(['CLEAR','BACKSPACE','Transfer','/','7','8','9','*','4','5','6','-','1','2','3','+','Income','0','.','Spend']);
 expect([...html.matchAll(/data-testid="nav-([^"]+)"/g)].map(x=>x[1])).toEqual(['History','Dashboard','Groups','Menu']);
 data.entries.push({...entry,type:'expense',amountMinor:99000});
 const posted=render();
 for(const v of ['2,010','1,240','201'])expect(posted).toContain('Tk '+v);
 data.entries.pop();
 expect(render()).toContain('Tk 3,000');
 const sheet=renderToStaticMarkup(React.createElement(HomeSheet,{initial:'More',amount:0,details:{walletId:'w',note:'',category:''}}));
 for(const row of ['Financial Dashboard','Transfers','Recurring payments','Lend &amp; Borrow','Goals','Categories','Templates','Export data','Account and sync','Settings'])expect(sheet).toContain(row);
 expect((dark?DARK_PALETTE:LIGHT_PALETTE).bg).toBe(dark?'#000000':'#FFFFFF');
});

it('exposes default palette and style choices as selected for assistive technology',()=>{
 const html=renderToStaticMarkup(React.createElement(AppearancePicker));
 expect((html.match(/aria-pressed="true"/g)??[])).toHaveLength(2);
 expect((html.match(/aria-pressed="false"/g)??[])).toHaveLength(15);
 expect(html).toContain('Signature Emerald');
 expect(html).toContain('Classic Minimal');
});

it('renders the selected palette and distinct keypad geometry through the existing Home theme context',()=>{
 vi.useFakeTimers();vi.setSystemTime(new Date('2026-12-18T06:00:00Z'));
 Object.assign(data,{dark:false,width:360,height:640,wallet:{name:'Cash',kind:'cash',id:'w',currencyCode:'BDT',timeZone:'Asia/Dhaka',budgetStartDate:'2026-12-18',budgetEndDate:'2026-12-27'}});
 const appearance={paletteId:'ocean_blue',styleId:'bento'};
 const alternate=deriveSpendlyTheme(false,appearance);
 const render=(prefs)=>renderToStaticMarkup(React.createElement(ThemePreferenceContext.Provider,{value:{preference:'light',setPreference:()=>{},appearance:prefs}},React.createElement(DraftMemory,null,React.createElement(Home))));
 const html=render(appearance);
 const original=render({paletteId:'signature_emerald',styleId:'classic_minimal'});
 expect(html).not.toBe(original);
 const rgba=(hex)=>'rgba('+[1,3,5].map(i=>Number.parseInt(hex.slice(i,i+2),16)).join(',')+',1.00)';
 expect(html).toContain(rgba(alternate.keyBg));
 expect(html).toContain(rgba(alternate.walletBg));
 expect(html).toContain('border-top-left-radius:18px');
 expect(html).toContain('border-top-left-radius:10.559999999999999px');
 expect(html).toContain('data-testid="key-7"');
});

it('renders exactly one pressed History type filter with contrast-aware dark palette text',()=>{
 const appearance={paletteId:'nord',styleId:'classic_minimal'};
 const theme=deriveSpendlyTheme(true,appearance);
 const html=renderToStaticMarkup(React.createElement(ThemePreferenceContext.Provider,
  {value:{preference:'dark',setPreference:()=>{},appearance}},React.createElement(History)));
 const chips=[...html.matchAll(/<button[^>]*aria-label="(All|Expense|Income|Transfer) transactions"[^>]*>[\s\S]*?<\/button>/g)];
 expect(chips).toHaveLength(4);
 expect(chips.filter(chip=>chip[0].includes('aria-pressed="true"')).map(chip=>chip[1])).toEqual(['All']);
 const rgba=(hex)=>'rgba('+[1,3,5].map(i=>Number.parseInt(hex.slice(i,i+2),16)).join(',')+',1.00)';
 expect(chips.find(chip=>chip[1]==='All')[0]).toContain('color:'+rgba(theme.onAccent));
});
