import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {afterEach,expect,it,vi} from 'vitest';
const native=vi.hoisted(()=>({updateWidget:vi.fn(),os:'android'}));
vi.mock('react-native',()=>({Platform:{get OS(){return native.os;}},NativeModules:{SpendlyWidget:{updateWidget:native.updateWidget}}}));
import {refreshPrivateHomeWidget} from './widgetBridge';
const require=createRequire(import.meta.url);
const source=(path)=>readFileSync(new URL('../../'+path,import.meta.url),'utf8');
afterEach(()=>{native.updateWidget.mockClear();native.os='android';});
it('never passes wallet identity or balances to the widget bridge across repeated refresh',()=>{
 refreshPrivateHomeWidget();refreshPrivateHomeWidget();
 expect(native.updateWidget.mock.calls).toEqual(Array(2).fill(['Spendivity','••••','Private','SPENT TODAY','••••','DAILY BUDGET','••••']));
 native.os='ios';refreshPrivateHomeWidget();expect(native.updateWidget).toHaveBeenCalledTimes(2);
});
it('keeps widget native cache redacted and gives Log a distinct root-route intent',()=>{
 const plugin=source('plugins/withSpendlyWidget.js');
 expect(plugin).not.toContain('prefs.getString("walletName"');
 expect(plugin).not.toContain('.putString("walletName"');
 expect(plugin).toContain('prefs.edit().clear().apply()');
 expect(plugin).toContain('Uri.parse("${scheme}:///?quickLog=1")');
 expect(plugin).toContain('R.id.widget_log_btn, logPending');
 expect(plugin).toContain('R.id.spendly_widget_root, pending');
 expect(source('src/components/WalletRail.tsx')).not.toContain('syncHomeWidget');
 expect(source('app/_layout.tsx')).toContain('<PinLockGate>');
});
it('renames only display identity, retaining application identifiers and variant schemes',()=>{
 const config=JSON.parse(source('app.json')).expo;
 expect(config).toMatchObject({name:'Spendivity',scheme:'spendly',slug:'spendly',android:{package:'com.shoaib.spendly'},ios:{bundleIdentifier:'com.shoaib.spendly'}});
 const variantConfig=require('../../app.config.js');
 const prev=process.env.SPENDLY_VARIANT;
 try{
   for(const [variant,name] of [['preview','Spendivity Preview'],['development','Spendivity Dev']]){
     process.env.SPENDLY_VARIANT=variant;
     expect(variantConfig({config})).toMatchObject({name,scheme:'spendly-'+variant,android:{package:'com.shoaib.spendly.'+variant},ios:{bundleIdentifier:'com.shoaib.spendly.'+variant}});
   }
 }finally{if(prev===undefined)delete process.env.SPENDLY_VARIANT;else process.env.SPENDLY_VARIANT=prev;}
});
