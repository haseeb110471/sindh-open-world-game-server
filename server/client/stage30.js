/* GPA Sindh STAGE 30 (2026-12-17, live Continue crash after Stage29).
   Local preview entered the world twice, but heap was already
   326-368 MB before/at entry: index.html 17.4 MB plus ~30.6 MB of
   external scripts parse before login, the biggest being
   punjab-roads.js (18.25 MB, 343,988 segments) and
   balochistan-roads.js (4.7 MB). The cloud browser (and a phone)
   can die on that peak even though a desktop headless run survives.
   Fix: app.js rewrites the heavy province DATA tags to
   type="text/plain" data-gpa-defer, so they are not fetched/parsed
   at page load. This layer loads them sequentially, with yields,
   only when buildProject5/6 actually run (after the Sindh base
   world), and waits for worldDone first (15 s cap so a non-Sindh
   spawn, which waits for provinces, cannot deadlock).
   No timers/scans beyond one bounded wait. Bullets/P92 STAY. */
(function(){
'use strict';
var diag=window.__gpaStage30||(window.__gpaStage30={version:1,loaded:[],errors:[]});
var DEFER=['punjab-roads.js','punjab-water-polys.js','punjab-water.js',
  'balochistan-roads.js','balochistan-water-polys.js','balochistan-water.js'];
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
function loadOne(src){
  return new Promise(function(resolve){
    try{
      var s=document.createElement('script');
      s.src=src; s.async=false;
      s.onload=function(){diag.loaded.push(src);resolve(true);};
      s.onerror=function(){diag.errors.push(src);resolve(false);};
      document.head.appendChild(s);
    }catch(e){diag.errors.push(src+':'+e);resolve(false);}
  });
}
var _p=null;
function loadDeferred30(){
  if(_p)return _p;
  _p=(async function(){
    var t0=Date.now();
    while(!window._worldDone && Date.now()-t0<15000) await sleep(500);
    diag.waitedMs=Date.now()-t0;
    for(var i=0;i<DEFER.length;i++){
      await loadOne(DEFER[i]);
      await sleep(300); /* yield between big parses */
    }
    diag.done=true;
    diag.heapMB=(performance&&performance.memory)?
      Math.round(performance.memory.usedJSHeapSize/1048576):-1;
    return true;
  })();
  return _p;
}
diag.loadDeferred=loadDeferred30;
/* buildProject5/6 live inside IIFEs (not globals), but both call the
   global __gpaStep("p5RoadIndexBuild"/"p6RoadIndexBuild", ...) as
   their first step. Gate that step on the deferred data so province
   roads are never built from empty arrays. */
try{
  var origStep=window.__gpaStep;
  if(typeof origStep==='function'&&!origStep._stage30){
    var wrappedStep=function(name,fn){
      if(/^(p5|p6)RoadIndexBuild$/.test(String(name))){
        return loadDeferred30().then(function(){return origStep(name,fn);});
      }
      return origStep(name,fn);
    };
    wrappedStep._stage30=true;
    window.__gpaStep=wrappedStep;
    diag.wrappedStep=true;
  }
}catch(e){diag.errors.push('step:'+e);}
/* Province build may start minutes after entry (observed locally:
   no p5/p6 step within 3 min of worldDone), so also start the
   deferred load on our own once the world is playable. Bounded
   poll, cleared after firing or 10 minutes. */
try{
  var tries30=0;
  var iv30=setInterval(function(){
    tries30++;
    if(window._worldDone||tries30>600){
      clearInterval(iv30);
      if(window._worldDone) loadDeferred30();
    }
  },1000);
}catch(e){diag.errors.push('poll:'+e);}
/* Crash diag: remember the last page error so a failed entry can be
   read back instead of guessed at. */
try{
  window.addEventListener('error',function(ev){
    try{localStorage.setItem('gpa_last_error30',
      JSON.stringify({t:Date.now(),msg:String(ev.message||'').slice(0,300),
        src:String(ev.filename||'').slice(-60),line:ev.lineno||0}));}catch(e){}
  });
}catch(e){}
})();
