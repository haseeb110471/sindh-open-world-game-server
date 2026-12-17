/* GPA Sindh STAGE 33 (2026-12-17, live Continue crash profiled).
   Evidence: server fast (/health 0.42s, /client/ 1.65MB 1.4s);
   local phone-size entry passes ~10s, heap ~72MB. CDP profile of
   Continue: biggest main-thread block is the FIRST render —
   THREE getUniforms/shader setup ~1.7-2.3s in one task, plus
   buildRoadGraph ~0.4s synchronous before animate(), plus
   minimap getImageData ~0.3s. Cloud desktop (no touch) also
   defaults to Very High tier (PERF_LOW=false, tier 3, pr 1.5,
   camFar 1750) at 1920px, so first frame compiles/renders far
   more than the phone (Low tier). On a weak GPU that single
   first-frame task is the hang/crash after 30%.
   Stage33: (1) entry renders start small — camera far/fog capped
   and pixelRatio <=1 for the first frames, stepping up to the
   saved tier over ~4s so shader/material setup spreads out;
   (2) buildRoadGraph deferred until after first playable frames
   (route graph fills in seconds later, entry never waits on it);
   (3) minimap paint capped during entry. Saved gfx choice is
   NOT overwritten. P92/bullets STAY. Diag __gpaStage33. */
(function(){
'use strict';
if(window.__gpaStage33&&window.__gpaStage33.ready)return;
var diag=window.__gpaStage33={version:1,frames:0};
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
          try{if(typeof extendRoadGraphAsync==='function')
            extendRoadGraphAsync();}catch(e){}
        }catch(e){diag.graphErr33=String(e);}
      },2500);
      return window._graph||{nodes:[],edges:{}};
    };
    graph33._stage33=true;
    buildRoadGraph=graph33;window.buildRoadGraph=graph33;
    diag.graphWrapped33=true;
  }
}catch(e){diag.graphWrapErr33=String(e);}
/* 3) Minimap: at most one paint per second during entry. */
try{
  if(typeof drawMinimap==='function'&&!drawMinimap._stage33){
    var origMm=drawMinimap,lastMm=0;
    var mm33=function(){
      var now=Date.now();
      if(!window._worldDone&&now-lastMm<1000)return;
      lastMm=now;return origMm.apply(this,arguments);
    };
    mm33._stage33=true;drawMinimap=mm33;window.drawMinimap=mm33;
    diag.minimapWrapped33=true;
  }
}catch(e){diag.minimapErr33=String(e);}
try{localStorage.setItem('gpa_diag33',JSON.stringify(
  {t:Date.now(),renderer:!!diag.rendererWrapped33,
   graph:!!diag.graphWrapped33,mm:!!diag.minimapWrapped33}));}catch(e){}
diag.ready=true;
})();
