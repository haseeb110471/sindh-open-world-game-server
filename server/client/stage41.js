/* GPA Sindh STAGE 41 (2026-12-29, boss phone screenshot Faisalabad).
   Flaws seen: huge black plane through player, top HUD pills
   overlapping with duplicate city/time, DRIVE shown while On foot,
   giant Marked place pill, map shows only Sindh.
   Root cause (code read): stage26 route group 'gpa-route26' has a
   dark casing ribbon width 2.3u lifted 1.15u with depthTest:false
   opacity .85 starting at the player's feet; where surface heights
   differ along the first leg it renders as a black wall/plane
   through the player. Fix: casing hidden, yellow line depthTest
   true, renderOrder normal. Pakistan map scripts are deferred by
   stage31 until after worldDone; if map opens before/without them
   only Sindh shows, so stage41 loads boundaries+map on demand and
   redraws. P92/bullets STAY. No save change. */
(function(){
'use strict';
if(window.__gpaStage41)return;
var diag=window.__gpaStage41={version:1};
function $(id){try{return document.getElementById(id);}catch(e){return null;}}
function beacon(step,extra){
 try{if(window.__gpaStage36&&window.__gpaStage36.send)
  window.__gpaStage36.send(step,extra||{});}catch(e){}
}
/* ---------- CSS: small nav pill, compact top HUD ---------- */
try{
 var css=document.createElement('style');
 css.textContent=
  '#gpaNavPill26{top:104px!important;font-size:11px!important;'+
   'padding:4px 10px!important;max-width:72vw!important;'+
   'white-space:normal!important;text-align:center!important;'+
   'border-radius:12px!important;line-height:1.25!important}'+
  '#hud .pill{font-size:11px!important;padding:4px 8px!important;'+
   'line-height:1.25!important}'+
  '@media (max-width:900px){#hud .pill{font-size:10px!important}}';
 document.head.appendChild(css);diag.css=true;
}catch(e){diag.cssErr=String(e);}
/* ---------- black plane: kill route casing, ground the line ---- */
function fixRoute41(){
 try{
  if(typeof scene==='undefined'||!scene)return;
  var g=scene.getObjectByName('gpa-route26');
  if(!g)return;
  g.children.forEach(function(o,i){
   if(!o.isMesh)return;
   var col=o.material&&o.material.color?o.material.color.getHex():null;
   if(col===0x111827){o.visible=false;diag.casingHidden=true;}
   else if(col===0xffd21f){
    o.material.depthTest=true;o.material.transparent=true;
    o.material.opacity=0.95;o.renderOrder=6;diag.lineGrounded=true;
   }
  });
 }catch(e){diag.routeErr=String(e);}
}
/* ---------- HUD: hide duplicate city/time pill ----------------- */
function fixHud41(){
 try{
  var name=$('hudName');
  var keep=name?name.closest('.pill'):null;
  document.querySelectorAll('#hud .pill, body > div').forEach(function(el){
   if(el===keep||el.id==='gpaNavPill26')return;
   var t=(el.textContent||'').trim();
   if(t.length>60)return;
   if(/^[A-Za-z ]+ • \d{1,2}:\d{2} (AM|PM)$/.test(t)){
    el.style.display='none';diag.dupPillHidden=t;
   }
  });
 }catch(e){diag.hudErr=String(e);}
}
/* ---------- DRIVE only in/near car, EXIT while driving --------- */
function fixDrive41(){
 try{
  var btn=$('btnEnter');if(!btn)return;
  var driving=(typeof inVehicle!=='undefined'&&!!inVehicle);
  if(driving){btn.style.display='';btn.innerHTML='EXIT';return;}
  var near=false;
  try{
   if(typeof player!=='undefined'&&player&&
      typeof vehicles3d!=='undefined'&&vehicles3d){
    for(var i=0;i<vehicles3d.length;i++){
     var v=vehicles3d[i];if(!v||!v.visible)continue;
     if(Math.hypot(player.position.x-v.position.x,
                   player.position.z-v.position.z)<=6){near=true;break;}
    }
   }
  }catch(e){}
  if(near){btn.style.display='';btn.innerHTML='ENTER /<br>DRIVE';}
  else btn.style.display='none';
  diag.driveNear=near;
 }catch(e){diag.driveErr=String(e);}
}
/* ---------- whole Pakistan map: load deferred scripts ---------- */
var pakLoading=false;
function loadScript41(src){
 return new Promise(function(res){
  var s=document.createElement('script');s.src=src;
  s.onload=function(){res(true);};s.onerror=function(){res(false);};
  document.head.appendChild(s);
 });
}
function ensurePakistan41(){
 try{
  if(window._pakMap){diag.pakMap=true;return;}
  if(pakLoading)return;pakLoading=true;
  var chain=Promise.resolve(true);
  if(!window.PAK_BOUNDARIES)
   chain=chain.then(function(){return loadScript41('pakistan-boundaries.js');});
  chain.then(function(){return loadScript41('pakistan-map.js');})
   .then(function(){
    pakLoading=false;diag.pakMap=!!window._pakMap;
    beacon('step41-pakmap',{ok:diag.pakMap});
    try{if(typeof drawMap==='function')drawMap();}catch(e){}
   });
 }catch(e){diag.pakErr=String(e);pakLoading=false;}
}
function mapOpen41(){
 var f=$('fullMap');return !!(f&&f.classList.contains('open'));
}
setInterval(function(){
 fixRoute41();fixHud41();fixDrive41();
 if(mapOpen41())ensurePakistan41();
},400);
ensurePakistan41();
beacon('step41-loaded');
})();
