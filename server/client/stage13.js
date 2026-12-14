/* GPA Sindh STAGE 13 (2026-12-14, Stage 12 playtest).
   PREPARED LOCALLY ONLY until boss says ready for the approval card.
   Boss standing permission: keep fixing until the whole game is right.
   Bullets/P92 STAY. Loaded last, everything guarded, diag __gpaStage13.
   Root causes (researched):
   - Portrait bottom bar over DRIVE/GAS/BRAKE: #gpaToolbar lives on
     document.body OUTSIDE the rotated #app, so it never rotates.
   - Travel/Menu/Map + map zoom dead: stage12 raised #hud z10005 over
     #panel/#fullMap; #rotPad is a transparent full-screen child of
     #hud, so it eats every panel/map tap (taxi clicks included).
   - Online truncated: topbar pills nowrap overflow under minimap.
   - Spawn tiny/hidden: camera 11.81u at FOV62, lookAt head height;
     spawn yaw never checked visual meshes (palm crowns/stall roofs).
   - GARAGE toast-only: stage12 suppresses the panel; slab/triangle
     under car at Sea View: stage10 unchecked fallback left in place
     when stage12 finds no spot, footprint water/floor checks partial,
     stage11 slab can rebuild after one-time hide.
   - GAS wedged speed 0; reverse 63-72 into sea health1: pedals are
     sticky booleans with no mutual exclusion/clear; reverse target is
     -4u/s=14.4km/h, so 72 was stuck GAS driving forward, abs()
     speedometer hid the sign; no vehicle water guard at all.
   - LIGHTS no daylight beam: stage11 spot 2.2 vs stage7's 160,
     cone opacity 0.14 additive washed out in daylight.
   - Bank +1500 unexplained: Rs1500 mission reward, toast single-slot
     overwritten in 3.5s, no ledger. Stale Sea View pill: clearDest
     hides pill only on stage2's next tick; Places remap checks p.name
     but entries use p.n, so Places km used the old point. */
