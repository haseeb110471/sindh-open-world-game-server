/* GPA Sindh STAGE 15 (2026-12-14, Stage 14 playtest).
   PREPARED LOCALLY ONLY until boss says ready for the approval card.
   Bullets/P92 STAY. Loaded last, guarded, diag __gpaStage15.
   NO-REGRESSION: outer wraps only; login/P92/clocks/Online, MENU/
   TRAVEL/MAP, zoom/Fit/pan, daylight LIGHTS beam, HORN, EXIT core,
   plate, bank, GARAGE panel, DRIVE-not-overlay, taxi quote=charge,
   walking, map dot/coast and sea guard are preserved.
   Stage 14 failures fixed here:
   - Fortuner body level but tyre bottom half below grass/hub cut:
     stage14 rested the vehicle ORIGIN on the surface; the GLB wheel
     bottom is below that origin. Fix: measure the actual wheel
     bounding boxes and rest the tyre bottom on the surface.
   - Buildings corners wedged below grass, door bases below, sill
     cut: centre/footprint surface missed the grass wedge beside
     the footprint. Fix: margin sampling around the footprint,
     lift to a plinth threshold, wider/taller foundation.
   - Dark canopy slab at Sea View + dark sky late morning: stage14
     only hid scene-parent thin slabs. Fix: any-parent dark flat
     canopy scan near the player/Sea View + daytime sky re-assert.
   - Character spawn torso/no legs, camera in roof, EXIT leg stubs,
     walking coat to ground, Mazar hedge head only: measure feet
     bbox, shorten hem every frame, camera floor, Mazar arrival on
     the open south forecourt (not hedge/platform edge).
   - GAS speed never >0, BRAKE no reverse; speed pill overlaps
     LIGHTS (both right:118, bottom ~226-232): pill moved +
     pointer-events none; own pedal hold tracking + drive watchdog
     that proves displacement or rescues to a clear corridor.
   - Distances: Travel "You are here" with no km, pill no km,
     outbound 4.2 vs return 4.6: one canonical symmetric km cache
     (unordered endpoints), km shown everywhere, quote=charge.
   - Sea View arrival grass, no promenade/fronds/benches/road,
     brown spike: own guaranteed promenade scenery at the arrival
     point + spike hide; arrival stands on the tiles.
   - Map blue wedge / green spike / coast spikes: post-draw land/
     sea repaint from a spike-simplified ordered coast, then roads,
     route and player dot back on top. */
