/* GPA Sindh STAGE 40 (2026-12-22, boss phone black screen).
   Diag session sthdwd1vg3j3 (TECNO CK6n, UCBrowser): world
   built to 100%, animate-first, then repeated
   "Cannot read properties of undefined (reading 'x')"
   at served index line 11363:
     CITY_POS[S.city].x  (garage-door line in animate)
   CITY_POS only holds the 20 Sindh CITIES; a save whose
   S.city is outside that list (other-province travel)
   makes animate throw EVERY frame before renderer.render
   -> black 3D screen. mapPlaceList reads cp.x the same
   way -> black map. Cloud JagguTest (Karachi) was fine.
   Fix: before animate/map/enter, if CITY_POS[S.city] is
   missing, register it at the player's position (or
   Karachi origin) so every reader gets a real point.
   City name/save untouched. P92/bullets STAY. */
(function(){
'use strict';
if(window.__gpaStage40)return;
var diag=window.__gpaStage40={version:1,repaired:null,animErr:0};
function beacon(step,extra){
 try{if(window.__gpaStage36&&window.__gpaStage36.send)
  window.__gpaStage36.send(step,extra||{});}catch(e){}
}
function repairCity(){
 try{
  var s=(typeof S!=='undefined')?S:null;
  var cp=(typeof CITY_POS!=='undefined')?CITY_POS:null;
  if(!s||!cp||!s.city||cp[s.city])return false;
  var px=0,pz=0;
  try{if(typeof player!=='undefined'&&player&&player.position){
   px=player.position.x;pz=player.position.z;}}catch(e){}
  cp[s.city]={x:px,z:pz};
  diag.repaired=String(s.city);
  beacon('step40-city-repaired',{city:String(s.city).slice(0,40)});
  return true;
 }catch(e){return false;}
}
diag.repairCity=repairCity;
function wrap(name,before){
 try{
  var orig=window[name];
  if(typeof orig!=='function')orig=eval(name);
  if(typeof orig!=='function'||orig._stage40)return;
  var w=function(){
   repairCity();
   if(before)before();
   return orig.apply(this,arguments);
  };
  w._stage40=true;
  for(var k in orig)w[k]=orig[k];
  window[name]=w;
  try{eval(name+'=w');}catch(e){}
 }catch(e){diag['wrap_'+name]=String(e);}
}
wrap('enterWorld');
wrap('initThree');
wrap('mapPlaceList');
/* animate: repair first; if a frame still throws, render
   once anyway so the screen is never left black. */
try{
 var origAnim=(typeof animate==='function')?animate:null;
 if(origAnim&&!origAnim._stage40){
  var anim40=function(){
   repairCity();
   try{return origAnim.apply(this,arguments);}
   catch(e){
    diag.animErr++;
    if(diag.animErr===1)beacon('step40-animate-err',
     {msg:String(e&&e.message||e).slice(0,120)});
    try{if(typeof renderer!=='undefined'&&renderer&&
      typeof scene!=='undefined'&&scene&&
      typeof camera!=='undefined'&&camera)
     renderer.render(scene,camera);}catch(e2){}
   }
  };
  anim40._stage40=true;
  window.animate=anim40;
  try{eval('animate=anim40');}catch(e){}
 }
}catch(e){diag.animWrapErr=String(e);}
repairCity();
beacon('step40-loaded');
})();
