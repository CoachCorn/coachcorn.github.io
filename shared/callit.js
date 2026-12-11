/* Call It rules engine: plays a call from code, tendencies and the program's own logged plays. No AI, no network.
   Used by suite/lab.html when the engine is "Rules and tendencies" (the default). The AI path in lab.html is unchanged.

   What it does
   - read(call, terms): finds the concept (and run or pass) in a typed call, using keywords and the program glossary.
   - rates(ctx): chance a call is efficient or explosive in this down and distance. Starts from GENERIC estimates (below),
     moves toward the program's own logged plays (Almanac) as more similar plays exist (prior weight 8: under 8 similar
     plays it is flagged "limited data"), then adjusts for the coverage (scheme table), pressure and the team's ratings.
   - play(ctx): draws the result, yards and who gets the ball from those rates.
   - grade(ctx): 10 points = 3 efficiency + 3 explosiveness + 4 best call. It grades the CALL, not the luck of one rep.
   - report(log): fixed-format end of drill summary.

   Every number below marked STARTER is a first estimate from the Call It design talk (Dec 11 2026), not measured.
   The scheme table (ROUTE_COV) is global football geometry, the same for every program; edit it here.
   Efficiency and explosive follow the Almanac's rules (1st: 4 yds or the distance if shorter; 2nd: half; 3rd/4th: all;
   explosive: the program's threshold, 15 by default). */
