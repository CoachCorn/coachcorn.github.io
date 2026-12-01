/* Route drawing for pass concepts, used by Gameplan > Draw all looks.
   A pass concept's meaning is plain text: "From the left: #1 Vertical, #2 Out, #3 Cross, #4 Curl." This file reads it and draws each route
   from the receiver it belongs to. #1 is the widest receiver on the side the sentence counts from (a hash-aware rule is below).
   Nothing here touches the DOM; the caller passes a context:
     {YD, LOS, VW, VT, HASHX, HASHR, cx (center x), pos(k) -> {x,y}, keys:[receiver letters that are on the field]}
   The drawing always has the ball on the left hash, so the boundary is the left side and the field is the right side. */

const RDV=[   /* route words, longest first; type = how it is drawn, d = default depth in yards */
 ['wide release seam','seam',14],['slot fade','fade',14],['comeback','comeback',15],['bender','post',7],['hitch','hitch',5],['sit','sit',5],['gift','curl',10],
 ['curl','curl',12],['vertical','vert',14],['streak','vert',14],['go','vert',14],['fade','fade',14],['seam','seam',14],['post','post',12],['corner','corner',12],['flag','corner',12],
 ['dig','dig',12],['out','out',8],['cross','cross',10],['sail','sail',12],['flat','flat',2],['wheel','vert',14]];
const RDN=/(\d+(?:\.\d+)?)(?:\s*-\s*(\d+(?:\.\d+)?))?\s*(?:yds?|yards?)/i;

function rdClause(text,st){   /* "2x2: ..." and "3x1: ..." clauses let one concept carry a sentence per structure */
 const t=String(text||''),re=/(?:^|[.\s])([1-4]x[1-3])\s*:\s*/gi,hits=[];let m;
 while((m=re.exec(t)))hits.push({st:m[1].toLowerCase(),at:m.index,from:m.index+m[0].length});
 if(!hits.length)return{base:t,by:{}};
 const by={};hits.forEach((h,i)=>{by[h.st]=t.slice(h.from,i+1<hits.length?hits[i+1].at:t.length).trim()});
 return{base:t.slice(0,hits[0].at).trim(),by}}

/* Strike/Flash 3x1 (Noah, 11/30): boundary to field, comeback / cross (12-15, away from the call, to the far hash) / bender / curl */
const RDBUILT={'3x1':{re:/^(flash|strike)\b/i,t:'From the left: #1 15yd comeback (fall out), #2 Cross (13yds, away from the call to the opposite hash), #3 Bender (7yd post), #4 15yd curl. Comeback for the boundary OS WR, Curl for the field OS WR.'}};

