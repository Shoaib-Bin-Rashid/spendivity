// Offline source checks. Type safety is enforced separately by tsc.
import fs from 'node:fs';
import {parse} from '@babel/parser';
import {join} from 'node:path';
let count=0;
function check(node,file){
 if(!node||typeof node!=='object')return;
 if(node.type==='TSAnyKeyword'||node.type==='DebuggerStatement'||(node.type==='CallExpression'&&node.callee?.name==='eval')){
  process.exitCode=1;
  console.error(file,node.loc.start.line,node.type);
 }
 for(const value of Object.values(node))check(value,file);
}
for(const root of ['app','src']){
 for(const name of fs.readdirSync(root,{recursive:true})){
  if(!/\.tsx?$/.test(name))continue;
  const file=join(root,name);
  const code=fs.readFileSync(file,'utf8');
  if(/[\u0980-\u09ff]/.test(code))throw Error(file+' contains disallowed script');
  check(parse(code,{sourceType:'module',plugins:['typescript','jsx']}),file);
  count++;
 }
}
console.log('Checked',count,'source files for syntax, explicit any, debugger, eval and script policy');