(function(root){
'use strict';
var CI={VER:1};

/* ---- standard concepts. These are the same keys suite/lab.html animates (readPlay / routes). ---- */
CI.NAMES={mesh:'Mesh',verts:'Verticals',cross:'Cross',sail:'Sail',postspike:'Post-spike',shock:'Shock',flood:'Flood',hitch:'Hitch',slant:'Slant',speed:'Speed out',bubble:'Bubble screen',
  iz:'Inside zone',wz:'Wide zone',power:'Power',gy:'Gap run',gt:'Counter',sweep:'Sweep',sneak:'QB sneak',other:'Other'};
CI.COVNAME={c0:'Cover 0',c1:'Cover 1',c2:'Cover 2',c3:'Cover 3',c4:'Quarters'};
var RUNS=['iz','wz','power','gy','gt','sweep','sneak'],PASSES=['mesh','verts','cross','sail','postspike','shock','flood','hitch','slant','speed','bubble'];
var QUICK={mesh:1,hitch:1,slant:1,speed:1,bubble:1};
var DEPTH={bubble:'s',hitch:'s',speed:'s',slant:'s',mesh:'m',cross:'m',sail:'m',shock:'m',flood:'d',verts:'d',postspike:'d'};   /* STARTER: how far downfield a concept usually works */            /* gets rid of the ball fast: pressure hurts it less */
/* route families a concept uses (what the routes are, not who runs them) */
var CONFAM={mesh:['cross','cross','cross','vert'],verts:['vert','vert','vert','vert'],cross:['vert','curl','cross','out','out'],sail:['vert','curl','out','out'],
  postspike:['vert','flat'],shock:['curl','vert'],flood:['vert','out','vert'],hitch:['curl'],slant:['slant'],speed:['out'],bubble:['flat']};
/* shape names in lab.html SHAPES -> family */
CI.FAM={go:'vert',seam:'vert',post:'vert',postsp:'vert',dig:'cross',crossd:'cross',under:'cross',over:'cross',curl:'curl',hitch:'curl',out:'out',deepout:'out',speed:'out',slant:'slant',bubble:'flat',spike:'flat',stalk:'flat'};
CI.FAMNAME={vert:'deep routes',cross:'crossers',curl:'curls',out:'out routes',slant:'slants',flat:'the flat'};

/* ---- STARTER scheme table: how a route family does against each coverage, -2 (covered) to +2 (open).
   Global, not per program. Cover 3 matches the Dec 11 example: vertical covered, out open. Refine with Noah. ---- */
CI.ROUTE_COV={
  vert: {c0:2,c1:-1,c2:0, c3:-2,c4:-2},
  cross:{c0:1,c1:2, c2:2, c3:1, c4:1},
  curl: {c0:1,c1:0, c2:1, c3:1, c4:1},
  out:  {c0:1,c1:0, c2:-2,c3:2, c4:1},
  slant:{c0:2,c1:1, c2:1, c3:0, c4:1},
  flat: {c0:0,c1:1, c2:-1,c3:1, c4:1}};
CI.RUN_COV={c0:-1,c1:-1,c2:1,c3:0,c4:1};                         /* STARTER: one-high looks bring an extra man in the box; two-high lightens it */

/* ---- STARTER generic rates: [efficient, explosive] by play type and down & distance. Not measured. ---- */
CI.BASE={
 run:{'1':[.46,.05],'2s':[.60,.04],'2m':[.47,.05],'2l':[.30,.05],'3s':[.58,.03],'3m':[.34,.04],'3l':[.16,.04],'4s':[.55,.03],'4l':[.14,.03]},
 pass:{'1':[.46,.11],'2s':[.52,.10],'2m':[.46,.11],'2l':[.36,.12],'3s':[.50,.08],'3m':[.42,.10],'3l':[.27,.11],'4s':[.46,.07],'4l':[.24,.10]}};
var PRIOR=8;                                                      /* similar plays needed before a program's data is trusted over the generic numbers */

var clamp=function(x,a,b){return Math.max(a,Math.min(b,x))};
CI.ddKey=function(dn,d){if(dn===1)return'1';var b=d<=3?'s':d<=6?'m':'l';if(dn===2)return'2'+b;if(dn===3)return'3'+b;return d<=3?'4s':'4l'};
CI.ddLabel=function(dn,d){var k=CI.ddKey(dn,d);return k==='1'?'1st down':({s:'short',m:'medium',l:'long'}[k[1]])+' '+(['','','2nd','3rd','4th'][dn])+' down'};
CI.effT=function(dn,d){return dn===1?(d>=10?4:d):dn===2?d/2:d};
CI.effOK=function(dn,d,gain,td){return!!td||gain>=CI.effT(dn,d)};

/* ---- coverage name from a scout or the app's shell word -> c0..c4 (or null) ---- */
CI.covKey=function(s){s=String(s||'').toUpperCase();if(!s.trim())return null;
 if(/COVER ?0|\bC0\b|\bZERO\b/.test(s))return'c0';
 if(/QUARTERS?|COVER ?4|\bC4\b|\bPALMS\b|\bCARDS\b|\bMATCH\b/.test(s))return'c4';
 if(/COVER ?2|\bC2\b|TAMPA|TWO.?HIGH|\b2.?MAN\b/.test(s))return'c2';
 if(/COVER ?3|\bC3\b|\bSKY\b|\bCLOUD\b|BUZZ|\bTHREE\b|\bROTATE/.test(s))return'c3';
 if(/COVER ?1|\bC1\b|ROBBER|\bMAN\b|\bFREE\b|SINGLE.?HIGH/.test(s))return'c1';
 return null};

/* ---- reading a typed call ---- */
CI.scan=function(str){var s=' '+String(str||'').toLowerCase().replace(/[^a-z0-9]+/g,' ')+' ',has=function(r){return r.test(s)};
 if(has(/ post spike /))return{t:'pass',key:'postspike'};
 if(has(/ mesh /))return{t:'pass',key:'mesh'};
 if(has(/ (verts|verticals?|vertical|four verts?|4 verts?) /))return{t:'pass',key:'verts'};
 if(has(/ (cross|crosses|shallow) /))return{t:'pass',key:'cross'};
 if(has(/ sail /))return{t:'pass',key:'sail'};
 if(has(/ flood /))return{t:'pass',key:'flood'};
 if(has(/ shock /))return{t:'pass',key:'shock'};
 if(has(/ slant /))return{t:'pass',key:'slant'};
 if(has(/ (speed out|speed) /))return{t:'pass',key:'speed'};
 if(has(/ (bubble|screen|tunnel) /))return{t:'pass',key:'bubble'};
 if(has(/ hitch /))return{t:'pass',key:'hitch'};
 if(has(/ (qb sneak|sneak) /))return{t:'run',key:'sneak'};
 if(has(/ (wide zone|outside zone|stretch) /))return{t:'run',key:'wz'};
 if(has(/ (zone|inside zone|dive|draw|iso) /))return{t:'run',key:'iz'};
 if(has(/ (power) /))return{t:'run',key:'power'};
 if(has(/ (counter|trap) /))return{t:'run',key:'gt'};
 if(has(/ (sweep|toss) /))return{t:'run',key:'sweep'};
 return null};
CI.read=function(call,terms){var r=CI.scan(call);if(r)return r;
 var w=String(call||'').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean),best=null;
 (terms||[]).forEach(function(t){if(!t||!t.name||['run','pass','oneword','screen'].indexOf(t.type)<0)return;
  var names=[t.name].concat(t.aliases||[]);
  names.forEach(function(nm){var p=String(nm).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);if(!p.length)return;
   for(var i=0;i+p.length<=w.length;i++){var ok=true;for(var j=0;j<p.length;j++)if(w[i+j]!==p[j]){ok=false;break}
    if(ok&&(!best||p.length>best.n))best={n:p.length,t:t}}})});
 if(!best)return null;var t=best.t,txt=((t.meaning&&(typeof t.meaning==='string'?t.meaning:t.meaning.text))||'')+' '+t.name,k=CI.scan(txt);
 if(k)return{t:k.t,key:k.key,term:t.name};
 var ty=t.type==='run'?'run':t.type==='pass'||t.type==='screen'?'pass':(t.ow&&(t.ow.t==='run'||t.ow.t==='pass'))?t.ow.t:null;
 return ty?{t:ty,key:'other',term:t.name}:null};

