/* GPA Sindh STAGE 28 (2026-12-16, Continue/world-load crash).
   PREPARED LOCALLY ONLY — do NOT push until boss says ready for the
   approval card. Bullets/P92 STAY. Diag __gpaStage28.

   Injected TWICE by server/src/app.js:
   - phase=early, in <head> before the base CSS/body/scripts:
     Stage25/27 "early" tags were appended before </body>, i.e.
     after the 17 MB base index and every province script had
     already parsed, decoded textures and registered loops. This
     tag is genuinely first, so it can (a) present Low graphics
     to the base PERF init without overwriting the saved tier,
     (b) intercept THREE the moment it is assigned and cap the
     renderer/texture/GLTF load before initThree runs,
     (c) dedupe the base intervals/animate RAF that every
     Continue retry used to register again, and (d) strip the
     full-screen overlay animations/compositing layers.
   - phase=late, after Stage27: overlay-leak cleanup (duplicate
     stage pills/garages/trips, splash/loading/login/loadbar
     removed once the world is done), heap monitor, renderer
     backing-store cap, WebGL context-loss guard, and restoring
     the boss's saved graphics tier after provinces finish.

   Preserved: Stage24/25 entry, Stage26 gameplay fixes and
   Stage27 build chunking/deferred builders/clock. Stage28 only
   removes load/memory/overlay pressure around them. */
