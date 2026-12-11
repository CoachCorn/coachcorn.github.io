/* Mental Reps decks kept in the app (every signed-in program except Deer Creek, which stays on its Google Sheet).
   Stored on the device under reps_v1_<program>; suite/sync.js syncs one server document per deck ('reps/<id>').
   A deck: {id,name,upd,imgs:{key:svg},cards:[{id,q,a,wrong:[],back,img:key,pos,src:'gp'|'hand'}]} */
(function(root){
 const MAX=1400000;   // one deck is one server document (the server refuses more than 1.5 MB)
 const key=p=>'reps_v1_'+p;
 const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
 function load(p){let d=null;try{d=JSON.parse(localStorage.getItem(key(p)))}catch(e){}d=d||{};return{v:1,decks:d.decks||[],del:d.del||{}}}
 function save(p,db){try{localStorage.setItem(key(p),JSON.stringify(db));return true}catch(e){return false}}
 /* keep each drawing once, drop drawings no card uses */
 function imgKey(deck,svg){if(!svg)return'';deck.imgs=deck.imgs||{};for(const k in deck.imgs)if(deck.imgs[k]===svg)return k;const k=uid();deck.imgs[k]=svg;return k}
 function prune(deck){const used=new Set(deck.cards.map(c=>c.img).filter(Boolean));for(const k in deck.imgs||{})if(!used.has(k))delete deck.imgs[k]}
 const tooBig=deck=>JSON.stringify(deck).length>MAX;
 function put(p,deck){const db=load(p);prune(deck);if(tooBig(deck))return false;deck.upd=Date.now();const i=db.decks.findIndex(d=>d.id===deck.id);if(i>=0)db.decks[i]=deck;else db.decks.push(deck);delete db.del[deck.id];return save(p,db)}
 function remove(p,id){const db=load(p);db.decks=db.decks.filter(d=>d.id!==id);db.del[id]=Date.now();return save(p,db)}
 /* Gameplan > Send to Mental Reps: replaces the gameplan cards in the deck of that name and keeps the cards added by hand. */
 function send(p,name,cards){const db=load(p),n=String(name).trim().slice(0,60),old=db.decks.find(d=>d.name.toLowerCase()===n.toLowerCase());
  const deck=old?JSON.parse(JSON.stringify(old)):{id:uid(),name:n,imgs:{},cards:[]};
  deck.cards=deck.cards.filter(c=>c.src!=='gp').concat(cards.map(c=>({id:uid(),q:c.q,a:c.a,wrong:(c.wrong||[]).slice(0,3),back:c.expl||'',img:imgKey(deck,c.img),pos:'ALL',src:'gp'})));
  prune(deck);if(tooBig(deck))return{ok:false,msg:'Too many drawings for one deck. Send formation cards and call cards under two different names.'};
  return put(p,deck)?{ok:true,n:cards.length}:{ok:false,msg:'Could not save the deck: this device’s storage is full.'}}
 const src=svg=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
 root.REPS={key,uid,load,save,put,remove,send,imgKey,src};
})(window);
