/* GPA Sindh STAGE 27 (2026-12-16, world-build crash 42-74%).
   PREPARED LOCALLY ONLY — do NOT push until boss says ready for the
   approval card. Bullets/P92 STAY. Diag __gpaStage27.

   Injected TWICE by server/src/app.js:
   - phase=early, after Stage25 early and before realism/stage2..26:
     gates Stage26's own intervals (Stage25 only gated stages 2-23,
     so Stage26's DOM clock scan, ground/Box3 scan, ENTER, route and
     scene-traverse loops all ran through the world build), retires
     the old clock loops, forces Low quality BEFORE the renderer /
     world build, and caps renderer + geometry segment counts.
   - phase=late, after Stage26: chunked build yields with heap /
     long-section breathing, deferred far/decorative builders built
     in small slices after entry, crash-loop ultra-low mode, and the
     final clock authority.

   Root causes found in code:
   1. Stage26 intervals were never gated. paintClocks26 scans every
      div/span/button every 400 ms; groundWorld26 measures Box3
      bottoms; applyRoute26 and the sprite-label traverse walk the
      half-built scene — all competing with buildRealMap 42-74%.
   2. Saved Medium-Ultra quality applied before/during build:
      antialias + pixelRatio up to 2, long fog/cull/chunk radii,
      full geometry segment counts (100x100 ground plane etc.).
   3. __gpaYield was a 0 ms macrotask between giant synchronous
      sections (ground+scatter, highways, bridges, 56 historic
      places, palace+stadium+burj, services, trees): the browser
      got no real GC/compositor breathing room and memory spiked.
   4. Clocks jumped: Stage26's anchor caps elapsed at 60 s and
      never re-anchors (clock freezes, then another stage's clock
      takes over), and it checks __gpaClockJump26 while every
      travel writer sets __gpaClockJump, so legit jumps were
      refused and later adopted as a sudden jump. Stage23's clock
      is gated until world-done, then re-hooks with a stale anchor.
      Stage27 is the single continuous authority: capped catch-up
      per tick (no hang/background jump), correct explicit flag,
      save-load adoption only before entry, old clock loops retired
      and hudClock/toast writes normalized to Stage27 time.

   Entry (Stage24/25) and Stage26 fixes are preserved: Stage26
   loops are gated only until the world is done, then released
   staggered; its toast/persist/input/route/garage wraps stay. */
