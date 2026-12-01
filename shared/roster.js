/* Roster: jersey number, name, position (and year / height / weight) for one program. Read from an .xlsx or .csv (MaxPreps, Hudl, a coach's own sheet).
   Not required: the Almanac works out jersey numbers from the calls. When there is a roster, chips show the name next to the number.
   Stored per program in roster_v1_<program> and synced as the "roster" document. window.ROSTER */
(function(root){
 const U=v=>String(v==null?'':v).trim();
 const prog=()=>{try{const s=JSON.parse(localStorage.getItem('suite_sync'));if(s&&s.token&&s.exp>Date.now())return s.program||'deer-creek'}catch(e){}return'demo'};
 const key=()=>'roster_v1_'+prog();
 let cache=null,ck='';
 const load=()=>{const k=key();if(cache&&ck===k&&cache.t>Date.now()-1500)return cache.d;let d=null;try{d=JSON.parse(localStorage.getItem(k))}catch(e){}if(!(d&&Array.isArray(d.players)))d=null;cache={d,t:Date.now()};ck=k;return d};
 const save=(players,src)=>{const d={v:1,players,src:src||'',upd:Date.now()};try{localStorage.setItem(key(),JSON.stringify(d))}catch(e){}cache=null;return d};
 const clear=()=>{try{localStorage.setItem(key(),JSON.stringify({v:1,players:[],src:'',upd:Date.now()}))}catch(e){}cache=null};
 const cls=v=>{const u=U(v).toUpperCase().replace(/\s+/g,' ');
  if(/^(NO\.?|NUM|NUMBER|#|JERSEY|JERSEY #|JERSEY NO\.?|JERSEY NUMBER)$/.test(u))return'n';
  if(/^(NAME|PLAYER|PLAYER NAME|FULL NAME)$/.test(u))return'name';
  if(/^(FIRST|FIRST NAME)$/.test(u))return'fn';if(/^(LAST|LAST NAME)$/.test(u))return'ln';
  if(/^(YR|YEAR|CLASS|GRADE|GR|CL)$/.test(u))return'yr';if(/^(HT|HEIGHT)$/.test(u))return'ht';if(/^(WT|WEIGHT)$/.test(u))return'wt';
  if(/^(POS|POS\.|POSITION|POSITIONS)$/.test(u))return'pos';return''};
 /* the header row has a number column and a name column (or first + last); a sheet can hold the same set of columns side by side (two columns of players), so each number column starts a group */
 function findHeader(g){for(let i=0;i<Math.min(g.length,25);i++){const c=(g[i]||[]).map(cls);if(c.includes('n')&&(c.includes('name')||(c.includes('fn')&&c.includes('ln'))))return i}return -1}
 function parse(g){const hi=findHeader(g);if(hi<0)throw new Error('Could not find a number column and a name column (NO / NAME, or # / First / Last)');
  const groups=[];(g[hi]||[]).forEach((c,i)=>{const k=cls(c);if(!k)return;if(k==='n'){groups.push({n:i});return}const o=groups[groups.length-1];if(o&&o[k]==null)o[k]=i});
  const gs=groups.filter(o=>o.name!=null||(o.fn!=null&&o.ln!=null)),out=[],seen=new Set();
  for(let i=hi+1;i<g.length;i++){const r=g[i];if(!r)continue;for(const o of gs){const n=U(r[o.n]);let nm=o.name!=null?U(r[o.name]):(U(r[o.fn])+' '+U(r[o.ln])).trim();
    if(!/^\d{1,3}$/.test(n)||!nm||/^[—–\-.]+$/.test(nm)||seen.has(n))continue;
    const cm=nm.match(/^([^,]+),\s*(.+)$/);if(cm)nm=cm[2]+' '+cm[1];
    seen.add(n);out.push({n,name:nm.replace(/\s+/g,' '),pos:o.pos!=null?U(r[o.pos]):'',yr:o.yr!=null?U(r[o.yr]):'',ht:o.ht!=null?U(r[o.ht]):'',wt:o.wt!=null?U(r[o.wt]):''})}}
  if(!out.length)throw new Error('No players found under those columns');
  return out.sort((a,b)=>(+a.n)-(+b.n)||a.n.localeCompare(b.n))};
 const toks=p=>U(p).toUpperCase().split(/[\/,\s-]+/).filter(Boolean);
 const isQB=p=>toks(p.pos).includes('QB');
 const OFF=['QB','RB','WR','TE','FB','HB','SB','SL','ATH','X','Z','H','Y'];
 /* skill players for the player list: a blank position stays in (the coach can trim it) */
 const isSkill=p=>!U(p.pos)||toks(p.pos).some(t=>OFF.includes(t));
 const SUF=/^(JR\.?|SR\.?|II|III|IV|V)$/i;
 const last=n=>{const d=load();const p=d&&d.players.find(x=>x.n===U(n));if(!p||!p.name)return'';const w=p.name.split(' ').filter(Boolean);while(w.length>1&&SUF.test(w[w.length-1]))w.pop();return w[w.length-1]||''};
 const full=n=>{const d=load();const p=d&&d.players.find(x=>x.n===U(n));return p?p.name:''};
 root.ROSTER={key,load,save,clear,parse,findHeader,isQB,isSkill,last,full,prog};
})(window);
