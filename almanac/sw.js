const V='almanac-v146';
const FILES=['./','index.html','manifest.webmanifest','icon-192.png','icon-512.png','../shared/fonts.css','../shared/fonts/russo-one-400.woff2','../shared/fonts/barlow-400.woff2','../shared/fonts/barlow-500.woff2','../shared/fonts/barlow-600.woff2','../shared/fonts/barlow-700.woff2','../shared/glossary.js','../shared/hudlcols.js','../shared/roster.js','../shared/filedrop.js','../shared/demoseed.js','../shared/gscout.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(FILES)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
// network first so updates show up when online; cached copy when there is no signal
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;
 e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(V).then(ca=>ca.put(e.request,c));return r})
  .catch(()=>caches.match(e.request,{ignoreSearch:true}).then(m=>m||caches.match('index.html'))))});
