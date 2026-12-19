/* GPA Sindh STAGE 37 (2026-12-19, diag-proven target).
   Stage36 beacon from the cloud browser: Continue click,
   getsession 200 in 2.1s, heap 29MB, then NO heartbeat and
   NO progress-40 — the tab dies inside enterWorld's first
   synchronous chunk (renderer creation / first render),
   before the first build yield. Cloud reports cores=6,
   deviceMemory=8, so Stage35's weak-device detection was
   false and the desktop Very High tier ran (antialias on,
   high-performance, pixelRatio 1.5, far 1750).
   Fix only that proven window, for EVERY first entry:
   safe renderer (antialias off, low-power, pixelRatio
   <=0.75, far <=520 until 600 frames + worldDone, then
   restore saved tier), enterWorld/initThree/buildRealMap
   wrapped with progress paints + frame yields between
   steps, first animate deferred one frame, minimap held
   until worldDone+30s. Stage36 diag retained and fed
   step37 beacons. P92/bullets STAY. */
(function(){
'use strict';
if(window.__gpaStage37)return;
var diag=window.__gpaStage37={version:1,frames:0,safe37:true};
function beacon(step,extra){
 try{if(window.__gpaStage36&&window.__gpaStage36.send)
  window.__gpaStage36.send(step,extra||{});}catch(e){}
 try{localStorage.setItem('gpa_diag37',JSON.stringify({
  t:Date.now(),frames:diag.frames,restored:!!diag.restored37,
  world:!!window._worldDone,last:step}));}catch(e){}
}
function paint(pct,label){
 try{if(typeof __gpaSetBar==='function')__gpaSetBar(pct,label);}catch(e){}
 return new Promise(function(res){
  var done=false,fin=function(){if(!done){done=true;res();}};
  try{requestAnimationFrame(function(){
   requestAnimationFrame(function(){setTimeout(fin,0);});});}catch(e){}
  setTimeout(fin,120);
 });
}
/* 1. Safe first-entry renderer for all devices */
try{
 if(window.THREE&&THREE.WebGLRenderer&&!THREE.WebGLRenderer._stage37){
  var Orig=THREE.WebGLRenderer;
  var Wrapped=function(opts){
   opts=Object.assign({},opts||{},
    {antialias:false,powerPreference:'low-power'});
   var r=new Orig(opts);
   var origRender=r.render.bind(r),origPR=null,origFar=null;
   r.render=function(scene,camera){
    try{
     if(!diag.restored37){
      if(origPR===null){
       try{origPR=r.getPixelRatio();}catch(e){origPR=1;}
       origFar=camera?camera.far:null;diag.origPR37=origPR;diag.origFar37=origFar;
       try{r.setPixelRatio(Math.min(origPR,0.75));}catch(e){}
       beacon('step37-first-render',{pr:origPR,far:origFar});
      }
      diag.frames++;
      if(camera&&origFar&&camera.far>520){
       camera.far=520;camera.updateProjectionMatrix();}
      if(diag.frames>=600&&window._worldDone){
       if(camera&&origFar){camera.far=origFar;
        camera.updateProjectionMatrix();}
       try{r.setPixelRatio(origPR);}catch(e){}
       diag.restored37=true;beacon('step37-restored');
      }
     }
    }catch(e){diag.renderErr37=String(e);}
    return origRender(scene,camera);
   };
   return r;
  };
  Wrapped.prototype=Orig.prototype;Wrapped._stage37=true;
  THREE.WebGLRenderer=Wrapped;diag.wrapped37=true;
 }
}catch(e){diag.wrapErr37=String(e);}
/* 2. Chunk enterWorld: paints + yields before the sync chunk */
try{
 if(typeof enterWorld==='function'&&!enterWorld._stage37){
  var origEnter=enterWorld;
  var enter37=async function(){
   beacon('step37-enter-start');
   await paint(36,'Opening the world…');
   await paint(38,'Preparing safe entry…');
   beacon('step37-enter-call');
   var r=await origEnter.apply(this,arguments);
   beacon('step37-enter-done');
   return r;
  };
  enter37._stage37=true;
  enterWorld=enter37;window.enterWorld=enter37;
 }
}catch(e){diag.enterErr37=String(e);}
/* 3. Chunk initThree: paint before renderer creation */
try{
 if(typeof initThree==='function'&&!initThree._stage37){
  var origInit=initThree;
  var init37=async function(){
   beacon('step37-init-start');
   await paint(39,'Starting 3D (safe mode)…');
   beacon('step37-init-call');
   var r=await origInit.apply(this,arguments);
   beacon('step37-init-done');
   return r;
  };
  init37._stage37=true;
  initThree=init37;window.initThree=init37;
 }
}catch(e){diag.initErr37=String(e);}
/* 4. buildRealMap: one paint before its first chunk */
try{
 if(typeof buildRealMap==='function'&&!buildRealMap._stage37){
  var origBuild=buildRealMap;
  var build37=async function(){
   beacon('step37-build-start');
   await paint(41,'Building the world…');
   return origBuild.apply(this,arguments);
  };
  build37._stage37=true;
  buildRealMap=build37;window.buildRealMap=build37;
 }
}catch(e){diag.buildErr37=String(e);}
/* 5. First animate deferred one frame so Ready paints first */
try{
 if(typeof animate==='function'&&!animate._stage37){
  var origAnim=animate,firstAnim=true;
  var anim37=function(){
   if(firstAnim){firstAnim=false;beacon('step37-animate-first');
    var self=this,args=arguments;
    return paint(100,'Ready').then(function(){
     return origAnim.apply(self,args);});}
   return origAnim.apply(this,arguments);
  };
  anim37._stage37=true;
  animate=anim37;window.animate=anim37;
 }
}catch(e){diag.animErr37=String(e);}
/* 6. Minimap held for all until worldDone + 30s */
try{
 if(typeof drawMinimap==='function'&&!drawMinimap._stage37){
  var origMm=drawMinimap,worldAt37=0;
  var mm37=function(){
   if(window._worldDone&&!worldAt37)worldAt37=Date.now();
   if(!window._worldDone||Date.now()-worldAt37<30000){
    diag.minimapHeld37=(diag.minimapHeld37||0)+1;return;}
   return origMm.apply(this,arguments);
  };
  mm37._stage37=true;
  drawMinimap=mm37;window.drawMinimap=mm37;
 }
}catch(e){diag.mmErr37=String(e);}
/* frame counter independent of render-wrap layering */
(function count37(){
 diag.frames++;
 if(!diag.restored37&&diag.frames>=600&&window._worldDone){
  try{if(window.camera&&diag.origFar37){camera.far=diag.origFar37;
   camera.updateProjectionMatrix();}}catch(e){}
  try{if(window.renderer&&diag.origPR37)
   renderer.setPixelRatio(diag.origPR37);}catch(e){}
  diag.restored37=true;beacon('step37-restored');
 }
 if(diag.frames<5000)requestAnimationFrame(count37);
})();
beacon('step37-loaded');
})();
