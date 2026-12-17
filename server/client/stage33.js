/* GPA Sindh STAGE 33 (2026-12-17, Stage32 live Continue hang/crash).
   PREPARED LOCALLY ONLY — push/deploy only on the boss's Allow card.
   P92/bullets STAY. Diag __gpaStage33 / gpa_diag33 / gpa_build33.

   Evidence, two profiled blocks:
   A) First render: THREE getUniforms/shader setup ~1.7-2.3 s in
      one task, buildRoadGraph ~0.4 s synchronous before animate(),
      minimap getImageData ~0.3 s. Cloud desktop (no touch) also
      defaults to Very High tier (PERF_LOW=false, tier 3, pr 1.5,
      camFar 1750) at 1920px, so the first frame compiles/renders
      far more than the phone (Low tier). Weak GPU = hang/crash
      after 30%.
   B) Post-entry saturation (915x412, CPU x4, hanging getsession,
      JagguTest-like save): Stage32 entry itself works (2.5 s
      server wait, offline entry, worldDone ~19-26 s, heap 26 MB
      login / ~70 MB Ready), but Stage30+31 then immediately parse
      ~31 deferred scripts (punjab-roads.js 18 MB first) while
      Project4 waves, animate() and the minimap pixel-readback
      chain (stage9/10 getImageData, 3.5 s self-time in a 22.7 s
      profile) compete for the one main thread. Measured heap
      68 -> 164 MB in ~6 s, 9.5 s longtask, polls blocked 13 s
      then >20 s — page dead before a playable frame is seen.
      Build chunks are long too (people ~1.5 s, traffic+parking
      ~2.4 s synchronous at CPU x4). ENTER/DRIVE + HORN leak onto
      login because Stage13 reparents the drive column to #app
      (outside #hud) with fixed positioning.

   Injected twice by app.js:
   - phase=early (head, with Stage28 early): drive column hidden
     until world done; deferred-script gate — Stage30/31 appends
     queued FIFO, released ONE at a time only after worldDone +
     playable grace, heap guard + yields between parses; crash
     marker gpa_build33 persists until the queue settles
     (Stage28's marker was removed at worldDone, so a post-entry
     crash left no trace).
   - phase=late (after Stage32): gradual entry render ramp
     (far/fog/pixelRatio step up over ~4 s, saved tier untouched),
     road graph deferred past first frames, paint-yield build
     ticks (6 ms), minimap throttled while settling, save/build
     rescue watchdog, stage+heap log persisted for read-back. */
