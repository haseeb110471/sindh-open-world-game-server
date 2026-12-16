/* GPA Sindh STAGE 24 (2026-12-16, Stage 23 playtest crash).
   PREPARED LOCALLY ONLY — do NOT push until boss says ready for the
   approval card. Bullets/P92 STAY. Loaded last, guarded, diag
   __gpaStage24. Stage 23 fixes are preserved; this stage only adds
   a Continue/server-check unfreeze + a performance governor.

   Crash seen: Continue — JagguTest sat at 30% "Checking server…"
   and never entered the world. Root causes addressed here:
   - Continue awaited loadServerSave(); api() has a 15 s abort, but
     a stalled fetch/body (or a main thread saturated by the pile of
     stage intervals) could still leave the bar at 30% with no way
     forward and _enteringWorld latched true forever. Stage24 races
     the server check against a hard 6 s timeout, falls back to the
     local save, and a watchdog enters the world itself if the bar
     is still stuck at the save stage after 9 s (enterWorld already
     guards double-build via _buildingWorld/_worldDone).
   - Performance: every stage since stage2 left intervals/RAF loops
     running forever. The heaviest named RAF loops (stage20 clock
     DOM scan every frame, stage21 beam, stage23 frame guard,
     stage2 sky) are throttled to sane rates; the game animate()
     loop is never touched. Fortuner bbox measurement (stage22/23
     fixCar: Box3.setFromObject per mesh, several times a second)
     is cached briefly per protected-car mesh. A frame-gap monitor
     doubles the throttles if the device is struggling. */
