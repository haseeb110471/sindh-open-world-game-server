/* GPA Sindh STAGE 25 (2026-12-16, Stage 24 Continue freeze/crash).
   PREPARED LOCALLY ONLY — do NOT push until boss says ready for the
   approval card. Bullets/P92 STAY. Diag __gpaStage25.

   This file is injected TWICE by server/src/app.js:
   - phase=early, before realism/stage2..stage23: installs the loop
     gate BEFORE those scripts register their intervals/RAF loops.
   - phase=late, after stage24: serializes Continue/world-build.

   Root causes profiled in the code (not guessed from the bar):
   1. Stage2..23 register ~70+ setInterval loops (scene scans, sea
      builders, car/player/camera guards, DOM clock scans, renderer
      wrap polls as fast as every 5 ms) plus named RAF loops. They all
      start at login and keep firing through Continue + world build,
      competing with buildRealMap/province waves for the one main
      thread. Stage24 only throttled four RAF loops after they had
      already registered; it could not gate the interval pile-up.
   2. Stage24's watchdog could call enterWorld() while the original
      Continue was still awaiting the server save; Continue could then
      replace S mid-build and call enterWorld() again.
   3. initThree() awaits __baseWorldPromise for a Sindh spawn, but
      that promise is only resolved at the END of base buildRealMap.
      If base build throws first, the promise never settles and entry
      hangs forever even though the build promise rejected.

   Fixes, preserving every Stage2..24 repair:
   - Gate stage interval/RAF callbacks until the world is done, then
     release them staggered (no thundering herd). Absurd poll periods
     are raised. Each loop is profiled (runs/suppressed/total/max ms);
     a loop that repeatedly takes >32 ms is adaptively slowed.
   - enterWorld/loadServerSave/buildRealMap are single-flight; the
     Stage24 watchdog waits for Continue's save stage to finish (or a
     hard deadline) instead of racing it.
   - A failed base build resolves __baseWorldPromise so entry can
     finish/retry instead of deadlocking. Province waves yield to the
     browser before/after each wave via __gpaStep. */
