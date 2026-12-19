import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';

const out='dist/web';
const html=join(out,'index.html');
const markup=readFileSync(html,'utf8');
const icon='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><rect width="128" height="128" rx="30" fill="#153827"/><g stroke="#A4F2BF" stroke-width="8" fill="none" stroke-linejoin="round"><path d="M22 44L88 24V44"/><rect x="22" y="44" width="84" height="56" rx="9"/></g><circle cx="86" cy="72" r="7" fill="#FF947F"/></svg>';
writeFileSync(join(out,'wallet.svg'),icon);
writeFileSync(join(out,'manifest.webmanifest'),JSON.stringify({
 name:'Spendly',short_name:'Spendly',start_url:'/',display:'standalone',
 background_color:'#ffffff',theme_color:'#153827',
 icons:[{src:'/wallet.svg',sizes:'any',type:'image/svg+xml'}]
}));
if(!markup.includes('/sw.js'))writeFileSync(html,markup.replace('</head>','<link rel="manifest" href="/manifest.webmanifest"><link rel="icon" href="/wallet.svg"></head>').replace('</body>',`<script>if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>console.warn('Offline shell unavailable'))</script></body>`));
const files=readdirSync(out,{recursive:true}).filter(f=>/^(index\.html|manifest\.webmanifest|wallet\.svg|(?:_expo|assets)\/.+\.(?:js|ttf|png|woff2))$/.test(f)).sort();
const hash=createHash('sha256');
for(const file of files)hash.update(file).update(readFileSync(join(out,file)));
const name='spendly-shell-'+hash.digest('hex').slice(0,16);
writeFileSync(join(out,'sw.js'),`
const name=${JSON.stringify(name)};
const assets=${JSON.stringify(files.map(f=>'/'+f))};
self.addEventListener('install',event=>event.waitUntil(caches.open(name).then(c=>c.addAll(assets))));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith('spendly-shell-')&&k!==name)await caches.delete(k);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const req=event.request;
 const url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==self.location.origin||url.search||req.headers.has('Authorization'))return;
 const file=req.mode==='navigate'&&['/','/history','/wallets','/analytics'].includes(url.pathname)?'/index.html':url.pathname;
 if(assets.includes(file))event.respondWith(caches.open(name).then(async c=>(await c.match(file))||fetch(req)));
});
`);
console.log(name,files.length,'static files');
