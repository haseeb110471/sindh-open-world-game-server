/* GPA Sindh STAGE 32 (2026-12-17, Stage31 live Continue hang).
   Live cloud: Continue sat at 30% "Checking server..." then page
   crashed; local passed (local save/API fast or absent). Diagnosis:
   Continue awaited getsession (Stage24 race 6s, api abort 15s) and
   then called enterWorld() with NO paint yield, so the last painted
   frame was 30% while the synchronous first build chunk blocked the
   main thread — timers/watchdog cannot fire on a blocked thread, so
   the timeouts never rescued it. Live probe 2026-12-17: /health and
   /client/ answered <1s while POST getsession gave no answer in
   15-20s, i.e. the server-check path itself can stall (pool had no
   connection/query timeout; fixed server-side in db.js/services.js).
   Stage32: (1) Continue waits at most 2.5s for the server save, then
   enters OFFLINE from the local save (late reply ignored, syncs
   later); (2) own watchdog rescues a save-stage stall at 4s;
   (3) enterWorld yields two paints before building so 40% is seen;
   (4) build ticks yield every ~8ms instead of 12ms (smaller chunks).
   P92/bullets STAY. Diag __gpaStage32 / gpa_diag32. */
(function(){
'use strict';
if(window.__gpaStage32&&window.__gpaStage32.ready)return;
var diag=window.__gpaStage32={version:1};
var SERVER_WAIT_MS=2500,WATCHDOG_MS=4000,TICK_MS=8;
diag.pure={SERVER_WAIT_MS:SERVER_WAIT_MS,WATCHDOG_MS:WATCHDOG_MS,
  TICK_MS:TICK_MS,
  watchdogDue32:function(s){return !!(s&&s.entering&&!s.building&&
    !s.worldDone&&s.hasSave&&s.stage==='save'&&
    s.elapsedMs>=WATCHDOG_MS);}};
function bar32(pct,label){try{if(typeof __gpaSetBar==='function')
  __gpaSetBar(pct,label);}catch(e){}}
function race32(promise,ms){
  return new Promise(function(resolve){
    var done=false;
    var t=setTimeout(function(){if(done)return;done=true;
      diag.serverWaitTimeout32=(diag.serverWaitTimeout32||0)+1;
      try{window.__gpaSaveFetch='offline';}catch(e){}
      bar32(35,'Server is slow — opening your saved game '+
        'on this phone');
      resolve(null);},ms);
    Promise.resolve(promise).then(function(v){
      if(done)return;done=true;clearTimeout(t);resolve(v);},
    function(){if(done)return;done=true;clearTimeout(t);
      resolve(null);});
  });
}
diag.race32=race32;
/* 1) Short server wait on Continue; local save is enough to enter. */
try{
  if(typeof loadServerSave==='function'&&!loadServerSave._stage32){
    var origLss32=loadServerSave;
    var lss32=function(){
      var t0=Date.now();
      return race32(origLss32.apply(this,arguments),
        SERVER_WAIT_MS).then(function(v){
          diag.serverWaitMs32=Date.now()-t0;return v;});
    };
    lss32._stage32=true;
    loadServerSave=lss32;window.loadServerSave=lss32;
    diag.loadServerSaveWrapped32=true;
  }
}catch(e){diag.lssErr32=String(e);}
/* Same cap for a bare getsession/login api() call. */
try{
  if(typeof api==='function'&&!api._stage32){
    var origApi32=api;
    var api32=function(action){
      var p=origApi32.apply(this,arguments);
      if(action!=='getsession'&&action!=='login')return p;
      return race32(p,action==='login'?6000:SERVER_WAIT_MS)
        .then(function(v){return v||
          {ok:false,offline:true,error:'stage32 timeout'};});
    };
    api32._stage32=true;api=api32;window.api=api32;
    diag.apiWrapped32=true;
  }
}catch(e){diag.apiErr32=String(e);}
/* 2) Watchdog: save-stage stall -> offline entry from local save. */
var wd32=setInterval(function(){
  try{
    if(window._worldDone){clearInterval(wd32);return;}
    var L=window.__gpaLoad;
    var state={entering:!!window._enteringWorld,
      building:!!window._buildingWorld,
      worldDone:!!window._worldDone,
      hasSave:(typeof S!=='undefined'&&!!S),
      stage:L?L.stage:null,
      elapsedMs:L?Date.now()-(L.stageT0||Date.now()):0};
    if(state.entering&&state.stage==='save'&&
       state.elapsedMs>1000)
      bar32(30,'Checking server… '+
        Math.floor(state.elapsedMs/1000)+'s');
    if(!diag.pure.watchdogDue32(state))return;
    diag.watchdogRescue32=(diag.watchdogRescue32||0)+1;
    try{window.__gpaSaveFetch='offline';}catch(e){}
    bar32(35,'Server is slow — opening your saved game '+
      'on this phone');
    if(typeof enterWorld==='function'){
      var r=enterWorld();
      if(r&&r.catch)r.catch(function(e){
        diag.watchdogEnterErr32=String(e);});
    }
  }catch(e){diag.watchdogErr32=String(e);}
},400);
diag.watchdogArmed32=true;
/* 3) Paint yield before build + smaller build chunks. */
function paintYield32(){
  return new Promise(function(res){
    var done=false,fin=function(){if(!done){done=true;res();}};
    try{requestAnimationFrame(function(){
      requestAnimationFrame(function(){setTimeout(fin,30);});});}
    catch(e){}
    setTimeout(fin,250); /* hidden tab: RAF may never fire */
  });
}
try{
  if(typeof enterWorld==='function'&&!enterWorld._stage32){
    var origEnter32=enterWorld,pending32=null;
    var enter32=function(){
      if(window._worldDone)return Promise.resolve();
      if(pending32){diag.enterCoalesced32=
        (diag.enterCoalesced32||0)+1;return pending32;}
      var self=this,args=arguments;
      try{if(typeof __gpaStage==='function')
        __gpaStage(40,'world','Save ready — building the world…');}
      catch(e){}
      pending32=paintYield32().then(function(){
        diag.paintYielded32=true;
        return origEnter32.apply(self,args);
      }).then(function(v){pending32=null;return v;},
        function(e){pending32=null;throw e;});
      return pending32;
    };
    enter32._stage32=true;
    enterWorld=enter32;window.enterWorld=enter32;
    diag.enterWrapped32=true;
  }
}catch(e){diag.enterErr32=String(e);}
try{
  if(typeof __gpaTick==='function'&&!__gpaTick._stage32){
    var lastTick32=0;
    var tick32=function(){
      var now=Date.now();
      if(now-lastTick32<TICK_MS)return Promise.resolve();
      lastTick32=now;
      return (typeof __gpaYield==='function')
        ?__gpaYield():paintYield32();
    };
    tick32._stage32=true;
    __gpaTick=tick32;window.__gpaTick=tick32;
    diag.tickWrapped32=true;
  }
}catch(e){diag.tickErr32=String(e);}
try{localStorage.setItem('gpa_diag32',JSON.stringify(
  {t:Date.now(),lss:!!diag.loadServerSaveWrapped32,
   api:!!diag.apiWrapped32,enter:!!diag.enterWrapped32,
   tick:!!diag.tickWrapped32}));}catch(e){}
diag.ready=true;
})();