/* ---- the program's own logged plays (Almanac) -> rows ---- */
CI.fromAlmanac=function(A,terms){var out=[];if(!A||!A.games)return out;var L=A.lists||{},eR=L.expRun||15,eP=L.expPass||15;
 A.games.forEach(function(g){if(!g||g.blank)return;(g.plays||[]).forEach(function(p){
  if(!p||p.k&&p.k!=='p'||(p.ptype!=='run'&&p.ptype!=='pass')||p.result==='PEN')return;
  var dn=+p.down,d=+p.dist,gain=+p.gain;if(!(dn>=1&&dn<=4)||isNaN(d)||isNaN(gain))return;
  var txt=[p.call,p.owc].filter(Boolean).join(' '),k=CI.read(txt,terms),key=k&&k.t===p.ptype?k.key:'other';
  out.push({type:p.ptype,key:key,dn:dn,dist:d,dk:CI.ddKey(dn,d),eff:CI.effOK(dn,d,gain,p.td)?1:0,exp:gain>=(p.ptype==='run'?eR:eP)?1:0})})});
 return out};

/* ---- rates for a call in a situation ---- */
function adv(type,key,cov){if(!cov)return 0;
 if(type==='run')return key==='sneak'?0:CI.RUN_COV[cov]||0;
 var f=CONFAM[key];if(!f)return 0;var v=f.map(function(x){return CI.ROUTE_COV[x][cov]}),mx=Math.max.apply(null,v),mean=v.reduce(function(a,b){return a+b},0)/v.length;
 return .6*mx+.4*mean}
