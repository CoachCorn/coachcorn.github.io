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

/* "runs 10 yds then out toward the sideline", "runs 5 yds then post", "runs 8 yds then in toward the far hash for 6 yds then up": a stem, then breaks.
   The player's name in front ("WR runs ...", "M runs ...") is ignored here; the number or letter in a concept sentence says who. */
const RDB='out|in|post|corner|flag|curl|comeback|hitch|dig|fade|flat|settle|sit|up|vertical|cross|sail';
const RDTO='sideline|middle|call|away from (?:the )?call|(?:near|far|opposite) hash|hash|numbers|qb|field|boundary|inside|outside';
function rdPhrase(text){const t=String(text||'').toLowerCase();let m=t.match(/(?:\bruns?\s+)?(\d+(?:\.\d+)?)(?:\s*-\s*(\d+(?:\.\d+)?))?\s*(?:yds?|yards?)\b/);
 if(!m||!/\b(then|runs?)\b/.test(t))return null;
 const depth=m[2]?Math.floor((+m[1]+ +m[2])/2):+m[1],rest=t.slice(m.index+m[0].length),steps=[],re=new RegExp('\\bthen\\s+(?:runs?\\s+)?('+RDB+')\\b(?:\\s+(?:towards?|to)\\s+(?:the\\s+)?('+RDTO+'))?(?:\\s+for\\s+(\\d+(?:\\.\\d+)?)\\s*(?:yds?|yards?)?)?','g');
 while((m=re.exec(rest)))steps.push({b:m[1]==='flag'?'corner':m[1]==='sit'?'settle':m[1]==='vertical'?'up':m[1],to:m[2]||'',len:m[3]?+m[3]:0});
 return{depth,steps}}
const RDDEF={out:[4,0,'so'],in:[5,0,'tw'],dig:[5,0,'tw'],post:[4,6,'tw'],corner:[4,4,'so'],sail:[4,3,'so'],curl:[.8,-1.8,'tw'],hitch:[.7,-1,'tw'],comeback:[1.8,-3,'so'],fade:[2.5,6,'so'],flat:[5,0,'so'],settle:[.6,0,'tw'],up:[0,6,'so'],cross:[12,1,'tw']};
function rdPhr(ph,p,c,o){const YD=c.YD,D=y=>Math.max(c.VT+8,c.LOS-y*YD),cl=v=>Math.max(8,Math.min(c.VW-8,v)),mid=(c.HASHX+c.HASHR)/2,so=p.x<rdPv(c)?-1:1,tw=-so,call=o.call==='R'?1:-1;
 let x=p.x,y=D(ph.depth);const pts=[[p.x,p.y],[x,y]];
 ph.steps.forEach(s=>{const d=RDDEF[s.b];if(!d)return;let lat=d[2]==='so'?so:tw,hx=null;const w=s.to;
  if(w){if(/^away/.test(w))lat=-call;else if(w==='call')lat=call;else if(w==='middle'||w==='inside'||w==='qb')lat=tw;else if(w==='sideline'||w==='numbers'||w==='outside')lat=so;else if(w==='field')lat=1;else if(w==='boundary')lat=-1;
   else if(/hash/.test(w)){const near=Math.abs(x-c.HASHX)<Math.abs(x-c.HASHR)?c.HASHX:c.HASHR,far=near===c.HASHX?c.HASHR:c.HASHX;hx=/far|opposite/.test(w)?far:near}}
  const L=s.len||0;let dx=(L&&d[0]?L:d[0])*lat*YD,dy=(s.b==='post'||s.b==='corner'||s.b==='fade'||s.b==='up'||s.b==='sail')&&L?L*YD:d[1]*YD;
  if(s.b==='post'||s.b==='corner'||s.b==='sail'){dx=(L?L*.67:d[0])*lat*YD}
  if(hx!=null&&d[1]<=1&&s.b!=='curl'&&s.b!=='comeback'&&s.b!=='hitch')dx=hx-x;
  x=cl(x+dx);y=Math.max(c.VT+8,y-dy);pts.push([x,y])});
 return pts}
/* "toward the ball" / "away from the ball": the side of a receiver is where he stands relative to the ball (c.cx), not relative to the middle of the field */
const rdPv=c=>c.cx!=null?c.cx:(c.HASHX+c.HASHR)/2;
function rdDrawn(rt,p,c){const so=p.x<rdPv(c)?-1:1,f=rt.so&&rt.so!==so?-1:1;return rt.pts.map(q=>[Math.max(8,Math.min(c.VW-8,p.x+f*q[0])),Math.max(c.VT+4,p.y+q[1])])}