(function(){
'use strict';
if(window.__gpaStage24&&window.__gpaStage24.ready)return;
var diag=window.__gpaStage24={version:1,
  stage23Present:!!(window.__gpaStage23&&window.__gpaStage23.ready)};
function $(id){try{return document.getElementById(id);}catch(e){return null;}}
function nowMs(){return Date.now();}

/* ---------- pure helpers (unit-tested in harness) --------------- */
var SERVER_CHECK_MS=6000;   /* hard cap on Continue server check */
var WATCHDOG_MS=9000;       /* stuck-at-save-stage rescue */
function raceTimeout24(ms){
  return Math.max(1000,Math.min(15000,ms||SERVER_CHECK_MS));
}
/* Should the watchdog rescue a stuck Continue? Only while the bar
   is still on the save stage, a local save exists, and the world
   build has not started/finished. */
function watchdogDue24(state){
  if(!state)return false;
  if(!state.entering||state.building||state.worldDone)return false;
  if(!state.hasSave)return false;
  if(state.stage!=='save')return false;
  return state.elapsedMs>=WATCHDOG_MS;
}
/* RAF throttle table: named stage loops only, animate untouched */
var RAF_THROTTLE24={
  clockLoop20:250,   /* DOM clock scan: 4/s is plenty */
  beamLoop21:100,    /* parented beam visibility: 10/s */
  frameGuard23:66,   /* player/camera guard: ~15/s */
  frameLoop:100      /* stage2 sky: 10/s (was every 6 frames) */
};
function rafDelay24(name,lastRun,now,slowFactor){
  var base=RAF_THROTTLE24[name];
  if(!base)return 0;
  var interval=base*(slowFactor||1);
  var wait=lastRun+interval-now;
  return wait>0?wait:0;
}
/* frame-gap monitor: slow device => double the throttles */
function slowFactor24(avgGapMs){
  if(avgGapMs>=80)return 4;
  if(avgGapMs>=50)return 2;
  return 1;
}
/* bbox cache: brief TTL, keyed by object + rounded world pos */
var BBOX_TTL24=900;
function bboxCacheFresh24(entry,now){
  return !!(entry&&now-entry.at<BBOX_TTL24);
}
function bboxKey24(uuid,x,y,z){
  return uuid+'|'+Math.round(x*4)+','+Math.round(y*4)+','+
    Math.round(z*4);
}
diag.pure={raceTimeout24:raceTimeout24,watchdogDue24:watchdogDue24,
  rafDelay24:rafDelay24,slowFactor24:slowFactor24,
  bboxCacheFresh24:bboxCacheFresh24,bboxKey24:bboxKey24,
  SERVER_CHECK_MS:SERVER_CHECK_MS,WATCHDOG_MS:WATCHDOG_MS,
  RAF_THROTTLE24:RAF_THROTTLE24};

/* ---------- Continue: hard timeout on the server check ---------- */
function bar24(pct,label){
  try{if(typeof __gpaSetBar==='function')__gpaSetBar(pct,label);}
  catch(e){}
}
function withTimeout24(promise,ms,onTimeout){
  return new Promise(function(resolve){
    var done=false;
    var timer=setTimeout(function(){
      if(done)return;done=true;
      try{if(onTimeout)onTimeout();}catch(e){}
      resolve(null);
    },raceTimeout24(ms));
    Promise.resolve(promise).then(function(v){
      if(done)return;done=true;clearTimeout(timer);resolve(v);
    },function(){
      if(done)return;done=true;clearTimeout(timer);resolve(null);
    });
  });
}
diag.withTimeout24=withTimeout24;
try{
  if(typeof loadServerSave==='function'&&!loadServerSave._stage24){
    var _lss24=loadServerSave;
    var lss24=function(){
      var started=nowMs();
      diag.serverCheckStarted24=started;
      return withTimeout24(_lss24.apply(this,arguments),
        SERVER_CHECK_MS,function(){
          /* Continue proceeds with the local save; the late server
             reply (if any) is ignored by the caller, never latched */
          try{window.__gpaSaveFetch='offline';}catch(e){}
          bar24(35,'Server is slow — opening your saved game '+
            'on this phone');
          diag.serverCheckTimeout24=
            (diag.serverCheckTimeout24||0)+1;
        }).then(function(v){
          diag.serverCheckMs24=nowMs()-started;
          return v;
        });
    };
    lss24._stage24=true;
    loadServerSave=lss24;window.loadServerSave=lss24;
    diag.loadServerSaveWrapped=true;
  }
}catch(e){diag.lssErr=String(e);}
/* getsession through api() gets the same hard cap, in case any
   other caller path reaches it without loadServerSave */
try{
  if(typeof api==='function'&&!api._stage24){
    var _api24=api;
    var api24=function(action,body,opts){
      var p=_api24.apply(this,arguments);
      if(action!=='getsession')return p;
      return withTimeout24(p,SERVER_CHECK_MS,function(){
        diag.getsessionTimeout24=(diag.getsessionTimeout24||0)+1;
      }).then(function(v){
        return v||{ok:false,offline:true,error:'stage24 timeout'};
      });
    };
    api24._stage24=true;api=api24;window.api=api24;
    diag.apiWrapped=true;
  }
}catch(e){diag.apiErr=String(e);}

/* ---------- watchdog: never sit at 30% forever ------------------ */
var watchdog24=setInterval(function(){
  try{
    if(window._worldDone){clearInterval(watchdog24);
      diag.watchdogDone24=true;return;}
    var L=window.__gpaLoad;
    var state={
      entering:!!window._enteringWorld,
      building:!!window._buildingWorld,
      worldDone:!!window._worldDone,
      hasSave:(typeof S!=='undefined'&&!!S),
      stage:L?L.stage:null,
      elapsedMs:L?nowMs()-(L.stageT0||nowMs()):0
    };
    /* live heartbeat while checking, so the player sees it working */
    if(state.entering&&state.stage==='save'&&state.elapsedMs>2000)
      bar24(30,'Checking server… '+
        Math.floor(state.elapsedMs/1000)+'s');
    if(!watchdogDue24(state))return;
    diag.watchdogRescue24=(diag.watchdogRescue24||0)+1;
    try{window.__gpaSaveFetch='offline';}catch(e){}
    bar24(35,'Server is slow — opening your saved game on this phone');
    if(typeof enterWorld==='function'){
      var r=enterWorld();
      if(r&&typeof r.catch==='function')
        r.catch(function(e){diag.watchdogEnterErr=String(e);});
    }
  }catch(e){diag.watchdogErr=String(e);}
},500);
diag.watchdogArmed24=true;

/* ---------- RAF governor: throttle named stage loops ------------ */
var rafLast24={},perf24={gapSum:0,gapN:0,last:0,slow:1};
try{
  var _raf24=window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame=function(fn){
    try{
      var name=fn&&fn.name;
      if(name&&RAF_THROTTLE24[name]){
        var delay=rafDelay24(name,rafLast24[name]||0,nowMs(),
          perf24.slow);
        var run=function(ts){
          rafLast24[name]=nowMs();
          fn(ts);
        };
        if(delay>0){
          diag.rafThrottled24=(diag.rafThrottled24||0)+1;
          setTimeout(function(){_raf24(run);},delay);
          return -1;
        }
        return _raf24(run);
      }
    }catch(e){diag.rafGovErr=String(e);}
    return _raf24(fn);
  };
  diag.rafGovernor24=true;
}catch(e){diag.rafErr=String(e);}
/* frame-gap monitor (own loop, 2 checks/sec via timestamp gate) */
try{
  var _rafRaw24=window.requestAnimationFrame;
  var monitor24=function(ts){
    try{
      if(perf24.last){
        var gap=ts-perf24.last;
        if(gap>0&&gap<1000){
          perf24.gapSum+=gap;perf24.gapN++;
          if(perf24.gapN>=30){
            var avg=perf24.gapSum/perf24.gapN;
            perf24.slow=slowFactor24(avg);
            diag.avgFrameGap24=Math.round(avg);
            diag.slowFactor24=perf24.slow;
            perf24.gapSum=0;perf24.gapN=0;
          }
        }
      }
      perf24.last=ts;
    }catch(e){}
    _rafRaw24(monitor24);
  };
  _rafRaw24(monitor24);
  diag.perfMonitor24=true;
}catch(e){diag.perfErr=String(e);}

/* ---------- bbox cache for protected-car measurement ------------ */
function inProtectedCar24(o){
  var p=o,depth=0;
  while(p&&depth<8){
    if(p.userData&&(p.userData.isFortunerGLB||
       p.userData.ownedByMe||p.userData.gpaTaxi23))return true;
    p=p.parent;depth++;
  }
  return false;
}
try{
  if(typeof THREE!=='undefined'&&THREE.Box3&&
     !THREE.Box3.prototype._stage24){
    var _setFromObject24=THREE.Box3.prototype.setFromObject;
    var bboxCache24={};
    THREE.Box3.prototype.setFromObject=function(object,precise){
      try{
        if(object&&!precise&&inProtectedCar24(object)){
          var wp=object.getWorldPosition?
            object.getWorldPosition(new THREE.Vector3()):
            object.position;
          var key=bboxKey24(object.uuid||'?',wp.x,wp.y,wp.z);
          var hit=bboxCache24[key];
          if(bboxCacheFresh24(hit,nowMs())){
            this.min.copy(hit.min);this.max.copy(hit.max);
            diag.bboxCacheHit24=(diag.bboxCacheHit24||0)+1;
            return this;
          }
          var r=_setFromObject24.call(this,object,precise);
          bboxCache24[key]={at:nowMs(),
            min:this.min.clone(),max:this.max.clone()};
          if(Object.keys(bboxCache24).length>400)bboxCache24={};
          return r;
        }
      }catch(e){diag.bboxErr=String(e);}
      return _setFromObject24.call(this,object,precise);
    };
    THREE.Box3.prototype._stage24=true;
    diag.bboxCache24=true;
  }
}catch(e){diag.bboxWrapErr=String(e);}

/* ---------- misc guards ----------------------------------------- */
/* Duplicate Continue taps while entering: the base handler already
   latches _enteringWorld; make sure a failed build unlatches so the
   button works again instead of staying dead. */
try{
  document.addEventListener('click',function(ev){
    try{
      var t=ev&&ev.target;
      if(t&&t.id==='btnContinue'&&window._enteringWorld&&
         !window._buildingWorld&&!window._worldDone){
        var L=window.__gpaLoad;
        if(L&&L.stage==='save'&&nowMs()-(L.stageT0||0)>WATCHDOG_MS){
          window._enteringWorld=false;
          t.disabled=false;
          diag.continueUnlatched24=
            (diag.continueUnlatched24||0)+1;
        }
      }
    }catch(e){}
  },true);
  diag.continueGuard24=true;
}catch(e){diag.continueGuardErr=String(e);}
try{
  window.addEventListener('error',function(ev){
    diag.lastError24=String(ev&&ev.message||'error').slice(0,160);
  });
}catch(e){}

diag.ready=true;
})();