CI.advOf=adv;
function pool(rows,type,dk,key){var n=0,e=0,x=0;(rows||[]).forEach(function(r){if(r.type!==type||r.dk!==dk||(key&&r.key!==key))return;n++;e+=r.eff;x+=r.exp});return{n:n,eff:n?e/n:0,exp:n?x/n:0}}
CI.rates=function(c){var type=c.type,key=c.key,g=CI.BASE[type][CI.ddKey(c.dn,c.dist)],eff=g[0],exp=g[1],n=0,basis='generic estimates',
  rows=c.rows||null;
 if(rows&&rows.length){var pb=pool(rows,type,CI.ddKey(c.dn,c.dist),null);if(pb.n){var w=pb.n/(pb.n+PRIOR);eff=eff+(pb.eff-eff)*w;exp=exp+(pb.exp-exp)*w;n=pb.n;basis=pb.n+' of your logged '+type+'s in this spot'}
  if(key&&key!=='other'){var pa=pool(rows,type,CI.ddKey(c.dn,c.dist),key);if(pa.n){var w2=pa.n/(pa.n+PRIOR);eff=eff+(pa.eff-eff)*w2;exp=exp+(pa.exp-exp)*w2;n=pa.n;basis=pa.n+' of your logged '+(CI.NAMES[key]||key)+' plays in this spot'}}}
 var limited=!(n>=PRIOR);if(rows&&rows.length&&n&&limited)basis+=' (limited data)';
 var a=adv(type,key,c.cov),r=c.team||null;
 if(type==='run'){eff+=.04*a;exp+=.01*a;if(r)eff+=.03*(((r[5]||3)+(r[6]||3))/2-3);
  if(key==='sneak'){if(c.dist<=2){eff=.72;exp=.01}else{eff*=.3;exp=0}}
  if(c.blitz){eff-=.02;exp+=.01}}
 else{eff+=.05*a;exp+=.02*a;if(r)eff+=.03*(((r[0]||3)+(r[2]||3)+(r[3]||3))/3-3);
  var dp=DEPTH[key];if(dp==='s'&&c.dist>=7){var m=c.dn>=3?(key==='bubble'?.4:.6):.85;eff*=m;exp*=.5}else if(dp==='d'&&c.dist<=3)eff*=.85;
  if(c.blitz){if(QUICK[key]){eff+=.03}else{eff-=.03;exp+=.02}}}
 eff=clamp(eff,.03,.9);exp=clamp(exp,0,Math.min(.4,eff));
 return{eff:eff,exp:exp,n:n,limited:limited,basis:basis,adv:a}};
CI.score=function(r){return r.eff+.5*r.exp};

/* ---- grade: 3 efficiency + 3 explosive + 4 best call. Efficiency and explosive points are measured against the generic
   rate for that down and distance, so a call in a hard spot is not marked down for the spot. ---- */
CI.grade=function(c,candidates){var r=CI.rates(c),g=CI.BASE[c.type][CI.ddKey(c.dn,c.dist)];
 var effP=3*clamp(r.eff/(1.2*g[0]),0,1),expP=3*clamp(r.exp/(1.6*g[1]),0,1),list=[],seen={};
 (candidates||[]).concat([{type:c.type,key:c.key}]).forEach(function(k){var id=k.type+':'+k.key;if(seen[id]||k.key==='other'&&id!==c.type+':'+c.key)return;seen[id]=1;
  if(k.key==='sneak'&&c.dist>2)return;var rr=CI.rates({type:k.type,key:k.key,dn:c.dn,dist:c.dist,cov:c.cov,blitz:c.blitz,team:c.team,rows:c.rows});list.push({type:k.type,key:k.key,r:rr,s:CI.score(rr)})});
 var mine=CI.score(r),best=list.reduce(function(a,b){return b.s>a.s?b:a},{s:-1}),worst=list.reduce(function(a,b){return b.s<a.s?b:a},{s:9});
 if(mine>best.s){best={type:c.type,key:c.key,r:r,s:mine}}
 var bestP=best.s-worst.s<.005?4:4*clamp((mine-worst.s)/(best.s-worst.s),0,1),total=effP+expP+bestP;
 return{rates:r,eff:effP,exp:expP,best:bestP,total:total,grade:clamp(Math.round(total),1,10),bestCall:best,isBest:bestP>=3.95}};

CI.pct=function(x){return Math.round(100*x)+'%'};