(function(){
'use strict';
var diag=window.__gpaStage33||(window.__gpaStage33={version:2,frames:0});
var src33='';
try{src33=(document.currentScript&&document.currentScript.src)||'';}catch(e){}
var phase33=/phase=late/.test(src33)?'late':'early';
diag.phase33=phase33;
function now33(){return Date.now();}
function heapMB33(){
  try{return Math.round(performance.memory.usedJSHeapSize/1048576);}
  catch(e){return -1;}
}
diag.heapMB33=heapMB33;
var DEFER33=['punjab-roads.js','punjab-water-polys.js',
  'punjab-water.js','balochistan-roads.js',
  'balochistan-water-polys.js','balochistan-water.js',
  'punjab-places.js','punjab-boundary.js','punjab-cities.js',
  'punjab-stations.js','punjab-railways.js','wave6-gate.js',
  'wave6-approach.js','punjab-terrain.js','project5.js',
  'balochistan-places.js','balochistan-boundary.js',
  'balochistan-terrain.js','balochistan-cities.js',
  'balochistan-stations.js','balochistan-railways.js',
  'p6-wave6-gate.js','p6-wave6-approach.js','project6.js',
  'fullmap-data.js','fullmap.js','pakistan-boundaries.js',
  'pakistan-map.js','palace.js','stadium.js','burj.js',
  'stage31-gfx-tex.js','stage31-veh-tex.js'];
var BIG33={'punjab-roads.js':1,'balochistan-roads.js':1,
  'fullmap-data.js':1,'stage31-gfx-tex.js':1,
  'stage31-veh-tex.js':1,'punjab-water-polys.js':1,
  'project5.js':1,'project6.js':1};
function deferFile33(src){
  var s=String(src||'').split('?')[0];
  for(var i=0;i<DEFER33.length;i++)
    if(s===DEFER33[i]||s.slice(-DEFER33[i].length-1)==='/'+DEFER33[i])
      return DEFER33[i];
  return null;
}
function releaseDue33(s){
  if(!s||!s.worldDone||!s.queued)return false;
  var age=s.now-s.worldDoneAt;
  if(age<s.graceMs)return false;
  /* Entry render ramp first: hold deferred parses until ~240
     frames have rendered (or 45 s), so shader setup and data
     parse never stack on a weak GPU/CPU. */
  if(typeof s.frames==='number'&&s.frames<240&&age<45000)
    return false;
  if(s.heapMB>=0&&s.heapMB>=s.heapCapMB&&
     age<s.graceMs+90000)return false;
  /* One big data file alone adds ~70 MB heap (punjab-roads
     measured 88->159 MB): only release it into a heap with
     headroom, unless held three minutes already. */
  if(s.big&&s.heapMB>=100&&age<s.graceMs+180000)return false;
  return true;
}
function minimapInterval33(s){
  return (s&&s.worldDone&&!s.queued&&
    s.now-s.worldDoneAt>90000)?600:2500;
}
diag.pure={DEFER33:DEFER33,deferFile33:deferFile33,
  releaseDue33:releaseDue33,minimapInterval33:minimapInterval33};
if(!diag._state33){
  diag._state33={queue:[],released:[],releasing:false,
    worldDoneAt:0,ultra:false,settled:false,lastDiagSave:0,
    rawSetInterval:window.setInterval.bind(window),
    rawSetTimeout:window.setTimeout.bind(window),
    origAppend:null,gateInstalled:false,cssInstalled:false,
    prevMarker:null,forcedReleases:0,heldSince:0,monitorArmed:false};
}
var st33=diag._state33;
diag.queue33=function(){return st33.queue.map(function(q){return q.file;});};
diag.released33=st33.released;
function graceMs33(){return st33.ultra?25000:12000;}
function heapCap33(){return st33.ultra?115:135;}
function saveDiag33(force){
  var t=now33();
  if(!force&&t-st33.lastDiagSave<2000)return;
  st33.lastDiagSave=t;
  try{localStorage.setItem('gpa_diag33',JSON.stringify({
    t:t,phase:phase33,ultra:st33.ultra,heapMB:heapMB33(),
    worldDone:!!window._worldDone,worldDoneAt:st33.worldDoneAt||0,
    queued:diag.queue33(),released:st33.released.slice(),
    forced:st33.forcedReleases,settled:st33.settled,
    prevMarker:st33.prevMarker,frames:diag.frames,
    ramped:!!diag.ramped33,graphBuilt:!!diag.graphBuilt33,
    stages:(diag.stages33||[]).slice(-12)}));}catch(e){}
}
diag.saveDiag33=saveDiag33;
try{
  var _prev=JSON.parse(localStorage.getItem('gpa_build33')||'null');
  if(_prev&&!_prev.settled&&now33()-(_prev.at||0)<30*60*1000){
    st33.ultra=true;diag.ultra33=true;st33.prevMarker=_prev;
    diag.prevMarker33=_prev;
  }
}catch(e){}
function installCss33(){
  if(st33.cssInstalled)return;st33.cssInstalled=true;
  try{
    if(document.getElementById('gpaStage33Css'))return;
    var css=document.createElement('style');
    css.id='gpaStage33Css';
    css.textContent=
      'body:not(.gpa33-world) #btnEnter,'+
      'body:not(.gpa33-world) #btnHorn,'+
      'body:not(.gpa33-world) #btnGas,'+
      'body:not(.gpa33-world) #btnBrake,'+
      'body:not(.gpa33-world) #btnLights,'+
      'body:not(.gpa33-world) #btnInd{display:none!important}';
    (document.head||document.documentElement).appendChild(css);
    diag.css33=true;
  }catch(e){diag.cssErr33=String(e);}
}
function sleep33(ms){
  return new Promise(function(r){st33.rawSetTimeout(r,ms);});
}
function releaseOne33(item){
  return new Promise(function(resolve){
    var node=item.node,done=false;
    var prevLoad=node.onload,prevErr=node.onerror;
    var fin=function(ok){
      if(done)return;done=true;
      st33.released.push(item.file);
      diag.lastReleased33=item.file;
      diag.heapAfterRelease33=heapMB33();
      saveDiag33(true);
      resolve(ok);
    };
    node.onload=function(ev){
      try{if(prevLoad)prevLoad.call(node,ev);}catch(e){}
      fin(true);
    };
    node.onerror=function(ev){
      try{if(prevErr)prevErr.call(node,ev);}catch(e){}
      fin(false);
    };
    node._gpa33Released=true;
    try{
      var parent=document.head||document.documentElement;
      st33.origAppend.call(parent,node);
    }catch(e){diag.releaseErr33=String(e);fin(false);return;}
    st33.rawSetTimeout(function(){fin(false);},45000);
  });
}
function pumpQueue33(){
  if(st33.releasing)return;
  var state={worldDone:!!window._worldDone,
    worldDoneAt:st33.worldDoneAt,now:now33(),
    queued:st33.queue.length,graceMs:graceMs33(),
    heapMB:heapMB33(),heapCapMB:heapCap33(),
    frames:diag.frames||0,
    big:!!(st33.queue[0]&&BIG33[st33.queue[0].file])};
  if(!releaseDue33(state)){
    if(st33.queue.length&&state.worldDone&&
       state.now-state.worldDoneAt>=state.graceMs){
      if(!st33.heldSince)st33.heldSince=state.now;
      diag.heldReason33='heap '+state.heapMB+'MB cap '+
        state.heapCapMB+'MB frames '+state.frames+
        (state.big?' big-file':'');
    }
    return;
  }
  if(st33.heldSince&&state.heapMB>=state.heapCapMB)
    st33.forcedReleases++;
  st33.heldSince=0;diag.heldReason33=null;
  st33.releasing=true;
  var item=st33.queue.shift();
  diag.releasing33=item.file;
  releaseOne33(item).then(function(){
    diag.releasing33=null;
    return sleep33(BIG33[item.file]?3500:600);
  }).then(function(){
    st33.releasing=false;
    pumpQueue33();
  });
}
diag.pumpQueue33=pumpQueue33;
function installGate33(){
  if(st33.gateInstalled)return;st33.gateInstalled=true;
  try{
    st33.origAppend=Node.prototype.appendChild;
    Node.prototype.appendChild=function(node){
      try{
        if(node&&node.tagName==='SCRIPT'&&!node._gpa33Released){
          var file=deferFile33(node.src||node.getAttribute('src'));
          if(file){
            st33.queue.push({file:file,node:node,queuedAt:now33()});
            diag.queued33=st33.queue.length;
            saveDiag33(false);
            return node;
          }
        }
      }catch(e){diag.gateErr33=String(e);}
      return st33.origAppend.call(this,node);
    };
    diag.gate33=true;
  }catch(e){diag.gateInstallErr33=String(e);}
}
function monitor33(){
  try{
    if(window._worldDone&&!st33.worldDoneAt){
      st33.worldDoneAt=now33();
      diag.worldDoneAt33=st33.worldDoneAt;
      diag.heapAtWorldDone33=heapMB33();
      saveDiag33(true);
    }
    if(window._worldDone&&document.body)
      document.body.classList.add('gpa33-world');
    try{
      if(typeof S!=='undefined'&&S&&Array.isArray(S.guns))
        diag.p92Present33=S.guns.indexOf('P92')>=0;
    }catch(e){}
    var L=window.__gpaLoad;
    var active=window._enteringWorld||window._buildingWorld||
      (window._worldDone&&!st33.settled);
    if(active&&!st33.settled){
      try{localStorage.setItem('gpa_build33',JSON.stringify({
        pct:L?Math.round(L.pct||0):0,label:L?L.label:'',
        stage:L?L.stage:'',heapMB:heapMB33(),at:now33(),
        worldDone:!!window._worldDone,
        queued:st33.queue.length,settled:false}));}catch(e){}
    }
    if(window._worldDone&&!st33.queue.length&&!st33.releasing&&
       st33.worldDoneAt&&now33()-st33.worldDoneAt>20000&&
       !st33.settled){
      st33.settled=true;diag.settled33=true;
      try{localStorage.removeItem('gpa_build33');}catch(e){}
      saveDiag33(true);
    }
    pumpQueue33();
  }catch(e){diag.monitorErr33=String(e);}
}
if(!st33.monitorArmed){
  st33.monitorArmed=true;
  st33.rawSetInterval(monitor33,500);
  diag.monitor33=true;
}
if(phase33==='early'){
  if(diag.earlyReady33)return;
  diag.earlyReady33=true;
  installCss33();
  installGate33();
  saveDiag33(true);
  diag.ready=true;
  return;
}
/* 1) Gradual first renders via renderer wrap. */
try{
  if(window.THREE&&THREE.WebGLRenderer&&!THREE.WebGLRenderer._stage33){
    var OrigRenderer=THREE.WebGLRenderer;
    var Wrapped=function(opts){
      var r=new OrigRenderer(opts);
      var origRender=r.render.bind(r);
      var t0=0,origFar=null,origFogFar=null,origPR=null;
      r.render=function(scene,camera){
        try{
          if(!window._worldDone||diag.frames<240){
            if(!t0){t0=Date.now();
              origFar=camera?camera.far:null;
              origFogFar=(scene&&scene.fog)?scene.fog.far:null;
              try{origPR=r.getPixelRatio();}catch(e){}
              try{if(origPR>1)r.setPixelRatio(1);}catch(e){}
            }
            diag.frames++;
            var k=Math.min(1,(Date.now()-t0)/4000);
            if(camera&&origFar){camera.far=260+(origFar-260)*k;
              camera.updateProjectionMatrix();}
            if(scene&&scene.fog&&origFogFar)
              scene.fog.far=240+(origFogFar-240)*k;
            if(k>=1&&diag.frames>=240){
              if(camera&&origFar){camera.far=origFar;
                camera.updateProjectionMatrix();}
              if(scene&&scene.fog&&origFogFar)scene.fog.far=origFogFar;
              try{if(origPR)r.setPixelRatio(origPR);}catch(e){}
              diag.ramped33=true;
            }
          }
        }catch(e){diag.renderErr33=String(e);}
        return origRender(scene,camera);
      };
      return r;
    };
    Wrapped.prototype=OrigRenderer.prototype;
    Wrapped._stage33=true;
    THREE.WebGLRenderer=Wrapped;
    diag.rendererWrapped33=true;
  }
}catch(e){diag.rendererErr33=String(e);}
/* 2) Road graph after entry, not before first frame. */
try{
  if(typeof buildRoadGraph==='function'&&!buildRoadGraph._stage33){
    var origGraph=buildRoadGraph;
    var graph33=function(cp){
      diag.graphDeferred33=true;
      setTimeout(function(){
        try{window._graph=origGraph(cp);diag.graphBuilt33=true;
          /* base extend ran against the placeholder and latched
             _graphExtended; clear so province lines can extend */
          window._graphExtended=false;window._graphExtending=false;
          try{if(typeof extendRoadGraphAsync==='function')
            extendRoadGraphAsync();}catch(e){}
        }catch(e){diag.graphErr33=String(e);}
      },2500);
      return window._graph||{N:[],E:[]};
    };
    graph33._stage33=true;
    buildRoadGraph=graph33;window.buildRoadGraph=graph33;
    diag.graphWrapped33=true;
  }
}catch(e){diag.graphWrapErr33=String(e);}

/* 3) Stage log persisted (read back where a live attempt died). */
diag.stages33=diag.stages33||[];
try{
  if(typeof __gpaStage==='function'&&!__gpaStage._stage33){
    var origStage33=__gpaStage;
    var stage33=function(pct,id,label){
      diag.stages33.push({ms:now33(),pct:pct,id:id,label:label,
        heapMB:heapMB33()});
      if(diag.stages33.length>60)diag.stages33.shift();
      saveDiag33(false);
      return origStage33(pct,id,label);
    };
    stage33._stage33=true;
    __gpaStage=stage33;window.__gpaStage=stage33;
    diag.stageLog33=true;
  }
}catch(e){diag.stageLogErr33=String(e);}
/* 4) Paint-yield build ticks, 6 ms budget. */
function paintYield33(){
  return new Promise(function(res){
    var done=false,fin=function(){if(!done){done=true;res();}};
    try{
      requestAnimationFrame(function(){
        requestAnimationFrame(function(){
          st33.rawSetTimeout(fin,0);});});
    }catch(e){}
    st33.rawSetTimeout(fin,120);
  });
}
diag.paintYield33=paintYield33;
try{
  if(typeof __gpaYield==='function'&&!__gpaYield._stage33){
    var y33=function(){return paintYield33();};
    y33._stage33=true;
    __gpaYield=y33;window.__gpaYield=y33;
    diag.yield33=true;
  }
  if(typeof __gpaTick==='function'&&!__gpaTick._stage33){
    var lastTick33=0;
    var tick33=function(){
      var t=now33();
      if(t-lastTick33<6)return Promise.resolve();
      lastTick33=t;
      return paintYield33();
    };
    tick33._stage33=true;
    __gpaTick=tick33;window.__gpaTick=tick33;
    diag.tick33=true;
  }
}catch(e){diag.yieldErr33=String(e);}
/* 5) Minimap repaint throttled while loading settles
      (getImageData readback chain measured 3.5 s self-time). */
try{
  if(typeof drawMinimap==='function'&&!drawMinimap._stage33){
    var origMm33=drawMinimap,lastMm33=0;
    var mm33=function(){
      var interval=minimapInterval33({
        worldDone:!!window._worldDone,
        worldDoneAt:st33.worldDoneAt,now:now33(),
        queued:st33.queue.length+(st33.releasing?1:0)});
      var t=now33();
      if(t-lastMm33<interval){
        diag.minimapThrottled33=(diag.minimapThrottled33||0)+1;
        return;
      }
      lastMm33=t;
      return origMm33.apply(this,arguments);
    };
    mm33._stage33=true;
    drawMinimap=mm33;window.drawMinimap=mm33;
    diag.minimapWrapped33=true;
  }
}catch(e){diag.minimapErr33=String(e);}
/* 6) Save/build rescue watchdog. */
var buildStart33=0,enterRetry33=0;
var wd33=st33.rawSetInterval(function(){
  try{
    if(st33.settled&&window._worldDone){clearInterval(wd33);return;}
    var L=window.__gpaLoad;
    var stage=L?L.stage:null;
    var stageAge=L?now33()-(L.stageT0||now33()):0;
    if(window._buildingWorld&&!buildStart33)buildStart33=now33();
    if(!window._buildingWorld)buildStart33=0;
    if(window._enteringWorld&&!window._buildingWorld&&
       !window._worldDone&&stage==='save'&&stageAge>6000&&
       typeof S!=='undefined'&&S&&
       typeof enterWorld==='function'){
      diag.saveRescue33=(diag.saveRescue33||0)+1;
      var r=enterWorld();
      if(r&&r.catch)r.catch(function(e){
        diag.saveRescueErr33=String(e);});
      return;
    }
    if(window._enteringWorld&&!window._buildingWorld&&
       !window._worldDone&&stage==='world'&&stageAge>20000&&
       !enterRetry33&&typeof enterWorld==='function'){
      enterRetry33=now33();
      diag.enterRetry33=1;
      var r2=enterWorld();
      if(r2&&r2.catch)r2.catch(function(e){
        diag.enterRetryErr33=String(e);});
      return;
    }
    if(window._buildingWorld&&buildStart33&&
       now33()-buildStart33>50000&&!window._worldDone&&
       typeof scene!=='undefined'&&scene&&
       typeof player!=='undefined'&&player){
      diag.buildRescue33=(diag.buildRescue33||0)+1;
      window._worldDone=true;
      try{if(typeof __gpaStage==='function')
        __gpaStage(100,'done','Ready');}catch(e){}
      try{if(typeof __gpaHideBar==='function')__gpaHideBar();}
      catch(e){}
      try{if(typeof animate==='function')animate();}catch(e){}
      saveDiag33(true);
    }
  }catch(e){diag.watchdogErr33=String(e);}
},500);
diag.watchdog33=true;
try{
  diag.p92Present33=!!(typeof S!=='undefined'&&S&&
    Array.isArray(S.guns)&&S.guns.indexOf('P92')>=0);
}catch(e){}
try{
  window.addEventListener('error',function(ev){
    try{localStorage.setItem('gpa_last_error33',JSON.stringify({
      t:now33(),msg:String(ev.message||'').slice(0,300),
      src:String(ev.filename||'').slice(-60),line:ev.lineno||0,
      heapMB:heapMB33(),worldDone:!!window._worldDone,
      queued:st33.queue.length}));}catch(e){}
  });
}catch(e){}
diag.lateReady33=true;
saveDiag33(true);
diag.ready=true;
})();
