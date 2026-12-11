importScripts('version.js');
const V='suite-v'+SUITE_BUILD;
const FILES=['./','index.html','version.js','glossary.html','manifest.webmanifest','icon-192.png','icon-512.png','icon-180.png','turf.jpg','stats.html','film.html','gameplan.html','mux.min.js','../shared/fonts.css','../shared/fonts/russo-one-400.woff2','../shared/fonts/barlow-400.woff2','../shared/fonts/barlow-500.woff2','../shared/fonts/barlow-600.woff2','../shared/fonts/barlow-700.woff2','../shared/glossary.js','../shared/notips.js','../shared/glsheet.js','../shared/oldraw.js','../shared/routedraw.js','../shared/filedrop.js','../shared/ask.js','../shared/gscout.js','../shared/autocap.js','../shared/scout.js','../shared/scoutO.js','dscout.html','dalmanac.html','lab.html','dgameplan.html','../shared/defvocab.js','../shared/fielddraw.js','sync.js','../shared/demoseed.js','../shared/demoseedD.js','dsettings.html','../shared/importer.js','../shared/hudlcols.js','reps.html','../shared/reps.js','../shared/roster.js','demo/helm2.jpg','demo/helmet.jpg','demo/pic3.jpg','demo/pic1.jpg','demo/pic2.jpg','demo/hero.jpg','demo/stadium.jpg'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(FILES)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.indexOf('suite-')===0&&x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
// network first so updates show up when online; cached copy when there is no signal
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;
 e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{const c=r.clone();caches.open(V).then(ca=>ca.put(e.request,c));return r})
  .catch(()=>caches.match(e.request,{ignoreSearch:true}).then(m=>m||caches.match('index.html'))))});