(function(){
'use strict';
var diag=window.__gpaStage27||(window.__gpaStage27={version:1});
var src27='';
try{src27=(document.currentScript&&document.currentScript.src)||'';}catch(e){}
var phase27=/phase=late/.test(src27)?'late':'early';
diag.phase27=phase27;
function now27(){return Date.now();}
function perf27(){
  try{return (window.performance&&performance.now)?
    performance.now():Date.now();}catch(e){return Date.now();}
}
function $(id){try{return document.getElementById(id);}catch(e){return null;}}

/* ---------- pure helpers (unit-tested in harness) ---------------- */
function fmtClock27(mins){
  mins=((Math.floor(mins)%1440)+1440)%1440;
  var h=Math.floor(mins/60),m=mins%60,ap=h>=12?'PM':'AM';
  return (h%12===0?12:h%12)+':'+String(m).padStart(2,'0')+' '+ap;
}
function signedDiff27(a,b){
  var d=((a-b)%1440+1440)%1440;
  return d>720?d-1440:d;
}
/* 1 game minute / 5 real seconds. Catch-up is capped per tick so a
   hang, background tab or long build slice can never jump the
   clock; the anchor is committed every tick, so it also never
   freezes at a 60 s cap the way Stage26's did. */
function advanceClock27(value,deltaMs){
  var d=Math.max(0,Math.min(deltaMs||0,1500));
  var v=value+d/5000,day=0;
  while(v>=1440){v-=1440;day++;}
  return {value:v,day:day};
}
function clockWrite27(cur,v,explicit,msSinceJump){
  if(typeof v!=='number'||!isFinite(v))return false;
  var diff=Math.abs(signedDiff27(v,cur));
  if(diff<0.5)return false;
  if(explicit)return diff<=240&&msSinceJump>=800;
  /* day/night/sleep buttons in project5/6 set exact times with no
     flag; tickClock +1 and save-sync echoes stay refused. */
  if((v===0||v===300||v===720)&&diff>10)return msSinceJump>=800;
  return false;
}
/* Breathing room between build sections, scaled by how long the
   last section actually ran and by JS heap pressure. */
function yieldDelay27(sectionMs,heapRatio,ultra,pct){
  var d=0;
  if(pct>=40&&pct<95)d=24;
  if(sectionMs>250)d=Math.max(d,64);
  if(sectionMs>800)d=Math.max(d,140);
  if(heapRatio>0.72)d=Math.max(d,120);
  if(heapRatio>0.85)d=Math.max(d,220);
  if(ultra)d*=2;
  return Math.min(d,300);
}
function capSeg27(v,cap){
  if(typeof v!=='number'||!isFinite(v))return v;
  return Math.max(1,Math.min(Math.floor(v),cap));
}
function shouldDefer27(dist,ultra){
  if(!isFinite(dist))return true;
  return dist>(ultra?180:420);
}
function stageFile27(stack){
  var all=String(stack||'').match(/stage\d+\.js/g)||[];
  for(var i=0;i<all.length;i++)
    if(all[i]!=='stage27.js')return all[i];
  return null;
}
var CLOCK_MARKERS27=['hookClock()','hookClock22','hookClock23',
  'paintClocks26','clockTick20','clock21.obj','clock22.value',
  'diag.clock23','fmtClock19(S.gameMin)'];
function isClockLoop27(name,src){
  if(name==='paintClocks26'||name==='clockLoop20'||
     name==='clockTick20')return true;
  var s=String(src||'');
  for(var i=0;i<CLOCK_MARKERS27.length;i++)
    if(s.indexOf(CLOCK_MARKERS27[i])>=0)return true;
  return false;
}
function raisedDelay27(delay){
  var d=(typeof delay==='number'&&delay>0)?delay:0;
  if(d<=30)return 500;
  if(d<250)return 250;
  return d;
}
diag.pure={fmtClock27:fmtClock27,signedDiff27:signedDiff27,
  advanceClock27:advanceClock27,clockWrite27:clockWrite27,
  yieldDelay27:yieldDelay27,capSeg27:capSeg27,
  shouldDefer27:shouldDefer27,stageFile27:stageFile27,
  isClockLoop27:isClockLoop27,raisedDelay27:raisedDelay27};

/* ---------- shared state ----------------------------------------- */
if(!diag._state27){
  var st25=(window.__gpaStage25&&window.__gpaStage25._state25)||null;
  diag._state27={
    rawSetInterval:(st25&&st25.rawSetInterval)||
      window.setInterval.bind(window),
    rawSetTimeout:(st25&&st25.rawSetTimeout)||
      window.setTimeout.bind(window),
    rawClearInterval:(st25&&st25.rawClearInterval)||
      window.clearInterval.bind(window),
    prevSetInterval:window.setInterval,
    prevRAF:window.requestAnimationFrame?
      window.requestAnimationFrame.bind(window):null,
    releasedAt:0,registered:0,gated:0,suppressed:0,
    clockLoopsRetired:0,queue:[],queueRunning:false,
    queueDone:0,ultra:false,savedTier:null,qualityForced:false,
    qualityRestored:false,lastYieldEnd:0,lastTick:0,
    buildPct:0,markerPct:-1,restoring:false};
}
var st27=diag._state27;
function heapRatio27(){
  try{
    var m=window.performance&&performance.memory;
    if(m&&m.jsHeapSizeLimit>0)
      return m.usedJSHeapSize/m.jsHeapSizeLimit;
  }catch(e){}
  return 0;
}
diag.heapRatio27=heapRatio27;
function sleep27(ms){
  return new Promise(function(res){
    st27.rawSetTimeout(res,Math.max(0,ms||0));});
}
diag.sleep27=sleep27;

/* Crash-loop detection: a marker left at 42-95% means the last
   attempt died during the world build -> ultra-low this time. */
try{
  var _mk=JSON.parse(localStorage.getItem('gpa_build27')||'null');
  if(_mk&&_mk.pct>=42&&_mk.pct<95&&
     now27()-(_mk.at||0)<30*60*1000){
    st27.ultra=true;diag.ultraLow27=true;
    diag.crashMarker27=_mk;
  }
}catch(e){}

/* ---------- Low quality BEFORE build ------------------------------ */
function forceLowQuality27(){
  try{
    var perf=window.__PERF;
    if(st27.savedTier==null){
      var saved=(typeof window.__GFX_SAVED!=='undefined')?
        window.__GFX_SAVED:null;
      var cur=null;
      try{cur=(typeof gfxTier!=='undefined')?gfxTier:null;}catch(e){}
      st27.savedTier=(saved!=null)?saved:
        (cur!=null?cur:0);
      diag.savedTier27=st27.savedTier;
    }
    if(perf){
      perf.pixelRatio=st27.ultra?0.75:0.9;
      perf.fogNear=90;perf.fogFar=420;perf.camFar=850;
      perf.cullDist=300;perf.chunkR=660;
      perf.trees=14;perf.streaks=8;
      /* npcs/traffic stay 32/50 on every tier (boss rule). */
    }
    try{gfxTier=0;}catch(e){}
    window.__GFX_TIER=0;
    if(typeof renderer!=='undefined'&&renderer&&
       renderer.setPixelRatio)
      renderer.setPixelRatio(st27.ultra?0.75:0.9);
    if(typeof scene!=='undefined'&&scene&&scene.fog){
      scene.fog.near=90;scene.fog.far=420;
    }
    if(typeof camera!=='undefined'&&camera){
      camera.far=850;
      if(camera.updateProjectionMatrix)
        camera.updateProjectionMatrix();
    }
    st27.qualityForced=true;diag.lowQualityBeforeBuild27=true;
  }catch(e){diag.lowQualityErr27=String(e);}
}
diag.forceLowQuality27=forceLowQuality27;

/* Renderer + geometry caps while the world builds. Antialias is a
   full-screen framebuffer; segment counts are vertex memory. Both
   are restored to the caller's choices after provinces finish. */
function building27(){
  return !window._provincesDone;
}
function installRendererCaps27(){
  try{
    if(typeof THREE==='undefined'||!THREE.WebGLRenderer||
       THREE.WebGLRenderer._stage27)return;
    var OrigRenderer=THREE.WebGLRenderer;
    var WrappedRenderer=function(opts){
      opts=Object.assign({},opts||{});
      if(building27()){
        opts.antialias=false;
        opts.stencil=false;
        opts.preserveDrawingBuffer=false;
      }
      var r=new OrigRenderer(opts);
      try{
        var origPR=r.setPixelRatio.bind(r);
        r.setPixelRatio=function(v){
          if(building27())
            v=Math.min(v||1,st27.ultra?0.75:0.9);
          return origPR(v);
        };
        if(r.shadowMap)r.shadowMap.enabled=false;
      }catch(e){}
      diag.rendererCapped27=true;
      return r;
    };
    WrappedRenderer.prototype=OrigRenderer.prototype;
    WrappedRenderer._stage27=true;
    THREE.WebGLRenderer=WrappedRenderer;
  }catch(e){diag.rendererCapErr27=String(e);}
}
function installGeometryCaps27(){
  try{
    if(typeof THREE==='undefined')return;
    var caps={
      PlaneGeometry:[2,3,50,50],
      SphereGeometry:[1,2,14,10],
      CylinderGeometry:[3,4,10,1],
      ConeGeometry:[2,3,10,1],
      CircleGeometry:[1,1,20,20],
      RingGeometry:[2,3,20,1],
      TorusGeometry:[2,3,8,20],
      IcosahedronGeometry:[1,1,1,1]
    };
    Object.keys(caps).forEach(function(name){
      var Orig=THREE[name];
      if(!Orig||Orig._stage27)return;
      var spec=caps[name];
      var Wrapped=function(){
        var args=Array.prototype.slice.call(arguments);
        if(building27()){
          var ultra=st27.ultra?0.7:1;
          args[spec[0]]=capSeg27(args[spec[0]],
            Math.max(1,Math.floor(spec[2]*ultra)));
          if(spec[1]!==spec[0])
            args[spec[1]]=capSeg27(args[spec[1]],
              Math.max(1,Math.floor(spec[3]*ultra)));
        }
        return new (Function.prototype.bind.apply(
          Orig,[null].concat(args)))();
      };
      Wrapped.prototype=Orig.prototype;
      Wrapped._stage27=true;
      THREE[name]=Wrapped;
    });
    diag.geometryCapped27=true;
  }catch(e){diag.geometryCapErr27=String(e);}
}

/* ---------- early: gate Stage26 + retire old clock loops --------- */
function gateOpen27(){
  if(st27.releasedAt)return true;
  if(window._worldDone){
    st27.releasedAt=now27();
    diag.releasedAt27=st27.releasedAt;
    return true;
  }
  return false;
}
function installIntervalGate27(){
  if(st27.intervalGate)return;st27.intervalGate=true;
  var prev=st27.prevSetInterval;
  window.setInterval=function(fn,delay){
    var args=Array.prototype.slice.call(arguments,2);
    var stack='';
    try{stack=new Error().stack||'';}catch(e){}
    var file=stageFile27(stack);
    var n=file?parseInt(file.slice(5),10):0;
    var src='';
    try{src=(typeof fn==='function')?String(fn):'';}catch(e){}
    /* Old clock authorities never run again: Stage27 owns time. */
    if(typeof fn==='function'&&n>=2&&n<=26&&
       isClockLoop27(fn.name,src)){
      st27.clockLoopsRetired++;
      diag.clockLoopsRetired27=st27.clockLoopsRetired;
      return st27.rawSetInterval(function(){},60000);
    }
    /* Stage26 loops: gate until world done, then staggered.
       Stages 2-23 are handled here too (not delegated) because
       delegating would put stage27.js in the stack Stage25 reads
       and silently ungate them; behaviour mirrors Stage25. */
    if(typeof fn==='function'&&n>=2&&n<=26&&n!==24&&n!==25){
      var index=st27.registered++;
      var raised=raisedDelay27(delay);
      var releaseDelay=(index%6)*250;
      st27.gated++;diag.gatedLoops27=st27.gated;
      var lastRun=0;
      var wrapped=function(){
        var t=now27();
        if(!gateOpen27()||t<st27.releasedAt+releaseDelay){
          st27.suppressed++;
          diag.suppressedLoops27=st27.suppressed;return;
        }
        var period=raised;
        if(!window._provincesDone&&period<250)period=250;
        if(lastRun&&t-lastRun<period){
          st27.suppressed++;
          diag.suppressedLoops27=st27.suppressed;return;
        }
        lastRun=t;
        return fn.apply(this,args);
      };
      return st27.rawSetInterval(wrapped,raised);
    }
    return prev.apply(window,[fn,delay].concat(args));
  };
  diag.intervalGate27=true;
}
function installRafGate27(){
  if(st27.rafGate||!st27.prevRAF)return;st27.rafGate=true;
  var prev=st27.prevRAF;
  window.requestAnimationFrame=function(fn){
    if(fn&&(fn.name==='clockLoop20'||fn.name==='clockTick20')){
      st27.clockLoopsRetired++;
      diag.clockLoopsRetired27=st27.clockLoopsRetired;
      return 0;
    }
    return prev(fn);
  };
  diag.rafGate27=true;
}

if(phase27==='early'){
  if(diag.earlyReady27)return;
  diag.earlyReady27=true;
  forceLowQuality27();
  installRendererCaps27();
  installGeometryCaps27();
  installIntervalGate27();
  installRafGate27();
  diag.ready=true;
  return;
}

/* ---------- late: chunked yields + memory relief ------------------ */
if(diag.lateReady27)return;
diag.lateReady27=true;
forceLowQuality27();
installRendererCaps27();
installGeometryCaps27();

function memoryRelief27(reason){
  try{
    try{if(typeof _ghCache!=='undefined'&&_ghCache&&_ghCache.clear)
      _ghCache.clear();}catch(e){}
    try{if(typeof routeCache!=='undefined'&&routeCache)
      routeCache.length=0;}catch(e){}
    diag.memoryRelief27=(diag.memoryRelief27||0)+1;
    diag.memoryReliefReason27=reason;
  }catch(e){}
}
diag.memoryRelief27fn=memoryRelief27;

function yield27(){
  var t=perf27();
  var section=st27.lastYieldEnd?t-st27.lastYieldEnd:0;
  var pct=(window.__gpaLoad&&window.__gpaLoad.pct)||0;
  var ratio=heapRatio27();
  var delay=yieldDelay27(section,ratio,st27.ultra,pct);
  if(ratio>0.72)memoryRelief27('heap-'+Math.round(ratio*100));
  diag.lastSectionMs27=Math.round(section);
  diag.lastYieldDelay27=delay;
  return sleep27(delay).then(function(){
    st27.lastYieldEnd=perf27();
  });
}
diag.yield27=yield27;
try{
  var y27=function(){return yield27();};
  y27._stage27=true;
  __gpaYield=y27;window.__gpaYield=y27;
  diag.gpaYield27=true;
}catch(e){diag.gpaYieldErr27=String(e);}
try{
  var tick27=function(){
    var t=perf27();
    if(t-st27.lastTick<6)return Promise.resolve();
    st27.lastTick=t;
    /* Province loops tick often: a real macrotask, not a long
       sleep, so chunking does not multiply build time. */
    return sleep27(st27.ultra?8:0).then(function(){
      st27.lastYieldEnd=perf27();});
  };
  tick27._stage27=true;
  __gpaTick=tick27;window.__gpaTick=tick27;
  diag.gpaTick27=true;
}catch(e){diag.gpaTickErr27=String(e);}
try{
  if(typeof __gpaStep==='function'&&!__gpaStep._stage27){
    var origStep27=__gpaStep;
    var step27=function(name,fn){
      var t0=perf27();
      return sleep27(0).then(function(){
        return origStep27(name,fn);
      }).then(function(r){
        var dur=perf27()-t0;
        var delay=yieldDelay27(dur,heapRatio27(),
          st27.ultra,50);
        return sleep27(Math.min(delay,140)).then(function(){
          st27.lastYieldEnd=perf27();return r;});
      },function(e){
        return sleep27(60).then(function(){throw e;});
      });
    };
    step27._stage27=true;
    __gpaStep=step27;window.__gpaStep=step27;
    diag.gpaStep27=true;
  }
}catch(e){diag.gpaStepErr27=String(e);}

/* ---------- deferred far/decorative builders ---------------------- */
function spawnPoint27(){
  try{
    if(typeof player!=='undefined'&&player&&player.position)
      return {x:player.position.x,z:player.position.z};
  }catch(e){}
  try{
    if(typeof S!=='undefined'&&S&&typeof CITY_POS!=='undefined'&&
       CITY_POS[S.city]){
      var cp=CITY_POS[S.city];
      return {x:cp.x+(S.x||0),z:cp.z+(S.z||30)};
    }
  }catch(e){}
  return {x:0,z:0};
}
function queue27(label,fn,args,x,z){
  st27.queue.push({label:label,fn:fn,args:args,x:x,z:z});
  diag.deferredQueued27=st27.queue.length;
}
function wrapBuilder27(name,label,coordsOf,alwaysDefer){
  try{
    var orig=window[name];
    if(typeof orig!=='function'||orig._stage27)return;
    var wrapped=function(){
      var args=Array.prototype.slice.call(arguments);
      if(window._worldDone&&!st27.queueRunning)
        return orig.apply(this,args);
      var c=null;
      try{c=coordsOf?coordsOf(args):null;}catch(e){}
      var sp=spawnPoint27();
      var dist=c?Math.hypot(c.x-sp.x,c.z-sp.z):Infinity;
      if(alwaysDefer||shouldDefer27(dist,st27.ultra)){
        queue27(label,orig,args,c?c.x:sp.x,c?c.z:sp.z);
        diag['deferred_'+label+'27']=
          (diag['deferred_'+label+'27']||0)+1;
        return null;
      }
      return orig.apply(this,args);
    };
    wrapped._stage27=true;
    window[name]=wrapped;
    try{eval(name+'=wrapped;');}catch(e){}
    diag['wrapped_'+name+'27']=true;
  }catch(e){diag['wrapErr_'+name+'27']=String(e);}
}
wrapBuilder27('buildTerrainScatter','scatter',null,true);
wrapBuilder27('buildPalace','palace',function(){
  return {x:PALACE_CX,z:PALACE_CZ};},false);
wrapBuilder27('buildStadium','stadium',function(){
  return {x:STAD_CX,z:STAD_CZ};},false);
wrapBuilder27('buildBurj','burj',function(){
  return {x:BURJ_CX,z:BURJ_CZ};},false);
wrapBuilder27('buildPlace','place',function(args){
  var h=args[0],p=_llPt([h[2],h[1]]);
  return {x:p[0],z:p[1]};},false);
wrapBuilder27('makeTree','tree',function(args){
  return {x:args[0],z:args[1]};},false);

function runQueue27(){
  if(st27.queueRunning||!window._worldDone)return;
  if(!st27.queue.length)return;
  st27.queueRunning=true;
  var sp=spawnPoint27();
  var heavy27={palace:1,stadium:1,burj:1,scatter:1};
  st27.queue.sort(function(a,b){
    var ha=heavy27[a.label]?1:0,hb=heavy27[b.label]?1:0;
    if(ha!==hb)return ha-hb;
    return Math.hypot(a.x-sp.x,a.z-sp.z)-
           Math.hypot(b.x-sp.x,b.z-sp.z);});
  var slice=function(){
    /* Landmarks/scatter are single heavy synchronous builds:
       never run them while province waves are still building. */
    if(st27.queue.length&&heavy27[st27.queue[0].label]&&
       !window._provincesDone){
      diag.deferredWaitingProvinces27=true;
      st27.rawSetTimeout(slice,1000);
      return;
    }
    var t0=perf27(),built=0;
    while(st27.queue.length&&built<3&&perf27()-t0<8){
      var job=st27.queue.shift();
      try{job.fn.apply(window,job.args);}
      catch(e){diag.deferredErr27=String(e&&e.message||e);}
      st27.queueDone++;built++;
    }
    diag.deferredRemaining27=st27.queue.length;
    diag.deferredBuilt27=st27.queueDone;
    if(st27.queue.length){
      if(heapRatio27()>0.8)memoryRelief27('deferred-heap');
      st27.rawSetTimeout(slice,st27.ultra?120:50);
      return;
    }
    st27.queueRunning=false;
    diag.deferredDone27=true;
    /* Deferred colliders missed the build-time road sweep; run it
       once, chunked by its own yields, so nothing blocks a lane. */
    try{
      if(window.__gpaSweepColliders&&window._svcRoads&&
         window._svcDSeg&&!diag.deferredSwept27){
        diag.deferredSwept27=true;
        window.__gpaSweepColliders(
          window._svcRoads,window._svcDSeg);
      }
    }catch(e){}
  };
  st27.rawSetTimeout(slice,300);
}
diag.runQueue27=runQueue27;

/* ---------- quality restore after build --------------------------- */
try{
  if(typeof window.applyGfxTier==='function'&&
     !window.applyGfxTier._stage27){
    var origApply27=window.applyGfxTier;
    var apply27=function(t){
      if(building27()&&!st27.restoring&&t>0){
        diag.qualityHeldLow27=t;
        return origApply27(0);
      }
      return origApply27(t);
    };
    apply27._stage27=true;
    window.applyGfxTier=apply27;
    diag.applyGfxWrapped27=true;
    diag._origApplyGfx27=origApply27;
  }
}catch(e){diag.applyGfxErr27=String(e);}
var provincesDoneAt27=0;
function maybeRestoreQuality27(){
  try{
    if(st27.qualityRestored||!window._worldDone||
       !window._provincesDone)return;
    if(!provincesDoneAt27){provincesDoneAt27=now27();return;}
    if(now27()-provincesDoneAt27<5000)return;
    st27.qualityRestored=true;
    var want=st27.savedTier||0;
    if(want>0&&heapRatio27()>0.8)want=1;
    if(want>0&&diag._origApplyGfx27){
      st27.restoring=true;
      diag._origApplyGfx27(want);
      st27.restoring=false;
      diag.qualityRestoredTier27=want;
    }else diag.qualityRestoredTier27=0;
  }catch(e){diag.qualityRestoreErr27=String(e);}
}

/* ---------- final clock authority --------------------------------- */
var clock27={obj:null,value:null,last:0,getter:null,lastJump:0};
function clockValue27(){
  if(clock27.value==null)return null;
  return advanceClock27(clock27.value,perf27()-clock27.last).value;
}
function canonicalClock27(){
  var v=clockValue27();
  if(v!=null)return fmtClock27(v);
  try{if(typeof S!=='undefined'&&S&&S.gameMin!=null)
    return fmtClock27(S.gameMin);}catch(e){}
  return null;
}
diag.clockValue27=clockValue27;
diag.canonicalClock27=canonicalClock27;
function normalizeClockText27(v){
  try{
    if(typeof v!=='string')return v;
    var txt=canonicalClock27();if(!txt)return v;
    var t=v.trim();
    if(/^\d{1,2}:\d{2}\s*(AM|PM)$/.test(t))return txt;
    var m=t.match(/^([A-Za-z ]+) • \d{1,2}:\d{2} [AP]M$/);
    if(m)return m[1]+' • '+txt;
  }catch(e){}
  return v;
}
function guardClockEl27(el){
  try{
    if(!el||el._gpaClock27)return;
    var desc=Object.getOwnPropertyDescriptor(
      Node.prototype,'textContent');
    if(!desc||!desc.get||!desc.set)return;
    el._gpaClock27=true;
    Object.defineProperty(el,'textContent',{
      configurable:true,
      get:function(){return desc.get.call(el);},
      set:function(v){
        desc.set.call(el,normalizeClockText27(v));}
    });
    diag.clockElGuarded27=(diag.clockElGuarded27||0)+1;
  }catch(e){diag.clockElErr27=String(e);}
}
function hookClock27(){
  try{
    if(typeof S==='undefined'||!S)return;
    var desc=Object.getOwnPropertyDescriptor(S,'gameMin');
    if(clock27.obj===S&&desc&&desc.get===clock27.getter)return;
    var incoming=null;
    try{incoming=Number(S.gameMin);}catch(e){}
    if(clock27.value==null){
      clock27.value=(isFinite(incoming))?
        ((incoming%1440)+1440)%1440:480;
      clock27.last=perf27();
      diag.clockAdopted27=fmtClock27(clock27.value);
    }else if(clock27.obj!==S&&!window._worldDone&&
             isFinite(incoming)){
      /* Save load replaced S before entry: adopt the save's time
         once, here, instead of jumping mid-play later. */
      var cur=clockValue27();
      if(Math.abs(signedDiff27(incoming,cur))>1){
        clock27.value=((incoming%1440)+1440)%1440;
        clock27.last=perf27();
        diag.clockSaveAdopted27=fmtClock27(clock27.value);
      }
    }
    clock27.obj=S;
    clock27.getter=function(){
      return Math.floor(clockValue27())%1440;};
    Object.defineProperty(S,'gameMin',{
      configurable:true,enumerable:true,
      get:clock27.getter,
      set:function(v){
        var cur=clockValue27();
        var explicit=!!(window.__gpaClockJump||
          window.__gpaClockJump26||window.__gpaClockJump27);
        if(clockWrite27(cur,v,explicit,now27()-clock27.lastJump)){
          clock27.value=((v%1440)+1440)%1440;
          clock27.last=perf27();
          clock27.lastJump=now27();
          window.__gpaClockJump=false;
          window.__gpaClockJump26=false;
          window.__gpaClockJump27=false;
          diag.clockJump27=fmtClock27(v);
        }else{
          if(explicit){
            window.__gpaClockJump=false;
            window.__gpaClockJump26=false;
            window.__gpaClockJump27=false;
            diag.clockJumpRefused27=
              (diag.clockJumpRefused27||0)+1;
          }
          diag.clockWriteBlocked27=
            (diag.clockWriteBlocked27||0)+1;
        }
      }
    });
    diag.clockHooked27=true;
  }catch(e){diag.clockHookErr27=String(e);}
}
var lastClockText27='';
function paintClock27(){
  try{
    hookClock27();
    guardClockEl27($('hudClock'));
    guardClockEl27($('toast'));
    if(clock27.value==null)return;
    var adv=advanceClock27(clock27.value,perf27()-clock27.last);
    clock27.value=adv.value;clock27.last=perf27();
    if(adv.day){
      try{if(typeof S!=='undefined'&&S)
        S.gameDay=(S.gameDay||0)+adv.day;}catch(e){}
    }
    var txt=fmtClock27(clock27.value);
    if(txt!==lastClockText27){
      lastClockText27=txt;
      diag.clockText27=txt;
      var hud=$('hudClock');
      if(hud&&hud.textContent.trim()!==txt)hud.textContent=txt;
      try{if(typeof updateSky==='function'&&window._worldDone)
        updateSky();}catch(e){}
    }
  }catch(e){diag.clockPaintErr27=String(e);}
}
paintClock27();
st27.rawSetInterval(paintClock27,200);

/* ---------- build monitor: marker, queue, restore ----------------- */
st27.rawSetInterval(function(){
  try{
    gateOpen27();
    var L=window.__gpaLoad;
    var pct=L?Math.round(L.pct||0):0;
    st27.buildPct=pct;
    if(window._buildingWorld&&pct>=40&&pct<100&&
       pct!==st27.markerPct){
      st27.markerPct=pct;
      try{localStorage.setItem('gpa_build27',JSON.stringify(
        {pct:pct,label:L?L.label:'',at:now27()}));}catch(e){}
      diag.buildMarker27=pct;
    }
    if(window._worldDone){
      try{localStorage.removeItem('gpa_build27');}catch(e){}
      runQueue27();
      maybeRestoreQuality27();
    }
    if(heapRatio27()>0.85&&window._buildingWorld)
      memoryRelief27('monitor-heap');
  }catch(e){diag.monitorErr27=String(e);}
},500);

diag.ready=true;
})();