(function(){
'use strict';
var diag=window.__gpaStage13={version:1};
function $(id){return document.getElementById(id);}
function toastSafe(m){try{if(typeof toast==='function')toast(m);}catch(e){}}
function driving(){return typeof inVehicle!=='undefined'&&!!inVehicle;}
function mapOpen(){var f=$('fullMap');return !!(f&&f.classList.contains('open'));}
function panelOpen(){var p=$('panel');return !!(p&&p.classList.contains('open'));}

/* ---------- 1) Layout: rotate escapees, sane stacking, no covers ---------- */
try{
  var css=document.createElement('style');
  css.textContent=
   '#app{width:100vw;height:100vh;width:100dvw;height:100dvh}'+
   'body.rot #app{width:100vh;height:100vw;width:100dvh;height:100dvw}'+
   '#hud{z-index:10!important}'+
   '#fullMap{z-index:40!important}'+
   '#panel{z-index:50!important;top:136px!important;'+
     'height:calc(100% - 136px)!important;width:min(380px,92%)!important}'+
   '#gpaToolbar{position:absolute!important;left:50%!important;'+
     'right:auto!important;bottom:8px!important;'+
     'transform:translateX(-50%)!important;z-index:35!important;'+
     'width:min(430px,calc(100% - 230px))!important}'+
   '#gpaToolbar button{flex:1 1 auto!important;padding:8px 6px!important;'+
     'font-size:13px!important}'+
   '#btnEnter,#btnGas,#btnBrake,#btnLights,#btnHorn,#btnInd{'+
     'z-index:70!important}'+
   'body.gpa13-map #gpaToolbar,body.gpa13-panel #gpaToolbar{'+
     'display:none!important}'+
   'body.gpa13-map #btnEnter,body.gpa13-map #btnGas,'+
   'body.gpa13-map #btnBrake,body.gpa13-map #btnLights,'+
   'body.gpa13-map #btnHorn,body.gpa13-map #btnInd{'+
     'display:none!important}'+
   'body.gpa13-map #rotPad,body.gpa13-panel #rotPad{'+
     'pointer-events:none!important}'+
   '#actions,#fightBtns{pointer-events:none!important}'+
   '#actions button,#fightBtns button{pointer-events:auto!important}'+
   '#gpaLoadBar{z-index:80!important;pointer-events:none!important}'+
   '#toast,#navHint{max-width:92%!important}'+
   '#topbar{right:132px!important;max-width:calc(100% - 140px)!important}'+
   '#topbar>div{flex-wrap:nowrap!important;min-width:0!important}'+
   '#topbar .pill{font-size:11px!important;padding:3px 6px!important;'+
     'flex:0 1 auto!important;min-width:0!important;overflow:hidden!important;'+
     'text-overflow:ellipsis!important}'+
   '#netPill{flex:0 0 auto!important;max-width:none!important;'+
     'overflow:visible!important;white-space:nowrap!important}'+
   '#minimapWrap{width:112px!important;height:112px!important}'+
   '#gpaSpeed10{display:none!important}'+
   '#gpaGarage13{position:absolute;left:8px;top:140px;z-index:60;'+
     'width:min(280px,42%);background:rgba(10,18,28,.92);color:#fff;'+
     'border-radius:12px;padding:10px 12px;display:none;'+
     'font:600 14px system-ui,sans-serif}'+
   '#gpaGarage13 button{background:#16a34a;color:#fff;border:0;'+
     'border-radius:8px;padding:9px 14px;font:700 14px system-ui;'+
     'margin:8px 6px 0 0;cursor:pointer}'+
   '#gpaGarage13 .x{background:#334155}'+
   '#gpaSpeed13{position:absolute;right:118px;bottom:14px;z-index:70;'+
     'background:rgba(0,0,0,.55);color:#fff;border-radius:10px;'+
     'padding:4px 10px;font:700 16px system-ui;display:none;'+
     'pointer-events:none}';
  document.head.appendChild(css);
  diag.css=true;
}catch(e){diag.cssErr=String(e);}

var ESCAPEES=['gpaToolbar','gpaSpeed10','travelOverlay','splashScreen',
  'loadingScreen'];
var DRIVE_COL=['btnEnter','btnGas','btnBrake','btnLights','btnHorn','btnInd'];
function reparentTick(){
  try{
    var app=$('app');if(!app)return;
    ESCAPEES.concat(DRIVE_COL).forEach(function(id){
      var el=$(id);
      if(el&&el.parentNode!==app){app.appendChild(el);
        diag['moved_'+id]=true;}
    });
    document.body.classList.toggle('gpa13-map',mapOpen());
    document.body.classList.toggle('gpa13-panel',panelOpen());
    var rp=$('rotPad');
    if(rp)rp.style.pointerEvents=(mapOpen()||panelOpen())?'none':'auto';
  }catch(e){diag.reparentErr=String(e);}
}
setInterval(reparentTick,100);reparentTick();

/* ---------- 2) True fullscreen + landscape lock, retried on gesture ---------- */
var fsLast=0;
function ensureFS(){
  try{
    var now=Date.now();if(now-fsLast<1000)return;fsLast=now;
    var rot=document.body.classList.contains('rot');
    var lock=function(){
      try{
        if(screen.orientation&&screen.orientation.lock){
          var p=screen.orientation.lock('landscape');
          if(p&&p.then)p.then(function(){diag.lock='ok';},
            function(){diag.lock='css-rotate';});
        }
      }catch(e){diag.lock='css-rotate';}
    };
    if(!document.fullscreenElement&&
       document.documentElement.requestFullscreen){
      var pr;
      try{pr=document.documentElement.requestFullscreen(
        {navigationUI:'hide'});}
      catch(e){pr=document.documentElement.requestFullscreen();}
      diag.fs='asked';
      if(pr&&pr.then)pr.then(function(){diag.fs='on';lock();},
        function(){diag.fs='refused';});
      else lock();
    }else if(rot)lock();
  }catch(e){diag.fsErr=String(e);}
}
document.addEventListener('pointerdown',ensureFS,true);
document.addEventListener('fullscreenchange',function(){
  if(document.fullscreenElement){diag.fs='on';
    try{if(screen.orientation&&screen.orientation.lock)
      screen.orientation.lock('landscape').catch(function(){});}catch(e){}}
});

/* ---------- 3) On-foot camera closer; spawn framing vs visual meshes ---------- */
var spawnUntil=Date.now()+12000,spawnStart=null,spawnYawDone=false;
function segHitsBox(x1,y1,z1,x2,y2,z2,bb){
  for(var t=0.1;t<0.95;t+=0.08){
    var x=x1+(x2-x1)*t,y=y1+(y2-y1)*t,z=z1+(z2-z1)*t;
    if(x>bb.min.x&&x<bb.max.x&&y>bb.min.y&&y<bb.max.y&&
       z>bb.min.z&&z<bb.max.z)return true;
  }
  return false;
}
function spawnFrameTick(){
  try{
    if(spawnYawDone||Date.now()>spawnUntil||driving()||
       typeof player==='undefined'||!player||
       typeof scene==='undefined'||!scene||
       typeof THREE==='undefined')return;
    if(!spawnStart)spawnStart={x:player.position.x,z:player.position.z};
    if(Math.hypot(player.position.x-spawnStart.x,
       player.position.z-spawnStart.z)>2.5){spawnYawDone=true;return;}
    var boxes=[],wp=new THREE.Vector3();
    scene.traverse(function(o){
      if(!o.isMesh)return;
      var p=o;while(p){if(p===player)return;p=p.parent;}
      o.getWorldPosition(wp);
      if(Math.hypot(wp.x-player.position.x,
         wp.z-player.position.z)>24)return;
      var bb=new THREE.Box3().setFromObject(o);
      if(!isFinite(bb.min.x)||bb.max.y<0.35)return;
      if(bb.max.x-bb.min.x>60||bb.max.z-bb.min.z>60)return;
      boxes.push(bb);
    });
    var px=player.position.x,py=player.position.y,pz=player.position.z;
    var cur=(typeof yaw!=='undefined')?yaw:0,best=null;
    for(var i=0;i<24;i++){
      var a=i*Math.PI/12,score=0;
      var cx=px-Math.sin(a)*7.5,cz=pz-Math.cos(a)*7.5,cy=py+3.4;
      if(typeof collides==='function'){
        var fwdClear=true;
        for(var d=2;d<=12;d+=2)
          if(collides(px+Math.sin(a)*d,pz+Math.cos(a)*d,
             null,null,player,0.5)){fwdClear=false;break;}
        if(fwdClear)score+=4;
        var camClear=true;
        for(var t=0.15;t<0.95;t+=0.1)
          if(collides(px+(cx-px)*t,pz+(cz-pz)*t,
             null,null,player,0.55)){camClear=false;break;}
        if(camClear)score+=4;
      }
      var chestHit=false,legsHit=false;
      for(var j=0;j<boxes.length;j++){
        if(segHitsBox(cx,cy,cz,px,py+1.2,pz,boxes[j]))chestHit=true;
        if(segHitsBox(cx,cy,cz,px,py+0.45,pz,boxes[j]))legsHit=true;
        if(chestHit&&legsHit)break;
      }
      if(!chestHit)score+=3;
      if(!legsHit)score+=3;
      var diff=Math.abs(((a-cur+Math.PI*3)%(Math.PI*2))-Math.PI);
      score-=diff*0.3;
      if(!best||score>best.score)best={a:a,score:score};
    }
    if(best&&best.score>=10){
      try{yaw=best.a;}catch(e){}
      player.rotation.y=best.a;
      diag.spawnYaw13={score:best.score};
      spawnYawDone=true;
    }else if(best){
      try{yaw=best.a;}catch(e){}
      player.rotation.y=best.a;
      diag.spawnYaw13={score:best.score,close:true};
      spawnYawDone=true;
    }
  }catch(e){diag.spawnErr=String(e);spawnYawDone=true;}
}
setInterval(spawnFrameTick,300);

function wrapRenderer(){
  try{
    if(typeof renderer==='undefined'||!renderer||
       renderer.render._stage13)return false;
    var _render=renderer.render.bind(renderer);
    var r13=function(sc,cam){
      try{
        if(typeof player!=='undefined'&&player&&
           typeof camera!=='undefined'&&camera){
          var onFoot=!driving()&&
            (typeof camMode==='undefined'||camMode===0);
          if(onFoot){
            var a=(typeof yaw!=='undefined')?yaw:player.rotation.y;
            var pitch=(typeof camPitch!=='undefined')?camPitch:0;
            var dist=(Date.now()<spawnUntil&&
              diag.spawnYaw13&&diag.spawnYaw13.close)?5.5:7.5;
            var th=0.30+pitch*0.7;
            var cd=dist*Math.cos(th);
            camera.position.set(
              player.position.x-Math.sin(a)*cd,
              player.position.y+1.05+dist*Math.sin(th),
              player.position.z-Math.cos(a)*cd);
            camera.lookAt(player.position.x,player.position.y+1.05,
              player.position.z);
            if(camera.fov!==58){camera.fov=58;
              camera.updateProjectionMatrix();}
            diag.cam13='foot';
          }else if(camera.fov!==62){
            camera.fov=62;camera.updateProjectionMatrix();
            diag.cam13='drive';
          }
        }
      }catch(e){}
      return _render(sc,cam);
    };
    r13._stage13=true;renderer.render=r13;
    diag.rendererWrapped=true;
    return true;
  }catch(e){diag.renderErr=String(e);return false;}
}
var _rw=setInterval(function(){if(wrapRenderer())clearInterval(_rw);},200);

/* ---------- 4) GARAGE panel back (left, non-covering) + final authority --- */
var garage13Until=0,garagePanelEl=null;
function ensureGaragePanel(){
  if(garagePanelEl)return garagePanelEl;
  var app=$('app');if(!app)return null;
  var d=document.createElement('div');d.id='gpaGarage13';
  d.innerHTML='<div>🚗 Garage — your car</div>'+
    '<div style="font-weight:500;font-size:13px;opacity:.85">'+
    'Fortuner beside you. Tap DRIVE, or the green DRIVE button.</div>'+
    '<button id="gpaGarageDrive13">DRIVE</button>'+
    '<button class="x" id="gpaGarageClose13">Close</button>';
  app.appendChild(d);garagePanelEl=d;
  d.querySelector('#gpaGarageClose13').addEventListener('click',
    function(){d.style.display='none';});
  d.querySelector('#gpaGarageDrive13').addEventListener('click',
    function(){
      d.style.display='none';
      var b=$('btnEnter');if(b)b.click();
    });
  return d;
}
document.addEventListener('click',function(ev){
  try{
    var t=(ev.target&&ev.target.textContent||'').toUpperCase();
    if(t.indexOf('GARAGE')>=0){
      garage13Until=Date.now()+8000;
      setTimeout(function(){
        var d=ensureGaragePanel();
        if(d&&!driving()&&!mapOpen()){
          d.style.display='block';diag.garagePanel13=true;
          setTimeout(function(){d.style.display='none';},9000);
        }
      },700);
    }
  }catch(e){}
},true);

function ownCar13(){
  if(typeof vehicles3d==='undefined')return null;
  var own=null;
  vehicles3d.forEach(function(v){
    if(v.userData&&v.userData.ownedByMe)own=v;});
  return own;
}
function dryAt(x,z){
  try{return !(typeof waterAt==='function'&&waterAt(x,z));}
  catch(e){return true;}
}
function floorH13(x,z){
  var h=0;
  try{
    if(typeof floorZones!=='undefined'&&Array.isArray(floorZones))
      floorZones.forEach(function(f){
        if(Math.abs(x-f.x)<=f.hw&&Math.abs(z-f.z)<=f.hd&&f.h>h)h=f.h;
      });
  }catch(e){}
  return h;
}
function spotOk13(car,x,z,rot){
  try{
    var L=(car.userData&&car.userData.L)||5.1,
        W=(car.userData&&car.userData.W)||2.35;
    var s=Math.sin(rot),c=Math.cos(rot),gmin=1e9,gmax=-1e9;
    for(var ix=-2;ix<=2;ix++)for(var iz=-4;iz<=4;iz++){
      var lx=ix*(W/2)/2,lz=iz*(L/2)/4;
      var wx=x+lx*c+lz*s,wz=z-lx*s+lz*c;
      if(!dryAt(wx,wz))return false;
      if(floorH13(wx,wz)>0.12)return false;
      if(typeof collides==='function'&&
         collides(wx,wz,null,null,car,0.25))return false;
      if(typeof groundH==='function'){
        var g=groundH(wx,wz);if(g<gmin)gmin=g;if(g>gmax)gmax=g;
      }
    }
    if(gmax-gmin>0.3)return false;
    if(typeof groundH==='function'&&groundH(x,z)>0.12)return false;
    /* flat wide slab under footprint (tiles/slab the old check missed) */
    if(typeof scene!=='undefined'&&scene&&typeof THREE!=='undefined'){
      var wp=new THREE.Vector3(),bad=false;
      scene.traverse(function(o){
        if(bad||!o.isMesh)return;
        var p=o;while(p){if(p===car||p===player)return;p=p.parent;}
        o.getWorldPosition(wp);
        if(Math.hypot(wp.x-x,wp.z-z)>14)return;
        var bb=new THREE.Box3().setFromObject(o);
        if(!isFinite(bb.min.x))return;
        var sx=bb.max.x-bb.min.x,sz=bb.max.z-bb.min.z;
        if(sx>60||sz>60)return;             /* sea/ground sheets */
        if(bb.max.y>0.08&&bb.max.y<0.6&&sx>4&&sz>3&&
           x>bb.min.x&&x<bb.max.x&&z>bb.min.z&&z<bb.max.z)bad=true;
      });
      if(bad)return false;
    }
    if(typeof vehicleBlocked==='function'){
      var fx=Math.sin(rot),fz=Math.cos(rot),open=false;
      for(var d=2;d<=6;d+=2){
        if(!vehicleBlocked(car,x+fx*d,z+fz*d,rot,1)||
           !vehicleBlocked(car,x-fx*d,z-fz*d,rot,-1))open=true;
      }
      if(!open)return false;
    }
    return true;
  }catch(e){return false;}
}
function garageTick13(){
  try{
    if(Date.now()>garage13Until||driving()||
       typeof player==='undefined'||!player)return;
    var car=ownCar13();if(!car)return;
    if(spotOk13(car,car.position.x,car.position.z,car.rotation.y)){
      diag.garageOk13=true;return;
    }
    var dx=0,dz=1;
    if(typeof camera!=='undefined'&&camera){
      dx=player.position.x-camera.position.x;
      dz=player.position.z-camera.position.z;
      var l=Math.hypot(dx,dz);if(l>0.1){dx/=l;dz/=l;}
    }
    var base=Math.atan2(dx,dz);
    var dists=[8,9.5,7,11,12.5,14,17,20,24,28];
    for(var oi=0;oi<24;oi++){
      var off=(oi%2?1:-1)*Math.ceil(oi/2)*0.26;
      for(var di=0;di<dists.length;di++){
        var a=base+off;
        var x=player.position.x+Math.sin(a)*dists[di];
        var z=player.position.z+Math.cos(a)*dists[di];
        var rots=[Math.atan2(player.position.x-x,player.position.z-z),
          (typeof yaw!=='undefined')?yaw:0,
          ((typeof yaw!=='undefined')?yaw:0)+Math.PI,
          a,a+Math.PI/2];
        for(var ri=0;ri<rots.length;ri++){
          if(!spotOk13(car,x,z,rots[ri]))continue;
          car.position.x=x;car.position.z=z;
          car.rotation.set(0,rots[ri],0);car.scale.set(1,1,1);
          car.position.y=(typeof groundH==='function')?groundH(x,z):0;
          car.visible=true;
          diag.garagePlaced13={x:Math.round(x),z:Math.round(z)};
          return;
        }
      }
    }
    diag.garageSearching13=true;   /* keep searching, never leave in sea */
  }catch(e){diag.garageErr=String(e);}
}
setInterval(garageTick13,250);

/* hide stage11's big Sea View slab whenever it (re)appears */
function seaSlabTick(){
  try{
    var sea=window.__gpaSea12;
    if(!sea||typeof scene==='undefined'||!scene||
       typeof THREE==='undefined'||typeof player==='undefined'||!player)
      return;
    if(Math.hypot(player.position.x-sea.x,
       player.position.z-sea.z)>160)return;
    var wp=new THREE.Vector3();
    scene.traverse(function(o){
      if(!o.isMesh||!o.visible)return;
      var p=o;while(p){if(p===player)return;p=p.parent;}
      o.getWorldPosition(wp);
      if(Math.hypot(wp.x-sea.x,wp.z-sea.z)>40)return;
      var bb=new THREE.Box3().setFromObject(o);
      if(!isFinite(bb.min.x))return;
      var sx=bb.max.x-bb.min.x,sz=bb.max.z-bb.min.z;
      if(sx>20&&sz>8&&bb.max.y<0.6&&bb.max.y>0.02){
        o.visible=false;
        diag.seaSlabHidden13=(diag.seaSlabHidden13||0)+1;
      }
    });
  }catch(e){diag.seaSlabErr=String(e);}
}
setInterval(seaSlabTick,2000);

/* ---------- 5) Pedal arbitration, speed clamp, R speedometer ---------- */
function clearPedals(){
  try{pedalGas=false;}catch(e){}
  try{pedalBrake=false;}catch(e){}
}
function bindPedal13(id,isGas){
  var b=$(id);if(!b||b._stage13)return;
  b._stage13=true;
  var down=function(){
    try{
      if(isGas){pedalBrake=false;pedalGas=true;}
      else{pedalGas=false;pedalBrake=true;}
      diag.lastPedal=isGas?'GAS':'BRAKE';
    }catch(e){}
  };
  var up=function(){
    try{if(isGas)pedalGas=false;else pedalBrake=false;}catch(e){}
  };
  b.addEventListener('pointerdown',down,true);
  b.addEventListener('touchstart',down,{capture:true,passive:true});
  b.addEventListener('pointerup',up,true);
  b.addEventListener('pointercancel',up,true);
  b.addEventListener('touchend',up,true);
  b.addEventListener('touchcancel',up,true);
}
setInterval(function(){
  bindPedal13('btnGas',true);bindPedal13('btnBrake',false);
},500);
window.addEventListener('blur',clearPedals);
document.addEventListener('click',function(ev){
  var t=(ev.target&&ev.target.textContent||'').toUpperCase();
  if(t.indexOf('EXIT')>=0)clearPedals();
},true);

var speedEl=null;
function speedTick(){
  try{
    if(!speedEl){
      var app=$('app');if(!app)return;
      speedEl=document.createElement('div');speedEl.id='gpaSpeed13';
      app.appendChild(speedEl);
    }
    if(!driving()){speedEl.style.display='none';return;}
    var u=inVehicle.userData;
    if(typeof u.speed==='number'){
      if(u.speed>20)u.speed=20;
      if(u.speed<-4)u.speed=-4;          /* reverse cap 14.4 km/h */
      var brakeHeld=false,gasHeld=false;
      try{brakeHeld=!!pedalBrake;gasHeld=!!pedalGas;}catch(e){}
      if(brakeHeld&&!gasHeld&&u.speed>0.5)
        u.speed=Math.max(0,u.speed-0.3); /* braking, never runaway */
      if(gasHeld&&!brakeHeld&&u.speed<-0.5)
        u.speed=Math.min(0,u.speed+0.3);
    }
    var kmh=Math.round(Math.abs(u.speed||0)*3.6);
    speedEl.textContent=((u.speed||0)<-0.2?'R ':'')+kmh+' km/h';
    speedEl.style.display=mapOpen()?'none':'block';
    diag.speed13=u.speed;
  }catch(e){diag.speedErr=String(e);}
}
setInterval(speedTick,50);

/* ---------- 6) Wedge rescue that proves motion + vehicle water guard --- */
var stuckSince=0,rescueCooldown=0,lastDryVeh=null,verifyRescue=null;
function blockedGrid13(car,x,z,rot){
  var L=(car.userData&&car.userData.L)||5.1,
      W=(car.userData&&car.userData.W)||2.35;
  var s=Math.sin(rot),c=Math.cos(rot),n=0;
  for(var ix=-1;ix<=1;ix++)for(var iz=-2;iz<=2;iz++){
    var lx=ix*(W/2),lz=iz*(L/2)/2;
    var wx=x+lx*c+lz*s,wz=z-lx*s+lz*c;
    if(typeof collides==='function'&&
       collides(wx,wz,null,null,car,0.25))n++;
    if(!dryAt(wx,wz))n+=3;
  }
  return n;
}
function vehDry13(car){
  var s=Math.sin(car.rotation.y),c=Math.cos(car.rotation.y);
  return dryAt(car.position.x,car.position.z)&&
    dryAt(car.position.x+s*2.6,car.position.z+c*2.6)&&
    dryAt(car.position.x-s*2.6,car.position.z-c*2.6);
}
function rescueTick13(){
  try{
    if(!driving()){stuckSince=0;return;}
    var car=inVehicle,u=car.userData;
    /* water guard first */
    if(vehDry13(car)){
      lastDryVeh={x:car.position.x,z:car.position.z,rot:car.rotation.y};
    }else if(lastDryVeh){
      car.position.x=lastDryVeh.x;car.position.z=lastDryVeh.z;
      car.rotation.set(0,lastDryVeh.rot,0);
      car.position.y=(typeof groundH==='function')?
        groundH(lastDryVeh.x,lastDryVeh.z):0;
      u.speed=0;clearPedals();
      toastSafe('🚗 Car cannot go in water');
      diag.waterGuard13=(diag.waterGuard13||0)+1;
      return;
    }
    if(verifyRescue&&Date.now()>verifyRescue.at){
      var moved=Math.hypot(car.position.x-verifyRescue.x,
        car.position.z-verifyRescue.z);
      diag.rescueMoved13=Math.round(moved*10)/10;
      verifyRescue=null;
    }
    var gas=false,brake=false;
    try{gas=!!pedalGas;brake=!!pedalBrake;}catch(e){}
    var want=gas?1:(brake?-1:0);
    if(!want||Math.abs(u.speed||0)>=0.2){stuckSince=0;return;}
    if(!stuckSince)stuckSince=Date.now();
    if(Date.now()-stuckSince<400||Date.now()<rescueCooldown)return;
    var rot=car.rotation.y,fx=Math.sin(rot),fz=Math.cos(rot);
    var rings=[1,2,3,4.5,6,8,10];
    for(var ri=0;ri<rings.length;ri++){
      for(var ai=0;ai<8;ai++){
        var a=rot+want*0+ai*Math.PI/4;
        var x=car.position.x+Math.sin(a)*rings[ri];
        var z=car.position.z+Math.cos(a)*rings[ri];
        if(blockedGrid13(car,x,z,rot)>0)continue;
        var corridor=true;
        if(typeof vehicleBlocked==='function')
          for(var d=2;d<=6;d+=2)
            if(vehicleBlocked(car,x+fx*want*d,z+fz*want*d,
               rot,want)){corridor=false;break;}
        if(!corridor)continue;
        car.position.x=x;car.position.z=z;
        car.position.y=(typeof groundH==='function')?groundH(x,z):0;
        u.speed=want*1.5;
        verifyRescue={x:x,z:z,at:Date.now()+700};
        rescueCooldown=Date.now()+2500;stuckSince=0;
        toastSafe('🚗 Car freed — drive on');
        diag.rescues13=(diag.rescues13||0)+1;
        return;
      }
    }
    rescueCooldown=Date.now()+2500;stuckSince=0;
    toastSafe('🚗 Car is stuck — try the other pedal');
    diag.rescueFailed13=(diag.rescueFailed13||0)+1;
  }catch(e){diag.rescueErr=String(e);}
}
setInterval(rescueTick13,100);

/* ---------- 7) Daylight-visible headlight beam ---------- */
var beam13=null,beamCar13=null,beamSpot13=null,pool13=null;
function ensureBeam13(car){
  if(typeof THREE==='undefined'||typeof scene==='undefined'||!scene)return;
  if(beamCar13!==car){
    if(beam13&&beam13.parent)beam13.parent.remove(beam13);
    beamCar13=car;
    beam13=new THREE.Group();
    var L=(car.userData&&car.userData.L)||5;
    [-0.68,0.68].forEach(function(off){
      var cone=new THREE.Mesh(
        new THREE.ConeGeometry(2.6,15,18,1,true),
        new THREE.MeshBasicMaterial({color:0xffe98a,transparent:true,
          opacity:0.30,depthWrite:false,side:THREE.DoubleSide}));
      cone.rotation.x=-Math.PI/2;
      cone.position.set(off,0.85,L/2+7.2);
      cone.renderOrder=999;cone.frustumCulled=false;
      beam13.add(cone);
    });
    pool13=new THREE.Mesh(
      new THREE.CircleGeometry(3.6,24),
      new THREE.MeshBasicMaterial({color:0xffe98a,transparent:true,
        opacity:0.35,depthWrite:false}));
    pool13.rotation.x=-Math.PI/2;
    pool13.scale.set(1,1.9,1);
    pool13.position.set(0,0.16,L/2+9);
    pool13.renderOrder=998;pool13.frustumCulled=false;
    beam13.add(pool13);
    car.add(beam13);
  }
  if(!beamSpot13){
    beamSpot13=new THREE.SpotLight(0xfff3c4,160,60,0.46,0.55,1);
    scene.add(beamSpot13);scene.add(beamSpot13.target);
  }
}
function beamTick13(){
  try{
    var on=driving()&&inVehicle.userData.lightsOn!==false;
    if(on){
      ensureBeam13(inVehicle);
      if(beam13)beam13.visible=true;
      if(beamSpot13){
        var v=inVehicle,s=Math.sin(v.rotation.y),c=Math.cos(v.rotation.y);
        beamSpot13.visible=true;
        beamSpot13.position.set(v.position.x+s*2.6,
          v.position.y+1.1,v.position.z+c*2.6);
        beamSpot13.target.position.set(v.position.x+s*24,
          v.position.y+0.2,v.position.z+c*24);
      }
      diag.beam13=true;
    }else{
      if(beam13)beam13.visible=false;
      if(beamSpot13)beamSpot13.visible=false;
      diag.beam13=false;
    }
  }catch(e){diag.beamErr=String(e);}
}
setInterval(beamTick13,200);

/* ---------- 8) One Sea View point, pill ownership, fare display -------- */
try{
  if(typeof mapPlaceList==='function'&&!mapPlaceList._stage13){
    var _mpl13=mapPlaceList;
    var mpl13=function(){
      var list=_mpl13();
      try{
        var sea=window.__gpaSea12;
        if(sea&&Array.isArray(list))list.forEach(function(p){
          var name=String(p.n||p.name||'')
            .replace(/[^A-Za-z ]/g,'').trim();
          if(name==='Sea View'){p.x=sea.x;p.z=sea.z;}
        });
      }catch(e){}
      return list;
    };
    mpl13._stage13=true;mapPlaceList=mpl13;window.mapPlaceList=mpl13;
    diag.mapPlaceListWrapped=true;
  }
}catch(e){diag.mplErr=String(e);}

function hidePill13(){
  var pill=$('gpaNavPill');if(pill)pill.style.display='none';
  var hint=$('navHint');if(hint)hint.style.display='none';
}
try{
  if(typeof clearDest==='function'&&!clearDest._stage13){
    var _cd13=clearDest;
    var cd13=function(silent){
      var r=_cd13(silent);hidePill13();diag.pillHidden13=true;
      return r;
    };
    cd13._stage13=true;clearDest=cd13;window.clearDest=cd13;
    diag.clearDestWrapped=true;
  }
}catch(e){diag.cdErr=String(e);}

function pillTick13(){
  try{
    var sea=window.__gpaSea12;
    if(typeof dest==='undefined'||!dest){
      var pill=$('gpaNavPill');
      if(pill&&pill.style.display!=='none'&&
         /Sea View/.test(pill.textContent||''))hidePill13();
      return;
    }
    if(sea&&typeof player!=='undefined'&&player&&
       /Sea View/.test(String(dest.name||dest.n||''))){
      var dist=Math.hypot(player.position.x-sea.x,
        player.position.z-sea.z);
      if(dist<38&&typeof clearDest==='function'){
        clearDest(true);diag.seaArrivalClear13=true;return;
      }
      var pill2=$('gpaNavPill');
      if(pill2&&window.__gpaStage9&&
         typeof window.__gpaStage9.roadKmTo==='function'){
        var km=window.__gpaStage9.roadKmTo(sea.x,sea.z);
        if(km!=null&&isFinite(km)){
          var mins=Math.max(1,Math.round(km/40*60));
          var want='🏖️ Sea View • '+km.toFixed(1)+' km • ~'+mins+' min';
          if(pill2.textContent!==want)pill2.textContent=want;
          pill2.style.display='';
          diag.pillKm13=Math.round(km*10)/10;
        }
      }
    }
  }catch(e){diag.pillErr=String(e);}
}
setInterval(pillTick13,300);

try{
  if(typeof travelTo==='function'&&!travelTo._stage13){
    var _tt13=travelTo;
    var tt13=function(){
      var r=_tt13.apply(this,arguments);
      try{
        if(typeof S!=='undefined'&&S&&S.trip&&
           S.trip.farePaid!=null)S.trip.fare=S.trip.farePaid;
      }catch(e){}
      return r;
    };
    tt13._stage13=true;travelTo=tt13;window.travelTo=tt13;
    diag.travelToWrapped=true;
  }
}catch(e){diag.ttErr=String(e);}

/* ---------- 9) Credit transparency (the unexplained +1500) ------------- */
try{
  if(typeof checkMissions==='function'&&!checkMissions._stage13){
    var _cm13=checkMissions;
    var cm13=function(){
      var before=(typeof S!=='undefined'&&S)?S.bank:null;
      var r=_cm13.apply(this,arguments);
      try{
        if(before!=null&&S.bank>before){
          var reason=(S.notices&&S.notices.length)?
            S.notices[S.notices.length-1]:'Mission reward';
          diag.lastCredit={amount:S.bank-before,reason:String(reason),
            at:Date.now()};
          setTimeout(function(){
            toastSafe('🏦 +Rs '+(S.bank-before).toLocaleString()+
              ' — '+reason);
          },3700);
        }
      }catch(e){}
      return r;
    };
    cm13._stage13=true;checkMissions=cm13;window.checkMissions=cm13;
    diag.checkMissionsWrapped=true;
  }
}catch(e){diag.cmErr=String(e);}

diag.ready=true;
})();
