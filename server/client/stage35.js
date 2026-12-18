/* GPA Sindh STAGE 35 (2026-12-18, Stage34 live cloud crash).
   Evidence: VM headless CDP against the LIVE build, early tap,
   desktop 1920 (no touch, Very High) + phone, CPU x4/x8,
   128-192MB old-space, dsf2: world entered every time
   (heap 68-84MB, getsession 200, no console errors), BUT the
   entry first-render/build longtask measured 4.6-7.3s and CDP
   eval blocked >6s. The cloud browser (weaker GPU/memory,
   real JagguTest profile) dies in that same window 3/3.
   Fix only that proven block: safe entry on software/weak
   GPUs — antialias off, low-power, pixelRatio capped 0.75,
   camera far capped until 600 frames, minimap held until
   settled. Saved graphics tier untouched; normal GPUs
   unchanged. P92/bullets STAY. Diag gpa_diag35. */
(function(){
'use strict';
var diag=window.__gpaStage35||(window.__gpaStage35={version:1,frames:0});
function save35(){try{localStorage.setItem('gpa_diag35',JSON.stringify({
 t:Date.now(),safe:!!diag.safe35,why:diag.why35||null,
 renderer:diag.renderer35||null,frames:diag.frames,
 restored:!!diag.restored35,world:!!window._worldDone}));}catch(e){}}
function weak35(){
 var why=[];
 /* no canvas probe: getContext measured 1.36s self-time */
 try{if((navigator.hardwareConcurrency||8)<=4)why.push('cores');}catch(e){}
 try{if(navigator.deviceMemory&&navigator.deviceMemory<=4)why.push('deviceMemory');}catch(e){}
 try{var m=JSON.parse(localStorage.getItem('gpa_build33')||'null');
  if(m&&!m.settled&&Date.now()-(m.at||0)<30*60*1000)why.push('prev-unsettled');}catch(e){}
 return why;
}
var why=weak35();
diag.why35=why;diag.safe35=why.length>0;
if(!diag.safe35){save35();return;}
try{
 if(window.THREE&&THREE.WebGLRenderer&&!THREE.WebGLRenderer._stage35){
  var Orig=THREE.WebGLRenderer;
  var Wrapped=function(opts){
   opts=Object.assign({},opts||{},{antialias:false,powerPreference:'low-power'});
   var r=new Orig(opts);
   var origRender=r.render.bind(r),origPR=null,origFar=null;
   r.render=function(scene,camera){
    try{
     if(!diag.restored35){
      if(origPR===null){try{origPR=r.getPixelRatio();}catch(e){origPR=1;}
       origFar=camera?camera.far:null;
       try{r.setPixelRatio(Math.min(origPR,0.75));}catch(e){}}
      diag.frames++;
      if(camera&&origFar&&camera.far>520){camera.far=520;camera.updateProjectionMatrix();}
      if(diag.frames>=600&&window._worldDone){
       if(camera&&origFar){camera.far=origFar;camera.updateProjectionMatrix();}
       try{r.setPixelRatio(origPR);}catch(e){}
       diag.restored35=true;save35();
      }
     }
    }catch(e){diag.renderErr35=String(e);}
    return origRender(scene,camera);
   };
   return r;
  };
  Wrapped.prototype=Orig.prototype;Wrapped._stage35=true;
  THREE.WebGLRenderer=Wrapped;diag.wrapped35=true;
 }
}catch(e){diag.wrapErr35=String(e);}
try{
 if(typeof drawMinimap==='function'&&!drawMinimap._stage35){
  var origMm=drawMinimap,t0=Date.now();
  var mm=function(){
   if(!window._worldDone||Date.now()-t0<45000){
    diag.minimapHeld35=(diag.minimapHeld35||0)+1;return;}
   return origMm.apply(this,arguments);
  };
  mm._stage35=true;drawMinimap=mm;window.drawMinimap=mm;
 }
}catch(e){diag.mmErr35=String(e);}
save35();
})();