(function(){
'use strict';
var diag=window.__gpaStage28||(window.__gpaStage28={version:1});
var src28='';
try{src28=(document.currentScript&&document.currentScript.src)||'';}catch(e){}
var phase28=/phase=late/.test(src28)?'late':'early';
diag.phase28=phase28;
function now28(){return Date.now();}
function $(id){try{return document.getElementById(id);}catch(e){return null;}}

/* ---------- pure helpers (unit-tested in harness) ---------------- */
/* Cap the drawing-buffer area, not just the ratio: a 1920x959
   cloud window at pixelRatio 2 is a ~7.4 Mpx framebuffer before
   the world even exists. */
function pixelRatioCap28(w,h,ultra){
  var area=Math.max(1,(w||1)*(h||1));
  var maxPx=ultra?800000:1200000;
  var cap=Math.sqrt(maxPx/area);
  return Math.max(0.5,Math.min(ultra?0.75:0.9,cap));
}
function textureScale28(w,h,ultra){
  var maxDim=ultra?384:512;
  var m=Math.max(w||0,h||0);
  if(!m||m<=maxDim)return 1;
  return maxDim/m;
}
/* Old repair overlays: keep only the newest (Stage26) pill /
   garage / trip / speed node; every earlier stage left its own
   fixed-position node in the DOM forever. */
function shouldRemoveOverlay28(id){
  if(!id)return false;
  var m=String(id).match(/^gpa(?:NavPill|Garage|Trip|Speed)(\d+)$/);
  if(m)return parseInt(m[1],10)<26;
  return false;
}
var DEDUPE_MARKERS28=['tickClock','missRollover','Salary paid',
  'persist()','_setProgress','__gpaSplashStarted'];
function intervalKey28(fn,delay){
  if(typeof fn!=='function')return null;
  var src='';
  try{src=String(fn);}catch(e){}
  for(var i=0;i<DEDUPE_MARKERS28.length;i++){
    if(fn.name===DEDUPE_MARKERS28[i]||
       src.indexOf(DEDUPE_MARKERS28[i])>=0)
      return DEDUPE_MARKERS28[i]+'@'+(delay||0);
  }
  return null;
}
function heapRatio28(){
  try{
    var m=window.performance&&performance.memory;
    if(m&&m.jsHeapSizeLimit>0)
      return m.usedJSHeapSize/m.jsHeapSizeLimit;
  }catch(e){}
  return 0;
}
diag.pure={pixelRatioCap28:pixelRatioCap28,
  textureScale28:textureScale28,
  shouldRemoveOverlay28:shouldRemoveOverlay28,
  intervalKey28:intervalKey28,heapRatio28:heapRatio28};
diag.heapRatio28=heapRatio28;

/* ---------- shared state ----------------------------------------- */
if(!diag._state28){
  diag._state28={
    rawSetInterval:window.setInterval.bind(window),
    rawSetTimeout:window.setTimeout.bind(window),
    rawClearInterval:window.clearInterval.bind(window),
    rawRAF:window.requestAnimationFrame?
      window.requestAnimationFrame.bind(window):null,
    ultra:false,savedTier:null,manualTier:false,
    intervals:{},intervalsDeduped:0,animatePending:false,
    animateDeduped:0,rendererByCanvas:null,textureQueue:[],
    textureActive:0,texturesQueued:0,texturesDownscaled:0,
    gltfQueue:[],gltfActive:0,overlaysRemoved:0,
    duplicatesRemoved:0,qualityRestored:false,
    provincesDoneAt:0,lastCleanup:0,three:null};
}
var st28=diag._state28;
function building28(){return !window._provincesDone;}
function sleep28(ms){
  return new Promise(function(res){
    st28.rawSetTimeout(res,Math.max(0,ms||0));});
}

/* Crash-loop: Stage27's marker (or ours) left mid-build means
   the last attempt died loading the world -> ultra-low. */
try{
  ['gpa_build28','gpa_build27'].forEach(function(k){
    var mk=JSON.parse(localStorage.getItem(k)||'null');
    if(mk&&mk.pct>=30&&mk.pct<100&&now28()-(mk.at||0)<30*60*1000){
      st28.ultra=true;diag.ultraLow28=true;diag.crashMarker28=mk;
    }
  });
}catch(e){}

/* ---------- Low tier presented to base init ----------------------- */
/* Base reads localStorage gpa_gfx once to build PERF/gfxTier.
   Present "0" (Low) until provinces are done WITHOUT touching
   the stored value; the saved tier is restored afterwards. */
function installTierGate28(){
  if(st28.tierGate)return;st28.tierGate=true;
  try{
    var raw=localStorage.getItem('gpa_gfx');
    var v=parseInt(raw,10);
    st28.savedTier=(v>=0&&v<=4)?v:null;
    diag.savedTier28=st28.savedTier;
    var proto=Object.getPrototypeOf(localStorage);
    var origGet=proto.getItem,origSet=proto.setItem;
    proto.getItem=function(k){
      if(k==='gpa_gfx'&&building28()&&!st28.manualTier)
        return '0';
      return origGet.call(this,k);
    };
    proto.setItem=function(k,val){
      var r=origSet.call(this,k,val);
      if(k==='gpa_gfx'&&window._worldDone){
        st28.manualTier=true;
        var nv=parseInt(val,10);
        if(nv>=0&&nv<=4)st28.savedTier=nv;
      }
      return r;
    };
    diag.tierGate28=true;
  }catch(e){diag.tierGateErr28=String(e);}
}

/* ---------- overlay compositing strip ----------------------------- */
function installOverlayCss28(){
  try{
    if($('gpaStage28Css'))return;
    var css=document.createElement('style');
    css.id='gpaStage28Css';
    css.textContent=
      '#splashScreen,#loadingScreen,#loginScreen,#gpaLoadBar{'+
      'animation:none!important;backdrop-filter:none!important;'+
      '-webkit-backdrop-filter:none!important;box-shadow:none!important;'+
      'will-change:auto!important;contain:layout paint style}'+
      '#gpaLoadBarFill{transition:none!important}'+
      '#gpaLoadBarFill::after{animation:none!important;content:none!important}'+
      '.gpa-splash-inner,.gpa-load-inner{animation:none!important;'+
      'text-shadow:none!important}';
    (document.head||document.documentElement).appendChild(css);
    diag.overlayCss28=true;
  }catch(e){diag.overlayCssErr28=String(e);}
}

/* ---------- interval / animate dedupe ----------------------------- */
/* Every enterWorld() retry registered tickClock, persist,
   salary and rollover intervals again, and animate() could be
   started twice — duplicate loops on a crashing page. */
function installLoopDedupe28(){
  if(st28.loopDedupe)return;st28.loopDedupe=true;
  var prevInterval=window.setInterval;
  window.setInterval=function(fn,delay){
    var key=intervalKey28(fn,delay);
    if(key&&st28.intervals[key]!=null){
      st28.intervalsDeduped++;
      diag.intervalsDeduped28=st28.intervalsDeduped;
      return st28.intervals[key];
    }
    var id=prevInterval.apply(window,arguments);
    if(key)st28.intervals[key]=id;
    return id;
  };
  var prevClear=window.clearInterval;
  window.clearInterval=function(id){
    Object.keys(st28.intervals).forEach(function(k){
      if(st28.intervals[k]===id)delete st28.intervals[k];
    });
    return prevClear.apply(window,arguments);
  };
  if(st28.rawRAF){
    var prevRAF=window.requestAnimationFrame;
    window.requestAnimationFrame=function(fn){
      if(fn&&fn.name==='animate'){
        if(st28.animatePending){
          st28.animateDeduped++;
          diag.animateDeduped28=st28.animateDeduped;
          return 0;
        }
        st28.animatePending=true;
        return prevRAF.call(window,function(t){
          st28.animatePending=false;
          return fn(t);
        });
      }
      return prevRAF.apply(window,arguments);
    };
  }
  diag.loopDedupe28=true;
}

/* ---------- THREE interception: renderer/textures/GLTF ------------ */
function capRenderer28(r){
  try{
    if(!r||r._stage28)return r;
    r._stage28=true;
    var origPR=r.setPixelRatio.bind(r);
    var origSize=r.setSize.bind(r);
    var desired=st28.ultra?0.75:0.9;
    /* Stage29 fix: THREE setPixelRatio() internally calls
       this.setSize(), and the wrapped setSize called origPR
       (setPixelRatio) again -> infinite recursion, RangeError
       at 40% world build. Reentrancy guard breaks the cycle:
       the inner setSize goes straight to the original. */
    var inCap28=false;
    r.setPixelRatio=function(v){
      desired=v||desired;
      var cap=building28()?Math.min(desired,st28.ultra?0.75:0.9)
                          :desired;
      if(inCap28)return origPR(cap);
      inCap28=true;
      try{return origPR(cap);}finally{inCap28=false;}
    };
    r.setSize=function(w,h,updateStyle){
      if(inCap28)return origSize(w,h,updateStyle);
      if(building28()){
        var cap=pixelRatioCap28(w,h,st28.ultra);
        inCap28=true;
        try{origPR(Math.min(desired,cap));}finally{inCap28=false;}
        diag.rendererBackingCap28=Math.round(cap*100)/100;
      }
      return origSize(w,h,updateStyle);
    };
    if(r.shadowMap)r.shadowMap.enabled=false;
    diag.rendererCapped28=true;
  }catch(e){diag.rendererCapErr28=String(e);}
  return r;
}
function wrapRendererCtor28(THREE){
  try{
    if(!THREE.WebGLRenderer||THREE.WebGLRenderer._stage28)return;
    var Orig=THREE.WebGLRenderer;
    var Wrapped=function(opts){
      opts=Object.assign({},opts||{});
      /* One renderer per canvas: a failed build + Continue retry
         used to create a second WebGL context on #c3d while the
         first (and its GPU buffers) leaked. */
      if(opts.canvas&&st28.rendererByCanvas===opts.canvas&&
         st28.renderer28){
        diag.rendererReused28=(diag.rendererReused28||0)+1;
        return st28.renderer28;
      }
      if(building28()){
        opts.antialias=false;
        opts.stencil=false;
        opts.preserveDrawingBuffer=false;
        opts.powerPreference='low-power';
        opts.failIfMajorPerformanceCaveat=false;
      }
      var r=capRenderer28(new Orig(opts));
      if(opts.canvas){
        st28.rendererByCanvas=opts.canvas;
        st28.renderer28=r;
      }
      return r;
    };
    Wrapped.prototype=Orig.prototype;
    Wrapped._stage28=true;
    THREE.WebGLRenderer=Wrapped;
  }catch(e){diag.rendererCtorErr28=String(e);}
}
function downscaleTexture28(THREE,tex){
  try{
    var img=tex&&tex.image;
    if(!img||!img.width||!img.height)return tex;
    var scale=textureScale28(img.width,img.height,st28.ultra);
    if(scale<1&&document.createElement){
      var cv=document.createElement('canvas');
      cv.width=Math.max(1,Math.round(img.width*scale));
      cv.height=Math.max(1,Math.round(img.height*scale));
      cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);
      tex.image=cv;
      st28.texturesDownscaled++;
      diag.texturesDownscaled28=st28.texturesDownscaled;
    }
    tex.anisotropy=1;
    tex.generateMipmaps=false;
    if(THREE.LinearFilter)tex.minFilter=THREE.LinearFilter;
    tex.needsUpdate=true;
  }catch(e){}
  return tex;
}
function pumpTextureQueue28(){
  while(st28.textureActive<2&&st28.textureQueue.length){
    var job=st28.textureQueue.shift();
    st28.textureActive++;
    var done=false;
    var finish=function(){
      if(done)return;done=true;
      st28.textureActive--;
      st28.rawSetTimeout(pumpTextureQueue28,30);
    };
    try{
      job.origLoad(job.url,function(tex){
        downscaleTexture28(job.THREE,tex);
        try{
          job.placeholder.image=tex.image;
          job.placeholder.anisotropy=1;
          job.placeholder.generateMipmaps=false;
          if(job.THREE.LinearFilter)
            job.placeholder.minFilter=job.THREE.LinearFilter;
          job.placeholder.needsUpdate=true;
        }catch(e){}
        finish();
        if(job.onLoad)job.onLoad(job.placeholder);
      },job.onProgress,function(err){
        finish();
        if(job.onError)job.onError(err);
      });
    }catch(e){finish();if(job.onError)job.onError(e);}
  }
}
function wrapTextureLoader28(THREE){
  try{
    if(!THREE.TextureLoader||THREE.TextureLoader._stage28)return;
    var Orig=THREE.TextureLoader;
    var Wrapped=function(manager){
      var loader=new Orig(manager);
      var origLoad=loader.load.bind(loader);
      loader.load=function(url,onLoad,onProgress,onError){
        /* Splash preload fired every packed texture at once:
           parallel data-URI decode + GPU upload spike before
           login. Queue two at a time; callers keep a real
           Texture placeholder that fills in on arrival. */
        if(!building28())
          return origLoad(url,onLoad,onProgress,onError);
        var placeholder=null;
        try{placeholder=new THREE.Texture();}catch(e){}
        if(!placeholder)
          return origLoad(url,onLoad,onProgress,onError);
        st28.texturesQueued++;
        diag.texturesQueued28=st28.texturesQueued;
        st28.textureQueue.push({THREE:THREE,origLoad:origLoad,
          url:url,onLoad:onLoad,onProgress:onProgress,
          onError:onError,placeholder:placeholder});
        pumpTextureQueue28();
        return placeholder;
      };
      return loader;
    };
    Wrapped.prototype=Orig.prototype;
    Wrapped._stage28=true;
    THREE.TextureLoader=Wrapped;
  }catch(e){diag.textureLoaderErr28=String(e);}
}
function wrapGltfLoader28(THREE){
  try{
    if(!THREE.GLTFLoader||THREE.GLTFLoader._stage28)return;
    var Orig=THREE.GLTFLoader;
    var Wrapped=function(manager){
      var loader=new Orig(manager);
      if(typeof loader.loadAsync==='function'){
        var origAsync=loader.loadAsync.bind(loader);
        loader.loadAsync=function(url,onProgress){
          /* Fortuner GLBs: one at a time, never during build. */
          var run=function(){
            st28.gltfActive++;
            return origAsync(url,onProgress).then(function(g){
              st28.gltfActive--;return g;
            },function(e){st28.gltfActive--;throw e;});
          };
          if(st28.gltfActive>0||window._buildingWorld){
            diag.gltfQueued28=(diag.gltfQueued28||0)+1;
            return sleep28(400).then(function(){
              return loader.loadAsync(url,onProgress);});
          }
          return run();
        };
      }
      return loader;
    };
    Wrapped.prototype=Orig.prototype;
    Wrapped._stage28=true;
    THREE.GLTFLoader=Wrapped;
  }catch(e){diag.gltfLoaderErr28=String(e);}
}
function wrapThree28(THREE){
  if(!THREE||typeof THREE!=='object')return THREE;
  st28.three=THREE;
  wrapRendererCtor28(THREE);
  wrapTextureLoader28(THREE);
  wrapGltfLoader28(THREE);
  diag.threeWrapped28=true;
  return THREE;
}
diag.wrapThree28=wrapThree28;
function installThreeIntercept28(){
  if(st28.threeIntercept)return;st28.threeIntercept=true;
  try{
    if(window.THREE){wrapThree28(window.THREE);return;}
    var value;
    Object.defineProperty(window,'THREE',{
      configurable:true,enumerable:true,
      get:function(){return value;},
      set:function(v){value=wrapThree28(v);}
    });
    diag.threeIntercept28=true;
  }catch(e){diag.threeInterceptErr28=String(e);}
}

if(phase28==='early'){
  if(diag.earlyReady28)return;
  diag.earlyReady28=true;
  installTierGate28();
  installOverlayCss28();
  installLoopDedupe28();
  installThreeIntercept28();
  diag.ready=true;
  return;
}

/* ---------- late: overlay leak cleanup ---------------------------- */
if(diag.lateReady28)return;
diag.lateReady28=true;
installOverlayCss28();
if(window.THREE)wrapThree28(window.THREE);
try{
  if(typeof renderer!=='undefined'&&renderer)
    capRenderer28(renderer);
}catch(e){}

function cleanupOverlays28(reason){
  try{
    var removed=0;
    /* Duplicate IDs: keep the first, remove later copies. */
    var seen={},all=document.querySelectorAll('[id]');
    for(var i=0;i<all.length;i++){
      var el=all[i];
      if(seen[el.id]){
        if(el.parentNode)el.parentNode.removeChild(el);
        removed++;st28.duplicatesRemoved++;
      }else seen[el.id]=el;
    }
    /* Superseded stage overlays. */
    all=document.querySelectorAll('[id]');
    for(var j=0;j<all.length;j++){
      if(shouldRemoveOverlay28(all[j].id)&&all[j].parentNode){
        all[j].parentNode.removeChild(all[j]);
        removed++;
      }
    }
    var splash=$('splashScreen'),loading=$('loadingScreen'),
        login=$('loginScreen'),bar=$('gpaLoadBar');
    if(window._buildingWorld||window._worldDone){
      [splash,loading].forEach(function(o){
        if(o){o.style.display='none';
          o.style.contentVisibility='hidden';}
      });
      if(login&&window._buildingWorld){
        login.style.display='none';
        login.style.contentVisibility='hidden';
      }
    }
    if(window._worldDone){
      /* Entry overlays are dead weight over the canvas now;
         remove them so their layers/listeners cannot leak
         into play. __gpaSetBar/_showLogin null-check these. */
      [splash,loading,login,bar].forEach(function(o){
        if(o&&o.parentNode){
          o.parentNode.removeChild(o);removed++;
        }
      });
    }
    st28.overlaysRemoved+=removed;
    diag.overlaysRemoved28=st28.overlaysRemoved;
    diag.duplicatesRemoved28=st28.duplicatesRemoved;
    diag.lastOverlayCleanup28=reason;
    st28.lastCleanup=now28();
    return removed;
  }catch(e){diag.overlayCleanupErr28=String(e);return 0;}
}
diag.cleanupOverlays28=cleanupOverlays28;

/* Debounced observer: catch overlays stages append during play
   without scanning on a timer forever. */
try{
  if(window.MutationObserver&&document.body){
    var pending=false;
    var mo=new MutationObserver(function(){
      if(pending)return;pending=true;
      st28.rawSetTimeout(function(){
        pending=false;
        if(now28()-st28.lastCleanup>2000)
          cleanupOverlays28('mutation');
      },800);
    });
    mo.observe(document.body,{childList:true});
    diag.overlayObserver28=true;
  }
}catch(e){}

/* ---------- enterWorld guard + context loss ----------------------- */
try{
  if(typeof window.enterWorld==='function'&&
     !window.enterWorld._stage28){
    var origEnter28=window.enterWorld;
    var enter28=function(){
      cleanupOverlays28('enter');
      try{
        if(window.__PERF){
          window.__PERF.pixelRatio=st28.ultra?0.75:0.9;
          window.__PERF.fogFar=420;window.__PERF.camFar=850;
          window.__PERF.cullDist=300;window.__PERF.chunkR=660;
        }
        if(typeof renderer!=='undefined'&&renderer)
          capRenderer28(renderer);
      }catch(e){}
      var r=origEnter28.apply(this,arguments);
      if(r&&typeof r.then==='function'){
        return r.then(function(v){
          cleanupOverlays28('enter-done');return v;
        },function(e){
          cleanupOverlays28('enter-failed');
          try{
            if(typeof renderer!=='undefined'&&renderer&&
               renderer.renderLists)renderer.renderLists.dispose();
          }catch(e2){}
          throw e;
        });
      }
      return r;
    };
    enter28._stage28=true;
    window.enterWorld=enter28;
    try{eval('enterWorld=enter28;');}catch(e){}
    diag.enterWrapped28=true;
  }
}catch(e){diag.enterWrapErr28=String(e);}
try{
  var cv=$('c3d');
  if(cv&&!cv._stage28Ctx){
    cv._stage28Ctx=true;
    cv.addEventListener('webglcontextlost',function(ev){
      ev.preventDefault();
      diag.contextLost28=(diag.contextLost28||0)+1;
      cleanupOverlays28('context-lost');
    },false);
    cv.addEventListener('webglcontextrestored',function(){
      diag.contextRestored28=(diag.contextRestored28||0)+1;
      try{
        if(typeof renderer!=='undefined'&&renderer){
          capRenderer28(renderer);
          renderer.setPixelRatio(st28.ultra?0.75:0.9);
        }
      }catch(e){}
    },false);
    diag.contextGuard28=true;
  }
}catch(e){}

/* ---------- monitor: marker, heap, quality restore ---------------- */
function maybeRestoreQuality28(){
  try{
    if(st28.qualityRestored||st28.manualTier)return;
    if(!window._worldDone||!window._provincesDone)return;
    if(!st28.provincesDoneAt){
      st28.provincesDoneAt=now28();return;
    }
    if(now28()-st28.provincesDoneAt<8000)return;
    st28.qualityRestored=true;
    var want=st28.savedTier;
    if(want==null||want<=0){
      diag.qualityRestoredTier28=0;return;
    }
    if(heapRatio28()>0.8)want=Math.min(want,1);
    if(typeof window.applyGfxTier==='function'){
      window.applyGfxTier(want);
      diag.qualityRestoredTier28=want;
    }
  }catch(e){diag.qualityRestoreErr28=String(e);}
}
st28.rawSetInterval(function(){
  try{
    var L=window.__gpaLoad;
    var pct=L?Math.round(L.pct||0):0;
    if(window._buildingWorld&&pct>=30&&pct<100){
      try{localStorage.setItem('gpa_build28',JSON.stringify(
        {pct:pct,label:L?L.label:'',at:now28()}));}catch(e){}
      diag.buildMarker28=pct;
      if(now28()-st28.lastCleanup>5000)
        cleanupOverlays28('building');
    }
    if(window._worldDone){
      try{localStorage.removeItem('gpa_build28');}catch(e){}
      cleanupOverlays28('world-done');
      maybeRestoreQuality28();
    }
    if(heapRatio28()>0.85){
      diag.heapRelief28=(diag.heapRelief28||0)+1;
      cleanupOverlays28('heap');
      try{
        if(typeof _ghCache!=='undefined'&&_ghCache&&_ghCache.clear)
          _ghCache.clear();
      }catch(e){}
      try{
        if(typeof renderer!=='undefined'&&renderer&&
           renderer.renderLists)renderer.renderLists.dispose();
      }catch(e){}
    }
  }catch(e){diag.monitorErr28=String(e);}
},1000);
cleanupOverlays28('late');
diag.ready=true;
})();