(function(){
'use strict';
var diag=window.__gpaStage15={version:1};
function $(id){return document.getElementById(id);}
function toastSafe(m){try{if(typeof toast==='function')toast(m);}catch(e){}}
function driving(){return typeof inVehicle!=='undefined'&&!!inVehicle;}
function mapOpen(){var f=$('fullMap');return !!(f&&f.classList.contains('open'));}
function panelOpen(){var p=$('panel');return !!(p&&p.classList.contains('open'));}

/* ---------- surface (same visual surface as stage14) ---------- */
function surfY15(x,z){
  var gh=0;
  try{if(typeof groundH==='function')gh=groundH(x,z)||0;}catch(e){}
  return gh<0.2?Math.max(gh,0.11):gh;
}
function footprintMax15(cx,cz,rot,L,W,margin){
  var s=Math.sin(rot),c=Math.cos(rot),max=-1e9;
  var hl=L/2+(margin||0),hw=W/2+(margin||0);
  for(var ix=-2;ix<=2;ix++)for(var iz=-2;iz<=2;iz++){
    var lx=ix*hw/2,lz=iz*hl/2;
    var y=surfY15(cx+lx*c+lz*s,cz-lx*s+lz*c);
    if(y>max)max=y;
  }
  return max;
}
diag.surfY15=surfY15;diag.footprintMax15=footprintMax15;

/* ---------- CSS: speed pill off LIGHTS, never eats pedal taps --- */
try{
  var css=document.createElement('style');
  css.textContent=
   '#gpaSpeed13{right:auto!important;left:50%!important;'+
     'transform:translateX(-50%);bottom:74px!important;'+
     'pointer-events:none!important;z-index:65!important}'+
   '#btnLights,#btnHorn,#btnInd{z-index:80!important}'+
   '#btnGas,#btnBrake{touch-action:none!important}';
  document.head.appendChild(css);diag.css=true;
}catch(e){diag.cssErr=String(e);}

/* ---------- bbox ground alignment: tyres + feet ---------- */
var vehOff={},vehOffAt={};
function meshBottom15(obj){
  try{
    var bb=new THREE.Box3().setFromObject(obj);
    return isFinite(bb.min.y)?bb.min.y:null;
  }catch(e){return null;}
}
function vehicleBottom15(car){
  var wheels=[];
  try{car.traverse(function(o){
    if(!o.isMesh||!o.visible)return;
    var nm=String(o.name||'').toLowerCase();
    if((o.userData&&o.userData.isFortunerWheel)||
       /wheel|tyre|tire/.test(nm))wheels.push(o);
  });}catch(e){}
  var min=null;
  if(wheels.length){
    wheels.forEach(function(w){
      var b=meshBottom15(w);
      if(b!=null&&(min==null||b<min))min=b;
    });
    if(min!=null)return min;
  }
  try{
    var bb=new THREE.Box3(),tmp=new THREE.Box3(),any=false;
    car.traverse(function(o){
      if(!o.isMesh||!o.visible||!o.geometry)return;
      var m=o.material;
      if(m&&m.transparent&&m.opacity<0.9)return;   /* beam/pool */
      tmp.setFromObject(o);
      if(!isFinite(tmp.min.y))return;
      if(tmp.max.y-tmp.min.y>4)return;             /* stray tall part */
      if(!any){bb.copy(tmp);any=true;}else bb.union(tmp);
    });
    return any?bb.min.y:null;
  }catch(e){return null;}
}
function alignVehicle15(car){
  try{
    if(!car||typeof THREE==='undefined')return;
    var now=Date.now(),key=car.uuid;
    if(vehOff[key]==null||now-(vehOffAt[key]||0)>600){
      var bottom=vehicleBottom15(car);
      if(bottom!=null){
        var off=car.position.y-bottom;      /* origin above tyre bottom */
        if(off>-0.2&&off<1.3){vehOff[key]=off;vehOffAt[key]=now;
          diag.vehOff15=Math.round(off*100)/100;}
      }
    }
    if(vehOff[key]==null)return;
    var u=car.userData||{};
    var fp=footprintMax15(car.position.x,car.position.z,
      car.rotation.y,u.L||5.1,u.W||2.35,0);
    var target=fp+0.03+vehOff[key];
    if(Math.abs(car.position.y-target)<2.5)car.position.y=target;
    diag.vehTyreY15=Math.round((target-vehOff[key])*100)/100;
  }catch(e){diag.vehErr=String(e);}
}
function ownCar15(){
  if(typeof vehicles3d==='undefined')return null;
  var own=null;
  vehicles3d.forEach(function(v){
    if(v.userData&&v.userData.ownedByMe)own=v;});
  return own;
}
function fixPlayerParts15(){
  try{
    if(typeof playerParts==='undefined'||!playerParts)return;
    var pp=playerParts;
    [pp.legL,pp.legR,pp.shinL,pp.shinR,pp.legMeshL,pp.legMeshR]
      .forEach(function(o){if(o)o.visible=true;});
    if(pp.hemMesh){pp.hemMesh.scale.y=0.38;pp.hemMesh.position.y=-0.08;}
    if(pp.hem){pp.hem.rotation.x*=0.4;}
    if(pp.body){
      if(pp.body.position.y<0)pp.body.position.y=0;
      if(pp.body.position.y>0.06)pp.body.position.y=0.06;
    }
    diag.parts15=true;
  }catch(e){diag.partsErr=String(e);}
}
function alignPlayer15(){
  try{
    if(typeof player==='undefined'||!player||driving())return;
    if(window._burjRide)return;
    var w=null;
    try{if(typeof waterAt==='function')
      w=waterAt(player.position.x,player.position.z);}catch(e){}
    if(w)return;
    var vyv=0;try{vyv=(typeof vy!=='undefined')?vy:0;}catch(e){}
    if(vyv>0.1)return;                       /* jumping */
    fixPlayerParts15();
    var sy=surfY15(player.position.x,player.position.z);
    /* promenade tiles / Mazar forecourt top */
    if(window.__gpaSea15&&Math.hypot(player.position.x-window.__gpaSea15.x,
       player.position.z-window.__gpaSea15.z)<38)sy=Math.max(sy,0.37);
    var bottom=null;
    if(typeof playerParts!=='undefined'&&playerParts&&
       typeof THREE!=='undefined'){
      [playerParts.shinL,playerParts.shinR,
       playerParts.legMeshL,playerParts.legMeshR].forEach(function(o){
        if(!o)return;var b=meshBottom15(o);
        if(b!=null&&(bottom==null||b<bottom))bottom=b;
      });
    }
    if(bottom!=null){
      var delta=(sy+0.02)-bottom;
      if(delta>-0.25&&delta<1.4&&Math.abs(delta)>0.01){
        player.position.y+=delta;
        diag.playerLift15=Math.round(delta*100)/100;
      }
    }else if(player.position.y<sy)player.position.y=sy;
    player.visible=true;
    diag.playerSurf15=Math.round(sy*100)/100;
  }catch(e){diag.playerErr=String(e);}
}
function cameraFloor15(){
  try{
    if(typeof camera==='undefined'||!camera||
       typeof player==='undefined'||!player||driving())return;
    if(window._camMode15===1)return;
    var sy=surfY15(player.position.x,player.position.z);
    var dx=camera.position.x-player.position.x,
        dz=camera.position.z-player.position.z;
    var dist=Math.hypot(dx,dz);
    if(camera.position.y<sy+1.1||dist<2.2){
      var yawv=(typeof yaw!=='undefined')?yaw:player.rotation.y;
      camera.position.set(
        player.position.x-Math.sin(yawv)*7.5,
        Math.max(sy+2.6,player.position.y+2.6),
        player.position.z-Math.cos(yawv)*7.5);
      camera.lookAt(player.position.x,player.position.y+1.05,
        player.position.z);
      diag.cameraFloor15=(diag.cameraFloor15||0)+1;
    }
  }catch(e){diag.camErr=String(e);}
}
/* Wrap renderer EARLY (30 ms poll beats stage14's 200 ms poll, so
   stage14 wraps us and our alignment runs after stage14's, before
   the actual render). */
function wrapRenderer15(){
  try{
    if(typeof renderer==='undefined'||!renderer||
       renderer.render._stage15)return false;
    diag.wrapOrder15=renderer.render._stage14?'after14':'before14';
    var _render=renderer.render.bind(renderer);
    var r15=function(sc,cam){
      try{
        if(driving())alignVehicle15(inVehicle);
        else{var own=ownCar15();if(own)alignVehicle15(own);}
        alignPlayer15();cameraFloor15();
      }catch(e){}
      return _render(sc,cam);
    };
    r15._stage15=true;renderer.render=r15;
    diag.rendererWrapped=true;return true;
  }catch(e){diag.renderErr=String(e);return false;}
}
var _rw15=setInterval(function(){
  if(wrapRenderer15())clearInterval(_rw15);},30);

/* animatePerson outer wrap: hem/body/legs after every earlier wrap */
try{
  if(typeof animatePerson==='function'&&!animatePerson._stage15){
    var _ap15=animatePerson;
    var ap15=function(parts,dt,speed,running){
      var r=_ap15(parts,dt,speed,running);
      try{
        if(typeof playerParts!=='undefined'&&parts===playerParts)
          fixPlayerParts15();
      }catch(e){}
      return r;
    };
    ap15._stage15=true;animatePerson=ap15;window.animatePerson=ap15;
    diag.animateWrapped=true;
  }
}catch(e){diag.apErr=String(e);}

/* EXIT outer wrap: feet on surface, legs visible, camera floor */
try{
  if(typeof exitVehicle==='function'&&!exitVehicle._stage15){
    var _exit15=exitVehicle;
    var exit15=function(){
      var r=_exit15.apply(this,arguments);
      try{
        held15={gas:false,brake:false};
        fixPlayerParts15();alignPlayer15();cameraFloor15();
        setTimeout(function(){alignPlayer15();cameraFloor15();},120);
        diag.exit15=true;
      }catch(e){diag.exitErr=String(e);}
      return r;
    };
    exit15._stage15=true;exitVehicle=exit15;window.exitVehicle=exit15;
    diag.exitWrapped=true;
  }
}catch(e){diag.exitWrapErr=String(e);}

/* ---------- buildings: plinth threshold + wider foundation ---- */
var bldDone15={};
function liftInstanced15(g){
  try{
    if(!g||bldDone15[g.name]||typeof THREE==='undefined')return;
    var walls=null,roofs=null;
    g.children.forEach(function(o){
      if(o.isInstancedMesh&&!o.userData.gpaFoundation14&&
         !o.userData.gpaFoundation15){
        if(!walls)walls=o;else if(!roofs)roofs=o;
      }
    });
    if(!walls)return;
    var m4=new THREE.Matrix4(),pos=new THREE.Vector3(),
        quat=new THREE.Quaternion(),scl=new THREE.Vector3();
    var found=new THREE.InstancedMesh(
      new THREE.BoxGeometry(1,1,1),
      new THREE.MeshLambertMaterial({color:0x8f8271}),walls.count);
    var lifted=0;
    for(var i=0;i<walls.count;i++){
      walls.getMatrixAt(i,m4);m4.decompose(pos,quat,scl);
      var base=pos.y-scl.y/2;
      var rot=Math.atan2(2*(quat.w*quat.y+quat.x*quat.z),
        1-2*(quat.y*quat.y+quat.z*quat.z));
      /* margin sampling catches the grass wedge beside corners */
      var fp=footprintMax15(pos.x,pos.z,rot,scl.z,scl.x,1.6);
      var targetBase=fp+0.45;             /* door threshold on plinth */
      var delta=Math.max(0,targetBase-base);
      if(delta>0.02){
        pos.y+=delta;m4.compose(pos,quat,scl);
        walls.setMatrixAt(i,m4);
        if(roofs){var rp=new THREE.Vector3(),rq=new THREE.Quaternion(),
            rs=new THREE.Vector3();
          roofs.getMatrixAt(i,m4);m4.decompose(rp,rq,rs);
          rp.y+=delta;m4.compose(rp,rq,rs);roofs.setMatrixAt(i,m4);}
        lifted++;
      }
      var fTop=base+delta+0.5,fBot=fp-0.9;
      var fh=Math.max(0.6,fTop-fBot);
      var fp2=new THREE.Vector3(pos.x,fBot+fh/2,pos.z);
      var fs=new THREE.Vector3(scl.x+1.8,fh,scl.z+1.8);
      m4.compose(fp2,quat,fs);found.setMatrixAt(i,m4);
    }
    walls.instanceMatrix.needsUpdate=true;
    if(roofs)roofs.instanceMatrix.needsUpdate=true;
    found.instanceMatrix.needsUpdate=true;
    found.userData.gpaFoundation15=true;
    g.add(found);bldDone15[g.name]=true;
    diag.buildingsLifted15=(diag.buildingsLifted15||0)+lifted;
    diag.foundations15=(diag.foundations15||0)+walls.count;
  }catch(e){diag.bldErr=String(e);}
}
function lum15(o){
  try{
    var c=o.material&&o.material.color;
    return c?(0.3*c.r+0.59*c.g+0.11*c.b):1;
  }catch(e){return 1;}
}
function sceneScan15(){
  try{
    if(typeof scene==='undefined'||!scene||typeof THREE==='undefined'||
       typeof player==='undefined'||!player)return;
    scene.traverse(function(o){
      if(o.isGroup&&o.name&&o.name.indexOf('city-buildings-')===0&&
         o.visible&&!bldDone15[o.name])liftInstanced15(o);
    });
    var px=player.position.x,pz=player.position.z,checked=0;
    var sea=window.__gpaSea12||{x:-346,z:100};
    scene.traverse(function(o){
      if(checked>500||!o.isMesh||o.isInstancedMesh||!o.visible||
         !o.geometry||o.userData._g15seen)return;
      var p=o;while(p){if(p===player)return;p=p.parent;}
      if(typeof vehicles3d!=='undefined'&&
         vehicles3d.indexOf(o.parent)>=0)return;
      if(o.userData.gpaSea15||o.userData.gpaSea12)return;
      var wp=new THREE.Vector3();o.getWorldPosition(wp);
      var nearP=Math.hypot(wp.x-px,wp.z-pz)<180;
      var nearSea=Math.hypot(wp.x-sea.x,wp.z-sea.z)<90;
      if(!nearP&&!nearSea)return;
      var bb=new THREE.Box3().setFromObject(o);
      if(!isFinite(bb.min.x))return;
      var sx=bb.max.x-bb.min.x,sz=bb.max.z-bb.min.z,
          sy=bb.max.y-bb.min.y;
      if(sx>90||sz>90)return;
      /* dark canopy slab: any parent, flat + wide + above head */
      if(sx>=8&&sz>=4&&sy<=2.6&&bb.min.y>1.8&&lum15(o)<0.28){
        o.visible=false;o.userData._g15seen=true;
        diag.canopyHidden15=(diag.canopyHidden15||0)+1;return;
      }
      /* brown spike near Sea View: tall narrow cone/box */
      if(nearSea&&sx<=3.2&&sz<=3.2&&sy>=4&&lum15(o)<0.45){
        o.visible=false;o.userData._g15seen=true;
        diag.spikeHidden15=(diag.spikeHidden15||0)+1;return;
      }
      /* sunk placed building mesh */
      if(sx>=5&&sz>=5&&sy>=4){
        checked++;
        var fp=footprintMax15(wp.x,wp.z,0,sz,sx,1.4);
        var delta=(fp+0.35)-bb.min.y;
        if(delta>0.06&&delta<3&&o.parent){
          o.position.y+=delta;o.userData._g15seen=true;
          diag.placedLifted15=(diag.placedLifted15||0)+1;
        }else if(delta<=0.06)o.userData._g15seen=true;
      }
    });
  }catch(e){diag.scanErr=String(e);}
}
setInterval(sceneScan15,2200);

/* ---------- daytime sky re-assert ---------- */
setInterval(function(){
  try{
    if(typeof S==='undefined'||!S||typeof scene==='undefined'||!scene)
      return;
    var mins=S.gameMin||480;
    if(mins<480||mins>1020)return;          /* 8 AM - 5 PM */
    var bg=scene.background;
    var lum=bg?(0.3*bg.r+0.59*bg.g+0.11*bg.b):1;
    if(lum<0.38){
      if(typeof updateSky==='function')updateSky();
      scene.background=new THREE.Color(0xa8d2f0);
      if(scene.fog)scene.fog.color.setHex(0xcfe9fb);
      var sun=scene.getObjectByName('sun'),
          hemi=scene.getObjectByName('hemi');
      if(sun&&sun.intensity<1.2)sun.intensity=1.7;
      if(hemi&&hemi.intensity<0.8)hemi.intensity=1.0;
      diag.skyFixed15=(diag.skyFixed15||0)+1;
    }
  }catch(e){diag.skyErr=String(e);}
},1200);

/* ---------- pedals: own hold tracking + drive watchdog -------- */
var held15={gas:false,brake:false};
function bindPedal15(id,isGas){
  var b=$(id);if(!b||b._stage15)return;
  b._stage15=true;
  var down=function(ev){
    try{
      if(isGas){held15.gas=true;held15.brake=false;
        pedalGas=true;pedalBrake=false;}
      else{held15.brake=true;held15.gas=false;
        pedalBrake=true;pedalGas=false;}
      if(ev&&ev.pointerId!=null&&b.setPointerCapture)
        try{b.setPointerCapture(ev.pointerId);}catch(e){}
      diag.lastPedal15=isGas?'GAS':'BRAKE';
    }catch(e){}
  };
  var up=function(){
    try{
      if(isGas){held15.gas=false;pedalGas=false;}
      else{held15.brake=false;pedalBrake=false;}
    }catch(e){}
  };
  b.addEventListener('pointerdown',down,true);
  b.addEventListener('touchstart',down,{capture:true,passive:true});
  b.addEventListener('pointerup',up,true);
  b.addEventListener('pointercancel',up,true);
  b.addEventListener('touchend',up,true);
  b.addEventListener('touchcancel',up,true);
}
setInterval(function(){bindPedal15('btnGas',true);
  bindPedal15('btnBrake',false);},400);
window.addEventListener('blur',function(){
  held15={gas:false,brake:false};});
function blockedGrid15(car,x,z,rot){
  var L=(car.userData&&car.userData.L)||5.1,
      W=(car.userData&&car.userData.W)||2.35;
  var s=Math.sin(rot),c=Math.cos(rot),n=0;
  for(var ix=-1;ix<=1;ix++)for(var iz=-2;iz<=2;iz++){
    var lx=ix*(W/2-0.2),lz=iz*(L/2-0.2)/2;
    var wx=x+lx*c+lz*s,wz=z-lx*s+lz*c;
    if(typeof collides==='function'&&
       collides(wx,wz,null,null,car,0.25))n++;
    if(typeof waterAt==='function'&&waterAt(wx,wz))n+=3;
  }
  return n;
}
var stuck15=0,rescueCd15=0,verify15=null;
setInterval(function(){
  try{
    if(!driving()||window._travelling||window.__gpaLocalTripActive){
      stuck15=0;return;}
    var car=inVehicle,u=car.userData;
    if(verify15&&Date.now()>verify15.at){
      diag.driveMoved15=Math.round(Math.hypot(
        car.position.x-verify15.x,car.position.z-verify15.z)*10)/10;
      verify15=null;
    }
    var want=held15.gas?1:(held15.brake?-1:0);
    if(!want){
      try{want=pedalGas?1:(pedalBrake?-1:0);}catch(e){}
    }
    if(!want||Math.abs(u.speed||0)>=0.25){stuck15=0;return;}
    if(!stuck15){stuck15=Date.now();return;}
    if(Date.now()-stuck15<350||Date.now()<rescueCd15)return;
    var rot=car.rotation.y,fx=Math.sin(rot),fz=Math.cos(rot);
    var corridor=true;
    if(typeof vehicleBlocked==='function')
      [3,6,9].forEach(function(d){
        if(vehicleBlocked(car,car.position.x+fx*want*d,
           car.position.z+fz*want*d,rot,want))corridor=false;
      });
    if(corridor&&blockedGrid15(car,car.position.x,car.position.z,rot)===0){
      u.speed=want*2.8;                       /* prove motion */
      verify15={x:car.position.x,z:car.position.z,at:Date.now()+800};
      rescueCd15=Date.now()+1200;stuck15=0;
      diag.driveAssist15=(diag.driveAssist15||0)+1;return;
    }
    /* wedged: rescue to a clear spot with an open corridor */
    var rings=[2,3.5,5,7,9,12];
    for(var ri=0;ri<rings.length;ri++)
      for(var ai=0;ai<16;ai++){
        var a=ai/16*Math.PI*2;
        var x=car.position.x+Math.sin(a)*rings[ri],
            z=car.position.z+Math.cos(a)*rings[ri];
        if(blockedGrid15(car,x,z,rot)>0)continue;
        var open=true;
        if(typeof vehicleBlocked==='function')
          [3,6].forEach(function(d){
            if(vehicleBlocked(car,x+fx*want*d,z+fz*want*d,rot,want))
              open=false;
          });
        if(!open)continue;
        car.position.x=x;car.position.z=z;
        alignVehicle15(car);
        u.speed=want*2.8;
        verify15={x:x,z:z,at:Date.now()+800};
        rescueCd15=Date.now()+2000;stuck15=0;
        toastSafe(want<0?'Reverse free — keep BRAKE pressed'
                        :'Car freed — GAS again');
        diag.driveRescue15=(diag.driveRescue15||0)+1;return;
      }
    rescueCd15=Date.now()+2000;stuck15=0;
    diag.driveStuck15=(diag.driveStuck15||0)+1;
  }catch(e){diag.driveErr=String(e);}
},100);

/* ---------- one canonical symmetric distance ---------- */
var kmCache15={};
try{kmCache15=JSON.parse(localStorage.getItem('gpaKm15')||'{}');}
catch(e){kmCache15={};}
function kmKey15(ax,az,bx,bz){
  var a=Math.round(ax/25)+','+Math.round(az/25),
      b=Math.round(bx/25)+','+Math.round(bz/25);
  return a<b?a+'>'+b:b+'>'+a;
}
function fareFor15(km,rate){return Math.max(50,Math.round(km*rate));}
function canonicalKm15(x,z){
  try{
    if(typeof player==='undefined'||!player)return 1;
    var key=kmKey15(player.position.x,player.position.z,x,z);
    if(kmCache15[key]!=null)return kmCache15[key];
    var km=null;
    if(window.__gpaStage9&&window.__gpaStage9.roadKmTo)
      km=window.__gpaStage9.roadKmTo(x,z);
    if(km==null||!isFinite(km))
      km=Math.hypot(x-player.position.x,z-player.position.z)*0.05*1.18;
    km=Math.max(0.1,Math.round(km*10)/10);
    kmCache15[key]=km;
    try{localStorage.setItem('gpaKm15',JSON.stringify(kmCache15));}
    catch(e){}
    diag.km15={key:key,km:km};
    return km;
  }catch(e){return 1;}
}
diag.kmKey15=kmKey15;diag.fareFor15=fareFor15;
diag.canonicalKm15=canonicalKm15;

/* ---------- Sea View promenade scenery (guaranteed) ---------- */
function seaPoint15(){
  if(window.__gpaSea12)return window.__gpaSea12;
  return {x:-346,z:100};
}
var seaBuilt15=null;
function buildSea15(){
  try{
    if(typeof THREE==='undefined'||typeof scene==='undefined'||!scene||
       typeof player==='undefined'||!player)return;
    var sea=seaPoint15();
    window.__gpaSea15=sea;
    if(seaBuilt15&&Math.hypot(seaBuilt15.x-sea.x,seaBuilt15.z-sea.z)<2){
      seaBuilt15.group.visible=true;return;
    }
    if(Math.hypot(player.position.x-sea.x,player.position.z-sea.z)>900)
      return;
    if(seaBuilt15&&seaBuilt15.group.parent)
      seaBuilt15.group.parent.remove(seaBuilt15.group);
    var g=new THREE.Group();g.name='gpa-sea15';
    function box(w,h,d,color,x,y,z){
      var m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),
        new THREE.MeshLambertMaterial({color:color}));
      m.position.set(x,y,z);m.userData.gpaSea15=true;g.add(m);return m;
    }
    var ax=sea.x,az=sea.z;
    for(var i=0;i<6;i++){
      box(15,0.5,10,0xc9b18c,ax-37.5+i*15,0.12,az);      /* tiles top .37 */
      box(15,0.3,7,0x2b2f36,ax-37.5+i*15,0.15,az-9.5);   /* road */
      box(7,0.34,0.4,0xffffff,ax-37.5+i*15,0.17,az-9.5); /* lane dash */
    }
    box(92,0.55,1.4,0xf5b301,ax,0.28,az+5.6);            /* yellow edge */
    if(typeof makeNameSprite==='function'){
      var sign=makeNameSprite('Sea View','#ffffff');
      sign.position.set(ax,7.5,az+8);sign.scale.set(17,3.6,1);
      sign.userData.gpaSea15=true;g.add(sign);
    }
    box(0.5,7,0.5,0x3a4149,ax-6.5,3.5,az+8);
    box(0.5,7,0.5,0x3a4149,ax+6.5,3.5,az+8);
    for(var j=0;j<6;j++){
      var tx=ax-35+j*14,tz=az+3.2;
      var trunk=new THREE.Mesh(
        new THREE.CylinderGeometry(0.22,0.34,6.2,6),
        new THREE.MeshLambertMaterial({color:0x8a6b45}));
      trunk.position.set(tx,3.4,tz);trunk.rotation.z=0.08;
      trunk.userData.gpaSea15=true;g.add(trunk);
      for(var f=0;f<7;f++){
        var frond=new THREE.Mesh(new THREE.ConeGeometry(0.6,3.8,5),
          new THREE.MeshLambertMaterial({color:0x2e8b57}));
        var fa=f/7*Math.PI*2;
        frond.position.set(tx+0.5+Math.sin(fa)*1.6,7.0,
          tz+Math.cos(fa)*1.6);
        frond.rotation.set(Math.cos(fa)*1.15,0,-Math.sin(fa)*1.15);
        frond.scale.set(1,1,0.35);
        frond.userData.gpaSea15=true;g.add(frond);
      }
      box(3.2,0.18,1.05,0x9a7b4f,tx+6,1.05,tz-2.2);       /* bench seat */
      box(3.2,0.85,0.16,0x9a7b4f,tx+6,1.55,tz-2.7);       /* backrest */
      box(0.18,0.7,0.95,0x6b543a,tx+4.7,0.7,tz-2.2);
      box(0.18,0.7,0.95,0x6b543a,tx+7.3,0.7,tz-2.2);
      box(0.18,4.8,0.18,0x3a4149,tx+10.5,2.7,az-5.5);     /* lamp post */
      var lamp=new THREE.Mesh(new THREE.SphereGeometry(0.34,8,6),
        new THREE.MeshBasicMaterial({color:0xffe9a8}));
      lamp.position.set(tx+10.5,5.3,az-5.5);
      lamp.userData.gpaSea15=true;g.add(lamp);
    }
    scene.add(g);
    seaBuilt15={x:ax,z:az,group:g};
    try{
      if(typeof floorZones!=='undefined'&&Array.isArray(floorZones))
        floorZones.push({x:ax,z:az,hw:46,hd:5,h:0.37});
    }catch(e){}
    diag.seaScenery15={x:ax,z:az};
  }catch(e){diag.seaErr=String(e);}
}
setInterval(buildSea15,1500);

