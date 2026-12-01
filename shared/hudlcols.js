/* Program Hudl column layout (a program setting).
   A program pastes the header row its own Hudl export uses. Each column is matched to one of the fields KDNCE knows (the 27 Deer Creek columns).
   Exports are written in the program's column order and names; imports find columns by the program's names.
   Deer Creek (no layout saved) keeps the built-in 27-column order exactly. Any other signed-in program has to save a layout before the tools open.
   Stored per program on the device (settings_v1_<program>) and synced as the server document "settings". */
(function(root){
 const CANON=['PLAY #','ODK','HASH','P & 10','DN','DIST','GN/LS','YARD LN','PERSONNEL','EFF','EXPLOSIVE?','SHOT','PLAY TYPE','RESULT','OFF FORM','FIB?','MOTION','SHIFT','PLAY','TAG','ONE WORD CALL','TARGET','PLAYER','QB NUMBER','RUN CONCEPT FAMILY','RUN R/L','PASS PRO'];
 const NEEDED=['PLAY #','DN','DIST'];
 const AL={'PLAY #':['PLAY NO','PLAY NUMBER','PLAY NUM','NO','#'],'ODK':['O/D/K','O D K'],'HASH':['HASH MARK'],'P & 10':['P&10','PLUS 10','P AND 10'],'DN':['DOWN'],'DIST':['DISTANCE','DIST.'],
  'GN/LS':['GAIN/LOSS','GAIN LOSS','GAIN','GN LS','GN','YDS','YARDS GAINED'],'YARD LN':['YARD LINE','YDLN','YARD LN.','YARDLN','YD LN','SPOT'],'PERSONNEL':['PERS','PERSONNEL GROUP'],'EFF':['EFFICIENT','EFFICIENCY'],
  'EXPLOSIVE?':['EXPLOSIVE','EXPL','EXPLOSIVE PLAY'],'SHOT':['SHOT PLAY'],'PLAY TYPE':['TYPE','OFF PLAY TYPE','RUN/PASS'],'RESULT':['PLAY RESULT','OUTCOME'],'OFF FORM':['FORMATION','OFF FORMATION','OFFENSIVE FORMATION'],
  'FIB?':['FIB','FIELD I BOUNDARY'],'MOTION':['MOTIONS','MOTION/SHIFT'],'SHIFT':['SHIFTS'],'PLAY':['PLAY CALL','OFF PLAY','OFF PLAY CALL','CALL'],'TAG':['PLAY TAG','PLAY TAGS','TAGS'],'ONE WORD CALL':['ONE WORD','OWC','ONE WORD'],
  'TARGET':['TARGETS','ROUTE','ROUTE TARGET'],'PLAYER':['BALL CARRIER','CARRIER','RECEIVER','PLAYER #','PLAYER NUMBER'],'QB NUMBER':['QB','QB #','QB NO','PASSER'],'RUN CONCEPT FAMILY':['RUN FAMILY','RUN CONCEPT'],
  'RUN R/L':['RUN DIRECTION','RUN RL'],'PASS PRO':['PROTECTION','PASS PROTECTION']};
 const norm=s=>String(s==null?'':s).toUpperCase().replace(/[^A-Z0-9]+/g,'');
 const NM=new Map();CANON.forEach(c=>NM.set(norm(c),c));for(const c in AL)AL[c].forEach(a=>{if(!NM.has(norm(a)))NM.set(norm(a),c)});
 const sync=()=>{try{return JSON.parse(localStorage.getItem('suite_sync'))||{}}catch(e){return{}}};
 /* program id when signed in, else null (signed-out demo uses the built-in layout) */
 const prog=()=>{const s=sync();return s.token&&s.exp>Date.now()?(s.program||'deer-creek'):null};
 const key=p=>'settings_v1_'+p;
 const read=p=>{try{return JSON.parse(localStorage.getItem(key(p)))||null}catch(e){return null}};
 const get=()=>{const p=prog();return p?read(p):null};
 function save(patch){const p=prog();if(!p)return false;const s=read(p)||{v:1};Object.assign(s,patch,{upd:Date.now()});try{localStorage.setItem(key(p),JSON.stringify(s))}catch(e){return false}return true}
 /* the saved layout: [{h:'Play No',f:'PLAY #'|''}] in the program's column order, or null (built-in order) */
 const layout=()=>{const s=get();return s&&s.hudl&&Array.isArray(s.hudl.cols)&&s.hudl.cols.length?s.hudl.cols:null};
 /* a signed-in program other than Deer Creek has to set its columns before anything opens */
 const gated=()=>{const p=prog();return !!p&&p!=='deer-creek'&&!layout()};
 const fieldOf=name=>NM.get(norm(name))||'';
 /* parse a pasted header row: tab, comma or line separated */
 function parseHeader(t){t=String(t||'').replace(/\r/g,'').trim();if(!t)return[];
  let parts;if(t.includes('\t'))parts=t.split('\n')[0].split('\t');else if(t.includes('\n')&&!t.includes(','))parts=t.split('\n');else{parts=[];let c='',q=false,line=t.split('\n')[0];for(const ch of line){if(ch==='"')q=!q;else if(ch===','&&!q){parts.push(c);c=''}else c+=ch}parts.push(c)}
  return parts.map(x=>x.trim()).filter(Boolean)}
 /* automatic matching for a pasted header: each canonical field used once, first column wins */
 function autoMap(heads){const used=new Set();return heads.map(h=>{const f=fieldOf(h);if(f&&!used.has(f)){used.add(f);return{h,f}}return{h,f:''}})}
 const defaultLayout=()=>CANON.map(c=>({h:c,f:c}));
 const missing=cols=>NEEDED.filter(n=>!cols.some(c=>c.f===n));
 /* import: a program's column name -> the built-in name (so existing readers work unchanged) */
 function canon(cell){const k=String(cell==null?'':cell).trim().toUpperCase();const L=layout();if(!L)return k;const hit=L.find(c=>c.h.trim().toUpperCase()===k);return hit?(hit.f||k):k}
 /* export (Almanac): rows[0] is the built-in header, the rest are arrays in that order. Returns rows in the program's layout; unchanged with no layout. */
 function apply(rows){const L=layout();if(!L||!rows.length)return rows;const idx=rows[0].map(h=>h);
  const pick=L.map(c=>c.f?idx.indexOf(c.f):-1);
  return rows.map((r,i)=>L.map((c,k)=>i===0?c.h:(pick[k]>=0?r[pick[k]]:'')))}
 /* export (Film Room): row objects keyed by built-in names -> keyed by the program's names */
 function film(rowObj,alt){const L=layout();if(!L)return rowObj;const o={};for(const c of L){let v=c.f?rowObj[c.f]:'';if((v==null||v==='')&&c.f&&alt&&alt[c.f])v=rowObj[alt[c.f]];o[c.h]=v==null?'':v}return o}
 const heads=()=>{const L=layout();return L?L.map(c=>c.h):null};
 /* Google Drive import is on only for Deer Creek, or when the program has been given it (the coach's Google account must also be a test user) */
 const driveOn=()=>{const p=prog();if(!p)return false;if(p==='deer-creek')return true;const s=read(p);return !!(s&&s.drive)};
 root.HC={CANON,NEEDED,norm,prog,get,save,layout,gated,fieldOf,parseHeader,autoMap,defaultLayout,missing,canon,apply,film,heads,driveOn};
})(window);