/* ===== ChatGPT Mehran upgrade (2026-12-16), applied 2026-12-17 =====
   The supplied ZIP changed only index.html (+6,397 bytes), but the
   17.4 MB index.html exceeds the GitHub connector 16 MiB snapshot
   limit, so the identical addMehran() builder is applied here as a
   late patch to GPAVehicles instead of replacing index.html.
   Only SuzukiMehran is routed to it; all other vehicles/systems
   untouched. One bug fixed: rear bumper box was missing its width
   argument in the supplied file. */
(function(){
'use strict';
try{
  var srcM=(document.currentScript&&document.currentScript.src)||'';
  if(!/phase=late/.test(srcM))return;
  if(!window.GPAVehicles||!window.THREE)return;
  var THREE=window.THREE;
  var cacheM={geo:{},mat:{}};
  function mat(color,roughness,metalness){
    roughness=roughness===undefined?0.78:roughness;
    metalness=metalness===undefined?0:metalness;
    var key=String(color)+'|'+roughness+'|'+metalness;
    return cacheM.mat[key]||(cacheM.mat[key]=
      new THREE.MeshStandardMaterial({color:color,roughness:roughness,metalness:metalness}));
  }
  var M={rubber:mat(0x17191b,1),rim:mat(0x9aa2a8,.35,.65),
    black:mat(0x202326),plate:mat(0xf4f2e9)};
  function mesh(g,m,x,y,z){var o=new THREE.Mesh(g,m);
    o.position.set(x||0,y||0,z||0);return o;}
  function box(g,x,y,z,sx,sy,sz,material){
    var k='b'+sx+','+sy+','+sz;
    var geo=cacheM.geo[k]||(cacheM.geo[k]=new THREE.BoxGeometry(sx,sy,sz));
    var o=mesh(geo,material,x,y,z);g.add(o);return o;}
  function cylinder(g,radius,depth,material,x,y,z,axis,segments){
    segments=segments||10;
    var k='c'+radius+','+depth+','+segments;
    var geo=cacheM.geo[k]||(cacheM.geo[k]=
      new THREE.CylinderGeometry(radius,radius,depth,segments));
    var o=new THREE.Mesh(geo,material);
    if(axis==='x')o.rotation.z=Math.PI/2;
    if(axis==='z')o.rotation.x=Math.PI/2;
    o.position.set(x,y,z);g.add(o);return o;}
  function wheel(g,x,z,y,r,wide){
    cylinder(g,r,wide,M.rubber,x,y,z,'z',10);
    cylinder(g,r*.62,wide*1.08,M.rim,x,y,z,'z',8);
    cylinder(g,r*.20,wide*1.1,M.black,x,y,z,'z',8);}
  function carWheels(g,d,r){
    r=r||.34;
    var xF=-d.len*.31,xR=d.len*.31,z=d.w*.52;
    [xF,xR].forEach(function(x){[-1,1].forEach(function(side){
      wheel(g,x,side*z,.40,r,.17);});});
    [xF,xR].forEach(function(x){[-1,1].forEach(function(side){
      var a=mesh(new THREE.TorusGeometry(r*1.08,.045,3,9,Math.PI),
        mat(0x303438),x,.40,side*(d.w*.50));
      a.rotation.z=Math.PI;g.add(a);});});}
  function plate(g,x,y,z){
    box(g,x,y,z,.34,.12,.025,M.plate);
    box(g,x-.12,y,z+.014,.025,.025,.012,M.black);}
  /* ===== SUZUKI MEHRAN — dedicated Pakistan-market realistic model =====
     Scoped only to SuzukiMehran. Other vehicle builders remain unchanged.
     Library axes: front = -X, width = Z, up = Y. */
  function addMehran(g,d,color) {
    const L=d.len, W=d.w, H=d.h, base=.48;
    const body=mat(color,.72,0), dark=mat(0x202326), trim=mat(0x34383b,.68,.12);
    const chrome=mat(0xaeb7bd,.32,.62), rubber=M.rubber, seatMat=mat(0x292725,.94,0);
    const glass=new THREE.MeshStandardMaterial({
      color:0x30495a, roughness:.20, metalness:.08,
      transparent:true, opacity:.43, depthWrite:false
    });
    const lamp=mat(0xfff0c5,.28,.05), tail=mat(0xb51f27,.36,.08);
    const amber=mat(0xe88a22,.4,.05);
    const y0=base, front=-L*.5, rear=L*.5;

    /* Lower shell, compact bonnet, rear hatch and upright cabin silhouette. */
    box(g,0,y0+.31,0,L*.91,.52,W*.92,body);
    box(g,-L*.315,y0+.57,0,L*.34,.16,W*.88,body);
    box(g,L*.365,y0+.53,0,L*.22,.22,W*.88,body);
    box(g,-.015,y0+.88,0,L*.53,.69,W*.82,body);
    box(g,-.015,y0+1.235,0,L*.49,.075,W*.77,body);
    /* Bonnet edge, hatch seam and waistline trim. */
    for(const side of [-1,1]) {
      box(g,-L*.315,y0+.665,side*W*.455,L*.30,.018,.018,trim);
      box(g,L*.365,y0+.62,side*W*.455,.018,.34,.018,trim);
      box(g,.04,y0+.70,side*W*.468,L*.47,.018,.018,chrome);
      box(g,-.04,y0+.39,side*W*.472,L*.58,.035,.025,trim);
    }

    /* Transparent front, rear and four side window panes; black rubber seals. */
    const pane=(x,y,z,sx,sy,sz,ry=0)=>{
      const o=box(g,x,y,z,sx,sy,sz,glass); o.rotation.y=ry; return o;
    };
    pane(-L*.205,y0+1.02,0,.045,.43,W*.68,-.20);
    pane(L*.225,y0+1.02,0,.045,.43,W*.68,.16);
    for(const side of [-1,1]) {
      pane(-.36,y0+1.055,side*W*.421,.46,.38,.025);
      pane(.245,y0+1.055,side*W*.421,.49,.38,.025);
      pane(.76,y0+1.055,side*W*.421,.25,.38,.025);
      box(g,-.065,y0+1.055,side*W*.438,.035,.42,.035,trim);
      box(g,.505,y0+1.055,side*W*.438,.035,.42,.035,trim);
      box(g,-.60,y0+1.035,side*W*.47,.025,.46,.025,dark);
      box(g,.91,y0+1.035,side*W*.47,.025,.46,.025,dark);
      /* Door handles, lock cylinders, door seams and mirror housings. */
      for(const x of [-.30,.38]) {
        box(g,x,y0+.77,side*W*.477,.14,.035,.022,chrome);
        cylinder(g,.012,.012,dark,x-.065,y0+.77,side*W*.493,'z',6);
      }
      box(g,-.02,y0+.42,side*W*.475,.018,.30,.012,trim);
      const mirror=box(g,-.64,y0+1.02,side*W*.57,.17,.10,.13,dark);
      mirror.rotation.y=side*.16;
      box(g,-.64,y0+1.02,side*W*.61,.10,.045,.035,chrome);
      /* Side rubbing strip and small indicator. */
      box(g,.02,y0+.58,side*W*.478,.56,.045,.022,trim);
      box(g,-.61,y0+.83,side*W*.486,.09,.045,.025,amber);
    }

    /* Pakistani Mehran front fascia: rectangular lamps, narrow grille, bumper. */
    box(g,front+.015,y0+.53,0,.055,.20,W*.76,dark);
    for(let i=0;i<4;i++)
      box(g,front-.018,y0+.49+i*.035,0,.018,.012,W*.38,chrome);
    for(const side of [-1,1]) {
      box(g,front-.035,y0+.66,side*W*.335,.10,.16,.25,lamp);
      box(g,front-.04,y0+.66,side*W*.335,.025,.18,.27,chrome);
      box(g,front-.04,y0+.39,side*W*.36,.06,.075,.18,amber);
      box(g,rear-.015,y0+.61,side*W*.36,.10,.22,.15,tail);
      box(g,rear-.025,y0+.46,side*W*.36,.08,.07,.15,amber);
      box(g,rear-.025,y0+.73,side*W*.36,.08,.06,.15,mat(0xf1e9d8));
    }
    box(g,front-.075,y0+.30,0,.15,.12,W*.98,trim);
    box(g,rear+.075,y0+.30,0,.15,.12,W*.98,trim); /* fixed missing width in ChatGPT file */
    box(g,front-.11,y0+.31,0,.025,.035,W*.42,chrome);
    box(g,rear+.11,y0+.31,0,.025,.035,W*.42,chrome);
    /* Front/rear number plates and rear hatch handle. */
    plate(g,front-.13,y0+.34,0);
    plate(g,rear+.13,y0+.34,0);
    box(g,rear+.02,y0+.78,0,.025,.045,.24,chrome);
    /* Rear wiper and front wipers. */
    box(g,L*.225,y0+1.17,0,.035,.025,.42,dark);
    box(g,-L*.205,y0+.805,0,.025,.025,.52,dark);

    /* Four compact tyres, silver steel-wheel centres and wheel-arch lips. */
    carWheels(g,d,.295);
    for(const x of [-L*.31,L*.31]) for(const side of [-1,1]) {
      const arch=mesh(new THREE.TorusGeometry(.325,.025,5,20,Math.PI),trim,x,.40,side*W*.49);
      arch.rotation.z=Math.PI; g.add(arch);
      cylinder(g,.035,.012,chrome,x,.40,side*(W*.52+.095),'z',8);
    }

    /* Cabin interior: floor, dashboard, instrument binnacle, wheel and console. */
    box(g,.02,y0+.53,0,L*.55,.09,W*.70,dark);
    box(g,-.48,y0+.91,0,.20,.20,W*.72,trim);
    box(g,-.49,y0+1.005,0,.16,.045,W*.70,dark);
    box(g,-.50,y0+1.04,0,.045,.09,W*.24,mat(0x171b1e));
    box(g,-.52,y0+1.09,-W*.27,.10,.10,.18,mat(0x111820));
    box(g,-.52,y0+1.09,W*.27,.10,.10,.18,mat(0x111820));
    /* Steering wheel sits on the driver's side, visible through the glass. */
    const steering=new THREE.Mesh(new THREE.TorusGeometry(.145,.018,7,18),dark);
    steering.position.set(-.42,y0+1.13,-W*.255);
    steering.rotation.y=Math.PI/2; g.add(steering);
    cylinder(g,.025,.20,trim,-.42,y0+1.13,-W*.255,'x',8);
    box(g,-.36,y0+1.00,-W*.255,.20,.045,.16,dark);
    box(g,-.25,y0+.91,0,.30,.055,.18,trim);
    /* Front seats with backrests and headrests. */
    for(const side of [-1,1]) {
      box(g,-.02,y0+.72,side*W*.245,.43,.13,.40,seatMat);
      const back=box(g,.18,y0+.96,side*W*.245,.16,.43,.40,seatMat);
      back.rotation.z=-.08;
      box(g,.20,y0+1.205,side*W*.245,.17,.13,.25,seatMat);
      box(g,.03,y0+.80,side*W*.245,.025,.20,.018,trim);
      /* Door cards and inner handles. */
      box(g,.02,y0+.69,side*W*.425,.64,.22,.035,seatMat);
      box(g,-.16,y0+.76,side*W*.45,.12,.025,.025,chrome);
      box(g,.25,y0+.64,side*W*.45,.16,.025,.025,dark);
    }
    /* Rear bench seat and backrest. */
    box(g,.72,y0+.70,0,.42,.13,W*.63,seatMat);
    box(g,.88,y0+.91,0,.16,.34,W*.63,seatMat);
    box(g,.98,y0+1.11,0,.17,.10,W*.62,seatMat);
    /* Gear lever, handbrake and pedals. */
    cylinder(g,.025,.18,dark,-.12,y0+.76,0,'y',7);
    box(g,-.12,y0+.86,0,.07,.055,.07,trim);
    box(g,-.56,y0+.70,-W*.20,.12,.035,.08,dark);
    box(g,-.56,y0+.70,-W*.08,.12,.035,.08,dark);
    /* Roof lining and simple sun visors, without hiding the glazing. */
    box(g,-.02,y0+1.27,0,L*.46,.035,W*.70,mat(0xaaa69c,.95,0));
    for(const side of [-1,1])
      box(g,-.40,y0+1.235,side*W*.25,.20,.025,.12,mat(0xaaa69c,.95,0));
  }

  var dMehran={kind:'hatch',len:3.25,w:1.42,h:1.48,boxy:true,mehran:true};
  function buildMehran28(color){
    var g=new THREE.Group();g.name='SuzukiMehran';
    addMehran(g,dMehran,color===undefined?0x2d70a5:color);
    g.userData={type:'SuzukiMehran',pricePKR:950000,
      dimensions:{length:dMehran.len,width:dMehran.w,height:dMehran.h}};
    return g;}
  var api=window.GPAVehicles;
  var origCreate=api.create;
  api.create=function(type,color){
    var raw=String(type||'').replace(/[^a-z0-9]/gi,'').toLowerCase();
    if(raw==='suzukimehran'||raw==='mehran')return buildMehran28(color);
    return origCreate.call(api,type,color);};
  api.buildMehran=buildMehran28;
  api.buildSuzukiMehran=buildMehran28;
  if(window.__gpaStage28)window.__gpaStage28.mehranPatched=true;
}catch(e){
  try{if(window.__gpaStage28)window.__gpaStage28.mehranErr=String(e);}catch(e2){}
}
})();