function rdDrawnAll(rt,p,c){const L=rt.lines&&rt.lines.length?rt.lines:[{pts:rt.pts}];return L.map(l=>({pts:rdDrawn({so:rt.so,pts:l.pts},p,c),dot:l.dot?1:0,curve:(l.curve!=null?l.curve:rt.curve)?1:0}))}

/* "1 dig, 2 sit, 3 corner, 4 hitch" (no # signs) reads the same as "#1 dig, #2 sit, #3 corner, #4 hitch". Needs two or more numbered words so a stray "2 yds" is left alone. */
function rdNum(t){let n=0;const u=String(t).replace(/(^|[\s,;:(])([1-4])(?:\s*[.):-]\s*|\s+)(?!yds?\b|yards?\b|x\d)(?=[a-z])/gi,(m,a,d)=>{n++;return a+'#'+d+' '});return n>=2?u:t}
/* "Mirror of Launch": the other concept's sentence, counted from the other side (Rocket is Launch mirrored) */
function rdMirror(text){const m=/^\s*mirror(?:ed)?\s+(?:of\s+)?(.+?)\s*\.?\s*$/i.exec(String(text||''));if(!m||typeof RDLOOK!=='function')return text;const src=RDLOOK(m[1]);if(!src||/^\s*mirror/i.test(src))return text;
 const fl=s=>/from the (left|right)/i.test(s)?s.replace(/from the (left|right)/i,(x,w)=>'From the '+(/^l/i.test(w)?'right':'left')):'From the right: '+s,c=rdClause(src,'');
 if(!Object.keys(c.by).length)return fl(src);return (c.base?fl(c.base)+' ':'')+Object.keys(c.by).map(k=>k+': '+fl(c.by[k])).join(' ')}