/* ---------- local trip: canonical km, quote=charge, clear arrival */
function mazarForecourt15(){
  var mx=(67.0408-67.5)*900,mz=(24.9-24.8754)*900;
  return {x:mx,z:mz+43,centre:{x:mx,z:mz}};
}
window.__gpaLocalTrip=function(place,rate,mode,quote){
  try{
    if(window.__gpaLocalTripActive||
       (typeof S!=='undefined'&&S&&S.trip)){
      toastSafe('Already travelling — wait for arrival');return;
    }
    var isSea=(place==='Sea View');
    var sea=seaPoint15(),mz=mazarForecourt15();
    var pos=isSea?sea:mz;
    var km=canonicalKm15(pos.x,pos.z);
    var fare=fareFor15(km,rate);
    if(quote&&quote.km!=null&&quote.fare!=null){
      /* quote shown to the boss is charged verbatim; canonical km
         keeps outbound = return */
      km=quote.km;fare=quote.fare;
    }
    if(Math.hypot(player.position.x-pos.x,player.position.z-pos.z)<8){
      toastSafe('You are already at '+place+' ('+km.toFixed(1)+' km)');
      return;
    }
    /* arrival spot: promenade tiles / open Mazar south forecourt */
    var spot=null,offs=isSea?
      [[0,0],[8,0],[-8,0],[16,0],[-16,0],[24,0],[-24,0]]:
      [[0,0],[8,0],[-8,0],[16,0],[-16,0],[0,4],[0,-4]];
    for(var i=0;i<offs.length;i++){
      var x=pos.x+offs[i][0],z=pos.z+offs[i][1];
      if(typeof waterAt==='function'&&waterAt(x,z))continue;
      if(typeof collides==='function'&&
         collides(x,z,null,null,player,0.55))continue;
      spot=[x,z];break;
    }
    if(!spot)spot=[pos.x,pos.z];
    if(typeof S==='undefined'||!S)return;
    if(S.cash+S.bank<fare){
      toastSafe('Not enough money — fare Rs '+fare);return;}
    var pay=Math.min(S.cash,fare);S.cash-=pay;S.bank-=(fare-pay);
    window.__gpaLocalTripActive={place:place,fare:fare,km:km,mode:mode};
    diag.quoteCharged15=fare;diag.quoteKm15=km;
    var ib=$('interact');if(ib)ib.style.display='none';
    var f=$('fullMap');if(f)f.classList.remove('open');
    var mp=$('mapPlaces');if(mp)mp.style.display='none';
    if(typeof closePanel==='function')closePanel();
    if(driving()&&typeof exitVehicle==='function')exitVehicle();
    var gameMins=Math.max(2,Math.round(km/(mode==='Taxi'?70:60)*60));
    var waitMs=Math.min(15000,Math.max(3000,gameMins*400));
    toastSafe(mode+' to '+place+' — '+km.toFixed(1)+
      ' km, fare Rs '+fare);
    if(typeof updateHUD==='function')updateHUD();
    if(typeof persist==='function')persist();
    setTimeout(function(){
      try{
        buildSea15();
        player.position.x=spot[0];player.position.z=spot[1];
        player.position.y=isSea?0.37:
          Math.max(0.37,surfY15(spot[0],spot[1]));
        player.visible=true;
        try{yaw=isSea?Math.PI/2:Math.PI;}catch(e){}
        player.rotation.y=(typeof yaw!=='undefined')?yaw:0;
        S.city='Karachi';S.x=spot[0];S.z=spot[1];
        if(typeof clearDest==='function')clearDest(true);
        else try{dest=null;}catch(e){}
        var nh=$('navHint');if(nh)nh.style.display='none';
        try{window.__gpaClockJump=true;
          S.gameMin=(S.gameMin+gameMins)%1440;}catch(e){}
        if(typeof updateSky==='function')updateSky();
        window.__gpaLocalTripActive=null;
        window.__gpaArrivedAt=Date.now();
        fixPlayerParts15();alignPlayer15();cameraFloor15();
        toastSafe('Arrived: '+place);
        if(typeof updateHUD==='function')updateHUD();
        if(typeof persist==='function')persist();
        diag.arrivedSpot15=spot;
      }catch(e){window.__gpaLocalTripActive=null;
        diag.localErr=String(e);}
    },waitMs);
  }catch(e){window.__gpaLocalTripActive=null;diag.localErr=String(e);}
};
diag.localTrip15=true;

