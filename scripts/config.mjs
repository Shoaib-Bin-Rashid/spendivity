import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {build}=JSON.parse(readFileSync('eas.json','utf8'));
for(const profile of ['development','preview','production']){
 const config=JSON.parse(execFileSync('node_modules/.bin/expo',['config','--type','public','--json'],{encoding:'utf8',env:{...process.env,SPENDLY_VARIANT:'',EXPO_NO_DOTENV:'1',EXPO_OFFLINE:'1',...build[profile].env}}));
 const suffix=profile==='production'?'':'.'+profile;
 assert.equal(config.android.package,'com.shoaib.spendly'+suffix);
 assert.equal(config.ios.bundleIdentifier,config.android.package);
 assert.equal(config.scheme,'spendly'+suffix.replace('.','-'));
 assert.equal(build[profile].android.buildType,profile==='production'?'app-bundle':'apk');
 assert.equal(config.ios.supportsTablet,true);
 console.log(profile,config.android.package,config.scheme,build[profile].android.buildType);
}
