/* GPA Sindh STAGE 38 (2026-12-19).
   Stage37 cloud diag: step37-enter-start, then crash before
   step37-init-start. Local matched 1920x959 Very High enters:
   ensureSave/bindControls ~0ms, WebGL2 context 46ms, so the
   blocking call is not proven locally; cloud GPU/context or
   beacon loss in the first sync chunk remains possible.
   This stage: (1) finer beacons around every global call
   enterWorld makes before initThree (ensureSave, __gpaStage,
   bindControls), around initThree, canvas getContext and the
   WebGLRenderer constructor; (2) entry drawing buffer capped
   to ~960x540 (pixelRatio<=0.5, setSize capped) until world
   is done + 900 frames, then saved tier restored; shadows
   already off in initThree; (3) renderer creation deferred
   behind a paint+timer yield; (4) if WebGL construction
   throws, one retry at 640x360 with default power preference
   instead of dying. P92/bullets STAY. */
(function(){
'use strict';
if(window.__gpaStage38)return;
var diag=window.__gpaStage38={version:1,frames:0,restored38:false};
function beacon(step,extra){
 try{if(window.__gpaStage36&&window.__gpaStage36.send)
  window.__gpaStage36.send(step,extra||{});}catch(e){}
 try{localStorage.setItem('gpa_diag38',JSON.stringify({
  t:Date.now(),last:step,world:!!window._worldDone,
  restored:!!diag.restored38}));}catch(e){}
}
function yieldPaint(pct,label){
 try{if(typeof __gpaSetBar==='function')__gpaSetBar(pct,label);}catch(e){}
 return new Promise(function(res){
  var done=false,fin=function(){if(!done){done=true;res();}};
  try{requestAnimationFrame(function(){setTimeout(fin,0);});}catch(e){}
  setTimeout(fin,150);
 });
}
function wrapFn(name,before,after){
 try{
  var orig=window[name];
  if(typeof orig!=='function'||orig._stage38)return;
  var w=function(){
   if(before)before.apply(this,arguments);
   var r=orig.apply(this,arguments);
   if(after){
    if(r&&r.then)r.then(function(v){after(v);},
     function(e){beacon('step38-'+name+'-err',
      {msg:String(e&&e.message||e).slice(0,120)});});
    else after(r);
   }
   return r;
  };
  w._stage38=true;
  for(var k in orig)w[k]=orig[k];
  window[name]=w;
  try{eval(name+'=w');}catch(e){}
 }catch(e){diag['wrap_'+name]=String(e);}
}
/* finer beacons inside enterWorld's first chunk */
wrapFn('ensureSave',function(){beacon('step38-ensureSave');},
 function(){beacon('step38-ensureSave-done');});
wrapFn('bindControls',function(){beacon('step38-bindControls');},
 function(){beacon('step38-bindControls-done');});
wrapFn('__gpaStage',function(pct,id){
 beacon('step38-stage',{pct:pct,id:String(id||'')});},null);
/* enter/init wrappers outside Stage37's, with timer yields */
try{
 if(typeof enterWorld==='function'&&!enterWorld._stage38){
  var origEnter=enterWorld;
  var enter38=async function(){
   beacon('step38-enter-start',{vw:innerWidth,vh:innerHeight});
   await yieldPaint(36,'Opening the world…');
   beacon('step38-enter-call');
   var r=await origEnter.apply(this,arguments);
   beacon('step38-enter-done');
   return r;
  };
  enter38._stage38=true;enterWorld=enter38;window.enterWorld=enter38;
 }
}catch(e){diag.enterErr38=String(e);}
try{
 if(typeof initThree==='function'&&!initThree._stage38){
  var origInit=initThree;
  var init38=async function(){
   beacon('step38-init-start');
   await yieldPaint(39,'Starting 3D (safe mode)…');
   await new Promise(function(r){setTimeout(r,50);});
   beacon('step38-init-call');
   var r=await origInit.apply(this,arguments);
   beacon('step38-init-done');
   return r;
  };
  init38._stage38=true;initThree=init38;window.initThree=init38;
 }
}catch(e){diag.initErr38=String(e);}
/* canvas getContext beacon (WebGL context creation) */
try{
 var origGC=HTMLCanvasElement.prototype.getContext;
 if(!origGC._stage38){
  var gc38=function(type){
   var isGL=String(type).indexOf('webgl')===0;
   if(isGL)beacon('step38-getContext',{type:String(type),
    cw:this.width,ch:this.height});
   var t=Date.now();
   var r=origGC.apply(this,arguments);
   if(isGL)beacon('step38-getContext-done',
    {ok:!!r,ms:Date.now()-t});
   return r;
  };
  gc38._stage38=true;
  HTMLCanvasElement.prototype.getContext=gc38;
 }
}catch(e){diag.gcErr38=String(e);}
/* renderer: capped entry buffer + construction fallback */
try{
 if(window.THREE&&THREE.WebGLRenderer&&!THREE.WebGLRenderer._stage38){
  var OrigR=THREE.WebGLRenderer;
  var WrappedR=function(opts){
   opts=Object.assign({},opts||{},{antialias:false,
    powerPreference:'low-power',
    failIfMajorPerformanceCaveat:false});
   beacon('step38-renderer-ctor',
    {cw:opts.canvas?opts.canvas.width:null,
     ch:opts.canvas?opts.canvas.height:null});
   var r;
   try{r=new OrigR(opts);}
   catch(e1){
    beacon('step38-renderer-retry',
     {msg:String(e1&&e1.message||e1).slice(0,120)});
    if(opts.canvas){opts.canvas.width=640;opts.canvas.height=360;}
    r=new OrigR(Object.assign({},opts,
     {powerPreference:'default'}));
   }
   beacon('step38-renderer-made');
   diag.renderer38=r;
   var origSetSize=r.setSize.bind(r);
   var origSetPR=r.setPixelRatio.bind(r);
   var origGetPR=r.getPixelRatio.bind(r);
   diag.origPR38=null;
   r.setPixelRatio=function(pr){
    if(!diag.restored38){
     if(diag.origPR38===null)diag.origPR38=pr;
     return origSetPR(Math.min(pr,0.5));
    }
    return origSetPR(pr);
   };
   r.setSize=function(w,h,updateStyle){
    /* buffer cap is via pixelRatio<=0.5 above (1920x959 ->
       ~960x480 drawing buffer); do not also shrink CSS size */
    if(!diag.restored38)
     beacon('step38-setSize',{w:w,h:h,pr:origGetPR()});
    return origSetSize(w,h,updateStyle);
   };
   try{origSetPR(Math.min(origGetPR(),0.5));}catch(e){}
   try{if(r.shadowMap)r.shadowMap.enabled=false;}catch(e){}
   return r;
  };
  WrappedR.prototype=OrigR.prototype;WrappedR._stage38=true;
  THREE.WebGLRenderer=WrappedR;diag.wrapped38=true;
 }
}catch(e){diag.rendererErr38=String(e);}
/* restore saved tier after world done + 900 frames */
(function count38(){
 diag.frames++;
 if(!diag.restored38&&diag.frames>=900&&window._worldDone){
  diag.restored38=true;
  try{
   var r=diag.renderer38;
   if(r){
    if(diag.origPR38)r.setPixelRatio(diag.origPR38);
    r.setSize(window.innerWidth,window.innerHeight);
   }
  }catch(e){}
  beacon('step38-restored');
 }
 if(diag.frames<6000)requestAnimationFrame(count38);
})();
beacon('step38-loaded');
})();