(function(){
'use strict';
var diag=window.__gpaStage25||(window.__gpaStage25={version:1});
var src25='';
try{src25=(document.currentScript&&document.currentScript.src)||'';}catch(e){}
var phase25=/phase=late/.test(src25)?'late':'early';
diag.phase25=phase25;
function now25(){return Date.now();}
function perf25(){
  try{return (window.performance&&performance.now)?performance.now():Date.now();}
  catch(e){return Date.now();}
}

/* ---------- pure helpers (unit-tested in harness) ---------------- */
function stageFile25(stack){
  /* The top frame is this file; the CALLER is the next stage frame. */
  var all=String(stack||'').match(/stage\d+\.js/g)||[];
  for(var i=0;i<all.length;i++)
    if(all[i]!=='stage25.js')return all[i];
  return null;
}
/* Gate repair-stage loops only. Stage24's watchdog and Stage25's own
   monitors must keep running; testlogin/buildings/base are exempt. */
function shouldGate25(stack){
  var f=stageFile25(stack);
  if(!f)return false;
  var n=parseInt(f.slice(5),10);
  return n>=2&&n<=23;
}
function raisedDelay25(delay){
  var d=(typeof delay==='number'&&delay>0)?delay:0;
  if(d<=30)return 500;   /* 5 ms renderer-wrap polls -> 2/s */
  if(d<=90)return 250;
  if(d<=160)return 200;
  return d;
}
function releaseDelay25(delay,index){
  var i=Math.abs(index||0);
  if(delay<=250)return (i%5)*200;          /* 0..800 ms */
  if(delay<=900)return 500+(i%6)*250;      /* 500..1750 ms */
  return 1500+(i%6)*500;                   /* scans/builders last */
}
function effectivePeriod25(delay,provincesDone,penalty){
  var base=raisedDelay25(delay);
  /* While province waves still build in the background, fast repair
     loops get a floor so build + animate keep main-thread slices. */
  if(!provincesDone&&base<250)base=250;
  return base*(penalty||1);
}
function adaptPenalty25(durationMs,penalty){
  var p=penalty||1;
  if(durationMs>32)return Math.min(8,p*2);
  if(durationMs<8&&p>1)return Math.max(1,p/2);
  return p;
}
function callerIsWatchdog25(stack){
  return /stage24\.js/.test(String(stack||''));
}
var RAF_GATE25={clockLoop20:250,beamLoop21:100,frameGuard23:66,
  frameLoop:100};
diag.pure={stageFile25:stageFile25,shouldGate25:shouldGate25,
  raisedDelay25:raisedDelay25,releaseDelay25:releaseDelay25,
  effectivePeriod25:effectivePeriod25,adaptPenalty25:adaptPenalty25,
  callerIsWatchdog25:callerIsWatchdog25,RAF_GATE25:RAF_GATE25};

/* ---------- shared gate state ------------------------------------ */
if(!diag._state25){
  diag._state25={releasedAt:0,releaseReason:null,registered:0,
    gated:0,suppressed:0,ran:0,profiles:[],rafProfiles:{},
    rawSetInterval:window.setInterval.bind(window),
    rawSetTimeout:window.setTimeout.bind(window),
    rawClearInterval:window.clearInterval.bind(window),
    rawRAF:window.requestAnimationFrame?
      window.requestAnimationFrame.bind(window):null};
}
var st25=diag._state25;
diag.loopProfile25=st25.profiles;
diag.profileSummary25=function(){
  return st25.profiles.slice().sort(function(a,b){
    return b.totalMs-a.totalMs;}).slice(0,12);
};
function release25(reason){
  if(st25.releasedAt)return false;
  st25.releasedAt=now25();st25.releaseReason=reason;
  diag.releasedAt25=st25.releasedAt;diag.releaseReason25=reason;
  return true;
}
diag.release25=release25;
function gateOpen25(){
  if(st25.releasedAt)return true;
  if(window._worldDone)return release25('worldDone');
  return false;
}
/* Release monitor: world done, or a failed build returned to login
   (repair loops may then run), or a very long build with a live
   scene/player (partial world must still get its fixes). */
function armReleaseMonitor25(){
  if(st25.monitorArmed)return;st25.monitorArmed=true;
  var started=now25();
  var iv=st25.rawSetInterval(function(){
    try{
      if(gateOpen25()){st25.rawClearInterval(iv);return;}
      var L=window.__gpaLoad;
      var label=L?String(L.label||''):'';
      if(!window._buildingWorld&&!window._enteringWorld&&
         /failed|did not|reopen/i.test(label)){
        release25('buildFailed');st25.rawClearInterval(iv);return;
      }
      if(window._buildingWorld&&now25()-started>120000&&
         typeof scene!=='undefined'&&scene&&
         typeof player!=='undefined'&&player){
        release25('longBuildPartialWorld');
        st25.rawClearInterval(iv);return;
      }
    }catch(e){diag.monitorErr25=String(e);}
  },250);
  diag.releaseMonitor25=true;
}

/* ---------- early phase: gate loops before stages register ------- */
function installIntervalGate25(){
  if(st25.intervalGate)return;st25.intervalGate=true;
  var rawSI=st25.rawSetInterval;
  window.setInterval=function(fn,delay){
    var args=Array.prototype.slice.call(arguments,2);
    var stack='';
    try{stack=new Error().stack||'';}catch(e){}
    if(typeof fn!=='function'||!shouldGate25(stack))
      return rawSI.apply(window,[fn,delay].concat(args));
    var index=st25.registered++;
    var prof={file:stageFile25(stack),name:fn.name||'(anon)',
      delay:delay||0,raisedDelay:raisedDelay25(delay),
      releaseDelay:releaseDelay25(raisedDelay25(delay),index),
      runs:0,suppressed:0,totalMs:0,maxMs:0,penalty:1,lastRun:0};
    st25.profiles.push(prof);st25.gated++;
    diag.gatedLoops25=st25.gated;
    var wrapped=function(){
      var t=now25();
      if(!gateOpen25()||t<st25.releasedAt+prof.releaseDelay){
        prof.suppressed++;st25.suppressed++;
        diag.suppressedLoops25=st25.suppressed;return;
      }
      var period=effectivePeriod25(prof.delay,
        !!window._provincesDone,prof.penalty);
      if(prof.lastRun&&t-prof.lastRun<period){
        prof.suppressed++;st25.suppressed++;
        diag.suppressedLoops25=st25.suppressed;return;
      }
      prof.lastRun=t;prof.runs++;st25.ran++;
      var t0=perf25();
      try{return fn.apply(this,args);}
      finally{
        var dur=perf25()-t0;
        prof.totalMs+=dur;if(dur>prof.maxMs)prof.maxMs=dur;
        prof.penalty=adaptPenalty25(dur,prof.penalty);
      }
    };
    return rawSI(wrapped,prof.raisedDelay);
  };
  diag.intervalGate25=true;
}
function installRafGate25(){
  if(st25.rafGate||!st25.rawRAF)return;st25.rafGate=true;
  var innerRAF=window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame=function(fn){
    var name=fn&&fn.name;
    if(!name||!RAF_GATE25[name])return innerRAF(fn);
    var prof=st25.rafProfiles[name]||(st25.rafProfiles[name]=
      {name:name,runs:0,suppressed:0,totalMs:0,maxMs:0,penalty:1,
       lastRun:0});
    var attempt=function(ts){
      var t=now25();
      if(!gateOpen25()){
        prof.suppressed++;st25.suppressed++;
        diag.suppressedLoops25=st25.suppressed;
        st25.rawSetTimeout(function(){
          window.requestAnimationFrame(fn);},250);
        return;
      }
      var period=RAF_GATE25[name]*prof.penalty;
      if(!window._provincesDone&&period<100)period=100;
      if(prof.lastRun&&t-prof.lastRun<period){
        prof.suppressed++;
        st25.rawSetTimeout(function(){
          window.requestAnimationFrame(fn);},
          Math.max(16,period-(t-prof.lastRun)));
        return;
      }
      prof.lastRun=t;prof.runs++;
      var t0=perf25();
      try{fn(ts);}
      finally{
        var dur=perf25()-t0;
        prof.totalMs+=dur;if(dur>prof.maxMs)prof.maxMs=dur;
        prof.penalty=adaptPenalty25(dur,prof.penalty);
      }
    };
    return innerRAF(attempt);
  };
  diag.rafGate25=true;
}
/* World-build yields: a real macrotask yield (setTimeout), not RAF —
   RAF can be starved/throttled exactly when the build needs air. */
function yield25(ms){
  return new Promise(function(res){st25.rawSetTimeout(res,ms||0);});
}
diag.yield25=yield25;
function installBuildYields25(){
  try{
    if(typeof __gpaYield==='function'&&!__gpaYield._stage25){
      var y25=function(){return yield25(0);};
      y25._stage25=true;
      __gpaYield=y25;window.__gpaYield=y25;
      diag.gpaYield25=true;
    }
  }catch(e){diag.gpaYieldErr25=String(e);}
  try{
    if(typeof __gpaTick==='function'&&!__gpaTick._stage25){
      var lastTick25=0;
      var tick25=function(){
        var t=now25();
        if(t-lastTick25<8)return Promise.resolve();
        lastTick25=t;return yield25(0);
      };
      tick25._stage25=true;
      __gpaTick=tick25;window.__gpaTick=tick25;
      diag.gpaTick25=true;
    }
  }catch(e){diag.gpaTickErr25=String(e);}
  try{
    if(typeof __gpaStep==='function'&&!__gpaStep._stage25){
      var origStep25=__gpaStep;
      var step25=function(name,fn){
        return yield25(0).then(function(){
          return origStep25(name,fn);
        }).then(function(r){
          return yield25(30).then(function(){return r;});
        },function(e){
          return yield25(30).then(function(){throw e;});
        });
      };
      step25._stage25=true;
      __gpaStep=step25;window.__gpaStep=step25;
      diag.gpaStep25=true;
    }
  }catch(e){diag.gpaStepErr25=String(e);}
}

if(phase25==='early'){
  if(diag.earlyReady25)return;
  diag.earlyReady25=true;
  diag.stage24PresentAtEarly25=
    !!(window.__gpaStage24&&window.__gpaStage24.ready);
  armReleaseMonitor25();
  installIntervalGate25();
  installRafGate25();
  installBuildYields25();
  diag.ready=true;
  return;
}

/* ---------- late phase: serialize Continue + world build --------- */
if(diag.lateReady25)return;
diag.lateReady25=true;
diag.stage24Present25=!!(window.__gpaStage24&&window.__gpaStage24.ready);
armReleaseMonitor25();
/* If the early tag was somehow missed, still gate RAF from now on;
   intervals already registered cannot be recalled, which is exactly
   why app.js injects the early tag before stage2. */
if(!st25.intervalGate)diag.earlyGateMissed25=true;
installRafGate25();
installBuildYields25();

/* loadServerSave single-flight (Stage24 timeout stays underneath) */
try{
  if(typeof loadServerSave==='function'&&!loadServerSave._stage25){
    var origLss25=loadServerSave,pendingLss25=null;
    var lss25=function(){
      if(pendingLss25){
        diag.loadServerSaveCoalesced25=
          (diag.loadServerSaveCoalesced25||0)+1;
        return pendingLss25;
      }
      var self=this,args=arguments;
      pendingLss25=Promise.resolve().then(function(){
        return origLss25.apply(self,args);
      }).then(function(v){pendingLss25=null;return v;},
        function(e){pendingLss25=null;throw e;});
      return pendingLss25;
    };
    lss25._stage25=true;
    loadServerSave=lss25;window.loadServerSave=lss25;
    diag.loadServerSaveSingleFlight25=true;
  }
}catch(e){diag.lssErr25=String(e);}

/* buildRealMap single-flight + base-promise deadlock fix */
try{
  if(typeof buildRealMap==='function'&&!buildRealMap._stage25){
    var origBrm25=buildRealMap,pendingBrm25=null,builtBrm25=false;
    var brm25=function(cp){
      if(pendingBrm25){
        diag.buildRealMapCoalesced25=
          (diag.buildRealMapCoalesced25||0)+1;
        return pendingBrm25;
      }
      if(builtBrm25&&window._worldDone)return Promise.resolve();
      var self=this;
      pendingBrm25=yield25(0).then(function(){
        return origBrm25.call(self,cp);
      }).then(function(r){
        builtBrm25=true;pendingBrm25=null;
        return yield25(50).then(function(){return r;});
      },function(e){
        pendingBrm25=null;
        /* Deadlock fix: initThree may be awaiting the base promise;
           settle it so entry can finish/retry instead of hanging. */
        try{
          if(window.__baseWorldResolve){
            window.__baseWorldResolve();
            diag.baseResolvedOnError25=
              (diag.baseResolvedOnError25||0)+1;
          }
        }catch(_e){}
        diag.buildRealMapError25=String(e&&e.message||e).slice(0,160);
        throw e;
      });
      return pendingBrm25;
    };
    brm25._stage25=true;
    buildRealMap=brm25;window.buildRealMap=brm25;
    diag.buildRealMapSingleFlight25=true;
  }
}catch(e){diag.brmErr25=String(e);}

/* enterWorld single-flight; Stage24 watchdog must not race Continue */
try{
  if(typeof enterWorld==='function'&&!enterWorld._stage25){
    var origEnter25=enterWorld,pendingEnter25=null;
    var waitForSaveStage25=function(){
      return new Promise(function(resolve){
        var check=function(){
          var L=window.__gpaLoad;
          var stage=L?L.stage:null;
          var deadline=(L&&L.stageT0?L.stageT0:now25())+12000;
          if(stage!=='save'||window._buildingWorld||
             window._worldDone||now25()>=deadline){
            resolve();return;
          }
          diag.watchdogWaited25=(diag.watchdogWaited25||0)+1;
          st25.rawSetTimeout(check,250);
        };
        check();
      });
    };
    var enter25=function(){
      if(window._worldDone)return Promise.resolve();
      if(pendingEnter25){
        diag.enterWorldCoalesced25=
          (diag.enterWorldCoalesced25||0)+1;
        return pendingEnter25;
      }
      var self=this,args=arguments,stack='';
      try{stack=new Error().stack||'';}catch(e){}
      var start=function(){
        if(window._worldDone)return null;
        return origEnter25.apply(self,args);
      };
      var p;
      if(callerIsWatchdog25(stack)&&window.__gpaLoad&&
         window.__gpaLoad.stage==='save'){
        p=waitForSaveStage25().then(start);
      }else{
        p=Promise.resolve().then(start);
      }
      pendingEnter25=p.then(function(v){
        pendingEnter25=null;return v;
      },function(e){pendingEnter25=null;throw e;});
      return pendingEnter25;
    };
    enter25._stage25=true;
    enterWorld=enter25;window.enterWorld=enter25;
    diag.enterWorldSingleFlight25=true;
  }
}catch(e){diag.enterErr25=String(e);}

diag.ready=true;
})();