/* ---- draw one play ---- */
var expo=function(rnd,m){return Math.floor(-Math.log(1-rnd()*.999)*m)};
CI.BAD=['a dropped ball or bobbled exchange','a missed block','holding on the offense (-10)','false start (-5)','a poor throw or missed read by the QB'];
CI.play=function(c,rnd){rnd=rnd||Math.random;var type=c.type,key=c.key,r=CI.rates(c),togo=c.togo==null?99:c.togo,
  expT=c.expT||15,effT=Math.ceil(CI.effT(c.dn,c.dist)),team=c.team||null,blitz=!!c.blitz,cov=c.cov;
 var out={target:'',result:'',yards:0,out_of_bounds:false,description:'',key:key,type:type,cov:cov,rates:r,bad:c.bad||null};
 var off=c.receivers||[],back=c.back||'T';
 /* penalties from execution come first and do not depend on the call */
 if(c.bad&&/holding/.test(c.bad)){out.result='penalty';out.yards=-10;out.description='Holding on the offense. Ten yards back, same down.';return out}
 if(c.bad&&/false start/.test(c.bad)){out.result='penalty';out.yards=-5;out.description='False start on the offense. Five yards back, same down.';return out}
 var lbl=CI.NAMES[key]||'the call';
 if(type==='run'){var carrier=key==='sneak'?'Q':back;out.target=carrier;
  var u=rnd(),y,res='run';
  if(c.bad&&/dropped/.test(c.bad)){y=-2;out.description=carrier+' bobbles the exchange and falls on it for '+(-y)+' lost.'}
  else{
   if(u<r.exp){y=expT+expo(rnd,5)}
   else if(u<r.eff){var hi=Math.max(effT,expT-1);y=effT+Math.floor(Math.pow(rnd(),1.4)*(hi-effT+1))}
   else{var v=rnd();y=v<.15?-(1+Math.floor(rnd()*3)):Math.floor(rnd()*Math.max(1,effT));
    if(rnd()<(blitz?.017:.012)){res='fumble'}}
   if(c.bad&&/missed block/.test(c.bad))y=Math.min(y,1)}
  y=Math.min(y,togo);out.result=res;out.yards=res==='fumble'?Math.min(y,0):y;
  if(!out.description){out.description=res==='fumble'?carrier+' fumbles on the '+lbl.toLowerCase()+' and the defense jumps on it.':
   y>=togo?carrier+' takes the '+lbl.toLowerCase()+' all the way in.':y>=expT?carrier+' bursts through on the '+lbl.toLowerCase()+' for '+y+'.':y>0?carrier+' carries the '+lbl.toLowerCase()+' for '+y+'.':y===0?carrier+' is stopped at the line.':carrier+' is tackled behind the line for '+(-y)+' lost.'}
  out.out_of_bounds=key==='sweep'&&rnd()<.25&&y>0;return out}
 /* pass: pick the read. Receivers carry their route family; the one the coverage leaves most open is thrown to most often. */
 var choices=off.map(function(p){var fam=p.fam||null,a=fam&&cov?CI.ROUTE_COV[fam][cov]:0;return{n:p.n,shape:p.shape||'',fam:fam,a:a,s:a+rnd()*2.6}});
 var pick=choices.length?choices.reduce(function(a,b){return b.s>a.s?b:a}):{n:'X',shape:'',fam:null,a:0};
 out.target=pick.n;out.route=pick.shape;out.open=pick.a;
 var base=adv(type,key,cov),d=(pick.fam?pick.a:base)-base,eff=clamp(r.eff+.04*d,.03,.9),exp=clamp(r.exp+.015*d,0,Math.min(.4,eff));
 var quick=!!QUICK[key],ps=(.05+(blitz?(quick?.02:.06):0))*(quick?.5:1)-.01*(((team&&team[6])||3)-3),pi=.025+(pick.a<=-2?.03:0)+(blitz?.01:0)-.006*(((team&&team[0])||3)-3);
 ps=clamp(ps,.01,.2);pi=clamp(pi,.008,.12);
 var cap=Math.max(0,(1-eff)*.7);if(ps+pi>cap){var f=cap/(ps+pi);ps*=f;pi*=f}
 var rest=Math.max(0,(1-eff)-ps-pi),pInc=.6*rest;
 var bad=c.bad||'',u=rnd(),y=0,res='complete',route=pick.shape||'route';
 if(/dropped|poor throw/.test(bad)){res='incomplete';y=0}
 else if(/missed block/.test(bad)){res='sack';y=-(3+Math.floor(rnd()*6))}
 else if(u<exp){y=expT+expo(rnd,6);if(pick.fam==='vert')y+=3}
 else if(u<eff){var hi=Math.max(effT,expT-1);y=effT+Math.floor(Math.pow(rnd(),1.4)*(hi-effT+1))}
 else{var v=u-eff;if(v<ps){res='sack';y=-(3+Math.floor(rnd()*7))}else if(v<ps+pi){res='interception';y=0}else if(v<ps+pi+pInc){res='incomplete';y=0}else{y=Math.floor(rnd()*Math.max(1,effT))}}
 y=Math.min(y,togo);out.result=res;out.yards=y;
 var who=pick.n,covTxt=cov?CI.COVNAME[cov]:'their coverage',note=pick.fam&&cov?(pick.a>=2?' '+CI.FAMNAME[pick.fam][0].toUpperCase()+CI.FAMNAME[pick.fam].slice(1)+' were open against '+covTxt+'.':pick.a<=-2?' '+CI.FAMNAME[pick.fam][0].toUpperCase()+CI.FAMNAME[pick.fam].slice(1)+' were covered by '+covTxt+'.':''):'';
 if(res==='complete'){out.description=(y>=togo?'Q hits '+who+' for the touchdown.':y>=expT?'Q hits '+who+' on the '+route+' for a big '+y+'.':'Q hits '+who+' on the '+route+' for '+y+'.')+note;out.out_of_bounds=(pick.fam==='out'||pick.fam==='flat')&&rnd()<.3}
 else if(res==='incomplete'){out.description=(/dropped/.test(bad)?'Q throws on time to '+who+' but it is dropped.':/poor throw/.test(bad)?'Q misses '+who+' on a poor throw.':'Q throws to '+who+' and it falls incomplete.')+note;out.out_of_bounds=false}
 else if(res==='sack'){out.target='Q';out.description='Q is sacked for '+(-y)+'.'+(blitz?' The pressure got home.':'')}
 else{out.description='Q throws for '+who+' and the defense comes down with it.'+note}
 return out};

