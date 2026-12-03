/* Block drawing for run concepts, shared by the Gameplan (Draw all looks) and the Glossary (live preview of the blocking assignments).
   Needs fielddraw-style globals at call time: LOS, YD, OLSP, OLK, PSW, PST, PSR, lab(). */
/* OL rules from a run concept's meaning ("BSG pulls and traps the 1st man in the C gap", "PSG combos with the C to the M").
   PS / BS = playside / backside of the run; drawn against the defense on the drawing if there is one, else to a spot. */
function olRxBuild(ex){return new RegExp('^(PS TE|BS TE|[A-Z]{1,3})\\s+('+ex+'(?:pulls?(?:\\s+and)?\\s+)?(?:traps?|kicks?\\s+out|wraps?(?:\\s+(?:for|to))?|leads?(?:\\s+up)?(?:\\s+(?:on|for))?|logs?)|down\\s+combos?|solos?|flips?|press(?:es)?|slams?|inserts?|base(?:\\s+blocks?)?|down(?:\\s+blocks?)?|blocks?\\s+back(?:side)?(?:\\s+gap)?|reach(?:\\s+blocks?)?|zone\\s+steps?(?:\\s+to)?|combos?|double(?:\\s+teams?)?|arc(?:\\s+releases?)?(?:\\s+to)?|hinges?|cuts?\\s+off|scoops?|climbs?(?:\\s+to)?|blocks?)(?:\\s+with\\s+the\\s+(\\w+))?(?:\\s+from\\s+(?:the\\s+)?([abcd]\\s+gap|man on him))?(?:\\s+(?:to|for|on)(?=\\s))?(?:\\s+(.+?))?\\.?$','i')}
let OLRX=olRxBuild('');
/* coach-added verbs (Glossary > Blocking verbs) each draw like one base verb: olCustom({'seals':'slams'}) */
const OLSENT={'Pull trap':'pulls and traps','Pull wrap':'pulls and wraps for','Combo':'combos','Down':'down blocks','Slam':'slams','Solo':'solos','Flip':'flips','Press':'presses','Insert':'inserts for','Kick out':'kicks out'};
let OLCUS={};
function olCustom(m){OLCUS=m||{};OLRX=olRxBuild(Object.keys(OLCUS).sort((a,b)=>b.length-a.length).map(k=>k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/ /g,'\\s+')).join('|')+(Object.keys(OLCUS).length?'|':''))}
/* a letter can name two slots (his Y is labeled M in 10p while the TE is M too): with the drawing in hand, take the one that is on the field */
const unlab=(k,t)=>{if(/^(PST|PSG|BSG|BST|C|LT|LG|RG|RT|PS TE|BS TE)$/.test(k))return k;let first=null;for(const sl of [...PSW,...PST,...PSR])if(lab(sl)===k){if(!t||(t[sl]&&t[sl].on&&!t[sl].df))return sl;first=first||sl}return first||k};
function olRules(text){return String(text||'').split(/\.\s+|\.$|;\s*|\n/).map(x=>x.trim()).filter(Boolean).map(x=>{const m=x.match(OLRX);return m?{p:m[1].toUpperCase(),a:m[2].toLowerCase(),w:(m[3]||'').toUpperCase(),fr:(m[4]||'').toLowerCase(),tg:(m[5]||'').toLowerCase()}:null}).filter(Boolean)}
/* tags: a tag's meaning is block sentences ("M blocks back."). A tag rule for a player replaces the play's rule for that player; later tags win. olMerge.hit lists who was replaced. */
function olMerge(base,tags){const sp=x=>String(x||'').split(/\.\s+|\.$|;\s*|\n/).map(x=>x.trim()).filter(Boolean),pl=x=>{const m=x.match(OLRX);return m?m[1].toUpperCase():null};let out=sp(base);olMerge.hit=[];
 (tags||[]).forEach(tx=>sp(tx).forEach(q=>{const p=pl(q);if(!p)return;if(out.some(r=>pl(r)===p))olMerge.hit.push(p);out=out.filter(r=>pl(r)!==p);out.push(q)}));return out.join('. ')+'.'}
