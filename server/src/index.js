/* Coach suite server (Cloudflare Worker + D1).
   Per-program passcode login -> signed token. Documents (glossary, games) stored per program with a revision number;
   a write must name the revision it was based on, otherwise the server answers 409 with its copy so the device can merge. */
const enc=new TextEncoder();
const b64u=buf=>btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const ub64u=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'==='.slice((s.length+3)%4)),c=>c.charCodeAt(0));
const hex=buf=>[...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,'0')).join('');
const PROG=/^[a-z0-9][a-z0-9-]{1,40}$/, DOCKEY=/^(glossary|settings|roster|schedule|gameplan|dgameplan|reps\/[A-Za-z0-9_.-]{1,80}|dgame\/[A-Za-z0-9_.-]{1,80}|oscout\/[A-Za-z0-9_.-]{1,80}|gscout\/[A-Za-z0-9_.-]{1,80}|game\/[A-Za-z0-9_.-]{1,80}|film\/[A-Za-z0-9_.-]{1,80}|str\/(roster|settings|work|res\/[0-9]{4}|att\/[0-9]{4}-[0-9]{2}|wlog\/[0-9]{4}-[0-9]{2}))$/;
const SPORTS=['football','strength'];
const MAX_BODY=1500000, TOKEN_DAYS=60, LOCK_FAILS=10, LOCK_MIN=15, PBKDF2_ITER=20000;

async function pbkdf2(code,salt){const k=await crypto.subtle.importKey('raw',enc.encode(code),'PBKDF2',false,['deriveBits']);
 return hex(await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode(salt),iterations:PBKDF2_ITER,hash:'SHA-256'},k,256))}
async function hmacKey(env){if(!env.SIGNING_KEY)throw new Error('SIGNING_KEY not set');return crypto.subtle.importKey('raw',enc.encode(env.SIGNING_KEY),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])}
async function sign(env,payload){const body=b64u(enc.encode(JSON.stringify(payload)));const sig=await crypto.subtle.sign('HMAC',await hmacKey(env),enc.encode(body));return body+'.'+b64u(sig)}
async function verify(env,tok){if(!tok||tok.split('.').length!==2)return null;const[body,sig]=tok.split('.');
 const ok=await crypto.subtle.verify('HMAC',await hmacKey(env),ub64u(sig),enc.encode(body));if(!ok)return null;
 const p=JSON.parse(new TextDecoder().decode(ub64u(body)));return p.exp>Date.now()?p:null}
function eq(a,b){if(a.length!==b.length)return false;let r=0;for(let i=0;i<a.length;i++)r|=a.charCodeAt(i)^b.charCodeAt(i);return r===0}

function cors(env,req){const o=req.headers.get('Origin')||'',allow=(env.ALLOWED_ORIGINS||'').split(',').map(s=>s.trim());
 return allow.includes(o)?{'Access-Control-Allow-Origin':o,'Vary':'Origin','Access-Control-Allow-Headers':'Content-Type, Authorization, X-Admin-Key, Range','Access-Control-Allow-Methods':'GET, PUT, POST, OPTIONS','Access-Control-Expose-Headers':'Content-Range, Accept-Ranges, Content-Length','Access-Control-Max-Age':'86400'}:{}}
