import vm from 'node:vm'; import { readFileSync } from 'node:fs'; import assert from 'node:assert/strict';
const src = readFileSync(new URL('../src/pwa/sw.source.js', import.meta.url),'utf8').replace("'__BUILD__'","'20261117000000'");
const store = new Map(); // cacheName -> Map(url->Response)
const mkCache = (n) => { if(!store.has(n)) store.set(n,new Map()); const m=store.get(n); const u=(r)=>new URL(typeof r==='string'?r:r.url,'https://x.in/').href;
  return { put: async (r,res)=>{m.set(u(r),res)}, match: async (r)=>m.get(u(r))?.clone(), keys: async()=>[...m.keys()].map(k=>({url:k})), delete: async(k)=>m.delete(u(k)) }; };
let online = true; const listeners = {};
const self_ = { location:{origin:'https://x.in'}, addEventListener:(t,f)=>listeners[t]=f, registration:{}, clients:{claim:async()=>{},matchAll:async()=>[]}, skipWaiting(){} };
const caches = { open: async(n)=>mkCache(n), keys: async()=>[...store.keys()], delete: async(n)=>store.delete(n),
  match: async (r,o)=>{ for (const [n,m] of store){ if(o&&o.cacheName&&o.cacheName!==n) continue; const k=new URL(typeof r==='string'?r:r.url,'https://x.in/').href; if(m.has(k)) return m.get(k).clone();} } };
const fetch_ = async (r)=>{ if(!online) throw new TypeError('offline'); const p=new URL(typeof r==='string'?r:r.url,'https://x.in').pathname; const rr=new Response(p==='/offline/'?'<html></html>':'<html>'+p+'</html>',{status:200}); Object.defineProperty(rr,'type',{value:'basic'}); const c=rr.clone.bind(rr); rr.clone=()=>{const x=c(); Object.defineProperty(x,'type',{value:'basic'}); return x;}; return rr; };
const ctx = vm.createContext({ self:self_, caches, fetch:fetch_, Response, Request, URL, Promise, setTimeout, indexedDB:{}, Set, console });
vm.runInContext(src, ctx);
const wait=[]; const fire=async(t,e)=>{ await listeners[t](Object.assign(e,{waitUntil:(p)=>wait.push(p)})); await Promise.all(wait.splice(0)); };
await fire('install',{}); assert.ok(store.get('ph-pages-20261117000000').has('https://x.in/offline/'));
await fire('activate',{}); store.set('ph-pages-OLD',new Map()); 
const nav=async(path)=>{ let out; const ev={request:{method:'GET',url:'https://x.in'+path,mode:'navigate',headers:new Headers()},preloadResponse:Promise.resolve(undefined),respondWith:(p)=>out=p,waitUntil:(p)=>wait.push(p)}; listeners.fetch(ev); const r=await out; await Promise.all(wait.splice(0)); return r.text(); };
assert.equal(await nav('/kerala/kochi/?utm=1'),'<html>/kerala/kochi/</html>'); // online, saved
online=false;
assert.equal(await nav('/kerala/kochi/'),'<html>/kerala/kochi/</html>'); // offline, served from saved copy
assert.equal(await nav('/never-seen/'),'<html></html>'); // offline, unknown page -> offline page
assert.equal(await nav('/pay/?id=PAY-ABC'),'<html></html>'); // private path never cached
let handled=false; listeners.fetch({request:{method:'GET',url:'https://x.in/api/lead',mode:'cors',headers:new Headers()},respondWith:()=>handled=true}); assert.equal(handled,false,'/api not intercepted');
handled=false; listeners.fetch({request:{method:'POST',url:'https://x.in/',mode:'navigate',headers:new Headers()},respondWith:()=>handled=true}); assert.equal(handled,false);
handled=false; listeners.fetch({request:{method:'GET',url:'https://fonts.gstatic.com/a.woff2',mode:'cors',headers:new Headers()},respondWith:()=>handled=true}); assert.equal(handled,false,'cross-origin untouched');
await fire('activate',{}); assert.equal(store.has('ph-pages-OLD'),false);
console.log('service worker: 8 checks passed');