function olDraw(d,text,s){const t=d.t,L=d.l=(d.l||[]),R=olRules(text);if(!R.length)return 0;
 const ol=OLK.filter(k=>t[k]&&t[k].on).sort((a,b)=>t[a].x-t[b].x);if(ol.length<5)return 0;const C=t.C,ps=s>0?ol.slice(3):ol.slice(0,2).reverse(),bs=s>0?ol.slice(0,2).reverse():ol.slice(3);
 const teK=sd=>['Y','M','A','F','H'].filter(k=>{const q=t[k],tk=t[sd>0?ps[1]:bs[1]],o=sd>0?s:-s;return q&&q.on&&!q.df&&Math.abs(q.y-LOS)<1.6*YD&&(q.x-tk.x)*o>0&&Math.abs(q.x-tk.x)<OLSP*2.2}).sort((a,b)=>Math.abs(t[a].x-t[ps[1]].x)-Math.abs(t[b].x-t[ps[1]].x))[0];
 const KEY={PSG:ps[0],PST:ps[1],BSG:bs[0],BST:bs[1],C:'C','PS TE':teK(1),'BS TE':teK(-1)},key=k=>k in KEY?KEY[k]:unlab(k,t),P=k=>key(k)&&t[key(k)]&&t[key(k)].on?t[key(k)]:null;
 const te=KEY['PS TE']?t[KEY['PS TE']]:null;
 const gx={a:(C.x+t[ps[0]].x)/2,b:(t[ps[0]].x+t[ps[1]].x)/2,c:te?(t[ps[1]].x+te.x)/2:t[ps[1]].x+s*OLSP*.55,d:(te?te.x:t[ps[1]].x+s*OLSP)+s*OLSP*.55},
  bte=KEY['BS TE']?t[KEY['BS TE']]:null,bgx={a:(C.x+t[bs[0]].x)/2,b:(t[bs[0]].x+t[bs[1]].x)/2,c:bte?(t[bs[1]].x+bte.x)/2:t[bs[1]].x-s*OLSP*.55,d:(bte?bte.x:t[bs[1]].x-s*OLSP)-s*OLSP*.55},
  GAPS=[gx.d,gx.c,gx.b,gx.a,bgx.a,bgx.b,bgx.c,bgx.d];   // every gap, from the outside of the play side to the outside of the backside
 const D=Object.keys(t).filter(k=>t[k].df&&t[k].on).map(k=>t[k]),dl=D.filter(q=>q.y>LOS-3.6*YD),lb=D.filter(q=>q.y<=LOS-3.6*YD&&q.y>LOS-7*YD);
 const near=(arr,x,y,max)=>{let b=null,bd=1e9;arr.forEach(q=>{const dd=Math.hypot(q.x-x,(q.y-y)*.6);if(dd<bd){bd=dd;b=q}});return b&&(max==null||Math.abs(b.x-x)<=max)?b:null};
 const lab=(l,x)=>near(D.filter(q=>String(q.lab||'').toUpperCase()===l),x,LOS-2*YD);
 const spot=(x,y)=>({x:Math.round(x),y:Math.round(y),sp:1}),bl=(p,q)=>q.sp?{pts:[[Math.round(p.x+(q.x-p.x)/(Math.hypot(q.x-p.x,q.y-p.y)||1)*12),Math.round(p.y+(q.y-p.y)/(Math.hypot(q.x-p.x,q.y-p.y)||1)*12)],[q.x,q.y]],blk:1,col:'#ffffff'}:blkLine(p,q,'#ffffff');
 const PSB=lb.filter(q=>(q.x-C.x)*s>-4);
 const target=(tg,p,first)=>{if(!tg)return null;let m;
  if((m=tg.match(/(?:backside|bs)\s+(?:the\s+)?(?:(2nd|second)\s+level\s+)?(?:the\s+)?([abcd])\s+gap/))){const x=bgx[m[2]];return m[1]?(near(lb,x,LOS-5*YD,OLSP*2.4)||spot(x,LOS-5*YD)):(near(dl,x,LOS-2*YD,OLSP*.8)||near(lb,x,LOS-5*YD,OLSP*.9)||spot(x,LOS-1.6*YD))}
  if(first&&(!(m=tg.match(/([abcd])\s+gap/))||m[1]==='c')&&!/outside (?:of )?the te/.test(tg)){   // trap / kick the first man outside the tackle: a 5 is that man; a 4i is collected by the tackle and a 4 is his decision, so the puller takes the next man out
   const tx=t[ps[1]].x,out=q=>(q.x-tx)*s>.6*YD,pick=arr=>arr.filter(out).sort((a,b)=>(a.x-tx)*s-(b.x-tx)*s)[0];
   return pick(dl)||pick(lb)||spot(gx.c,LOS-1.6*YD)}
  if(first){const x=(m=tg.match(/([abcd])\s+gap/))?gx[m[1]]:/outside (?:of )?the te/.test(tg)?gx.d:gx.c;return near(dl,x,LOS-2*YD,OLSP*1.3)||spot(x,LOS-1.6*YD)}
  if((m=tg.match(/(?:2nd|second) level\s+(?:the\s+)?([abcd])\s+gap/))&&m[1]==='c'){const tx=t[ps[1]].x,lbs=lb.filter(q=>(q.x-C.x)*s>-4),inn=lbs.filter(q=>(q.x-tx)*s<=0).sort((a,b)=>(b.x-a.x)*s)[0],oto=lbs.filter(q=>(q.x-tx)*s>0).sort((a,b)=>(b.x-a.x)*s)[0];return inn||oto||spot(gx.c,LOS-5*YD)}
  if((m=tg.match(/(?:2nd|second) level\s+(?:the\s+)?([abcd])\s+gap/))){const x=gx[m[1]];return near(PSB,x,LOS-5*YD,OLSP*2.4)||spot(x,LOS-5*YD)}
  if(/(?:2nd|second) level.*outside (?:of )?the (tackle|te)/.test(tg)){const x=/te$/.test(tg)?gx.d:gx.c;return near(PSB,x,LOS-5*YD,OLSP*2.4)||spot(x,LOS-5*YD)}
  if((m=tg.match(/(?:(?:1st|first) man in\s+)?(?:the\s+)?([abcd])\s+gap/))){const x=gx[m[1]];return near(dl,x,LOS-2*YD,OLSP*.8)||near(lb,x,LOS-5*YD,OLSP*.9)||spot(x,LOS-1.6*YD)}
  if(/outside (?:of )?the tackle/.test(tg))return near(dl,gx.c,LOS-2*YD,OLSP)||spot(gx.c,LOS-1.6*YD);
  if(/\bde\b|defensive end/.test(tg))return near(D.filter(q=>/^DE$/i.test(q.lab||'')),p.x+s*OLSP*2,LOS-2*YD)||near(dl,gx.c,LOS-2*YD,OLSP*1.5)||spot(gx.c,LOS-1.6*YD);
  if(/3 ?tech/.test(tg))return near(dl,(Math.abs(p.x-t[ps[0]].x)<Math.abs(p.x-t[bs[0]].x)?t[ps[0]]:t[bs[0]]).x+(p.x>=C.x?1:-1)*OLSP*.5,LOS-2*YD,OLSP)||spot(p.x,LOS-1.6*YD);
  if(/shade|nose/.test(tg))return near(dl,C.x,LOS-2*YD,OLSP)||spot(C.x+s*OLSP*.3,LOS-1.6*YD);
  if((m=tg.match(/the ([mws])\b/i))&&!/man/.test(tg)){const q=lab(m[1].toUpperCase(),p.x);return q||spot(gx.b,LOS-5*YD)}
  if(/backside inside (?:lb|backer)/.test(tg))return near(lb.filter(q=>(q.x-C.x)*s<4),C.x-s*OLSP*.5,LOS-5*YD,OLSP*2.2)||spot(bgx.a,LOS-5*YD);
  if(/playside inside (?:lb|backer)/.test(tg))return near(lb.filter(q=>(q.x-C.x)*s>-4),C.x+s*OLSP*.5,LOS-5*YD,OLSP*2.2)||spot(gx.a,LOS-5*YD);
  if(/backer/.test(tg))return near(lb,p.x+s*OLSP*.5,LOS-5*YD)||spot(gx.b,LOS-5*YD);
  if(/man on him/.test(tg))return near(dl,p.x,LOS-2*YD,OLSP*.6)||spot(p.x,LOS-1.6*YD);
  if((m=tg.match(/next man (inside|outside)/))){const dir=p===C?(m[1]==='inside'?-s:s):(p.x>=C.x?1:-1)*(m[1]==='inside'?-1:1);   /* the center's inside is away from the play side */return near(dl.filter(q=>(q.x-p.x)*dir>4),p.x+dir*OLSP,LOS-2*YD,OLSP*1.6)||spot(p.x+dir*OLSP*.8,LOS-1.6*YD)}
  if((m=tg.match(/^the\s+([a-z]{1,3})$/i)))return lab(m[1].toUpperCase(),p.x)||spot(gx.b,LOS-5*YD);   // a defender by his letter from Defensive Setup
  return null};
 const end=(a,b,r)=>{const dx=b.x-a.x,dy=b.y-a.y,m=Math.hypot(dx,dy)||1;return[Math.round(b.x-dx/m*r),Math.round(b.y-dy/m*r)]};
 let n=0,pulls=0;const climbed=[];R.forEach(r=>{const p=P(r.p);if(!p)return;const T=target(r.tg,p),toC=p===C?-s:(C.x>p.x?1:-1),a=OLCUS[r.a.replace(/\s+/g,' ')]||r.a;n++;
  if(/^kicks?\s+out$/.test(a)){   // same-side trap (the TE on power): dip inside and behind the line, then kick out the play-side DE from the inside
   const tg=T||target('the de',p),ins=p.x>=C.x?-1:1,dip={x:Math.round(p.x+ins*.5*YD),y:Math.round(p.y+.5*YD)};
   L.push({pts:[[p.x,p.y],[dip.x,dip.y],tg.sp?[tg.x,tg.y]:end(dip,tg,14)],blk:1,col:'#ffffff'});return}
  if(/trap|kick|wrap|lead|log|insert/.test(a)){const bk=p.y>LOS+2*YD,PL=bk?p.y+.2*YD+(pulls++,0):Math.max(LOS+1.7*YD,p.y+.6*YD)+(pulls++)*.8*YD,   /* a back or H-back pulls at his own depth (not deeper); linemen at 1.7 yds */
   back=[Math.round(p.x+s*.5*YD),Math.round(PL)],pts=[[p.x,p.y],back];
   const first=/trap|kick|log/.test(a),tg=first?target(r.tg||'the c gap',p,1):(T||spot(gx.b,LOS-5*YD));
   if(/trap|kick/.test(a))pts.push([Math.round(tg.x-s*Math.max(0,PL-tg.y)),Math.round(PL)]);   // last leg at 45 degrees into the LOS
   else if(/log/.test(a))pts.push([Math.round(tg.x+s*.3*YD),Math.round(PL)],[Math.round(tg.x+s*1.3*YD),Math.round(LOS-.2*YD)]);
   else pts.push([Math.round((te?gx.c:gx.b)-s*.3*YD),Math.round(PL)],[Math.round(te?gx.c:gx.b),Math.round(LOS+.2*YD)]);
   pts.push(tg.sp?[tg.x,tg.y]:end({x:pts[pts.length-1][0],y:pts[pts.length-1][1]},tg,14));L.push({pts,blk:1,col:'#ffffff'});return}
  if(/combo|double/.test(a)){const w=P(r.w);const mid=w?{x:(p.x+w.x)/2,y:LOS}:p,D1=r.fr?(/man on him/.test(r.fr)?(near(dl,p.x,LOS-2*YD,OLSP*.6)||spot(p.x,LOS-1.6*YD)):target('the '+r.fr,p,1)):(near(dl,mid.x,LOS-2*YD,OLSP)||spot(mid.x,LOS-1.4*YD));
   L.push(bl(p,D1));if(T&&T.y<LOS-3*YD&&!climbed.includes(T)){climbed.push(T);L.push(climbLine(D1,T,C.x,'#ffffff'))}return}
  if(/hinge|slam/.test(a)){   // slam: step into the gap on his play side (the one the pull left), open back, shut it
   const nb=ol.filter(k=>(t[k].x-p.x)*s>2).sort((x,y)=>Math.abs(t[x].x-p.x)-Math.abs(t[y].x-p.x))[0],gxs=nb?(p.x+t[nb].x)/2:p.x+s*OLSP*.55;
   L.push({pts:[[p.x,p.y],[Math.round(gxs+s*.05*YD),Math.round(p.y-.3*YD)],[Math.round(gxs+s*.25*YD),Math.round(p.y-.65*YD)],[Math.round(gxs+s*.15*YD),Math.round(p.y-1.5*YD)]],curve:true,blk:1,col:'#ffffff'});return}   // curved: step inside to the gap, then drive up into it
  if(/flip|press/.test(a)){   // flip: hook and reach the man head-up to the outside, the last leg level so the block cap stands just short of him; press: drive him to the sideline
   const q=T||near(dl.filter(z=>(z.x-p.x)*s>-4),p.x+s*OLSP*.6,LOS-2*YD,OLSP*1.2)||spot(p.x+s*.9*OLSP,LOS-1.6*YD);
   if(/flip/.test(a))L.push({pts:[[Math.round(p.x+s*8),Math.round(p.y-8)],[Math.round(q.x+s*34),Math.round(q.y+12)],[Math.round(q.x+s*26),Math.round(q.y)],[Math.round(q.x+s*14),Math.round(q.y)]],curve:true,blk:1,col:'#ffffff'});
   else L.push({pts:[[Math.round(p.x+s*8),Math.round(p.y-8)],[Math.round(q.x+s*9),Math.round(q.y+9)]],blk:1,col:'#ffffff'});return}
  if(/^down/.test(a)&&(m=(r.tg||'').match(/(?:^|\s)(?:the\s+)?([abcd])\s+gap/))&&!/backside|\bbs\b/.test(r.tg)){   // Gap, On, Double, Down, Climb
   const dirD=-s,gxp=gx[m[1]],g1=near(dl,gxp,LOS-2*YD,.52*OLSP),on=near(dl,p.x,LOS-2*YD,.35*OLSP);
   const nb=ol.filter(k=>(t[k].x-p.x)*dirD>OLSP*.5).sort((x,y)=>Math.abs(t[x].x-p.x)-Math.abs(t[y].x-p.x))[0],gn=nb?GAPS.filter(g=>(g-t[nb].x)*dirD>0).sort((x,y)=>Math.abs(x-t[nb].x)-Math.abs(y-t[nb].x))[0]:null,
   dn=nb?(near(dl,t[nb].x,LOS-2*YD,.35*OLSP)||(gn!=null?near(dl,gn,LOS-2*YD,.52*OLSP):null)):null;
   const hit=g1||on||dn;
   if(hit){L.push(bl(p,hit));if(!g1&&!on&&dn&&!climbed.includes(dn)){climbed.push(dn);const bk=near(lb,dn.x,LOS-5*YD,OLSP*3);if(bk)L.push(climbLine(dn,bk,C.x,'#ffffff'))}return}
   const e1={x:Math.round(p.x+dirD*2*YD),y:Math.round(p.y-2*YD)},bk=near(lb,e1.x,LOS-5*YD,OLSP*3);   // nobody to take: three steps down at 45 degrees, then climb to the closest backer
   L.push({pts:bk?[[p.x,p.y],[e1.x,e1.y],end(e1,bk,14)]:[[p.x,p.y],[e1.x,e1.y]],blk:1,col:'#ffffff'});return}
  if(T){L.push(bl(p,T));return}
  const dgx=GAPS.filter(g=>(p.x-g)*s>2).sort((x,y)=>Math.abs(x-p.x)-Math.abs(y-p.x))[0];   // down: first gap away from the play side, any distance past the center
  const dq=/down|\bback\b/.test(a)?near(dl.filter(z=>(p.x-z.x)*s>3),dgx==null?p.x-s*OLSP*.5:dgx,LOS-2*YD,OLSP*1.3):/reach|zone|scoop|cut/.test(a)?near(dl.filter(q=>(q.x-p.x)*s>-4),p.x+s*OLSP*.6,LOS-2*YD,OLSP*1.2):/arc/.test(a)?near(lb.filter(q=>(q.x-p.x)*s>-4),p.x+s*OLSP,LOS-5*YD,OLSP*2):/climb/.test(a)?near(lb,p.x+s*OLSP*.5,LOS-5*YD,OLSP*1.5):/hinge/.test(a)?null:near(dl,p.x,LOS-2*YD,OLSP*.6);
  if(dq){L.push(bl(p,dq));return}
  let q;if(/down|\bback\b/.test(a))q=spot(dgx==null?p.x-s*OLSP*.5:dgx,LOS-1.5*YD);else if(/climb/.test(a))q=spot(p.x+s*.5*YD,LOS-2.5*YD);else if(/arc/.test(a))q=spot(p.x+s*1.6*YD,LOS-3*YD);
  else if(/reach|zone|scoop|cut/.test(a))q=spot(p.x+s*1.3*YD,LOS-1.5*YD);else q=spot(p.x,LOS-1.8*YD);
  L.push(bl(p,q))});
 return n}