/* ---- end of drill report. plays = G.log entries with grade, yards, call, down, dist, why, better, key, type ---- */
CI.report=function(log){var p=(log||[]).filter(function(e){return e.grade});if(!p.length)return'';
 var avg=p.reduce(function(a,e){return a+e.grade},0)/p.length,sorted=p.slice().sort(function(a,b){return b.grade-a.grade}),
  runs=p.filter(function(e){return e.type==='run'}).length,passes=p.filter(function(e){return e.type==='pass'}).length,
  nb=Math.min(2,Math.ceil(p.length/2)),best=sorted.slice(0,nb),low=sorted.slice(nb).slice(-2).reverse();
 var line=function(e){return e.call+' ('+ordn(e.down)+' & '+e.dist+'): '+e.grade+'/10, '+(e.yards>0?'+':'')+e.yards+' yards'};
 var o='Highs\n'+best.map(function(e){return'- '+line(e)}).join('\n')+'\n\nLows\n'+(low.length?low.map(function(e){return'- '+line(e)+(e.better?'. Better: '+e.better:'')}).join('\n'):'- None this drill.')+
  '\n\nTendencies\n- '+p.length+' calls: '+runs+' run, '+passes+' pass. Average call grade '+avg.toFixed(1)+'/10.';
 var cnt={};p.forEach(function(e){var k=(e.key&&e.key!=='other'?CI.NAMES[e.key]:e.call);cnt[k]=(cnt[k]||0)+1});
 var top=Object.keys(cnt).sort(function(a,b){return cnt[b]-cnt[a]})[0];if(top&&cnt[top]>=3)o+='\n- You called '+top+' '+cnt[top]+' times.';
 var third=p.filter(function(e){return e.down>=3}),thirdAvg=third.length?third.reduce(function(a,e){return a+e.grade},0)/third.length:null;
 if(thirdAvg!=null)o+='\n- 3rd and 4th down calls averaged '+thirdAvg.toFixed(1)+'/10 ('+third.length+(third.length===1?' call':' calls')+').';
 var worst=sorted[sorted.length-1],tip=worst&&worst.better?'Your lowest call was '+worst.call+' on '+ordn(worst.down)+' & '+worst.dist+'. Better: '+worst.better+'.':'Keep the same process on the next drill.';
 return o+'\n\nOne thing to work on\n- '+tip};
function ordn(n){return['','1st','2nd','3rd','4th'][n]||n}

root.CALLIT=CI;
})(typeof window!=='undefined'?window:globalThis);
