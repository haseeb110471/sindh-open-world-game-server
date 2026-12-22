/* GPA Sindh STAGE 39 (2026-12-22, diagnostic/bisect ONLY).
   Stage38 cloud diag session 4d1xy8mu56vy, seq order proves:
   click -> getsession 200 (2082ms) -> ensureSave (Continue
   handler) -> __gpaStage(40,'world') -> step38-enter-start
   (seq22, heap31MB) -> NOTHING. No step38-enter-call, so the
   tab/main thread died inside Stage38's yieldPaint await
   (rAF + 150ms timer fallback) BEFORE origEnter, bindControls,
   initThree or any WebGL context. Stage37 died the same way
   after step37-enter-start. Local Stage38 opens cold at phone
   and desktop size, so no specific blocking call is proven;
   a guessed renderer fix would target code never reached.
   Bisect in ONE deploy: app.js stops injecting Stage37/38
   (their yield wrappers + renderer caps) and injects this
   file instead. Stage39 changes NO behaviour: no yields, no
   caps, no gating. It only beacons (via Stage36) around
   enterWorld/ensureSave/__gpaStage/bindControls/initThree/
   buildRealMap/animate, canvas getContext, WebGLRenderer
   construction and first render, plus a 250ms tick probe
   during entry and visibility/freeze/pagehide marks.
   Reading the result:
   - world opens        -> Stage37/38 yield/cap layers were
                           the blocker; re-add caps without
                           yields next.
   - ticks continue,    -> an async gate/yield inside the
     entry stalls          older chain (25/32) is holding.
   - ticks stop after   -> original sync chunk / WebGL
     getContext/renderer   context creation in that browser.
   - ticks stop before  -> tab/process death outside enter
     bindControls          code; capture browser console.
   P92/bullets STAY. */
(function(){
'use strict';
if(window.__gpaStage39)return;
var diag=window.__gpaStage39={version:1,ticks:0};
function beacon(step,extra){
 try{if(window.__gpaStage36&&window.__gpaStage36.send)
  window.__gpaStage36.send(step,extra||{});}catch(e){}
 try{localStorage.setItem('gpa_diag39',JSON.stringify({
  t:Date.now(),last:step,world:!!window._worldDone,
  hidden:!!document.hidden}));}catch(e){}
}
function wrapFn(name,before,after){
 try{
  var orig=window[name];
  if(typeof orig!=='function'||orig._stage39)return;
  var w=function(){
   if(before)before.apply(this,arguments);
   var r=orig.apply(this,arguments);
   if(after){
    if(r&&r.then)r.then(function(v){after(v);},
     function(e){beacon('step39-'+name+'-err',
      {msg:String(e&&e.message||e).slice(0,120)});});
    else after(r);
   }
   return r;
  };
  w._stage39=true;
  for(var k in orig)w[k]=orig[k];
  window[name]=w;
  try{eval(name+'=w');}catch(e){}
 }catch(e){diag['wrap_'+name]=String(e);}
}
/* tick probe: proves main thread + timers alive during entry */
var tickIv=null;
function startTicks39(){
 if(tickIv)return;
 var t0=Date.now();
 tickIv=setInterval(function(){
  diag.ticks++;
  beacon('step39-tick',{n:diag.ticks,
   dt:Date.now()-t0,hidden:!!document.hidden,
   building:!!window._buildingWorld});
  if(window._worldDone||diag.ticks>=40){
   clearInterval(tickIv);tickIv=null;
   beacon('step39-tick-stop',{n:diag.ticks,
    world:!!window._worldDone});
  }
 },250);
}
wrapFn('ensureSave',function(){beacon('step39-ensureSave');},
 function(){beacon('step39-ensureSave-done');});
wrapFn('bindControls',function(){beacon('step39-bindControls');},
 function(){beacon('step39-bindControls-done');});
wrapFn('__gpaStage',function(pct,id){
 beacon('step39-stage',{pct:pct,id:String(id||'')});},null);
wrapFn('initThree',function(){beacon('step39-init-start');},
 function(){beacon('step39-init-done');});
wrapFn('buildRealMap',function(){beacon('step39-build-start');},
 function(){beacon('step39-build-done');});
wrapFn('animate',function(){
 if(!diag.anim39){diag.anim39=true;beacon('step39-animate-first');}
},null);
/* enterWorld: beacon + ticks, then call through SYNCHRONOUSLY
   (no yield of our own — that is the bisect). */
try{
 if(typeof enterWorld==='function'&&!enterWorld._stage39){
  var origEnter=enterWorld;
  var enter39=function(){
   beacon('step39-enter-start',{vw:innerWidth,vh:innerHeight,
    hidden:!!document.hidden});
   startTicks39();
   var r=origEnter.apply(this,arguments);
   beacon('step39-enter-sync-returned');
   if(r&&r.then)r.then(function(){beacon('step39-enter-done');},
    function(e){beacon('step39-enter-err',
     {msg:String(e&&e.message||e).slice(0,120)});});
   return r;
  };
  enter39._stage39=true;enterWorld=enter39;window.enterWorld=enter39;
 }
}catch(e){diag.enterErr39=String(e);}
/* WebGL context + renderer construction + first render */
try{
 var origGC=HTMLCanvasElement.prototype.getContext;
 if(!origGC._stage39){
  var gc39=function(type){
   var isGL=String(type).indexOf('webgl')===0;
   if(isGL)beacon('step39-getContext',{type:String(type),
    cw:this.width,ch:this.height});
   var t=Date.now();
   var r=origGC.apply(this,arguments);
   if(isGL)beacon('step39-getContext-done',
    {ok:!!r,ms:Date.now()-t});
   return r;
  };
  gc39._stage39=true;
  HTMLCanvasElement.prototype.getContext=gc39;
 }
}catch(e){diag.gcErr39=String(e);}
try{
 if(window.THREE&&THREE.WebGLRenderer&&!THREE.WebGLRenderer._stage39){
  var OrigR=THREE.WebGLRenderer;
  var WrappedR=function(opts){
   beacon('step39-renderer-ctor',
    {cw:opts&&opts.canvas?opts.canvas.width:null,
     ch:opts&&opts.canvas?opts.canvas.height:null});
   var t=Date.now();
   var r=new OrigR(opts);
   beacon('step39-renderer-made',{ms:Date.now()-t});
   var origRender=r.render.bind(r),first=true;
   r.render=function(scene,camera){
    if(first){first=false;
     beacon('step39-first-render',
      {pr:r.getPixelRatio?r.getPixelRatio():null});
     var out=origRender(scene,camera);
     beacon('step39-first-render-done');
     return out;
    }
    return origRender(scene,camera);
   };
   return r;
  };
  WrappedR.prototype=OrigR.prototype;WrappedR._stage39=true;
  THREE.WebGLRenderer=WrappedR;diag.wrapped39=true;
 }
}catch(e){diag.rendererErr39=String(e);}
/* lifecycle marks: separate tab freeze/hide from a crash */
try{
 document.addEventListener('visibilitychange',function(){
  beacon('step39-visibility',{state:document.visibilityState});});
 document.addEventListener('freeze',function(){
  beacon('step39-freeze');});
 document.addEventListener('resume',function(){
  beacon('step39-resume');});
 window.addEventListener('pagehide',function(){
  beacon('step39-pagehide');});
}catch(e){}
beacon('step39-loaded');
})();