function blkLine(from,to,col){const edge=(a,b,r)=>{const dx=b.x-a.x,dy=b.y-a.y,m=Math.hypot(dx,dy)||1;return[Math.round(a.x+dx/m*r),Math.round(a.y+dy/m*r)]};return{pts:[edge(from,to,12),edge(to,from,14)],blk:1,col}}
function climbLine(D1,D2,cx,col){return blkLine(D1,D2,col)}   // climb: a direct line from the first man to the second level (no arc)
/* Pass protection: one sentence per player ("LT man.", "LG slides.", "C inside gap.", "RG outside gap.", "RT reach playside gap.", "LG pull trap.") and the slide direction ("Slide to the right."). Drawn against the defense on the drawing. */
function ppRules(text){let dir=0;const r=[];String(text||'').split(/\.\s+|\.$|;\s*|\n/).map(x=>x.trim()).filter(Boolean).forEach(x=>{let m=x.match(/^slide\s+to\s+the\s+(left|right|field|boundary)$/i);if(m){dir=/^(left|boundary)$/i.test(m[1])?-1:1;return}
 m=x.match(/^(LT|LG|C|RG|RT|[A-Z]{1,3})\s+(man|slides?|inside\s+gap|outside\s+gap|reach(?:es)?(?:\s+the)?\s+playside\s+gap|pulls?(?:\s+and)?\s+traps?)$/i);if(!m)return;
 const v=m[2].toLowerCase().replace(/\s+/g,' ');r.push({p:m[1].toUpperCase(),v:/^man/.test(v)?'man':/^slide/.test(v)?'slide':/^inside/.test(v)?'inside':/^outside/.test(v)?'outside':/^reach/.test(v)?'reach':'pull'})});return{dir,r}}
