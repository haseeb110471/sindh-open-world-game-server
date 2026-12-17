/* GPA Sindh STAGE 31 (2026-12-17, Stage30 live Continue crash).
   Stage30 deferred province road/water data and local heap at Continue
   fell 368->159MB, yet cloud still crashed while local passed. The
   remaining initial parse was still huge: index.html itself carries
   15.8MB of inline base64 texture packs (GRAPHICS_TEX 10.4MB +
   GPA_VEH_TEX 5.4MB) and splash preload decoded every texture image
   before login. app.js now strips those two inline packs from the
   served index and serves them as stage31-gfx-tex.js /
   stage31-veh-tex.js; it also defers palace/stadium/burj, fullmap,
   remaining Punjab/Balochistan data+project5/6, pakistan map.
   This layer loads everything SEQUENTIALLY with yields only after
   _worldDone, textures last, then re-applies texture hooks. Splash
   ensureTextures already callbacks false when data absent, so login
   is never gated on textures. Diag in window.__gpaStage31 and
   localStorage gpa_diag31 / gpa_last_error31. P92/bullets STAY. */
(function(){
'use strict';
var diag=window.__gpaStage31||(window.__gpaStage31=
  {version:1,loaded:[],errors:[],heap:{}});
function heapMB(){try{return Math.round(
  performance.memory.usedJSHeapSize/1048576);}catch(e){return -1;}}
diag.heap.atLoad=heapMB();
/* enterWorld gates on window.Project6 (30s wait then abort) and the
   load bar waits for it too. Project6 is intentionally deferred now,
   so release both gates; it loads after worldDone below. */
try{window.__gpaExpectP6=false;
  if(window.__gpaStage)__gpaStage(25,'login',
    'Login — enter your number and password');}catch(e){}
function saveDiag(){try{localStorage.setItem('gpa_diag31',
  JSON.stringify({t:Date.now(),loaded:diag.loaded.length,
  errors:diag.errors,heap:diag.heap,done:!!diag.done}));}catch(e){}}
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
function loadOne(src){
  return new Promise(function(resolve){
    try{
      var s=document.createElement('script');
      s.src=src;s.async=false;
      s.onload=function(){diag.loaded.push(src);resolve(true);};
      s.onerror=function(){diag.errors.push(src);resolve(false);};
      document.head.appendChild(s);
    }catch(e){diag.errors.push(src+':'+e);resolve(false);}
  });
}
/* Original relative order preserved within each group. */
var GROUPS=[
 ['punjab-places.js','punjab-boundary.js','punjab-cities.js',
  'punjab-stations.js','punjab-railways.js','wave6-gate.js',
  'wave6-approach.js','punjab-terrain.js','project5.js'],
 ['balochistan-places.js','balochistan-boundary.js',
  'balochistan-terrain.js','balochistan-cities.js',
  'balochistan-stations.js','balochistan-railways.js',
  'p6-wave6-gate.js','p6-wave6-approach.js','project6.js'],
 ['fullmap-data.js','fullmap.js','pakistan-boundaries.js',
  'pakistan-map.js'],
 ['palace.js','stadium.js','burj.js'],
 ['stage31-gfx-tex.js','stage31-veh-tex.js']
];
var _p=null;
function loadDeferred31(){
  if(_p)return _p;
  _p=(async function(){
    var t0=Date.now();
    while(!window._worldDone && Date.now()-t0<120000) await sleep(500);
    diag.waitedMs=Date.now()-t0;
    if(!window._worldDone){diag.errors.push('worldDone timeout');saveDiag();return false;}
    diag.heap.atWorldDone=heapMB();
    /* Let Stage30's heavy province data finish first so two big
       parses never overlap. */
    try{
      if(window.__gpaStage30 && window.__gpaStage30.loadDeferred)
        await window.__gpaStage30.loadDeferred();
    }catch(e){diag.errors.push('stage30:'+e);}
    diag.heap.afterStage30=heapMB();
    for(var g=0;g<GROUPS.length;g++){
      for(var i=0;i<GROUPS[g].length;i++){
        await loadOne(GROUPS[g][i]);
        await sleep(400); /* yield between parses */
      }
      diag.heap['group'+g]=heapMB(); saveDiag();
      await sleep(800);
    }
    /* Textures arrived late: decode + re-apply hooks now. */
    try{
      if(window.GPA_SPLASH&&GPA_SPLASH.ensureTextures)
        GPA_SPLASH.ensureTextures(function(){});
    }catch(e){diag.errors.push('gfxTex:'+e);}
    try{
      if(window.GPA_VEH_TEX_HOOKS&&GPA_VEH_TEX_HOOKS.ensureTextures)
        GPA_VEH_TEX_HOOKS.ensureTextures(function(){
          try{GPA_VEH_TEX_HOOKS.retextureAll();}catch(e){}
        });
    }catch(e){diag.errors.push('vehTex:'+e);}
    diag.done=true; diag.heap.done=heapMB(); saveDiag();
    return true;
  })();
  return _p;
}
diag.loadDeferred=loadDeferred31;
try{
  window.addEventListener('error',function(ev){
    try{localStorage.setItem('gpa_last_error31',JSON.stringify(
      {t:Date.now(),msg:String(ev.message||'').slice(0,300),
       src:String(ev.filename||'').slice(-60),line:ev.lineno||0,
       heap:heapMB(),worldDone:!!window._worldDone}));}catch(e){}
  });
}catch(e){}
var tries=0;
var iv=setInterval(function(){
  tries++;
  if(window._worldDone||tries>240){clearInterval(iv);
    if(window._worldDone)loadDeferred31();}
},1000);
saveDiag();
})();