/* the lanes a vertical aims at, outside to in: gutter = bottom of the numbers to the sideline, divide = top of the numbers to the outside blade of the near hash, middle = between the hashes */
function rdLaneX(c,lane,lt){if(c.NT==null)return null;const YD=c.YD;if(lane==='gutter')return lt?(2*YD+c.NB)/2:c.VW-(2*YD+c.NB)/2;if(lane==='divide')return lt?(c.NT+c.HASHX-YD)/2:(c.VW-c.NT+c.HASHR+YD)/2;if(lane==='middle')return(c.HASHX+c.HASHR)/2;return null}
function rdParse(text,st,name,bank){
 text=rdMirror(text);
 const c=rdClause(text,st);let t=c.by[st]||c.base;
 if(!c.by[st]&&RDBUILT[st]&&RDBUILT[st].re.test(String(name||'').trim()))t=RDBUILT[st].t;   // no sentence of its own for this structure: use the built-in one
 if(!/#[1-4]\b/.test(t))t=rdNum(t);
 if(!/#[1-4]\b/.test(t))return null;
 const o={origin:'L',call:'',bf:false,far:/away from (?:the )?call|opposite hash/i.test(t),items:[],text:t};
 let m=t.match(/from the (left|right)/i);if(m)o.origin=m[1][0].toUpperCase();
 m=t.match(/^\s*(?:cross|sail)[,\s]+(left|right)/i);o.call=m?m[1][0].toUpperCase():o.origin;
 if(/\b(?:boundary|field)\s+OS\b/i.test(t)){o.bf=true;o.origin='L'}   // numbered boundary to field; the boundary is the left side of the drawing
 const idx=[],re=/#([1-4])\b/g;while((m=re.exec(t)))idx.push({n:+m[1],at:m.index,from:m.index+m[0].length});
 idx.forEach((h,i)=>{let seg=t.slice(h.from,i+1<idx.length?idx[i+1].at:t.length),d=0,cut=seg.length;
  for(let j=0;j<seg.length;j++){const ch=seg[j];if(ch==='(')d++;else if(ch===')')d--;else if(ch==='.'&&d<=0&&(j+1>=seg.length||/\s/.test(seg[j+1]))){cut=j;break}}
  seg=seg.slice(0,cut).trim().replace(/[,;]\s*$/,'');
  const nm=seg.replace(/\(.*$/,'').trim(),low=(nm+' ').toLowerCase(),key=nm.replace(/^\d+(?:\.\d+)?\s*(?:yds?|yards?)\s*/i,'').trim();let type='',dd=0,phr=null,drawn=null;
  const num=seg.match(RDN),nd=num?(num[2]?Math.floor((+num[1]+ +num[2])/2):+num[1]):0,lm=low.match(/(^|[^a-z])(gutter|divide|middle)([^a-z]|$)/),lane=lm?lm[2]:'';
  if(/\b(then|runs?)\b/i.test(seg)&&(phr=rdPhrase(seg)))type='bank';   // a route written out in the concept sentence itself
  if(!type&&bank){const b=bank(key);if(b){if(b.rt&&b.rt.pts&&b.rt.pts.length>1){drawn=b.rt;type='bank'}else if((phr=rdPhrase(b.sentence))){if(nd)phr.depth=nd;type='bank'}}}   // drawn route wins over the bank's sentence
  if(!type){for(const [w,ty,df] of RDV){if(new RegExp('(^|[^a-z])'+w+'([^a-z]|$)').test(low)){type=ty;dd=df;break}}
   if(nd)dd=nd;if(/vertical then fade/i.test(seg)){type='fade';dd=dd||14}if(!type&&lane){type='vert';dd=nd||14}}
  o.items.push({n:h.n,name:nm,type,depth:dd,seg,phr,drawn,lane:type==='vert'?lane:''})});
 return o}

function rdStruct(c){const ks=(c.keys||[]),L=[],R=[];ks.forEach(k=>{const p=c.pos(k);if(!p||p.y>c.LOS+3.8*c.YD)return;(p.x<c.cx-.5*c.YD*2?L:R).push(k)});
 const a=Math.max(L.length,R.length),b=Math.min(L.length,R.length);return a+'x'+b}

/* "Start from" templates for the concept drawer: standard concepts as route sentences, one per structure. They are starting points, not rules:
   the depths are first guesses and the coach moves the lines. #1 is the leftmost receiver. */
const RDSTART=[
 {name:'Smash',by:{'2x2':'#1 5yd hitch, #2 12yd corner, #3 12yd corner, #4 5yd hitch.','3x1':'#1 14yd vertical, #2 5yd sit, #3 12yd corner, #4 5yd hitch.'}},
 {name:'Verticals',by:{'2x2':'#1 14yd vertical, #2 14yd seam, #3 14yd seam, #4 14yd vertical.','3x1':'#1 14yd vertical, #2 14yd seam, #3 14yd seam, #4 14yd vertical.'}},
 {name:'Stick',by:{'2x2':'#1 14yd vertical, #2 6yd sit, #3 flat, #4 14yd vertical.','3x1':'#1 14yd vertical, #2 flat, #3 6yd sit, #4 14yd vertical.'}},
 {name:'Snag',by:{'2x2':'#1 12yd corner, #2 6yd sit, #3 flat, #4 14yd vertical.','3x1':'#1 14yd vertical, #2 flat, #3 6yd sit, #4 12yd corner.'}},
 {name:'Cross',by:{'2x2':'#1 14yd vertical, #2 10yd cross, #3 14yd post, #4 flat.','3x1':'#1 14yd post, #2 10yd cross, #3 5yd sit, #4 14yd vertical.'}},
 {name:'Mesh',by:{'2x2':'#1 14yd vertical, #2 runs 5 yds then in toward the far hash, #3 runs 6 yds then in toward the far hash, #4 14yd vertical.','3x1':'#1 14yd vertical, #2 runs 5 yds then in toward the far hash, #3 runs 6 yds then in toward the far hash, #4 12yd corner.'}},
 {name:'Curl-Flat',by:{'2x2':'#1 12yd curl, #2 flat, #3 flat, #4 12yd curl.','3x1':'#1 12yd curl, #2 flat, #3 8yd out, #4 12yd curl.'}},
 {name:'Flood',by:{'2x2':'#1 14yd vertical, #2 5yd sit, #3 10yd out, #4 12yd corner.','3x1':'#1 14yd vertical, #2 flat, #3 10yd out, #4 12yd corner.'}}];
/* lines for one template on the formation in c; st is "2x2" or "3x1". Returns {lines, st, miss, unk} or null when that structure has no version yet */
function rdStart(name,c,bank){const t=RDSTART.find(x=>x.name===name);if(!t)return null;const st=rdStruct(c),txt=t.by[st];if(!txt)return{lines:[],st,miss:[],unk:[],none:1};
 const o=rdParse(txt,st,name,bank);if(!o)return null;const r=rdDraw(c,o);r.st=st;return r}

function rdOrder(c,origin){const ks=(c.keys||[]).filter(k=>{const p=c.pos(k);return p&&p.y<=c.LOS+3.8*c.YD});
 return ks.sort((a,b)=>origin==='R'?c.pos(b).x-c.pos(a).x:c.pos(a).x-c.pos(b).x)}

function rdPts(it,p,c,o){const YD=c.YD,D=y=>Math.max(c.VT+8,c.LOS-y*YD),x=p.x,y0=p.y,mid=(c.HASHX+c.HASHR)/2,pv=rdPv(c),
  so=x<pv?-1:1,tw=-so,call=o.call==='R'?1:-1,cl=v=>Math.max(8,Math.min(c.VW-8,v)),d=it.depth||0;
 switch(it.type){
  case'vert':{const tx=it.lane?rdLaneX(c,it.lane,x<c.VW/2):null;return tx==null?[[x,y0],[x,D(d)]]:[[x,y0],[cl(tx),D(d)]]}
  case'hitch':return[[x,y0],[x,D(d)],[cl(x+tw*.7*YD),D(d-1)]];
  case'sit':{const h=Math.abs(x-c.HASHX)<Math.abs(x-c.HASHR)?c.HASHX:c.HASHR,tx=h+(mid>h?1:-1)*.6*YD;return[[x,y0],[x,D(d-1.5)],[cl(tx),D(d)]]}
  case'fade':return[[x,y0],[x,D(Math.min(d,10)*.6)],[cl(x+so*2.5*YD),D(d)]];
  case'curl':return[[x,y0],[x,D(d)],[cl(x+tw*.8*YD),D(d-1.8)]];
  case'comeback':return[[x,y0],[x,D(d)],[cl(x+so*1.8*YD),D(d-3)]];
  case'out':return[[x,y0],[x,D(d)],[cl(x+so*4*YD),D(d)]];
  case'dig':return[[x,y0],[x,D(d)],[cl(x+tw*5*YD),D(d)]];
  case'post':return[[x,y0],[x,D(d)],[cl(x+(pv>x?1:-1)*4*YD),D(d+6)]];
  case'corner':return[[x,y0],[x,D(d)],[cl(x+so*4*YD),D(d+4)]];
  case'seam':return[[x,y0],[cl(x+so*.8*YD),D(2)],[cl(x+so*.8*YD),D(Math.max(d,14))]];
  case'sail':return[[x,y0],[x,D(d)],[cl(x+call*4*YD),D(d+3)]];
  case'flat':return[[x,y0],[cl(x+so*5*YD),D(d)]];
  case'cross':{const tx=o.far?(x>=c.cx?c.HASHX:c.HASHR):(call>0?c.HASHR:c.HASHX);return[[x,y0],[x,D(2)],[cl(tx),D(d)]]}
 }return null}

/* the lines for one route item on one receiver */
function rdOne(c,o,it,k){const pk=c.pos(k),r2=q=>[Math.round(q[0]),Math.round(q[1])];
 /* "to the boundary" / "to the field": turn the route so it breaks that way (boundary is the left side of the drawing, field the right) */
 const fl=L=>{if(!it.dir||!L.length)return L;const f=L[0].pts,net=f[f.length-1][0]-pk.x;if(!net||(net>0)===(it.dir>0))return L;return L.map(l=>Object.assign({},l,{pts:l.pts.map(q=>[Math.round(2*pk.x-q[0]),q[1]])}))};
 if(it.drawn)return fl(rdDrawnAll(it.drawn,pk,c).map(L=>({pts:L.pts.map(r2),arrow:1,rt:1,dot:L.dot,curve:L.curve,rk:k})));
 const pts=it.phr?rdPhr(it.phr,pk,c,o):rdPts(it,pk,c,o);return pts?fl([{pts:pts.map(r2),arrow:1,rt:1,rk:k}]):[]}

/* returns {lines, miss:[#n with nobody there], unk:[words I do not know], used:[{it,k}] what each receiver runs} */
function rdDraw(c,o){const ord=rdOrder(c,o.origin),lines=[],miss=[],unk=[],used=[];
 /* 20p and the like: fewer receivers than the concept has numbers. Backs on the field (B before T) fill the gap, then everyone is numbered together left to right, so the back runs the number where he lines up */
 const need=Math.max(0,...o.items.map(it=>it.n||0));if(need>ord.length&&c.backs){const bk=c.backs.filter(k=>c.pos(k));while(ord.length<need&&bk.length)ord.push(bk.shift());ord.sort((a,b)=>o.origin==='R'?c.pos(b).x-c.pos(a).x:c.pos(a).x-c.pos(b).x)}
 o.items.forEach(it=>{if(!it.type){unk.push(it.name||('#'+it.n));return}const k=ord[it.n-1];if(!k){miss.push('#'+it.n+' '+it.name);return}
  rdOne(c,o,it,k).forEach(l=>lines.push(l));used.push({it,k})});
 return{lines,miss,unk,used}}

/* Route names for hand drawn routes. pts are relative to the receiver; so = +1 when the sideline is to his right. Out is the 5 yd break to the sideline, Stick the 10 yd one;
   in and dig are the same thing, go and vertical are the same thing. The coach confirms the guess once in the concept's Route names row and the name is stored on the route. */
const RTNAMES=['vertical','out','stick','deep out','in','curl','comeback','hitch','sit','slant','post','corner','flat','drag','wheel','cross','fade'];
const RTAL={go:'vertical',verts:'vertical',vert:'vertical',dig:'in',outs:'out',sticks:'stick',ins:'in'};
const rtCanon=w=>{w=String(w||'').toLowerCase().trim().replace(/^the\s+/,'').replace(/\s+route$/,'').replace(/\s+/g,' ');return RTAL[w]||w};
function rdClassify(pts,so,YD){
 if(!pts||pts.length<2)return'';YD=YD||13.2;so=so||1;
 const q=pts.map(p=>[(p[0]-pts[0][0])*so/YD,-(p[1]-pts[0][1])/YD]);let di=0;q.forEach((p,i)=>{if(p[1]>q[di][1]+.01)di=i});
 const D=q[di],E=q[q.length-1],dep=D[1],lat=E[0],last=q.length-1;
 const hb=(ax,dp)=>ax>0?(dp<=7?'out':dp<=12.5?'stick':'deep out'):(ax<-8&&dp<12?'cross':'in');
 if(q.length>=3&&q[1][0]>=2&&q[1][1]<1.5&&E[1]-q[1][1]>=4)return'wheel';
 if(di<last){const ax=E[0]-D[0],ay=D[1]-E[1];
  if(ay<1.5){if(Math.abs(ax)<1)return dep<=7?'sit':'vertical';return hb(ax,dep)}
  if(dep<=6.5&&ay<=2.4)return'hitch';return ay<=2.4?'curl':'comeback'}
 if(last===1){if(Math.abs(lat)<2.2)return dep<=7?'sit':'vertical';if(dep<2.5)return lat>0?'flat':'drag';if(lat<0)return lat<-8&&dep<12?'cross':'slant';return'fade'}
 const S=q[last-1],sx=E[0]-S[0],sy=E[1]-S[1];
 if(sy>0.8){if(Math.abs(sx)<1.5)return dep<=7?'sit':'vertical';return sx<0?'post':'corner'}
 if(Math.abs(sx)<1)return dep<=7?'sit':'vertical';
 return dep<2.5?(sx>0?'flat':'drag'):hb(sx,S[1]);
}
/* every receiver in the concept whose route answers to this word: [{it:{name,type},k}] */
function rdFindRt(info,want){const cw=rtCanon(want),nmOf=x=>String(x.it.name||'').toLowerCase().replace(/^\d+(?:\.\d+)?\s*(?:yds?|yards?)\s*/,'').trim();
 return(info&&info.used||[]).filter(x=>{const nm=nmOf(x);return rtCanon(nm)===cw||nm.startsWith(want+' ')||rtCanon(x.it.type)===cw})}
/* Route tags: a play tag whose meaning changes routes.
   "From the left: #1 post."  (Lance)  the widest receiver on the left runs a post instead of what the concept gave him
   "The Out runs out then up. The receiver outside him runs a post."  (Wheel)  every receiver whose route is called Out changes; the next receiver out on his side changes too
   info = {o, used} from the concept that was drawn (needed for changes by route name). Returns {rm:Set of receivers whose lines are replaced, add:[lines], bad:[things I could not do]} */
function rdTag(c,text,info,bank,tagRt){const res={rm:new Set(),add:[],bad:[]},st=rdStruct(c),cl=rdClause(text,st);let t=cl.by[st]||cl.base||String(text||'');
 /* a tag drawn for more than one player: tagRt.changes = [{who, mode:'replace'|'add', rt:{drawn,so,pts,lines}}]. who is a slot (X, H, T, Q) or a role (the tagged WR, the right outside WR ...). The base play is never changed: a replace takes that player's own lines out of the play, an add lays on top. */
 if(tagRt&&tagRt.changes&&tagRt.changes.length){const WH={taggedwr:'the tagged WR',rightoutsidewr:'the right outside WR',leftoutsidewr:'the left outside WR',rightslotwr:'the right slot WR',leftslotwr:'the left slot WR',slotwr:'the slot WR',outsidewr:'the outside WR',boundarywr:'the boundary WR',fieldwr:'the field WR'},
   grp=c.grp||{WR:['X','Z','H','Y'],TE:['M','A','F'],RB:['B','T']},slots=[].concat(grp.WR,grp.TE,grp.RB),allk=c.all||(c.keys||[]).concat(c.backs||[]);
  let fail=0;
  tagRt.changes.forEach(ch=>{const w=ch&&ch.who;if(!w||!ch.rt)return;
   if(w==='Q'||slots.includes(w)){const p=c.pos(w);if(!p||(w!=='Q'&&!allk.includes(w))){res.bad.push((c.lab?c.lab(w):w)+' is not on the field');return}
    rdDrawnAll(ch.rt,p,c).forEach(L=>res.add.push({pts:L.pts,arrow:1,rt:1,dot:L.dot,curve:L.curve,rk:w}));if(ch.mode!=='add'&&w!=='Q')res.rm.add(w);return}
   if(/^rt:/.test(w)){const wn=w.slice(3);if(!info||!info.used){res.bad.push('no '+wn+' to talk to: the concept has no named routes');fail=1;return}
    const u=rdFindRt(info,wn);if(!u.length){res.bad.push('no '+wn+' in this concept, so this tag does not apply');fail=1;return}
    if(u.length>1){res.bad.push('more than one '+wn+' in this concept, so this tag does not apply');fail=1;return}
    const k=u[0].k,p=c.pos(k);if(!p){fail=1;return}rdDrawnAll(ch.rt,p,c).forEach(L=>res.add.push({pts:L.pts,arrow:1,rt:1,dot:L.dot,curve:L.curve,rk:k}));if(ch.mode!=='add')res.rm.add(k);return}
   if(!WH[w]){res.bad.push('who is not known: '+w);return}
   const sub=rdTag(c,WH[w]+' runs a post.',info,bank,Object.assign({},ch.rt,{changes:null}));sub.add.forEach(l=>res.add.push(l));if(ch.mode!=='add')sub.rm.forEach(k=>res.rm.add(k));sub.bad.forEach(b=>res.bad.push(b))});
  if(fail)return{rm:new Set(),add:[],bad:res.bad};
  return res}
 const hasNum=/#[1-4]\b/.test(t)||rdNum(t)!==t;
 if(hasNum){const o=rdParse(t,st,'',bank);if(o){const ord=rdOrder(c,o.origin);o.items.forEach(it=>{const k=ord[it.n-1];if(!k){res.bad.push('no receiver for #'+it.n);return}if(!it.type){res.bad.push('route not known: '+it.name);return}res.rm.add(k);rdOne(c,(info&&info.o)||o,it,k).forEach(l=>res.add.push(l))});return res}}
 const changed=[];
 t.split(/[.;\n]+|,\s*|\s+and\s+(?=the\s)/i).map(x=>x.trim()).filter(Boolean).forEach(s=>{
  /* by position: "M runs a rail to the boundary." / "X and Z run post." / "The RBs run a flat." Letters are the program's own (c.lab); WR / TE / RB are groups */
  s=s.replace(/\s+on\s+(?:run and pass|pass|run)\s+plays\.?$/i,'');
  s=s.replace(/\b(?:the\s+)?(tagged|pinched|boundary|field)\s+(?:wr|wide\s*receiver|receiver)s?\b/gi,(m,w)=>w.toUpperCase()+'WR');
  s=s.replace(/\b(?:the\s+)?(right|left)\s+(outside|slot)\s+(?:wr|wide\s*receiver|receiver)s?\b/gi,(m,a,b)=>(a+b).toUpperCase()+'WR').replace(/\b(?:the\s+)?(slot|outside)\s+(?:wr|wide\s*receiver|receiver)s?\b/gi,(m,w)=>w.toUpperCase()+'WR');   // right / left are always the right / left of the field as drawn   // roles: the WR named in the call, the WR Pinch moved, the boundary / field WR
  {const pm=s.match(/^(?:and\s+)?(?:[Tt]he\s+)?([A-Za-z]+(?:\s*(?:\/|,|&|\band\b)\s*[A-Za-z]+)*)\s+(?:runs?|becomes|turns\s+into|goes\s+to)\s+(?:an?\s+)?(.+)$/);
   if(pm){const GR={wr:'WR',wrs:'WR',rb:'RB',rbs:'RB',back:'RB',backs:'RB',te:'TE',tes:'TE','tight end':'TE','tight ends':'TE'},grp=c.grp||{WR:['X','Z','H','Y'],TE:['M','A','F'],RB:['B','T']},uni=[].concat(grp.WR,grp.TE,grp.RB),labOf=k=>String((c.lab&&c.lab(k))||k).toUpperCase(),
     allk=c.all||(c.keys||[]).concat(c.backs||[]),toks=pm[1].split(/\s*(?:\/|,|&|\band\b)\s*/i),ks=[];let ok=true;
    const wrOn=(grp.WR||[]).filter(k=>allk.includes(k)&&c.pos(k)),sideOf=k=>c.pos(k).x<c.cx?-1:1,ordW=sd=>wrOn.filter(k=>sideOf(k)===sd).sort((a,b)=>Math.abs(c.pos(b).x-c.cx)-Math.abs(c.pos(a).x-c.cx)),outW=sd=>ordW(sd).slice(0,1),slotW=sd=>ordW(sd).slice(1,2),   /* outside = widest WR on that side of the field; slot = the receiver just inside him */
     ROLE={taggedwr:()=>{const t=c.ref&&c.ref.tagged;if(t)return[t];const d=c.ref&&String(c.ref.dflt||'').toLowerCase();if(d&&d!=='taggedwr'&&ROLE[d]){const r=ROLE[d]();if(!r.length)res.bad.push('no '+d.replace(/wr$/,'')+' WR on this formation');return r}res.bad.push('no tagged WR: write his letter before the tag in the call (X Arrow)');return[]},
      rightoutsidewr:()=>outW(1),leftoutsidewr:()=>outW(-1),rightslotwr:()=>slotW(1),leftslotwr:()=>slotW(-1),outsidewr:()=>outW(-1).concat(outW(1)),slotwr:()=>{const r=slotW(1);return r.length?r:slotW(-1)},   /* slot WR: the field-side slot when there is one */

     pinchedwr:()=>{const t=c.ref&&c.ref.pinched,a=t?[].concat(t):[];if(!a.length)res.bad.push('no pinched WR: the Pinch tag did not move a receiver on this call');return a},
     boundarywr:()=>wrOn.length?[wrOn.slice().sort((a,b)=>c.pos(a).x-c.pos(b).x)[0]]:[],fieldwr:()=>wrOn.length?[wrOn.slice().sort((a,b)=>c.pos(b).x-c.pos(a).x)[0]]:[]};
    toks.forEach(tk=>{if(ROLE[tk.toLowerCase()]){ROLE[tk.toLowerCase()]().forEach(k=>ks.push({k,tk:'WR'}))}else if(GR[tk.toLowerCase()]){grp[GR[tk.toLowerCase()]].forEach(k=>ks.push({k,tk}))}else{const same=uni.filter(u=>labOf(u)===tk),k=same.find(u=>allk.includes(u)&&c.pos(u))||same[0];if(k)ks.push({k,tk});else ok=false}});
    if(ok&&!ks.length){if(!res.bad.length)res.bad.push('nobody to apply it to');return}
    if(!ok&&toks.every(tk=>/^[A-Z]{1,2}$/.test(tk))){res.bad.push(toks.filter(tk=>!uni.some(u=>labOf(u)===tk)).join(', ')+' is not a position letter (see Setup)');return}
    if(ok&&ks.length){let rt=pm[2].trim().replace(/[.]+$/,''),dir=0;
     /* a route from the Glossary may be followed by a direction or notes ("Rail to Boundary - arc to the numbers and vertical"): take the longest start that is a known route, and read the direction from what follows */
     const wd=rt.split(/\s+/);let bn='',rest='';if(bank){for(let n=wd.length;n>=1;n--){const cand=wd.slice(0,n).join(' ').replace(/[\s.,;:-]+$/,'');if(cand&&bank(cand)){bn=cand;rest=wd.slice(n).join(' ');break}}}
     if(bn){rt=bn;const d2=rest.match(/\bto\s+(?:the\s+)?(boundary|field)\b/i);if(d2)dir=/field/i.test(d2[1])?1:-1}
     else{const dm=rt.match(/^(.*?)\s+to\s+(?:the\s+)?(boundary|field)$/i);if(dm&&!/\bthen\b/i.test(rt)){rt=dm[1];dir=/field/i.test(dm[2])?1:-1}}
     if(tagRt&&tagRt.pts&&tagRt.pts.length){const seen=new Set();ks.forEach(({k,tk})=>{if(seen.has(k))return;seen.add(k);if(!allk.includes(k)||!c.pos(k)){if(!GR[tk.toLowerCase()])res.bad.push(tk+' is not on the field');return}res.rm.add(k);changed.push(k);rdDrawnAll(tagRt,c.pos(k),c).forEach(L=>res.add.push({pts:L.pts,arrow:1,rt:1,dot:L.dot,curve:L.curve,rk:k}))});return}   /* the coach redrew this tag: use his drawing, flipped by the ball like any drawn route */
      const o2=rdParse('#1 '+rt,'','',bank),it=o2&&o2.items[0];if(!it||!it.type){res.bad.push('route not known: '+rt);return}it.dir=dir;
     const seen=new Set();ks.forEach(({k,tk})=>{if(seen.has(k))return;seen.add(k);if(!allk.includes(k)||!c.pos(k)){if(!GR[tk.toLowerCase()])res.bad.push(tk+' is not on the field');return}
      res.rm.add(k);changed.push(k);rdOne(c,(info&&info.o)||o2,it,k).forEach(l=>res.add.push(l))});return}}}
  let m=s.match(/^(?:and\s+)?(?:the\s+)?(?:receiver|wr|player|man)\s+(?:outside(?:\s+(?:of\s+)?(?:him|that|it))?|on\s+that\s+side)\s*(?:runs|becomes|goes\s+to|to|:)?\s*(?:an?\s+)?(.+)$/i);
  if(m){if(!changed.length){res.bad.push('no receiver to be outside of');return}
   const o2=rdParse('#1 '+m[1],'','',bank),it=o2&&o2.items[0];if(!it||!it.type){res.bad.push('route not known: '+m[1]);return}
   changed.slice().forEach(ch=>{const p0=c.pos(ch),left=p0.x<c.cx,same=(c.keys||[]).filter(k=>{const p=c.pos(k);return p&&p.y<=c.LOS+3.8*c.YD&&((p.x<c.cx)===left)}).sort((a,b)=>Math.abs(c.pos(b).x-c.cx)-Math.abs(c.pos(a).x-c.cx)),ok=same[same.indexOf(ch)-1];
    if(!ok){res.bad.push('nobody outside '+ch);return}
    if(changed.includes(ok))return;   // he is changing his own route already
    res.rm.add(ok);rdOne(c,(info&&info.o)||o2,it,ok).forEach(l=>res.add.push(l))});return}
  m=s.match(/^(?:the\s+)?(.+?)(?:\s+route)?\s+(?:becomes|turns\s+into|runs)\s+(.+)$/i);
  if(m){if(!info||!info.used){res.bad.push('a change by route name needs the concept written as a sentence of routes');return}
   const want=m[1].toLowerCase().trim().replace(/\s+/g,' '),u=rdFindRt(info,want);
   if(!u.length){res.bad.push('no '+m[1]+' in this concept');return}
   if(u.length>1){res.bad.push('more than one '+m[1]+' in this concept, so this tag does not apply');return}
   u.forEach(x=>{const dep=x.it.phr?x.it.phr.depth:(x.it.depth||(x.it.drawn&&x.it.drawn.pts[1]?Math.round(Math.abs(x.it.drawn.pts[1][1])/c.YD):8)||8),
     raw=m[2].trim().replace(/^an?\s+/i,'');
     if(!/\bthen\b|\band\b/i.test(raw)){const o3=rdParse('#1 '+raw,'','',bank),i3=o3&&o3.items[0];if(!i3||!i3.type){res.bad.push('route not known: '+m[2]);return}res.rm.add(x.k);rdOne(c,info.o,Object.assign({},i3,{n:x.it.n}),x.k).forEach(l=>res.add.push(l));changed.push(x.k);return}
     const ph=rdPhrase('runs '+dep+' yds then '+raw.replace(/\s+and\s+/gi,' then '));if(!ph||!ph.steps.length){res.bad.push('route not known: '+m[2]);return}
     res.rm.add(x.k);rdOne(c,info.o,{n:x.it.n,name:m[2],type:'bank',phr:ph},x.k).forEach(l=>res.add.push(l));changed.push(x.k)})}});
 return res}