function rdParse(text,st,name){
 const c=rdClause(text,st);let t=c.by[st]||c.base;
 if(!c.by[st]&&RDBUILT[st]&&RDBUILT[st].re.test(String(name||'').trim()))t=RDBUILT[st].t;   // no sentence of its own for this structure: use the built-in one
 if(!/#[1-4]\b/.test(t))return null;
 const o={origin:'L',call:'',bf:false,far:/away from (?:the )?call|opposite hash/i.test(t),items:[],text:t};
 let m=t.match(/from the (left|right)/i);if(m)o.origin=m[1][0].toUpperCase();
 m=t.match(/^\s*(?:cross|sail)[,\s]+(left|right)/i);o.call=m?m[1][0].toUpperCase():o.origin;
 if(/\b(?:boundary|field)\s+OS\b/i.test(t)){o.bf=true;o.origin='L'}   // numbered boundary to field; the boundary is the left side of the drawing
 const idx=[],re=/#([1-4])\b/g;while((m=re.exec(t)))idx.push({n:+m[1],at:m.index,from:m.index+m[0].length});
 idx.forEach((h,i)=>{let seg=t.slice(h.from,i+1<idx.length?idx[i+1].at:t.length),d=0,cut=seg.length;
  for(let j=0;j<seg.length;j++){const ch=seg[j];if(ch==='(')d++;else if(ch===')')d--;else if(ch==='.'&&d<=0&&(j+1>=seg.length||/\s/.test(seg[j+1]))){cut=j;break}}
  seg=seg.slice(0,cut).trim().replace(/[,;]\s*$/,'');
  const nm=seg.replace(/\(.*$/,'').trim(),low=(nm+' ').toLowerCase();let type='',dd=0;
  for(const [w,ty,df] of RDV){if(new RegExp('(^|[^a-z])'+w+'([^a-z]|$)').test(low)){type=ty;dd=df;break}}
  const num=seg.match(RDN);if(num)dd=num[2]?Math.floor((+num[1]+ +num[2])/2):+num[1];
  const fade=/vertical then fade/i.test(seg);if(fade){type='fade';dd=dd||14}
  o.items.push({n:h.n,name:nm,type,depth:dd,seg})});
 return o}

function rdStruct(c){const ks=(c.keys||[]),L=[],R=[];ks.forEach(k=>{const p=c.pos(k);if(!p||p.y>c.LOS+3.8*c.YD)return;(p.x<c.cx-.5*c.YD*2?L:R).push(k)});
 const a=Math.max(L.length,R.length),b=Math.min(L.length,R.length);return a+'x'+b}

function rdOrder(c,origin){const ks=(c.keys||[]).filter(k=>{const p=c.pos(k);return p&&p.y<=c.LOS+3.8*c.YD});
 return ks.sort((a,b)=>origin==='R'?c.pos(b).x-c.pos(a).x:c.pos(a).x-c.pos(b).x)}

function rdPts(it,p,c,o){const YD=c.YD,D=y=>Math.max(c.VT+8,c.LOS-y*YD),x=p.x,y0=p.y,mid=(c.HASHX+c.HASHR)/2,
  so=x<mid?-1:1,tw=-so,call=o.call==='R'?1:-1,cl=v=>Math.max(8,Math.min(c.VW-8,v)),d=it.depth||0;
 switch(it.type){
  case'vert':return[[x,y0],[x,D(d)]];
  case'hitch':return[[x,y0],[x,D(d)],[cl(x+tw*.7*YD),D(d-1)]];
  case'sit':{const h=Math.abs(x-c.HASHX)<Math.abs(x-c.HASHR)?c.HASHX:c.HASHR,tx=h+(mid>h?1:-1)*.6*YD;return[[x,y0],[x,D(d-1.5)],[cl(tx),D(d)]]}
  case'fade':return[[x,y0],[x,D(Math.min(d,10)*.6)],[cl(x+so*2.5*YD),D(d)]];
  case'curl':return[[x,y0],[x,D(d)],[cl(x+tw*.8*YD),D(d-1.8)]];
  case'comeback':return[[x,y0],[x,D(d)],[cl(x+so*1.8*YD),D(d-3)]];
  case'out':return[[x,y0],[x,D(d)],[cl(x+so*4*YD),D(d)]];
  case'dig':return[[x,y0],[x,D(d)],[cl(x+tw*5*YD),D(d)]];
  case'post':return[[x,y0],[x,D(d)],[cl(x+(mid>x?1:-1)*4*YD),D(d+6)]];
  case'corner':return[[x,y0],[x,D(d)],[cl(x+so*4*YD),D(d+4)]];
  case'seam':return[[x,y0],[cl(x+so*.8*YD),D(2)],[cl(x+so*.8*YD),D(Math.max(d,14))]];
  case'sail':return[[x,y0],[x,D(d)],[cl(x+call*4*YD),D(d+3)]];
  case'flat':return[[x,y0],[cl(x+so*5*YD),D(d)]];
  case'cross':{const tx=o.far?(x>=c.cx?c.HASHX:c.HASHR):(call>0?c.HASHR:c.HASHX);return[[x,y0],[x,D(2)],[cl(tx),D(d)]]}
 }return null}

/* returns {lines, miss:[#n with nobody there], unk:[words I do not know]} */
function rdDraw(c,o){const ord=rdOrder(c,o.origin),lines=[],miss=[],unk=[];
 o.items.forEach(it=>{if(!it.type){unk.push(it.name||('#'+it.n));return}const k=ord[it.n-1];if(!k){miss.push('#'+it.n+' '+it.name);return}
  const pts=rdPts(it,c.pos(k),c,o);if(pts)lines.push({pts:pts.map(q=>[Math.round(q[0]),Math.round(q[1])]),arrow:1,rt:1})});
 return{lines,miss,unk}}
