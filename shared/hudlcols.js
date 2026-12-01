/* Program Hudl column layout (a program setting).
   A program pastes the header row its own Hudl export uses. Each column is matched to one of the fields KDNCE knows (the 27 Deer Creek columns).
   Exports are written in the program's column order and names; imports find columns by the program's names.
   Deer Creek (no layout saved) keeps the built-in 27-column order exactly. Any other signed-in program has to save a layout before the tools open.
   Stored per program on the device (settings_v1_<program>) and synced as the server document "settings". */
(function(root){
 const SO=['PLAY #','ODK','HASH','P & 10','DN','DIST','GN/LS','YARD LN','PERSONNEL','EFF','EXPLOSIVE?','SHOT','PLAY TYPE','RESULT','OFF FORM','FIB?','MOTION','SHIFT','PLAY','TAG','ONE WORD CALL','TARGET','PLAYER','QB NUMBER','RUN CONCEPT FAMILY','RUN R/L','PASS PRO'];
 const SD=['PERIOD','PLAY #','ODK','DN','DIST','GN/LS','YARD LN','EFF','EXPLOSIVE?','DEF FRONT','DC COVERAGE','BLITZ','NOTES','BANDIT','FREE SAFETY','NICKEL','HASH','PLAY TYPE','RESULT','PRE ALIGNMENT (D)','SHIFT','OFF FORM','OFF PLAY','F/B','ST/WK','MOTION','PLAY DETAIL','BACKFIELD','OFF TEAM','PLAY DIR','MOTION DIR','FORM TREE','FORMATION','FIB','PASS CONCEPT','RPO','PROTECTION'];
 const OD=['PLAY #','ODK','YARD LN','HASH','P & 10','DN','DIST','GN/LS','OFF FORM','PERSONNEL','EFF','EXPLOSIVE?','PLAY TYPE','RESULT','MOTION','FIB?','BOX','FRONT FAMILY','DL MOVEMENT','PRESSURE BROUGHT','BLITZ','RUN R/L','F/B','CONCEPT FAMILY','RUN CONCEPT FAMILY','COVERAGE','DB #'];
 /* the four layouts a program sets: its own offense and defense, and opponent offense and defense scouts. def = the Deer Creek columns offered as a starting list. */
 const SLOTS={selfO:{label:'Self-Scout O',canon:SO,def:SO,need:['PLAY #','DN','DIST'],note:'Your own offense: the Almanac and Film Room exports, and importing past games.'},
  selfD:{label:'Self-Scout D',canon:SD,def:SD,need:['PLAY #','DN','DIST'],note:'Your own defense: the Defensive Almanac export.'},
  oppO:{label:'Opponent Scout O',canon:SD,def:SD,need:['PLAY #','DN','DIST','OFF FORM'],note:'An opponent\'s offense, read by the defensive Offense Scout.'},
  oppD:{label:'Opponent Scout D',canon:[...OD,'MOF','FIELD ZONE'],def:OD,need:['PLAY #','DN','DIST','OFF FORM','COVERAGE'],note:'An opponent\'s defense, read for the predicted defense in the Gameplan and Almanac.'}};
 const SLOTKEYS=['selfO','selfD','oppO','oppD'];
 const CANON=SO;
 const AL={'PLAY #':['PLAY NO','PLAY NUMBER','PLAY NUM','NO','#'],'ODK':['O/D/K','O D K'],'HASH':['HASH MARK'],'P & 10':['P&10','PLUS 10','P AND 10'],'DN':['DOWN'],'DIST':['DISTANCE','DIST.'],
  'GN/LS':['GAIN/LOSS','GAIN LOSS','GAIN','GN LS','GN','YDS','YARDS GAINED'],'YARD LN':['YARD LINE','YDLN','YARD LN.','YARDLN','YD LN','SPOT'],'PERSONNEL':['PERS','PERSONNEL GROUP'],'EFF':['EFFICIENT','EFFICIENCY'],
  'EXPLOSIVE?':['EXPLOSIVE','EXPL','EXPLOSIVE PLAY'],'SHOT':['SHOT PLAY'],'PLAY TYPE':['TYPE','OFF PLAY TYPE','RUN/PASS'],'RESULT':['PLAY RESULT','OUTCOME'],'OFF FORM':['FORMATION','OFF FORMATION','OFFENSIVE FORMATION'],
  'FIB?':['FIB','FIELD I BOUNDARY'],'MOTION':['MOTIONS','MOTION/SHIFT'],'SHIFT':['SHIFTS'],'PLAY':['PLAY CALL','OFF PLAY','OFF PLAY CALL','CALL'],'TAG':['PLAY TAG','PLAY TAGS','TAGS'],'ONE WORD CALL':['ONE WORD','OWC','ONE WORD'],
  'TARGET':['TARGETS','ROUTE','ROUTE TARGET'],'PLAYER':['BALL CARRIER','CARRIER','RECEIVER','PLAYER #','PLAYER NUMBER'],'QB NUMBER':['QB','QB #','QB NO','PASSER'],'RUN CONCEPT FAMILY':['RUN FAMILY','RUN CONCEPT'],
  'RUN R/L':['RUN DIRECTION','RUN RL'],'PASS PRO':['PROTECTION','PASS PROTECTION'],
  'PERIOD':['QTR','QUARTER'],'DEF FRONT':['FRONT','DEFENSIVE FRONT'],'DC COVERAGE':['DEF COVERAGE','DEFENSIVE COVERAGE'],'BLITZ':['PRESSURE'],'OFF PLAY':['PLAY CALL','OFF PLAY CALL'],'PLAY DIR':['PLAY DIRECTION','DIRECTION'],'RPO':['RPO?'],'PROTECTION':['PASS PRO','PASS PROTECTION'],
  'FRONT FAMILY':['FRONT'],'PRESSURE BROUGHT':['PRESSURE','BLITZ PACKAGE'],'COVERAGE':['COVERAGE CALLED','DEF COVERAGE'],'BOX':['BOX COUNT','MEN IN BOX'],'MOF':['MIDDLE OF FIELD'],'DB #':['DB','DB NUMBER'],'DL MOVEMENT':['DL MOVE','STUNT'],'CONCEPT FAMILY':['PASS CONCEPT FAMILY','PASS CONCEPT'],'FIELD ZONE':['ZONE']};
 const norm=s=>String(s==null?'':s).toUpperCase().replace(/[^A-Z0-9]+/g,'');
 /* name -> built-in field, per layout (a column name only counts when that layout has the field) */
 const NMS={};for(const k of SLOTKEYS){const m=new Map(),cn=SLOTS[k].canon;cn.forEach(c=>m.set(norm(c),c));for(const c in AL)if(cn.includes(c))AL[c].forEach(a=>{if(!m.has(norm(a)))m.set(norm(a),c)});NMS[k]=m}
 const sync=()=>{try{return JSON.parse(localStorage.getItem('suite_sync'))||{}}catch(e){return{}}};
 /* program id when signed in, else null (signed-out demo uses the built-in layouts) */
 const prog=()=>{const s=sync();return s.token&&s.exp>Date.now()?(s.program||'deer-creek'):null};
 const key=p=>'settings_v1_'+p;
 const read=p=>{try{return JSON.parse(localStorage.getItem(key(p)))||null}catch(e){return null}};
 const get=()=>{const p=prog();return p?read(p):null};
 function save(patch){const p=prog();if(!p)return false;const s=read(p)||{v:1};Object.assign(s,patch,{upd:Date.now()});try{localStorage.setItem(key(p),JSON.stringify(s))}catch(e){return false}return true}
 /* what a program has set for one layout: {cols:[{h,f}]} , {skip:true}, or null (nothing yet). The first version stored selfO as hudl.cols. */
 function entry(slot){const s=get(),h=s&&s.hudl;if(!h)return null;const e=h[slot];if(e&&(e.skip||(Array.isArray(e.cols)&&e.cols.length)))return e;
  if(slot==='selfO'&&Array.isArray(h.cols)&&h.cols.length)return{cols:h.cols};return null}
 /* the saved column list for a layout: [{h:'Play No',f:'PLAY #'|''}] in the program's order, or null (built-in order) */
 const layout=slot=>{const e=entry(slot||'selfO');return e&&e.cols?e.cols:null};
 function setSlot(slot,val){const s=get()||{},h=Object.assign({},s.hudl||{});if(slot==='selfO'&&h.cols)delete h.cols;h[slot]=val;return save({hudl:h})}
 const unset=()=>SLOTKEYS.filter(k=>!entry(k));
 /* a signed-in program other than Deer Creek has to set (or skip) all four layouts, then its position letters, before anything opens */
 const gatedHudl=()=>{const p=prog();return !!p&&p!=='deer-creek'&&unset().length>0};
 /* the program's own letters for its offensive skill spots (WR 1-4, TE 1-3, RB 1-2). No defaults: a program other than Deer Creek sets them once, and they sync with the settings document. */
 const letters=()=>{const s=get(),l=s&&s.letters;return l&&l.set?l:null};
 const gatedLetters=()=>{const p=prog();return !!p&&p!=='deer-creek'&&!letters()};
 function setLetters(o){const f=a=>(a||[]).map(x=>String(x||'').trim().toUpperCase());return save({letters:{pWR:f(o.pWR),pTE:f(o.pTE),pRB:f(o.pRB),set:true}})}
 /* the columns and rows a program's new gameplans start with (Deer Creek's Jab / Cross / Counter / Knock out! are its own) */
 const gpCols=()=>{const s=get(),g=s&&s.gpCols;return g&&g.set?g:null};
 const gatedGp=()=>{const p=prog();return !!p&&p!=='deer-creek'&&!gpCols()};
 function setGpCols(cols,rows){return save({gpCols:{cols:(cols||[]).map(c=>({head:String(c.head||'').trim(),sub:String(c.sub||'').trim()})).filter(c=>c.head),rows:(rows||[]).map(r=>String(r||'').trim()).filter(Boolean),set:true}})}
 const gated=()=>gatedHudl()||gatedLetters()||gatedGp();
 const fieldOf=(name,slot)=>(NMS[slot||'selfO']||NMS.selfO).get(norm(name))||'';
 /* parse a pasted header row: tab, comma or line separated */
 function parseHeader(t){t=String(t||'').replace(/\r/g,'').trim();if(!t)return[];
  let parts;if(t.includes('\t'))parts=t.split('\n')[0].split('\t');else if(t.includes('\n')&&!t.includes(','))parts=t.split('\n');else{parts=[];let c='',q=false,line=t.split('\n')[0];for(const ch of line){if(ch==='"')q=!q;else if(ch===','&&!q){parts.push(c);c=''}else c+=ch}parts.push(c)}
  return parts.map(x=>x.trim()).filter(Boolean)}
 /* automatic matching for a pasted header: each built-in field used once, first column wins */
 function autoMap(heads,slot){const used=new Set();return heads.map(h=>{const f=fieldOf(h,slot);if(f&&!used.has(f)){used.add(f);return{h,f}}return{h,f:''}})}
 const defaultLayout=slot=>SLOTS[slot||'selfO'].def.map(c=>({h:c,f:c}));
 const missing=(cols,slot)=>SLOTS[slot||'selfO'].need.filter(n=>!cols.some(c=>c.f===n));
 /* import: a program's column name -> the built-in name (so the existing readers work unchanged) */
 function canon(cell,slot){const k=String(cell==null?'':cell).trim().toUpperCase();const L=layout(slot);if(!L)return k;const hit=L.find(c=>c.h.trim().toUpperCase()===k);return hit?(hit.f||k):k}
 /* export: rows[0] is the built-in header, the rest are arrays in that order. Returns rows in the program's layout; unchanged with none saved. */
 function apply(rows,slot){const L=layout(slot);if(!L||!rows.length)return rows;const idx=rows[0].map(h=>h);
  const pick=L.map(c=>c.f?idx.indexOf(c.f):-1);
  return rows.map((r,i)=>L.map((c,k)=>i===0?c.h:(pick[k]>=0?r[pick[k]]:'')))}
 /* export (row objects keyed by built-in names -> keyed by the program's names) */
 function film(rowObj,alt,slot){const L=layout(slot);if(!L)return rowObj;const o={};for(const c of L){let v=c.f?rowObj[c.f]:'';if((v==null||v==='')&&c.f&&alt&&alt[c.f])v=rowObj[alt[c.f]];o[c.h]=v==null?'':v}return o}
 const heads=slot=>{const L=layout(slot);return L?L.map(c=>c.h):null};
 /* Google Drive import is on only for Deer Creek, or when the program has been given it (the coach's Google account must also be a test user) */
 const driveOn=()=>{const p=prog();if(!p)return false;if(p==='deer-creek')return true;const s=read(p);return !!(s&&s.drive)};
 root.HC={gpCols,gatedGp,setGpCols,gatedHudl,gatedLetters,letters,setLetters,SLOTS,SLOTKEYS,CANON,norm,prog,get,save,entry,setSlot,unset,layout,gated,fieldOf,parseHeader,autoMap,defaultLayout,missing,canon,apply,film,heads,driveOn};
})(window);
