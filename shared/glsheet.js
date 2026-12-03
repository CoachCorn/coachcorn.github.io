/* Glossary sheet import: turns a coach's playbook sheet (like the "Base Offense" tab) into glossary terms.
   Layout it reads: blocks of three columns (checkbox, "Name (meaning)", signal). A header cell such as "Formations - 16"
   starts a group; the signal header on the same row says which side is first ("One = Left", "Odd = Right").
   A text cell with no checkbox inside a group (e.g. "Florida (Black / Red to Field)") is a sub-header.
   Pure functions: parse(rows) -> {groups, warnings}; build(G, groups) adds terms to a glossary. */
(function(root){
 const S=v=>String(v==null?'':v).replace(/\s+/g,' ').trim();
 const isBool=v=>/^(true|false)$/i.test(S(v));
 const HEAD=/^(.*?)\s*-\s*(\d+)\s*$/;
 const TYPE_LABEL={formation:'Formations',oneword:'One words',run:'Run concepts',pass:'Pass concepts',screen:'Screens',passpro:'Pass pro',rpo3:'3 man RPOs',rpo2:'2 man RPOs',rpo1:'1 man RPOs',rpobox:'Box RPOs',rpospec:'Specials',ftag:'Formation tags',motion:'Motion / Shift',tag:'Play tags',rtag:'Route tags'};
 function typeOf(title){const t=S(title).toLowerCase();
  if(/^formations?$/.test(t))return'formation';if(/one\s*words?/.test(t))return'oneword';
  if(/formation\s*tags?/.test(t))return'ftag';if(/route\s*tags?/.test(t))return'rtag';if(/play\s*tags?/.test(t))return'tag';
  if(/pass\s*pro/.test(t))return'passpro';if(/screens?/.test(t))return'screen';
  if(/^(\d)\s*man/.test(t))return'rpo'+t.match(/^(\d)/)[1];if(/^box/.test(t))return'rpobox';if(/^specials?/.test(t))return'rpospec';
  if(/pass\s*concepts?/.test(t))return'pass';if(/run\s*concepts?|^ol\s*run|^runs?$/.test(t))return'run';
  if(/motions?|shifts?/.test(t))return'motion';return''}
 /* Which side comes first in "A / B": from the signal header, else from the meaning text. */
 function firstSide(sigHead,meaning){const h=S(sigHead);
  if(/one\s*=\s*left/i.test(h))return'L';if(/one\s*=\s*right/i.test(h))return'R';
  if(/odd\s*=\s*left/i.test(h))return'L';if(/odd\s*=\s*right/i.test(h))return'R';
  const m=S(meaning);if(/\bL\s*\/\s*R\b|\bleft\s*\/\s*right\b/i.test(m))return'L';if(/\bR\s*\/\s*L\b|\bright\s*\/\s*left\b/i.test(m))return'R';return''}
 /* "Name (meaning)" -> {name,meaning}. Unclosed brackets are fine. */
 function split(txt){txt=S(txt);let name=txt,mean='';const i=txt.indexOf('(');
  if(i>0){name=S(txt.slice(0,i));mean=S(txt.slice(i+1).replace(/\)\s*\(/g,'; ').replace(/\)\s*$/,''))}
  else if(i===0){name='';mean=S(txt.replace(/^\(|\)$/g,''))}
  return{name,mean}}
 /* One-word headers: "Florida (Black / Red to Field)" -> formation pair and where it goes */
 function formParse(txt){const m=S(txt).match(/^(.+?)\s*\/\s*(.+?)\s+to\s+(field|boundary|bdy)\s*$/i);
  return m?{pair:[S(m[1]),S(m[2])],to:/^f/i.test(m[3])?'field':'boundary'}:null}

 function parse(rows){rows=rows||[];const groups=[],warnings=[];
  const cols=new Set();rows.forEach(r=>{(r||[]).forEach((v,c)=>{if(!isBool(v)&&HEAD.test(S(v))&&!S((r||[])[c+1]))cols.add(c)})});
  for(const c of [...cols].sort((a,b)=>a-b)){let g=null,sub=null;const hasBox=rows.some(r=>r&&isBool(r[c]));
   for(let r=0;r<rows.length;r++){const row=rows[r]||[],cell=S(row[c]),term=S(row[c+1]),sig=S(row[c+2]);
    if(!cell&&!term)continue;
    const hm=!isBool(cell)&&cell&&!term&&cell.match(HEAD);
    if(hm){g={title:S(hm[1]),count:+hm[2],type:typeOf(hm[1]),sigHead:sig,terms:[],col:c,row:r};sub=null;groups.push(g);continue}
    if(!g)continue;
    if(cell&&!isBool(cell)&&!term){sub=split(cell);continue}   /* sub-header with no checkbox */
    if(!term||(hasBox&&!isBool(cell)))continue;
    const sp=split(term);if(!sp.name)continue;
    g.terms.push({raw:term,name:sp.name,mean:sp.mean,signal:sig,sub:sub?{name:sub.name,mean:sub.mean}:null,row:r})}}
  for(const g of groups){
   if(!g.type)warnings.push('"'+g.title+'" is not a group the glossary knows, so it is skipped.');
   if(g.terms.length!==g.count)warnings.push(g.title+': the header says '+g.count+' but '+g.terms.length+' were found.')}
  return{groups,warnings}}

 /* Expand one sheet term into glossary terms: splits "A / B" pairs into left and right versions, reads one-word parts. */
 function expand(g,t){
  let name=t.name,mean=t.mean,fam='';
  const fm=name.match(/^([^\/]+?)\s+-\s+(.+\/.+)$/);
  if(fm&&!/\//.test(fm[1])&&!/^rpo/.test(g.type)){fam=S(fm[1]);name=S(fm[2])}
  else{const dm=name.match(/^(.+?)\s+-\s+(.+)$/);if(dm){name=S(dm[1]);mean=mean?S(dm[2])+'; '+mean:S(dm[2])}}
  const parts=name.split(/\s+\/\s+/).map(S).filter(Boolean);
  const canPair=parts.length===2&&g.type!=='oneword'&&!/^rpo/.test(g.type),hs=canPair?firstSide(g.sigHead,''):'';
  const first=canPair?(hs||firstSide('',mean)):'';
  const base={signal:t.signal,fam,mean,type:g.type,guess:!!first&&!hs};
  if(g.type==='oneword'&&t.sub){const f=formParse(t.sub.mean),cp=S(mean);
   base.fam=t.sub.name;base.ow={family:t.sub.name,formation:f||{text:t.sub.mean},call:cp};
   base.mean=[t.sub.mean,cp].filter(Boolean).join('; ')}
  if(first){const L=first==='L'?parts[0]:parts[1],R=first==='L'?parts[1]:parts[0];
   return[{...base,name:L,hand:'L',mate:R},{...base,name:R,hand:'R',mate:L}]}
  return[{...base,name,hand:'',mate:''}]}

 const title=s=>String(s).toLowerCase().replace(/\b\w/g,m=>m.toUpperCase());
 /* Add the selected groups to glossary G. opts.groups = array of group indexes. Existing names are kept, never replaced. */
 function build(GL,G,parsed,opts){opts=opts||{};const sel=new Set(opts.groups||parsed.groups.map((_,i)=>i));
  const r={added:0,existing:0,skipped:0,pairs:0,byType:{}};
  parsed.groups.forEach((g,gi)=>{if(!sel.has(gi)||!g.type)return;
   for(const t of g.terms){const ex=expand(g,t),made=[];
    for(const e of ex){const nm=g.type==='formation'?title(e.name):e.name.toUpperCase();
     if(GL.find(G,g.type,nm)){r.existing++;made.push(GL.find(G,g.type,nm));continue}
     const o={type:g.type==='rtag'?'tag':g.type,name:nm,side:'O',source:'sheet',needsReview:!!e.guess,meaning:{text:e.hand?(e.mean?e.mean+' (':(e.fam?e.fam+' · ':'(')).replace(/ \($/,' (')+(e.hand==='L'?'left':'right')+' version)':e.mean},uses:g.type==='tag'?['run','pass']:g.type==='rtag'?['pass']:[]};
     const term=GL.add(G,o).term;if(e.signal)term.signal=e.signal;if(e.fam)term.links.family=e.fam;if(e.hand)term.links.hand=e.hand;if(e.ow)term.ow_parts=e.ow;
     if(/^rpo/.test(g.type))term.links.group=g.title;
     r.added++;r.byType[g.type]=(r.byType[g.type]||0)+1;made.push(term)}
    if(made.length===2&&ex.length===2){made[0].links.pair=made[1].id;made[1].links.pair=made[0].id;r.pairs++}}});
  return r}
 root.GLSheet={parse,expand,build,typeOf,TYPE_LABEL,firstSide,split};
})(typeof window!=='undefined'?window:globalThis);