/* Travel rows: km always shown (even "You are here"), canonical */
try{
  if(typeof openTravel==='function'&&!openTravel._stage15){
    var _ot15=openTravel;
    var ot15=function(kind){
      var r=_ot15(kind);
      try{
        var pb=$('panelBody');
        if(pb&&kind!=='airport'&&typeof S!=='undefined'&&S&&
           S.city==='Karachi'&&typeof player!=='undefined'&&player){
          var sea=seaPoint15(),mz=mazarForecourt15();
          [['Sea View (Karachi)','Sea View',sea],
           ['Mazar-e-Quaid','Mazar-e-Quaid',mz]].forEach(function(row){
            var km=canonicalKm15(row[2].x,row[2].z);
            var fareT=fareFor15(km,40),fareB=fareFor15(km,5);
            var here=Math.hypot(player.position.x-row[2].x,
              player.position.z-row[2].z)<8;
            pb.querySelectorAll('.item').forEach(function(it){
              if(it.textContent.indexOf(row[0])<0)return;
              it.innerHTML='<b>'+row[0]+'</b><p>'+km.toFixed(1)+
                ' km'+(here?' • You are here ✓':'')+'</p>'+
                (here?'':'<button class="btnSmall" '+
                  'onclick="__gpaLocalTrip(\''+row[1]+'\',40,\'Taxi\','+
                  '{km:'+km+',fare:'+fareT+'})">Taxi Rs '+fareT+
                  '</button> <button class="btnSmall" '+
                  'onclick="__gpaLocalTrip(\''+row[1]+'\',5,\'Bus\','+
                  '{km:'+km+',fare:'+fareB+'})">Bus Rs '+fareB+
                  '</button>');
            });
            diag.travelRow15={place:row[1],km:km,fare:fareT};
          });
        }
      }catch(e){diag.travelRowErr=String(e);}
      return r;
    };
    ot15._stage15=true;openTravel=ot15;window.openTravel=ot15;
    diag.openTravelWrapped=true;
  }
}catch(e){diag.otErr=String(e);}
/* pill: km always, canonical, Sea View + Mazar */
setInterval(function(){
  try{
    if(typeof dest==='undefined'||!dest||
       typeof player==='undefined'||!player)return;
    var name=String(dest.name||dest.n||'');
    var isSea=/Sea View/.test(name),isMz=/Mazar/.test(name);
    if(!isSea&&!isMz)return;
    var pos=isSea?seaPoint15():mazarForecourt15();
    dest.x=pos.x;dest.z=pos.z;
    if(Math.hypot(player.position.x-pos.x,
       player.position.z-pos.z)<10){
      if(typeof clearDest==='function')clearDest(true);
      return;
    }
    var pill=$('gpaNavPill')||$('navHint');
    if(pill){
      var km=canonicalKm15(pos.x,pos.z);
      var mins=Math.max(1,Math.round(km/40*60));
      var want=(isSea?'🏖️ Sea View':'🕌 Mazar-e-Quaid')+
        ' • '+km.toFixed(1)+' km • ~'+mins+' min';
      if(pill.textContent!==want)pill.textContent=want;
      pill.style.display='';
      diag.pillKm15=km;
    }
  }catch(e){diag.pillErr=String(e);}
},300);

