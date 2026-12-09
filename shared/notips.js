/* Hide all tips: one suite-wide switch (localStorage 'suite_notips'='1'). Any line a coach can do without once
   they know the tool carries class "tip"; this hides them everywhere. Pages in other frames follow via the storage event. */
(function(){
var K='suite_notips',d=document.documentElement;
function on(){try{return localStorage.getItem(K)==='1'}catch(e){return false}}
function apply(){d.classList.toggle('notips',on())}
var s=document.createElement('style');s.textContent='.notips .tip{display:none!important}';(document.head||d).appendChild(s);
apply();addEventListener('storage',function(e){if(!e.key||e.key===K)apply()});
window.NOTIPS={get:on,set:function(v){try{if(v)localStorage.setItem(K,'1');else localStorage.removeItem(K)}catch(e){}apply()}};
})();