function ppDraw(d,text,s0){const t=d.t,L=d.l=(d.l||[]),R=ppRules(text);if(!R.r.length)return 0;const C=t.C;if(!C)return 0;const s=R.dir||s0||1;
 const D=Object.keys(t).filter(k=>t[k].df&&t[k].on).map(k=>t[k]),dl=D.filter(q=>q.y>LOS-3.6*YD),lb=D.filter(q=>q.y<=LOS-3.6*YD&&q.y>LOS-7*YD);
 const near=(arr,x,y,max)=>{let b=null,bd=1e9;arr.forEach(q=>{const dd=Math.hypot(q.x-x,(q.y-y)*.6);if(dd<bd){bd=dd;b=q}});return b&&(max==null||Math.abs(b.x-x)<=max)?b:null};
 const spot=(x,y)=>({x:Math.round(x),y:Math.round(y),sp:1}),bl=(p,q)=>q.sp?{pts:[[Math.round(p.x+(q.x-p.x)/(Math.hypot(q.x-p.x,q.y-p.y)||1)*12),Math.round(p.y+(q.y-p.y)/(Math.hypot(q.x-p.x,q.y-p.y)||1)*12)],[q.x,q.y]],blk:1,col:'#ffffff'}:blkLine(p,q,'#ffffff');
 let n=0;R.r.forEach(({p,v})=>{const k=/^(LT|LG|C|RG|RT)$/.test(p)?p:unlab(p,t),P=t[k];if(!P||!P.on||P.df)return;
  if(v==='pull'){try{if(typeof olDraw==='function'&&OLK.includes(k)){const n0=L.length;olDraw(d,k+' pulls and traps the 1st man in the C gap.',s);n+=L.length-n0}}catch(e){}return}
  const ol=OLK.includes(k),toC=(C.x-P.x)>0?1:(C.x-P.x)<0?-1:s,dir=(v==='slide'||v==='reach')?s:v==='inside'?toC:v==='outside'?-toC:0,gx=P.x+dir*OLSP/2;let q;
  if(v==='man')q=ol?(near(dl,P.x,LOS-1.2*YD,OLSP*.9)||near(lb,P.x,LOS-5*YD,OLSP*.9)||spot(P.x,LOS-1.6*YD)):(near(dl.concat(lb),P.x,P.y-3*YD,OLSP*2)||spot(P.x,P.y-1.6*YD));
  else q=near(dl,v==='reach'?gx+s*OLSP*.3:gx,LOS-1.5*YD,OLSP*.8)||near(lb,gx,LOS-5*YD,OLSP*.9)||spot(gx,LOS-1.6*YD);
  let ln=bl(P,q);if(v==='reach'){const a=ln.pts[0],b=ln.pts[ln.pts.length-1];ln={pts:[a,[Math.round((a[0]+b[0])/2+s*10),Math.round((a[1]+b[1])/2)],b],blk:1,col:'#ffffff',curve:true}}
  L.push(ln);n++});return n}