/* ---------- map: land/sea repaint, spike-simplified coast ----- */
function simplifyCoast15(pts){
  if(!pts||pts.length<3)return pts||[];
  var out=[pts[0]];
  for(var i=1;i<pts.length-1;i++){
    var a=out[out.length-1],b=pts[i],c=pts[i+1];
    var d1=Math.hypot(b[0]-a[0],b[1]-a[1]),
        d2=Math.hypot(c[0]-b[0],c[1]-b[1]),
        d3=Math.hypot(c[0]-a[0],c[1]-a[1]);
    /* spike: long out-and-back with tiny net progress */
    if(d1>0.08&&d2>0.08&&d3<Math.max(d1,d2)*0.35)continue;
    out.push(b);
  }
  out.push(pts[pts.length-1]);
  return out;
}
diag.simplifyCoast15=simplifyCoast15;
var coast15=null;
function buildCoast15(){
  try{
    if(typeof REALMAP==='undefined'||!REALMAP.boundary)return null;
    var b=REALMAP.boundary,mi=0;
    for(var i=1;i<b.length;i++)if(b[i][0]<b[mi][0])mi=i;
    var pts=[];
    for(var j=mi;j<b.length;j++){
      if(pts.length>40){
        var prev=b[j-1];
        if(Math.hypot(b[j][0]-prev[0],b[j][1]-prev[1])>0.35)break;
      }
      pts.push(b[j]);
    }
    pts=simplifyCoast15(pts);
    return pts.length>40?pts:null;
  }catch(e){return null;}
}
try{
  if(typeof drawMap==='function'&&!drawMap._stage15){
    var _dm15=drawMap;
    var dm15=function(){
      var r=_dm15.apply(this,arguments);
      try{
        var mc=$('mapCanvas');
        if(mc&&typeof mapWorldToScreen==='function'){
          if(!coast15)coast15=buildCoast15();
          if(coast15){
            var c=mc.getContext('2d'),W=mc.width,H=mc.height;
            var scr=coast15.map(function(q){
              return mapWorldToScreen((q[0]-67.5)*900,(24.9-q[1])*900);
            });
            /* only repaint when coast is on screen (Karachi zoom) */
            var onScr=scr.some(function(s){
              return s[0]>-80&&s[0]<W+80&&s[1]>-80&&s[1]<H+80;});
            if(onScr){
              c.save();
              /* land north of coast */
              c.fillStyle='#d9e6c8';c.beginPath();
              scr.forEach(function(s,i){
                if(i)c.lineTo(s[0],s[1]);else c.moveTo(s[0],s[1]);});
              c.lineTo(W+80,-80);c.lineTo(-80,-80);c.closePath();
              c.fill();
              /* sea south of coast */
              c.fillStyle='#0e5e8a';c.beginPath();
              scr.forEach(function(s,i){
                if(i)c.lineTo(s[0],s[1]);else c.moveTo(s[0],s[1]);});
              c.lineTo(W+80,H+80);c.lineTo(-80,H+80);c.closePath();
              c.fill();
              /* coast line */
              c.strokeStyle='rgba(255,255,255,.9)';c.lineWidth=1.6;
              c.beginPath();
              scr.forEach(function(s,i){
                if(i)c.lineTo(s[0],s[1]);else c.moveTo(s[0],s[1]);});
              c.stroke();
              /* highways back on top, culled */
              if(window.ROADS_NEW&&window.ROADS_NEW.highways){
                c.strokeStyle='rgba(17,24,39,.95)';
                c.lineWidth=2.4;c.lineCap='round';c.lineJoin='round';
                window.ROADS_NEW.highways.forEach(function(run){
                  c.beginPath();var pen=false;
                  run.forEach(function(p){
                    var s=mapWorldToScreen(p[0],p[1]);
                    if(s[0]<-60||s[0]>W+60||s[1]<-60||s[1]>H+60){
                      pen=false;return;}
                    if(!pen){c.moveTo(s[0],s[1]);pen=true;}
                    else c.lineTo(s[0],s[1]);
                  });
                  c.stroke();
                });
              }
              /* route + player dot on top */
              if(typeof dest!=='undefined'&&dest&&
                 typeof routeCache!=='undefined'&&routeCache.length>1){
                c.strokeStyle='#ffd21f';c.lineWidth=3.6;c.beginPath();
                routeCache.forEach(function(p,i){
                  var s=mapWorldToScreen(p.x,p.z);
                  if(i)c.lineTo(s[0],s[1]);else c.moveTo(s[0],s[1]);
                });c.stroke();
              }
              if(typeof player!=='undefined'&&player){
                var ps=mapWorldToScreen(player.position.x,
                  player.position.z);
                c.fillStyle='#2563eb';
                c.beginPath();c.arc(ps[0],ps[1],6,0,Math.PI*2);c.fill();
                c.strokeStyle='#fff';c.lineWidth=2.2;c.stroke();
                c.font='bold 11.5px system-ui';c.lineWidth=3;
                c.strokeStyle='rgba(0,0,0,.75)';
                c.strokeText('You',ps[0]+9,ps[1]+4);
                c.fillStyle='#bfdbfe';
                c.fillText('You',ps[0]+9,ps[1]+4);
              }
              c.restore();
              diag.mapRepaint15=(diag.mapRepaint15||0)+1;
            }
          }
        }
      }catch(e){diag.mapErr=String(e);}
      return r;
    };
    dm15._stage15=true;drawMap=dm15;window.drawMap=dm15;
    diag.drawMapWrapped=true;
  }
}catch(e){diag.dmErr=String(e);}

diag.ready=true;
})();