const J=(env,req,data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store',...cors(env,req)}});
async function readJson(req){const t=await req.text();if(t.length>MAX_BODY)throw Object.assign(new Error('Too large'),{status:413});try{return JSON.parse(t||'{}')}catch(e){throw Object.assign(new Error('Bad JSON'),{status:400})}}

async function auth(env,req){const h=req.headers.get('Authorization')||'';const p=await verify(env,h.replace(/^Bearer\s+/i,''));
 if(!p)throw Object.assign(new Error('Sign in again'),{status:401});
 const row=await env.DB.prepare('SELECT pass_hash FROM programs WHERE id=?').bind(p.p).first();
 // a passcode change invalidates old tokens (token carries the first 12 chars of the hash it was issued under)
 if(!row||row.pass_hash.slice(0,12)!==p.h)throw Object.assign(new Error('Sign in again'),{status:401});
 return p}

/* ---------- highlight clips (R2 bucket bound as CLIPS) ----------
   Keys are <program>/<game>/<file>. Playback uses a short-lived clip pass in the URL (a <video> tag cannot send headers). */
const CLIPKEY=/^[A-Za-z0-9_.-]{1,80}\/[A-Za-z0-9_. -]{1,120}$/, CLIP_MAX=60*1024*1024, PASS_HOURS=12;
const needBucket=(env,req)=>env.CLIPS?null:J(env,req,{error:'Clip storage is not connected yet'},503);
async function clipPass(env,url){const p=await verify(env,url.searchParams.get('ct')||'');if(!p||p.k!=='clip')throw Object.assign(new Error('Clip pass expired'),{status:401});return p}
/* ---------- AI reading (Film Room tagger, postgame summary) ----------
   The browser sends a prompt and up to AI_IMG_MAX frames; the server calls the Anthropic API with the secret key and returns the reply.
   Signed-in programs only. A daily call cap per program protects the bill. Models are plain variables so they can change without code. */
const AI_IMG_MAX=24, AI_BODY_MAX=14*1024*1024;
const aiModel=(env,tier)=>tier==='best'?(env.AI_MODEL_BEST||'claude-fable-5-2'):tier==='complex'?(env.AI_MODEL_COMPLEX||'claude-opus-5-5'):(env.AI_MODEL_DEFAULT||'claude-sonnet-5-5');
const aiCap=env=>Math.max(1,parseInt(env.AI_DAILY_CALLS||'600',10)||600);
const aiDay=()=>new Date().toISOString().slice(0,10);
async function aiUsed(env,prog){await env.DB.prepare('CREATE TABLE IF NOT EXISTS ai_use (program TEXT NOT NULL, day TEXT NOT NULL, calls INTEGER NOT NULL DEFAULT 0, tin INTEGER NOT NULL DEFAULT 0, tout INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (program, day))').run();
 return await env.DB.prepare('SELECT calls,tin,tout FROM ai_use WHERE program=? AND day=?').bind(prog,aiDay()).first()||{calls:0,tin:0,tout:0}}
/* Dollars are kept in millionths of a dollar (tokens x dollars per million tokens), so nothing rounds. Prices per million tokens [in, out] by model family; AI_PRICES (JSON, e.g. {"opus":[4,20],"sonnet":[2,10]}) overrides them without a code change. */
const AI_PRICE0={opus:[4,20],sonnet:[2,10],haiku:[1,5],fable:[8,40]};
function aiPrice(env,model){let P=AI_PRICE0;try{if(env.AI_PRICES)P=Object.assign({},AI_PRICE0,JSON.parse(env.AI_PRICES))}catch(e){}const m=String(model||'').toLowerCase();for(const k in P)if(m.includes(k))return P[k];return P.sonnet}
let aiCostCol=false;
async function aiCostEnsure(env){if(aiCostCol)return;try{await env.DB.prepare('ALTER TABLE ai_use ADD COLUMN cost INTEGER NOT NULL DEFAULT 0').run()}catch(e){}aiCostCol=true}
/* Funds ledger (Labs). The coach logs money added in the Anthropic Console; left = money added minus tracked spend since the first entry. Every program shares one key, so spend is summed over all programs. It is an estimate at list prices; a "set" entry corrects drift. Admin password only (same as /aiusage). Amounts are millionths of a dollar. */
const aiAdmin=(req,env)=>{const k=req.headers.get('X-Admin-Key')||'';return eq(k,env.AI_USAGE_PASSWORD||'CTT')||!!(env.ADMIN_KEY&&eq(k,env.ADMIN_KEY))};
const AI_PLAY_IN=18000, AI_PLAY_OUT=1400; /* tokens in / out for one tagged offensive clip (2 calls), measured 11/23 */
async function fundsSpend(env){const t=await env.DB.prepare('SELECT COALESCE(SUM(cost),0) c FROM ai_use').first();return(t&&t.c)||0}
async function fundsState(env){await aiUsed(env,'-');await aiCostEnsure(env);
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS ai_funds (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, amount INTEGER NOT NULL, spent0 INTEGER NOT NULL, kind TEXT NOT NULL DEFAULT 'add')").run();
 const spend=await fundsSpend(env),rows=(await env.DB.prepare('SELECT ts,amount,spent0,kind FROM ai_funds ORDER BY id').all()).results||[];
 const added=rows.reduce((a,r)=>a+r.amount,0),spent=rows.length?spend-rows[0].spent0:0,per={};
 for(const k of ['best','complex','default']){const pr=aiPrice(env,aiModel(env,k));per[k]=(AI_PLAY_IN*pr[0]+AI_PLAY_OUT*pr[1])/1e6}
 return{set:rows.length>0,left:rows.length?(added-spent)/1e6:null,added:added/1e6,spent:spent/1e6,perPlay:per,entries:rows.slice(-8).reverse().map(r=>({ts:r.ts,usd:r.amount/1e6,kind:r.kind}))}}
const aiRoutes={
 'GET /aifunds':async(env,req)=>{if(!aiAdmin(req,env))return J(env,req,{error:'Password is wrong'},403);return J(env,req,await fundsState(env))},
 'POST /aifunds':async(env,req)=>{if(!aiAdmin(req,env))return J(env,req,{error:'Password is wrong'},403);
  const b=await readJson(req),st=await fundsState(env),ok=x=>Number.isFinite(x)&&Math.abs(x)<=100000,add=b.add!=null?+b.add:null,set=b.set!=null?+b.set:null;
  let amt,kind;if(add!=null&&ok(add)&&add!==0){amt=add;kind='add'}else if(set!=null&&ok(set)&&set>=0){amt=set-(st.set?st.left:0);kind='set'}else return J(env,req,{error:'Bad amount'},400);
  await env.DB.prepare('INSERT INTO ai_funds (ts,amount,spent0,kind) VALUES (?,?,?,?)').bind(Date.now(),Math.round(amt*1e6),await fundsSpend(env),kind).run();
  return J(env,req,await fundsState(env))},
 'GET /aistatus':async(env,req)=>{const p=await auth(env,req);const u=await aiUsed(env,p.p);await aiCostEnsure(env);const m=aiDay().slice(0,7),mo=await env.DB.prepare('SELECT COALESCE(SUM(cost),0) c, COALESCE(SUM(calls),0) n FROM ai_use WHERE program=? AND day LIKE ?').bind(p.p,m+'%').first()||{c:0,n:0},td=await env.DB.prepare('SELECT cost FROM ai_use WHERE program=? AND day=?').bind(p.p,aiDay()).first();
  return J(env,req,{ready:!!env.ANTHROPIC_API_KEY,imgMax:AI_IMG_MAX,cap:aiCap(env),used:u.calls,tokensIn:u.tin,tokensOut:u.tout,usdToday:((td&&td.cost)||0)/1e6,usdMonth:(mo.c||0)/1e6,callsMonth:mo.n||0})},
 /* Admin: what each program has cost. ?month=2026-12 (default this month). Password: the AI_USAGE_PASSWORD variable (default CTT; set it in the Worker settings to change it), or the admin key. Read-only: it cannot create programs or change passcodes. */
 'GET /aiusage':async(env,req)=>{const k=req.headers.get('X-Admin-Key')||'';if(!eq(k,env.AI_USAGE_PASSWORD||'CTT')&&!(env.ADMIN_KEY&&eq(k,env.ADMIN_KEY)))return J(env,req,{error:'Password is wrong'},403);
  await aiUsed(env,'-');await aiCostEnsure(env);const q=new URL(req.url).searchParams.get('month')||aiDay().slice(0,7);
  const mo=await env.DB.prepare('SELECT program, SUM(calls) calls, SUM(tin) tin, SUM(tout) tout, SUM(cost) cost FROM ai_use WHERE day LIKE ? GROUP BY program ORDER BY cost DESC').bind(q+'%').all(),
   all=await env.DB.prepare('SELECT program, SUM(calls) calls, SUM(cost) cost, MIN(day) since FROM ai_use GROUP BY program').all(),A={};for(const r of all.results||[])A[r.program]=r;
  const rows=(mo.results||[]).map(r=>({program:r.program,calls:r.calls||0,tokensIn:r.tin||0,tokensOut:r.tout||0,usd:(r.cost||0)/1e6,usdAll:((A[r.program]||{}).cost||0)/1e6,since:(A[r.program]||{}).since||''}));
  return J(env,req,{month:q,rows,usd:rows.reduce((a,r)=>a+r.usd,0),note:'Dollars are tokens x list price. Calls made before this was added have tokens but no dollars.'})},
 'POST /ai':async(env,req)=>{const p=await auth(env,req);
  if(!env.ANTHROPIC_API_KEY)return J(env,req,{error:'AI is not connected yet',code:'not_ready'},503);
  const t=await req.text();if(t.length>AI_BODY_MAX)return J(env,req,{error:'Too many images',code:'too_large'},413);
  let b;try{b=JSON.parse(t)}catch(e){return J(env,req,{error:'Bad JSON'},400)}
  const prompt=String(b.prompt||'');if(!prompt||prompt.length>60000)return J(env,req,{error:'Bad prompt'},400);
  const imgs=Array.isArray(b.images)?b.images:[];if(imgs.length>AI_IMG_MAX)return J(env,req,{error:'Too many images',code:'too_large'},413);
  const u=await aiUsed(env,p.p);if(u.calls>=aiCap(env))return J(env,req,{error:'Daily AI limit reached',code:'rate_limited'},429);
  await env.DB.prepare('INSERT INTO ai_use (program,day,calls) VALUES (?,?,1) ON CONFLICT(program,day) DO UPDATE SET calls=calls+1').bind(p.p,aiDay()).run();
  const content=[...imgs.map(d=>({type:'image',source:{type:'base64',media_type:'image/jpeg',data:String(d)}})),{type:'text',text:prompt}];
  let r;try{r=await fetch((env.AI_BASE||'https://api.anthropic.com')+'/v1/messages',{method:'POST',headers:{'x-api-key':env.ANTHROPIC_API_KEY,'anthropic-version':'2023-06-01','content-type':'application/json'},
   body:JSON.stringify({model:aiModel(env,b.tier),max_tokens:Math.min(2000,parseInt(b.maxTokens||1000,10)||1000),messages:[{role:'user',content}]})})}catch(e){return J(env,req,{error:"Couldn't reach the AI service",code:'network'},502)}
  const j=await r.json().catch(()=>({}));
  if(!r.ok&&/credit balance|purchase credits/i.test((j.error&&j.error.message)||''))return J(env,req,{error:'The AI account is out of credits',code:'no_credits'},402);
  if(!r.ok)return J(env,req,{error:(j.error&&j.error.message)||'AI request failed',code:r.status===429?'rate_limited':r.status===401?'bad_key':'error'},r.status===429?429:502);
  const text=(j.content||[]).filter(c=>c.type==='text').map(c=>c.text).join('');
  const us=j.usage||{};await aiCostEnsure(env);const pr=aiPrice(env,j.model||aiModel(env,b.tier)),cost=Math.round((us.input_tokens||0)*pr[0]+(us.output_tokens||0)*pr[1]);
  await env.DB.prepare('UPDATE ai_use SET tin=tin+?, tout=tout+?, cost=cost+? WHERE program=? AND day=?').bind(us.input_tokens||0,us.output_tokens||0,cost,p.p,aiDay()).run();
  return J(env,req,{text,usage:{in:us.input_tokens||0,out:us.output_tokens||0},model:j.model||''})}
};
const clipRoutes={
 'GET /cliptoken':async(env,req)=>{const p=await auth(env,req);const exp=Date.now()+PASS_HOURS*3600000;return J(env,req,{ct:await sign(env,{p:p.p,k:'clip',exp}),exp,ready:!!env.CLIPS})},
 'PUT /clip':async(env,req,url)=>{const nb=needBucket(env,req);if(nb)return nb;const p=await auth(env,req),key=url.searchParams.get('key')||'';
  if(!CLIPKEY.test(key)||key.includes('..'))return J(env,req,{error:'Bad clip name'},400);
  const len=+(req.headers.get('Content-Length')||0);if(len>CLIP_MAX)return J(env,req,{error:'Clip is over 60 MB'},413);
  const o=await env.CLIPS.put(p.p+'/'+key,req.body,{httpMetadata:{contentType:req.headers.get('Content-Type')||'video/mp4'}});
  return J(env,req,{ok:true,key,size:o&&o.size})},
 'GET /clips':async(env,req,url)=>{const nb=needBucket(env,req);if(nb)return nb;const p=await auth(env,req),game=url.searchParams.get('game')||'';
  const pre=p.p+'/'+(game?game+'/':'');let cur,out=[];do{const r=await env.CLIPS.list({prefix:pre,cursor:cur});out.push(...r.objects.map(o=>({key:o.key.slice(p.p.length+1),size:o.size})));cur=r.truncated?r.cursor:null}while(cur);
  return J(env,req,{clips:out,total:out.reduce((a,o)=>a+o.size,0)})},
 'POST /clipsdel':async(env,req)=>{const nb=needBucket(env,req);if(nb)return nb;const p=await auth(env,req),b=await readJson(req),game=String(b.game||'');
  if(!/^[A-Za-z0-9_.-]{1,80}$/.test(game))return J(env,req,{error:'Bad game'},400);
  const pre=p.p+'/'+game+'/';let cur,n=0;do{const r=await env.CLIPS.list({prefix:pre,cursor:cur});if(r.objects.length){await env.CLIPS.delete(r.objects.map(o=>o.key));n+=r.objects.length}cur=r.truncated?r.cursor:null}while(cur);
  return J(env,req,{ok:true,deleted:n})},
 /* Pull one clip straight from the coach's Google Drive into clip storage. The Google token stays in this request only. */
 'POST /clipfromdrive':async(env,req)=>{const nb=needBucket(env,req);if(nb)return nb;const p=await auth(env,req),b=await readJson(req);
  const key=String(b.key||''),fid=String(b.fileId||''),gt=String(b.gtoken||'');
  if(!CLIPKEY.test(key)||key.includes('..'))return J(env,req,{error:'Bad clip name'},400);
  if(!/^[A-Za-z0-9_-]{10,200}$/.test(fid)||!gt)return J(env,req,{error:'Bad Drive file'},400);
  let r;try{r=await fetch('https://www.googleapis.com/drive/v3/files/'+fid+'?alt=media&supportsAllDrives=true',{headers:{Authorization:'Bearer '+gt}})}catch(e){return J(env,req,{error:"Couldn't reach Google Drive"},502)}
  if(!r.ok)return J(env,req,{error:r.status===401||r.status===403?'Google sign-in expired or no access to that file':'Drive said '+r.status},502);
  const len=+(r.headers.get('Content-Length')||0);if(len>CLIP_MAX)return J(env,req,{error:'Clip is over 60 MB'},413);
  let body=r.body;if(len){const f=new FixedLengthStream(len);r.body.pipeTo(f.writable);body=f.readable}else{body=await r.arrayBuffer()}
  const o=await env.CLIPS.put(p.p+'/'+key,body,{httpMetadata:{contentType:r.headers.get('Content-Type')||'video/mp4'}});
  return J(env,req,{ok:true,key,size:o&&o.size})},
 'GET /clip':async(env,req,url)=>{const nb=needBucket(env,req);if(nb)return nb;const p=await clipPass(env,url),key=url.searchParams.get('key')||'';
  if(!CLIPKEY.test(key)||key.includes('..'))return J(env,req,{error:'Bad clip name'},400);
  const rg=req.headers.get('Range');let range;const m=rg&&rg.match(/bytes=(\d*)-(\d*)/);
  if(m){if(m[1]!=='')range={offset:+m[1],...(m[2]!==''?{length:+m[2]-+m[1]+1}:{})};else if(m[2]!=='')range={suffix:+m[2]}}
  const o=await env.CLIPS.get(p.p+'/'+key,range?{range}:{});if(!o)return J(env,req,{error:'No such clip'},404);
  const h=new Headers({...cors(env,req),'Accept-Ranges':'bytes','Cache-Control':'private, max-age=3600','Content-Type':(o.httpMetadata&&o.httpMetadata.contentType)||'video/mp4'});
  if(range&&o.range){const st=o.range.offset??(o.size-o.range.suffix),ln=o.range.length??(o.size-st);h.set('Content-Range',`bytes ${st}-${st+ln-1}/${o.size}`);h.set('Content-Length',String(ln));return new Response(o.body,{status:206,headers:h})}
  h.set('Content-Length',String(o.size));return new Response(o.body,{status:200,headers:h})}
};
const routes={
 'GET /health':async(env,req)=>J(env,req,{ok:true,time:new Date().toISOString()}),

 /* Create a program or change its passcode. Needs the ADMIN_KEY secret. */
 'POST /setup':async(env,req)=>{const k=req.headers.get('X-Admin-Key')||'';if(!env.ADMIN_KEY||!eq(k,env.ADMIN_KEY))return J(env,req,{error:'Admin key is wrong'},403);
  const b=await readJson(req),id=String(b.program||'').toLowerCase(),code=String(b.code||'');
  if(!PROG.test(id))return J(env,req,{error:'Program id: lowercase letters, numbers and dashes'},400);
  if(code.length<8)return J(env,req,{error:'Passcode needs at least 8 characters'},400);
  const sport=b.sport==null||b.sport===''?null:String(b.sport).toLowerCase();
  if(sport&&!SPORTS.includes(sport))return J(env,req,{error:'Sport must be one of: '+SPORTS.join(', ')},400);
  const salt=b64u(crypto.getRandomValues(new Uint8Array(16))),hash=await pbkdf2(code,salt),nm=String(b.name||id).slice(0,80),now=new Date().toISOString();
  /* sport is stored when the column exists. If the database could not be updated, football programs still work exactly as before. */
  try{await env.DB.prepare('INSERT INTO programs(id,name,pass_salt,pass_hash,created,sport) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,pass_salt=excluded.pass_salt,pass_hash=excluded.pass_hash,sport=COALESCE(excluded.sport,programs.sport)')
   .bind(id,nm,salt,hash,now,sport).run()}
  catch(e){if(sport&&sport!=='football')return J(env,req,{error:'The database has no sport setting yet. Try again in a minute.'},500);
   await env.DB.prepare('INSERT INTO programs(id,name,pass_salt,pass_hash,created) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,pass_salt=excluded.pass_salt,pass_hash=excluded.pass_hash')
   .bind(id,nm,salt,hash,now).run()}
  await env.DB.prepare('DELETE FROM fails WHERE program=?').bind(id).run();
  return J(env,req,{ok:true,program:id})},

 'POST /login':async(env,req)=>{const b=await readJson(req),id=String(b.program||'').toLowerCase(),code=String(b.code||'');
  if(!PROG.test(id))return J(env,req,{error:'Unknown program or wrong passcode'},401);
  const since=Date.now()-LOCK_MIN*60000;
  const f=await env.DB.prepare('SELECT COUNT(*) n FROM fails WHERE program=? AND at>?').bind(id,since).first();
  if(f&&f.n>=LOCK_FAILS)return J(env,req,{error:'Too many wrong tries. Wait '+LOCK_MIN+' minutes.'},429);
  let row;try{row=await env.DB.prepare('SELECT id,name,pass_salt,pass_hash,sport FROM programs WHERE id=?').bind(id).first()}
  catch(e){row=await env.DB.prepare('SELECT id,name,pass_salt,pass_hash FROM programs WHERE id=?').bind(id).first()}
  const h=row?await pbkdf2(code,row.pass_salt):await pbkdf2(code,'x');
  if(!row||!eq(h,row.pass_hash)){await env.DB.prepare('INSERT INTO fails(program,at) VALUES(?,?)').bind(id,Date.now()).run();return J(env,req,{error:'Unknown program or wrong passcode'},401)}
  await env.DB.prepare('DELETE FROM fails WHERE program=? AND at<?').bind(id,since).run();
  const exp=Date.now()+TOKEN_DAYS*86400000;
  return J(env,req,{token:await sign(env,{p:id,h:row.pass_hash.slice(0,12),exp}),program:id,name:row.name,sport:row.sport||'football',exp})},

 /* List documents (no bodies), optionally only those changed after ?since= */
 'GET /docs':async(env,req,url)=>{const p=await auth(env,req),since=url.searchParams.get('since')||'';
  const r=await env.DB.prepare('SELECT key,rev,updated,device FROM docs WHERE program=? AND updated>? ORDER BY updated').bind(p.p,since).all();
  return J(env,req,{docs:r.results||[],now:new Date().toISOString()})},

 'GET /doc':async(env,req,url)=>{const p=await auth(env,req),key=url.searchParams.get('key')||'';if(!DOCKEY.test(key))return J(env,req,{error:'Bad key'},400);
  const r=await env.DB.prepare('SELECT key,rev,body,updated,device FROM docs WHERE program=? AND key=?').bind(p.p,key).first();
  return r?J(env,req,{key:r.key,rev:r.rev,body:JSON.parse(r.body),updated:r.updated,device:r.device}):J(env,req,{key,rev:0,body:null},404)},

 /* Write a document. baseRev must equal the server's rev (0 for a new one), else 409 with the server copy. */
 'PUT /doc':async(env,req)=>{const p=await auth(env,req),b=await readJson(req),key=String(b.key||'');if(!DOCKEY.test(key))return J(env,req,{error:'Bad key'},400);
  if(b.body==null)return J(env,req,{error:'No body'},400);
  const body=JSON.stringify(b.body),now=new Date().toISOString(),dev=String(b.device||'').slice(0,40),base=+b.baseRev||0;
  if(body.length>MAX_BODY)return J(env,req,{error:'Too large'},413);
  const res=base===0
   ?await env.DB.prepare('INSERT INTO docs(program,key,rev,body,updated,device) VALUES(?,?,1,?,?,?) ON CONFLICT(program,key) DO NOTHING').bind(p.p,key,body,now,dev).run()
   :await env.DB.prepare('UPDATE docs SET rev=rev+1,body=?,updated=?,device=? WHERE program=? AND key=? AND rev=?').bind(body,now,dev,p.p,key,base).run();
  if(!res.meta||!res.meta.changes){const cur=await env.DB.prepare('SELECT rev,body,updated,device FROM docs WHERE program=? AND key=?').bind(p.p,key).first();
   return J(env,req,{error:'Changed on another device',rev:cur?cur.rev:0,body:cur?JSON.parse(cur.body):null,updated:cur&&cur.updated,device:cur&&cur.device},409)}
  return J(env,req,{ok:true,key,rev:base+1,updated:now})}
};

/* Create the tables on first use, so no manual database step is needed. */
let schemaReady=false;
async function ensureSchema(env){if(schemaReady)return;await env.DB.batch([
 env.DB.prepare('CREATE TABLE IF NOT EXISTS programs (id TEXT PRIMARY KEY, name TEXT NOT NULL, pass_salt TEXT NOT NULL, pass_hash TEXT NOT NULL, created TEXT NOT NULL, sport TEXT)'),
 env.DB.prepare('CREATE TABLE IF NOT EXISTS docs (program TEXT NOT NULL, key TEXT NOT NULL, rev INTEGER NOT NULL, body TEXT NOT NULL, updated TEXT NOT NULL, device TEXT, PRIMARY KEY (program, key))'),
 env.DB.prepare('CREATE TABLE IF NOT EXISTS fails (program TEXT NOT NULL, at INTEGER NOT NULL)'),
 env.DB.prepare('CREATE INDEX IF NOT EXISTS fails_p ON fails(program, at)')]);
 /* Databases made before the sport setting get the column once. Programs with no sport count as football. */
 try{await env.DB.prepare('ALTER TABLE programs ADD COLUMN sport TEXT').run()}catch(e){}
 schemaReady=true}
export default{async fetch(req,env){const url=new URL(req.url);
 if(req.method!=='OPTIONS')try{await ensureSchema(env)}catch(e){return J(env,req,{error:'Database not connected'},500)}
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors(env,req)});
 const h=routes[req.method+' '+url.pathname]||clipRoutes[req.method+' '+url.pathname]||aiRoutes[req.method+' '+url.pathname];if(!h)return J(env,req,{error:'Not found'},404);
 try{return await h(env,req,url)}catch(e){return J(env,req,{error:e.status?e.message:'Server error'},e.status||500)}}};
