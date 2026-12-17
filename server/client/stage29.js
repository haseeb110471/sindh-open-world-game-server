/* GPA Sindh STAGE 29 (2026-12-17, world build failed at 40%).
   ROOT CAUSE (reproduced locally, exact live symptom):
   Stage28 capRenderer28 wrapped renderer.setSize to call
   origPR (THREE setPixelRatio), and THREE setPixelRatio
   internally calls this.setSize() -> wrapped setSize ->
   origPR -> ... infinite recursion -> RangeError: Maximum
   call stack size exceeded inside initThree, before
   player/scene existed, so enterWorld showed
   "World build failed — 40%".
   Fix is in stage28.js (reentrancy guard). This layer is a
   safety net for a cached old stage28: it re-wraps the
   renderer constructor so every new renderer gets the same
   guard, and records diag. No timers, no scene scans.
   Bullets/P92 STAY. */
(function(){
'use strict';
var diag=window.__gpaStage29||(window.__gpaStage29={version:1});
function guard29(r){
  try{
    if(!r||r._stage29)return r;
    r._stage29=true;
    var origPR=r.setPixelRatio.bind(r);
    var origSize=r.setSize.bind(r);
    var inside=false;
    r.setPixelRatio=function(v){
      if(inside)return origPR(v);
      inside=true;
      try{return origPR(v);}finally{inside=false;}
    };
    r.setSize=function(w,h,updateStyle){
      if(inside)return origSize(w,h,updateStyle);
      inside=true;
      try{return origSize(w,h,updateStyle);}finally{inside=false;}
    };
    diag.rendererGuarded29=(diag.rendererGuarded29||0)+1;
  }catch(e){diag.err29=String(e);}
  return r;
}
try{
  if(window.THREE&&THREE.WebGLRenderer&&!THREE.WebGLRenderer._stage29){
    var Orig=THREE.WebGLRenderer;
    var Wrapped=function(opts){ return guard29(new Orig(opts)); };
    Wrapped.prototype=Orig.prototype;
    Wrapped._stage29=true;
    THREE.WebGLRenderer=Wrapped;
    diag.ctorWrapped29=true;
  }
}catch(e){diag.err29=String(e);}
})();
