/* GPA Sindh STAGE 16 (2026-12-14, Stage 15 playtest).
   PREPARED LOCALLY ONLY until boss says ready for the approval card.
   Bullets/P92 STAY. Loaded last, guarded, diag __gpaStage16.
   NO-REGRESSION: outer wraps only; login/P92/clocks/Online, MENU/MAP
   zoom/Fit/pan, LIGHTS/HORN, plate, taxi quote=charge, Places=Travel,
   speed pill, GAS/BRAKE movement, Sea View fronds/sign/benches/lamps,
   Mazar forecourt, spawn tyres/legs are preserved.
   Stage 15 failures fixed here:
   - Sea View tyres only top ~40% visible: stage15 aligned the tyre
     bottom to surfY=0.11, but its own promenade tiles top is 0.37
     (floorZones were not read by surfY15). Fix: surfY16 reads
     floorZones + the Sea View tile top, final render-wrap alignment.
   - Building wedge base + canopy + camera in roof: foundation too
     shallow/narrow on slopes, canopy scan thresholds too strict and
     _seen made it one-shot. Fix: deeper/wider foundation, wider
     canopy scan re-run, camera pulled out of geometry.
   - EXIT character invisible inside terrain/building: exit spot was
     a 2D point check only. Fix: spiral clear-spot search with a
     bigger radius + repeated post-exit repair + camera validation.
   - GAS/BRAKE spawn 0 blocked by palm/lamp; Sea View drive into
     geometry, reverse wedge: watchdog only fired at speed<0.25.
     Fix: drive-entry clearance relocation + displacement watchdog
     (pedal held but not moving => rescue, whatever speed says).
   - Map pale wedge/coast spikes, minimap spikes: stage15 walked the
     boundary from the westmost point (wrong polyline) and filled to
     the canvas corners. Fix: south-coast points (lat<25.3) sorted by
     longitude, spike-simplified, land/sea repaint; minimap coast
     split repaint near Karachi.
   - Route line/marker/pill absent: own pill + 3D dest beam + route
     line redrawn on map and minimap whenever dest exists.
   - Distances outbound 2.7 return 0.9: km cache key used 25u grid
     cells, so the two ends keyed differently. Fix: named-anchor
     canonical km (Sea View/Mazar), same value both directions,
     Travel/Places/pill/quote all rewritten from it.
   - GARAGE panel never seen, toast only: stage14 panel lived inside
     #app (transform/clip) and hid when a panel was open. Fix: own
     position:fixed panel on body, z-index above everything.
   - Sea View arrival no sea/promenade/road, Hospital/Use pill:
     arrival faced east along the promenade and the stale interact
     pill stayed. Fix: diagonal sea-facing arrival, own sea plane,
     road+lane in view, interact pill suppressed at Sea View.
   - Benches legless walls, lamp globes detached, poles floating:
     own rebuilt promenade furniture with legs to the tile top and
     lamp globes seated on posts; stage15 group hidden.
   - Headlight cone wedge visible: cone opacity capped, depthWrite
     off; spotlight/pool (the actual beam) untouched. */
(function(){
'use strict';
var diag=window.__gpaStage16={version:1};
function $(id){return document.getElementById(id);}
function toastSafe(m){try{if(typeof toast==='function')toast(m);}catch(e){}}
function driving(){return typeof inVehicle!=='undefined'&&!!inVehicle;}
function mapOpen(){var f=$('fullMap');return !!(f&&f.classList.contains('open'));}
function panelOpen(){var p=$('panel');return !!(p&&p.classList.contains('open'));}

/* ---------- surface: floorZones + Sea View tiles are real ------ */
function seaPoint16(){
  if(window.__gpaSea15)return window.__gpaSea15;
  if(window.__gpaSea12)return window.__gpaSea12;
  return {x:-346,z:100};
}
function surfY16(x,z){
  var gh=0;
  try{if(typeof groundH==='function')gh=groundH(x,z)||0;}catch(e){}
  var y=gh<0.2?Math.max(gh,0.11):gh;
  try{
    if(typeof floorZones!=='undefined'&&Array.isArray(floorZones))
      floorZones.forEach(function(f){
        if(Math.abs(x-f.x)<=(f.hw||0)&&Math.abs(z-f.z)<=(f.hd||0))
          y=Math.max(y,f.h||0);
      });
  }catch(e){}
  var sea=seaPoint16();
  if(Math.abs(x-sea.x)<=46&&Math.abs(z-sea.z)<=6)y=Math.max(y,0.37);
  return y;
}
function footprintMax16(cx,cz,rot,L,W,margin){
  var s=Math.sin(rot),c=Math.cos(rot),max=-1e9;
  var hl=L/2+(margin||0),hw=W/2+(margin||0);
  for(var ix=-2;ix<=2;ix++)for(var iz=-2;iz<=2;iz++){
    var lx=ix*hw/2,lz=iz*hl/2;
    var y=surfY16(cx+lx*c+lz*s,cz-lx*s+lz*c);
    if(y>max)max=y;
  }
  return max;
}
diag.surfY16=surfY16;diag.footprintMax16=footprintMax16;

/* ---------- CSS: garage16 fixed, pill16, hide stage14 panel ---- */
try{
  var css=document.createElement('style');
  css.textContent=
   '#gpaGarage14{display:none!important}'+
   '#gpaGarage16{position:fixed;left:10px;bottom:84px;z-index:99999;'+
     'width:min(290px,46vw);background:rgba(10,18,28,.96);color:#fff;'+
     'border:2px solid #f5b301;border-radius:12px;padding:12px;'+
     'display:none;font:600 15px system-ui,sans-serif;'+
     'box-shadow:0 6px 24px rgba(0,0,0,.5)}'+
   '#gpaGarage16 button{background:#16a34a;color:#fff;border:0;'+
     'border-radius:8px;padding:11px 18px;font:700 15px system-ui;'+
     'margin:9px 6px 0 0;cursor:pointer;min-height:46px}'+
   '#gpaGarage16 .x{background:#334155}'+
   '#gpaNavPill16{position:fixed;left:50%;transform:translateX(-50%);'+
     'top:64px;z-index:99998;background:rgba(10,18,28,.88);color:#fff;'+
     'border:1px solid #ffd21f;border-radius:999px;padding:7px 16px;'+
     'font:700 14px system-ui,sans-serif;display:none;'+
     'pointer-events:none;white-space:nowrap}';
  document.head.appendChild(css);diag.css=true;
}catch(e){diag.cssErr=String(e);}

/* ---------- final ground alignment (innermost render wrap) ----- */
var vehOff16={},vehOffAt16={};
function meshBottom16(obj){
  try{
    var bb=new THREE.Box3().setFromObject(obj);
    return isFinite(bb.min.y)?bb.min.y:null;
  }catch(e){return null;}
}
function vehicleBottom16(car){
  var wheels=[];
  try{car.traverse(function(o){
    if(!o.isMesh||!o.visible)return;
    var nm=String(o.name||'').toLowerCase();
    if((o.userData&&o.userData.isFortunerWheel)||
       /wheel|tyre|tire/.test(nm))wheels.push(o);
  });}catch(e){}
  var min=null;
  wheels.forEach(function(w){
    var b=meshBottom16(w);
    if(b!=null&&(min==null||b<min))min=b;
  });
  return min;
}
function alignVehicle16(car){
  try{
    if(!car||typeof THREE==='undefined')return;
    var now=Date.now(),key=car.uuid;
    if(vehOff16[key]==null||now-(vehOffAt16[key]||0)>600){
      var bottom=vehicleBottom16(car);
      if(bottom!=null){
        var off=car.position.y-bottom;
        if(off>-0.2&&off<1.3){vehOff16[key]=off;vehOffAt16[key]=now;
          diag.vehOff16=Math.round(off*100)/100;}
      }
    }
    if(vehOff16[key]==null)return;
    var u=car.userData||{};
    var fp=footprintMax16(car.position.x,car.position.z,
      car.rotation.y,u.L||5.1,u.W||2.35,0);
    var target=fp+0.02+vehOff16[key];
    if(Math.abs(car.position.y-target)<2.5)car.position.y=target;
    diag.tyreBottom16=Math.round((target-vehOff16[key])*100)/100;
    diag.tyreSurf16=Math.round(fp*100)/100;
  }catch(e){diag.vehErr=String(e);}
}
function ownCar16(){
  if(typeof vehicles3d==='undefined')return null;
  var own=null;
  vehicles3d.forEach(function(v){
    if(v.userData&&v.userData.ownedByMe)own=v;});
  return own;
}
function alignPlayer16(){
  try{
    if(typeof player==='undefined'||!player||driving())return;
    if(window._burjRide)return;
    var w=null;
    try{if(typeof waterAt==='function')
      w=waterAt(player.position.x,player.position.z);}catch(e){}
    if(w)return;
    var vyv=0;try{vyv=(typeof vy!=='undefined')?vy:0;}catch(e){}
    if(vyv>0.1)return;
    var sy=surfY16(player.position.x,player.position.z);
    if(player.position.y<sy-0.02&&player.position.y>sy-2.5)
      player.position.y=sy;
    player.visible=true;
  }catch(e){diag.playerErr=String(e);}
}
/* wrap BEFORE stage15 (30ms) and stage14 (200ms): innermost, so
   this alignment is the last word before the actual render */
function wrapRenderer16(){
  try{
    if(typeof renderer==='undefined'||!renderer||
       renderer.render._stage16)return false;
    var _render=renderer.render.bind(renderer);
    var r16=function(sc,cam){
      try{
        if(driving())alignVehicle16(inVehicle);
        else{var own=ownCar16();if(own)alignVehicle16(own);}
        alignPlayer16();
      }catch(e){}
      return _render(sc,cam);
    };
    r16._stage16=true;renderer.render=r16;
    diag.rendererWrapped=true;return true;
  }catch(e){diag.renderErr=String(e);return false;}
}
wrapRenderer16();
var _rw16=setInterval(function(){
  if(wrapRenderer16())clearInterval(_rw16);},5);
setTimeout(function(){clearInterval(_rw16);},4000);

/* ---------- headlight cone: no visible wedge ------------------- */
setInterval(function(){
  try{
    if(typeof vehicles3d==='undefined')return;
    vehicles3d.forEach(function(car){
      if(!car||Math.hypot(car.position.x-(player?player.position.x:0),
         car.position.z-(player?player.position.z:0))>160)return;
      car.traverse(function(o){
        if(!o.isMesh||!o.geometry||!o.material)return;
        var gt=o.geometry.type||'';
        if(gt.indexOf('Cone')>=0&&o.material.transparent){
          if(o.material.opacity>0.07)o.material.opacity=0.07;
          o.material.depthWrite=false;
          diag.coneCapped16=(diag.coneCapped16||0)+1;
        }
      });
    });
  }catch(e){diag.coneErr=String(e);}
},1500);

/* ---------- buildings: deeper foundation + canopy rescan ------- */
var bldDone16={};
function lum16(o){
  try{
    var c=o.material&&o.material.color;
    return c?(0.3*c.r+0.59*c.g+0.11*c.b):1;
  }catch(e){return 1;}
}
function foundation16(g){
  try{
    if(!g||bldDone16[g.name]||typeof THREE==='undefined')return;
    var walls=null,roofs=null;
    g.children.forEach(function(o){
      if(o.isInstancedMesh&&!o.userData.gpaFoundation14&&
         !o.userData.gpaFoundation15&&!o.userData.gpaFoundation16){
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
      var fp=footprintMax16(pos.x,pos.z,rot,scl.z,scl.x,2.2);
      var delta=Math.max(0,(fp+0.45)-base);
      if(delta>0.02){
        pos.y+=delta;m4.compose(pos,quat,scl);
        walls.setMatrixAt(i,m4);
        if(roofs){
          var rp=new THREE.Vector3(),rq=new THREE.Quaternion(),
              rs=new THREE.Vector3();
          roofs.getMatrixAt(i,m4);m4.decompose(rp,rq,rs);
          rp.y+=delta;m4.compose(rp,rq,rs);roofs.setMatrixAt(i,m4);
        }
        lifted++;
      }
      /* foundation: top above the highest corner surface, bottom
         well below the lowest, wider than the wall — no wedge */
      var fTop=fp+0.55,fBot=fp-1.9,fh=fTop-fBot;
      walls.getMatrixAt(i,m4);m4.decompose(pos,quat,scl);
      var fp2=new THREE.Vector3(pos.x,fBot+fh/2,pos.z);
      var fs=new THREE.Vector3(scl.x+2.6,fh,scl.z+2.6);
      m4.compose(fp2,quat,fs);found.setMatrixAt(i,m4);
    }
    walls.instanceMatrix.needsUpdate=true;
    if(roofs)roofs.instanceMatrix.needsUpdate=true;
    found.instanceMatrix.needsUpdate=true;
    found.userData.gpaFoundation16=true;
    g.add(found);bldDone16[g.name]=true;
    diag.buildingsLifted16=(diag.buildingsLifted16||0)+lifted;
    diag.foundations16=(diag.foundations16||0)+walls.count;
  }catch(e){diag.bldErr=String(e);}
}
function sceneScan16(){
  try{
    if(typeof scene==='undefined'||!scene||typeof THREE==='undefined'||
       typeof player==='undefined'||!player)return;
    scene.traverse(function(o){
      if(o.isGroup&&o.name&&o.name.indexOf('city-buildings-')===0&&
         o.visible&&!bldDone16[o.name])foundation16(o);
    });
    var px=player.position.x,pz=player.position.z;
    var sea=seaPoint16();
    scene.traverse(function(o){
      if(!o.isMesh||o.isInstancedMesh||!o.visible||!o.geometry)return;
      if(o.userData.gpaSea16)return;
      var p=o;while(p){if(p===player)return;p=p.parent;}
      if(typeof vehicles3d!=='undefined'&&
         vehicles3d.indexOf(o.parent)>=0)return;
      var wp=new THREE.Vector3();o.getWorldPosition(wp);
      var nearP=Math.hypot(wp.x-px,wp.z-pz)<170;
      var nearSea=Math.hypot(wp.x-sea.x,wp.z-sea.z)<100;
      if(!nearP&&!nearSea)return;
      var bb=new THREE.Box3().setFromObject(o);
      if(!isFinite(bb.min.x))return;
      var sx=bb.max.x-bb.min.x,sz=bb.max.z-bb.min.z,
          sy=bb.max.y-bb.min.y;
      if(sx>90||sz>90)return;
      /* canopy: flat, wide, dark-ish, above head — rechecked every
         scan (stage15 marked _g15seen once and never revisited) */
      if(sx>=7&&sz>=3.5&&sy<=3.2&&bb.min.y>1.4&&lum16(o)<0.42&&
         sy<Math.max(sx,sz)*0.45){
        o.visible=false;
        diag.canopyHidden16=(diag.canopyHidden16||0)+1;return;
      }
      /* floating pole: tall thin, bottom well above surface */
      if(sx<=0.8&&sz<=0.8&&sy>=2.5){
        var syurf=surfY16(wp.x,wp.z);
        if(bb.min.y>syurf+0.8&&o.parent){
          o.position.y-=(bb.min.y-syurf);
          diag.poleGrounded16=(diag.poleGrounded16||0)+1;
        }
      }
    });
    /* camera out of roof/canopy geometry */
    if(typeof camera!=='undefined'&&camera&&!driving()){
      var sy2=surfY16(px,pz);
      var dx=camera.position.x-px,dz=camera.position.z-pz;
      var dist=Math.hypot(dx,dz);
      if(camera.position.y<sy2+1.2||dist<2.4){
        var yawv=(typeof yaw!=='undefined')?yaw:player.rotation.y;
        camera.position.set(px-Math.sin(yawv)*7.5,
          Math.max(sy2+2.8,player.position.y+2.8),
          pz-Math.cos(yawv)*7.5);
        camera.lookAt(px,player.position.y+1.05,pz);
        diag.cameraFixed16=(diag.cameraFixed16||0)+1;
      }
    }
  }catch(e){diag.scanErr=String(e);}
}
setInterval(sceneScan16,2000);

/* ---------- EXIT: clear spot + repeated repair ----------------- */
function clearSpot16(cx,cz){
  for(var rad=0;rad<=14;rad+=1.5)
    for(var ai=0;ai<16;ai++){
      var a=ai/16*Math.PI*2;
      var x=cx+Math.sin(a)*rad,z=cz+Math.cos(a)*rad;
      if(typeof waterAt==='function'&&waterAt(x,z))continue;
      if(typeof collides==='function'&&
         collides(x,z,null,null,player,0.9))continue;
      return [x,z];
    }
  return null;
}
function exitRepair16(){
  try{
    if(typeof player==='undefined'||!player||driving())return;
    var spot=clearSpot16(player.position.x,player.position.z);
    if(spot){player.position.x=spot[0];player.position.z=spot[1];}
    player.position.y=surfY16(player.position.x,player.position.z);
    try{vy=0;}catch(e){}
    player.visible=true;
    var yawv=(typeof yaw!=='undefined')?yaw:player.rotation.y;
    if(typeof camera!=='undefined'&&camera){
      camera.position.set(
        player.position.x-Math.sin(yawv)*7.5,
        player.position.y+2.8,
        player.position.z-Math.cos(yawv)*7.5);
      camera.lookAt(player.position.x,player.position.y+1.05,
        player.position.z);
    }
    diag.exitRepair16=(diag.exitRepair16||0)+1;
  }catch(e){diag.exitErr=String(e);}
}
try{
  if(typeof exitVehicle==='function'&&!exitVehicle._stage16){
    var _exit16=exitVehicle;
    var exit16=function(){
      var r=_exit16.apply(this,arguments);
      [0,150,500,1200].forEach(function(ms){
        setTimeout(exitRepair16,ms);});
      return r;
    };
    exit16._stage16=true;exitVehicle=exit16;window.exitVehicle=exit16;
    diag.exitWrapped=true;
  }
}catch(e){diag.exitWrapErr=String(e);}

/* ---------- drive clearance + displacement watchdog ------------ */
function blockedGrid16(car,x,z,rot){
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
function corridorOpen16(car,want){
  var rot=car.rotation.y,fx=Math.sin(rot),fz=Math.cos(rot);
  if(typeof vehicleBlocked!=='function')return true;
  var open=true;
  [3,6,9].forEach(function(d){
    if(vehicleBlocked(car,car.position.x+fx*want*d,
       car.position.z+fz*want*d,rot,want))open=false;
  });
  return open;
}
function rescueCar16(car,want){
  var rot=car.rotation.y,fx=Math.sin(rot),fz=Math.cos(rot);
  var rings=[2,3.5,5,7,9,12,16];
  for(var ri=0;ri<rings.length;ri++)
    for(var ai=0;ai<16;ai++){
      var a=ai/16*Math.PI*2;
      var x=car.position.x+Math.sin(a)*rings[ri],
          z=car.position.z+Math.cos(a)*rings[ri];
      if(blockedGrid16(car,x,z,rot)>0)continue;
      var open=true;
      if(typeof vehicleBlocked==='function')
        [3,6,9].forEach(function(d){
          if(vehicleBlocked(car,x+fx*want*d,z+fz*want*d,rot,want))
            open=false;
        });
      if(!open)continue;
      car.position.x=x;car.position.z=z;
      alignVehicle16(car);
      return true;
    }
  return false;
}
var held16={gas:false,brake:false};
function bindPedal16(id,isGas){
  var b=$(id);if(!b||b._stage16)return;
  b._stage16=true;
  var down=function(){
    if(isGas){held16.gas=true;held16.brake=false;}
    else{held16.brake=true;held16.gas=false;}
  };
  var up=function(){
    if(isGas)held16.gas=false;else held16.brake=false;
  };
  b.addEventListener('pointerdown',down,true);
  b.addEventListener('touchstart',down,{capture:true,passive:true});
  b.addEventListener('pointerup',up,true);
  b.addEventListener('pointercancel',up,true);
  b.addEventListener('touchend',up,true);
  b.addEventListener('touchcancel',up,true);
}
setInterval(function(){bindPedal16('btnGas',true);
  bindPedal16('btnBrake',false);},400);
window.addEventListener('blur',function(){
  held16={gas:false,brake:false};});
/* drive-entry: if the car is boxed in by a palm/lamp, put it on a
   clear corridor before the boss presses GAS */
var wasDriving16=false;
setInterval(function(){
  try{
    var d=driving();
    if(d&&!wasDriving16){
      var car=inVehicle;
      if(blockedGrid16(car,car.position.x,car.position.z,
           car.rotation.y)>0&&
         !corridorOpen16(car,1)&&!corridorOpen16(car,-1)){
        if(rescueCar16(car,1)){
          toastSafe('Car placed on clear ground — GAS to drive');
          diag.driveEntryRescue16=(diag.driveEntryRescue16||0)+1;
        }
      }
    }
    wasDriving16=d;
  }catch(e){diag.entryErr=String(e);}
},250);
/* displacement watchdog: pedal held 700ms, moved <0.4u => rescue */
var watch16=null,rescueCd16=0;
setInterval(function(){
  try{
    if(!driving()||window._travelling||window.__gpaLocalTripActive){
      watch16=null;return;}
    var car=inVehicle,u=car.userData;
    var want=held16.gas?1:(held16.brake?-1:0);
    if(!want){try{want=pedalGas?1:(pedalBrake?-1:0);}catch(e){}}
    if(!want){watch16=null;return;}
    var now=Date.now();
    if(!watch16||watch16.want!==want){
      watch16={want:want,x:car.position.x,z:car.position.z,at:now};
      return;
    }
    if(now-watch16.at<700)return;
    var moved=Math.hypot(car.position.x-watch16.x,
      car.position.z-watch16.z);
    diag.driveMoved16=Math.round(moved*10)/10;
    watch16={want:want,x:car.position.x,z:car.position.z,at:now};
    if(moved>=0.4||now<rescueCd16)return;
    rescueCd16=now+2500;
    if(corridorOpen16(car,want)&&
       blockedGrid16(car,car.position.x,car.position.z,
         car.rotation.y)===0){
      u.speed=want*2.8;
      diag.driveAssist16=(diag.driveAssist16||0)+1;return;
    }
    if(rescueCar16(car,want)){
      u.speed=want*2.8;
      toastSafe(want<0?'Reverse free — keep BRAKE pressed'
                      :'Car freed — GAS again');
      diag.driveRescue16=(diag.driveRescue16||0)+1;
    }else diag.driveStuck16=(diag.driveStuck16||0)+1;
  }catch(e){diag.driveErr=String(e);}
},100);

/* ---------- canonical km by named anchor ----------------------- */
function mazar16(){
  var mx=(67.0408-67.5)*900,mz=(24.9-24.8754)*900;
  return {x:mx,z:mz+43};
}
function anchorOf16(x,z){
  var sea=seaPoint16(),mz=mazar16();
  if(Math.hypot(x-sea.x,z-sea.z)<70)return 'Sea View';
  if(Math.hypot(x-mz.x,z-mz.z)<90)return 'Mazar-e-Quaid';
  return Math.round(x/50)+','+Math.round(z/50);
}
var kmCache16={};
try{kmCache16=JSON.parse(localStorage.getItem('gpaKm16')||'{}');}
catch(e){kmCache16={};}
function kmKey16(ax,az,bx,bz){
  var a=anchorOf16(ax,az),b=anchorOf16(bx,bz);
  return a<b?a+'>'+b:b+'>'+a;
}
function fareFor16(km,rate){return Math.max(50,Math.round(km*rate));}
function canonicalKm16(x,z){
  try{
    if(typeof player==='undefined'||!player)return 1;
    var key=kmKey16(player.position.x,player.position.z,x,z);
    if(kmCache16[key]!=null)return kmCache16[key];
    var km=null;
    if(window.__gpaStage9&&window.__gpaStage9.roadKmTo)
      km=window.__gpaStage9.roadKmTo(x,z);
    if(km==null||!isFinite(km))
      km=Math.hypot(x-player.position.x,z-player.position.z)*0.05*1.18;
    km=Math.max(0.1,Math.round(km*10)/10);
    kmCache16[key]=km;
    try{localStorage.setItem('gpaKm16',JSON.stringify(kmCache16));}
    catch(e){}
    diag.km16={key:key,km:km};
    return km;
  }catch(e){return 1;}
}
diag.kmKey16=kmKey16;diag.fareFor16=fareFor16;
diag.canonicalKm16=canonicalKm16;diag.anchorOf16=anchorOf16;
/* Travel rows rewritten outermost (after stage15) */
try{
  if(typeof openTravel==='function'&&!openTravel._stage16){
    var _ot16=openTravel;
    var ot16=function(kind){
      var r=_ot16(kind);
      try{
        var pb=$('panelBody');
        if(pb&&kind!=='airport'&&typeof S!=='undefined'&&S&&
           S.city==='Karachi'&&typeof player!=='undefined'&&player){
          var sea=seaPoint16(),mz=mazar16();
          [['Sea View (Karachi)','Sea View',sea],
           ['Mazar-e-Quaid','Mazar-e-Quaid',mz]].forEach(function(row){
            var km=canonicalKm16(row[2].x,row[2].z);
            var fareT=fareFor16(km,40),fareB=fareFor16(km,5);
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
            diag.travelRow16={place:row[1],km:km,fare:fareT};
          });
        }
      }catch(e){diag.travelRowErr=String(e);}
      return r;
    };
    ot16._stage16=true;openTravel=ot16;window.openTravel=ot16;
    diag.openTravelWrapped=true;
  }
}catch(e){diag.otErr=String(e);}
/* Places km text aligned to the same canonical value */
setInterval(function(){
  try{
    var mp=$('mapPlaces');
    if(!mp||mp.style.display==='none'||
       typeof player==='undefined'||!player)return;
    var sea=seaPoint16(),mz=mazar16();
    [['Sea View',sea],['Mazar',mz]].forEach(function(row){
      var km=canonicalKm16(row[1].x,row[1].z);
      mp.querySelectorAll('.item,li,div').forEach(function(it){
        if(it.children.length>3)return;
        var t=it.textContent||'';
        if(t.indexOf(row[0])<0||!/\d+\.\d+\s*km/.test(t))return;
        var nt=t.replace(/\d+\.\d+\s*km/,km.toFixed(1)+' km');
        if(nt!==t&&it.childNodes.length===1)it.textContent=nt;
      });
    });
  }catch(e){diag.placesErr=String(e);}
},800);

/* ---------- GARAGE panel16: fixed on body, always seen --------- */
var garage16Until=0,garage16El=null;
function ensureGarage16(){
  if(garage16El&&garage16El.parentNode)return garage16El;
  var d=document.createElement('div');d.id='gpaGarage16';
  d.innerHTML='<div>🚗 Garage — your car</div>'+
    '<div style="font-weight:500;font-size:13px;opacity:.85">'+
    'Fortuner beside you, on the ground. Tap DRIVE.</div>'+
    '<button id="gpaGarageDrive16">DRIVE</button>'+
    '<button class="x" id="gpaGarageClose16">Close</button>';
  document.body.appendChild(d);garage16El=d;
  d.querySelector('#gpaGarageClose16').addEventListener('click',
    function(){garage16Until=0;d.style.display='none';});
  d.querySelector('#gpaGarageDrive16').addEventListener('click',
    function(){
      garage16Until=0;d.style.display='none';
      var b=$('btnEnter');if(b)b.click();
    });
  return d;
}
function showGarage16(){
  garage16Until=Date.now()+15000;
  var d=ensureGarage16();
  d.style.display='block';
  var r=d.getBoundingClientRect();
  diag.garagePanel16={w:Math.round(r.width),h:Math.round(r.height),
    visible:r.width>40&&r.height>30};
}
document.addEventListener('pointerdown',function(ev){
  try{
    var t=(ev.target&&ev.target.textContent||'').toUpperCase();
    if(t.indexOf('GARAGE')>=0&&t.indexOf('DRIVE')<0){
      showGarage16();
      setTimeout(showGarage16,400);
      setTimeout(showGarage16,1200);
    }
  }catch(e){}
},true);
setInterval(function(){
  try{
    if(garage16El&&Date.now()>garage16Until)
      garage16El.style.display='none';
    if(driving()&&garage16El)garage16El.style.display='none';
  }catch(e){}
},300);

/* ---------- Sea View promenade16 + sea plane ------------------- */
var seaBuilt16=null;
function buildSea16(){
  try{
    if(typeof THREE==='undefined'||typeof scene==='undefined'||!scene||
       typeof player==='undefined'||!player)return;
    var sea=seaPoint16();
    window.__gpaSea16=sea;
    var old=scene.getObjectByName('gpa-sea15');
    if(old)old.visible=false;
    if(seaBuilt16&&Math.hypot(seaBuilt16.x-sea.x,seaBuilt16.z-sea.z)<2){
      seaBuilt16.group.visible=true;return;
    }
    if(Math.hypot(player.position.x-sea.x,player.position.z-sea.z)>900)
      return;
    if(seaBuilt16&&seaBuilt16.group.parent)
      seaBuilt16.group.parent.remove(seaBuilt16.group);
    var g=new THREE.Group();g.name='gpa-sea16';
    function box(w,h,d,color,x,y,z){
      var m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),
        new THREE.MeshLambertMaterial({color:color}));
      m.position.set(x,y,z);m.userData.gpaSea16=true;g.add(m);return m;
    }
    var ax=sea.x,az=sea.z;
    for(var i=0;i<6;i++){
      box(15,0.5,10,0xc9b18c,ax-37.5+i*15,0.12,az);      /* tiles .37 */
      box(15,0.3,7,0x2b2f36,ax-37.5+i*15,0.15,az-9.5);   /* road */
      box(7,0.34,0.4,0xffffff,ax-37.5+i*15,0.17,az-9.5); /* lane */
    }
    box(92,0.55,1.4,0xf5b301,ax,0.28,az+5.6);            /* yellow edge */
    /* the sea itself, south of the promenade */
    var seaPlane=new THREE.Mesh(new THREE.PlaneGeometry(700,260),
      new THREE.MeshLambertMaterial({color:0x0e6ea8}));
    seaPlane.rotation.x=-Math.PI/2;
    seaPlane.position.set(ax,0.04,az+140);
    seaPlane.userData.gpaSea16=true;g.add(seaPlane);
    box(92,0.3,6,0xe8d9a8,ax,0.15,az+9);                 /* sand strip */
    if(typeof makeNameSprite==='function'){
      var sign=makeNameSprite('Sea View','#ffffff');
      sign.position.set(ax,7.5,az+8);sign.scale.set(17,3.6,1);
      sign.userData.gpaSea16=true;g.add(sign);
    }
    box(0.5,7,0.5,0x3a4149,ax-6.5,3.87,az+8);
    box(0.5,7,0.5,0x3a4149,ax+6.5,3.87,az+8);
    for(var j=0;j<6;j++){
      var tx=ax-35+j*14,tz=az+3.2;
      var trunk=new THREE.Mesh(
        new THREE.CylinderGeometry(0.22,0.34,6.2,6),
        new THREE.MeshLambertMaterial({color:0x8a6b45}));
      trunk.position.set(tx,3.47,tz);trunk.rotation.z=0.08;
      trunk.userData.gpaSea16=true;g.add(trunk);
      for(var f=0;f<7;f++){
        var frond=new THREE.Mesh(new THREE.ConeGeometry(0.6,3.8,5),
          new THREE.MeshLambertMaterial({color:0x2e8b57}));
        var fa=f/7*Math.PI*2;
        frond.position.set(tx+0.5+Math.sin(fa)*1.6,7.07,
          tz+Math.cos(fa)*1.6);
        frond.rotation.set(Math.cos(fa)*1.15,0,-Math.sin(fa)*1.15);
        frond.scale.set(1,1,0.35);
        frond.userData.gpaSea16=true;g.add(frond);
      }
      /* bench: slatted seat/back, legs down to the tile top 0.37 */
      var bx=tx+6,bz=tz-2.2;
      box(3.2,0.16,0.42,0x9a7b4f,bx,1.02,bz-0.28);
      box(3.2,0.16,0.42,0x9a7b4f,bx,1.02,bz+0.28);
      box(3.2,0.34,0.14,0x9a7b4f,bx,1.62,bz-0.55);
      box(3.2,0.34,0.14,0x9a7b4f,bx,1.24,bz-0.55);
      box(0.18,0.65,0.95,0x6b543a,bx-1.3,0.695,bz);
      box(0.18,0.65,0.95,0x6b543a,bx+1.3,0.695,bz);
      /* lamp: post from tile top to the globe, globe seated on it */
      var lx=tx+10.5,lz=az-5.5;
      box(0.18,4.9,0.18,0x3a4149,lx,0.37+2.45,lz);
      var lamp=new THREE.Mesh(new THREE.SphereGeometry(0.34,8,6),
        new THREE.MeshBasicMaterial({color:0xffe9a8}));
      lamp.position.set(lx,0.37+4.9+0.2,lz);
      lamp.userData.gpaSea16=true;g.add(lamp);
    }
    scene.add(g);
    seaBuilt16={x:ax,z:az,group:g};
    diag.seaScenery16={x:ax,z:az};
  }catch(e){diag.seaErr=String(e);}
}
setInterval(buildSea16,1500);
/* arrival: face the sea diagonally, kill stale Hospital/Use pill */
var lastArrived16=0;
setInterval(function(){
  try{
    if(typeof player==='undefined'||!player)return;
    var sea=seaPoint16();
    var nearSea=Math.hypot(player.position.x-sea.x,
      player.position.z-sea.z)<60;
    if(nearSea&&!driving()){
      var ib=$('interact'),it=$('interactTxt');
      if(it&&/hospital/i.test(it.textContent||'')){
        if(ib)ib.style.display='none';it.textContent='';
        diag.hospitalPillCleared16=
          (diag.hospitalPillCleared16||0)+1;
      }
    }
    if(window.__gpaArrivedAt&&window.__gpaArrivedAt!==lastArrived16){
      lastArrived16=window.__gpaArrivedAt;
      if(nearSea){
        try{yaw=-0.55;}catch(e){}
        player.rotation.y=-0.55;
        player.position.y=Math.max(player.position.y,0.37);
        player.visible=true;
        if(typeof camera!=='undefined'&&camera){
          camera.position.set(
            player.position.x-Math.sin(-0.55)*8.5,
            player.position.y+3.2,
            player.position.z-Math.cos(-0.55)*8.5);
          camera.lookAt(player.position.x,player.position.y+1.0,
            player.position.z);
        }
        var ib2=$('interact');if(ib2)ib2.style.display='none';
        diag.arrivalFace16=true;
      }
    }
  }catch(e){diag.arrivalErr=String(e);}
},300);

/* ---------- route: pill16 + dest beam + map/minimap lines ------ */
var pill16El=null,beam16=null;
function ensurePill16(){
  if(pill16El&&pill16El.parentNode)return pill16El;
  var d=document.createElement('div');d.id='gpaNavPill16';
  document.body.appendChild(d);pill16El=d;return d;
}
function routePts16(){
  try{
    if(typeof routeCache!=='undefined'&&routeCache&&
       routeCache.length>1)return routeCache;
  }catch(e){}
  try{
    if(typeof dest!=='undefined'&&dest&&
       typeof player!=='undefined'&&player)
      return [{x:player.position.x,z:player.position.z},
              {x:dest.x,z:dest.z}];
  }catch(e){}
  return null;
}
setInterval(function(){
  try{
    var pill=ensurePill16();
    if(typeof dest==='undefined'||!dest||
       typeof player==='undefined'||!player){
      pill.style.display='none';
      if(beam16)beam16.visible=false;
      return;
    }
    var name=String(dest.name||dest.n||'Destination');
    var km=canonicalKm16(dest.x,dest.z);
    var mins=Math.max(1,Math.round(km/40*60));
    var want='🧭 '+name+' • '+km.toFixed(1)+' km • ~'+mins+' min';
    if(pill.textContent!==want)pill.textContent=want;
    pill.style.display=mapOpen()?'none':'block';
    diag.pillKm16=km;
    if(typeof THREE!=='undefined'&&typeof scene!=='undefined'&&scene){
      if(!beam16){
        beam16=new THREE.Mesh(
          new THREE.CylinderGeometry(0.7,0.7,26,10,1,true),
          new THREE.MeshBasicMaterial({color:0xffd21f,
            transparent:true,opacity:0.35,depthWrite:false,
            side:THREE.DoubleSide}));
        beam16.userData.gpaSea16=true;
        scene.add(beam16);
      }
      beam16.position.set(dest.x,surfY16(dest.x,dest.z)+13,dest.z);
      beam16.visible=true;
      diag.destBeam16=true;
    }
  }catch(e){diag.pillErr=String(e);}
},400);

/* ---------- map coast: south-coast polyline, no wedge ---------- */
function simplifyCoast16(pts){
  if(!pts||pts.length<3)return pts||[];
  var out=[pts[0]];
  for(var i=1;i<pts.length-1;i++){
    var a=out[out.length-1],b=pts[i],c=pts[i+1];
    var d1=Math.hypot(b[0]-a[0],b[1]-a[1]),
        d2=Math.hypot(c[0]-b[0],c[1]-b[1]),
        d3=Math.hypot(c[0]-a[0],c[1]-a[1]);
    if(d1>0.05&&d2>0.05&&d3<Math.max(d1,d2)*0.4)continue;
    out.push(b);
  }
  out.push(pts[pts.length-1]);
  return out;
}
diag.simplifyCoast16=simplifyCoast16;
var coast16=null;
function buildCoast16(){
  try{
    if(typeof REALMAP==='undefined'||!REALMAP.boundary)return null;
    var pts=REALMAP.boundary.filter(function(q){
      return q[1]<25.35&&q[0]>60.5&&q[0]<69.5;});
    pts.sort(function(a,b){return a[0]-b[0];});
    /* drop near-duplicates, then spike-simplify twice */
    var ded=[];
    pts.forEach(function(q){
      var last=ded[ded.length-1];
      if(!last||Math.hypot(q[0]-last[0],q[1]-last[1])>0.01)ded.push(q);
    });
    ded=simplifyCoast16(simplifyCoast16(ded));
    return ded.length>20?ded:null;
  }catch(e){return null;}
}
try{
  if(typeof drawMap==='function'&&!drawMap._stage16){
    var _dm16=drawMap;
    var dm16=function(){
      var r=_dm16.apply(this,arguments);
      try{
        var mc=$('mapCanvas');
        if(mc&&typeof mapWorldToScreen==='function'){
          if(!coast16)coast16=buildCoast16();
          var c=mc.getContext('2d'),W=mc.width,H=mc.height;
          if(coast16){
            var scr=coast16.map(function(q){
              return mapWorldToScreen((q[0]-67.5)*900,(24.9-q[1])*900);
            });
            var onScr=scr.filter(function(s){
              return s[0]>-80&&s[0]<W+80&&s[1]>-80&&s[1]<H+80;});
            var span=0;
            if(onScr.length>1)
              span=Math.max.apply(null,onScr.map(function(s){return s[0];}))-
                   Math.min.apply(null,onScr.map(function(s){return s[0];}));
            if(onScr.length>4&&span>80){
              c.save();
              c.beginPath();c.rect(0,0,W,H);c.clip();
              c.fillStyle='#e6dfc0';c.beginPath();
              scr.forEach(function(s,i){
                if(i)c.lineTo(s[0],s[1]);else c.moveTo(s[0],s[1]);});
              c.lineTo(W+80,-80);c.lineTo(-80,-80);c.closePath();
              c.fill();
              c.fillStyle='#0e5e8a';c.beginPath();
              scr.forEach(function(s,i){
                if(i)c.lineTo(s[0],s[1]);else c.moveTo(s[0],s[1]);});
              c.lineTo(W+80,H+80);c.lineTo(-80,H+80);c.closePath();
              c.fill();
              c.strokeStyle='rgba(255,255,255,.9)';c.lineWidth=1.6;
              c.beginPath();
              scr.forEach(function(s,i){
                if(i)c.lineTo(s[0],s[1]);else c.moveTo(s[0],s[1]);});
              c.stroke();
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
              c.restore();
              diag.mapRepaint16=(diag.mapRepaint16||0)+1;
            }
          }
          /* route line + dest marker + player dot, always on top */
          var pts=routePts16();
          if(pts&&typeof dest!=='undefined'&&dest){
            c.save();
            c.strokeStyle='#ffd21f';c.lineWidth=3.6;
            c.lineCap='round';c.lineJoin='round';c.beginPath();
            pts.forEach(function(p,i){
              var s=mapWorldToScreen(p.x,p.z);
              if(i)c.lineTo(s[0],s[1]);else c.moveTo(s[0],s[1]);
            });c.stroke();
            var ds=mapWorldToScreen(dest.x,dest.z);
            c.fillStyle='#dc2626';
            c.beginPath();c.arc(ds[0],ds[1],7,0,Math.PI*2);c.fill();
            c.strokeStyle='#fff';c.lineWidth=2.2;c.stroke();
            c.restore();
            diag.mapRoute16=(diag.mapRoute16||0)+1;
          }
          if(typeof player!=='undefined'&&player){
            var ps=mapWorldToScreen(player.position.x,player.position.z);
            c.save();
            c.fillStyle='#2563eb';
            c.beginPath();c.arc(ps[0],ps[1],6,0,Math.PI*2);c.fill();
            c.strokeStyle='#fff';c.lineWidth=2.2;c.stroke();
            c.font='bold 11.5px system-ui';c.lineWidth=3;
            c.strokeStyle='rgba(0,0,0,.75)';
            c.strokeText('You',ps[0]+9,ps[1]+4);
            c.fillStyle='#bfdbfe';
            c.fillText('You',ps[0]+9,ps[1]+4);
            c.restore();
          }
        }
      }catch(e){diag.mapErr=String(e);}
      return r;
    };
    dm16._stage16=true;drawMap=dm16;window.drawMap=dm16;
    diag.drawMapWrapped=true;
  }
}catch(e){diag.dmErr=String(e);}
/* minimap: coast split + route + dest marker near Karachi */
try{
  if(typeof drawMinimap==='function'&&!drawMinimap._stage16){
    var _dmm16=drawMinimap;
    var dmm16=function(){
      var r=_dmm16.apply(this,arguments);
      try{
        var cv=$('minimap');
        if(!cv||typeof player==='undefined'||!player)return r;
        var c=cv.getContext('2d'),W=cv.width,H=cv.height,sc=0.30;
        var px=player.position.x,pz=player.position.z;
        var sea=seaPoint16();
        if(Math.hypot(px-sea.x,pz-sea.z)<320){
          var seaY=H/2+(sea.z+16-pz)*sc;
          c.save();
          c.fillStyle='#2e6b34';c.fillRect(0,0,W,Math.max(0,seaY));
          c.fillStyle='#0e5e8a';
          c.fillRect(0,Math.max(0,seaY),W,H);
          c.strokeStyle='rgba(255,255,255,.85)';c.lineWidth=1.4;
          c.beginPath();c.moveTo(0,seaY);c.lineTo(W,seaY);c.stroke();
          if(typeof roadLinks!=='undefined'){
            c.strokeStyle='#14161a';c.lineCap='round';c.lineWidth=3;
            c.beginPath();
            roadLinks.forEach(function(s){
              var x1=W/2+(s[0]-px)*sc,y1=H/2+(s[1]-pz)*sc;
              var x2=W/2+(s[2]-px)*sc,y2=H/2+(s[3]-pz)*sc;
              if((x1<-20&&x2<-20)||(x1>W+20&&x2>W+20)||
                 (y1<-20&&y2<-20)||(y1>H+20&&y2>H+20))return;
              c.moveTo(x1,y1);c.lineTo(x2,y2);
            });
            c.stroke();
          }
          c.restore();
          diag.minimapCoast16=(diag.minimapCoast16||0)+1;
        }
        var pts=routePts16();
        if(pts&&typeof dest!=='undefined'&&dest){
          c.save();
          c.strokeStyle='#ffd21f';c.lineWidth=3.4;
          c.lineCap='round';c.lineJoin='round';c.beginPath();
          pts.forEach(function(p,i){
            var x=W/2+(p.x-px)*sc,y=H/2+(p.z-pz)*sc;
            if(i)c.lineTo(x,y);else c.moveTo(x,y);
          });c.stroke();
          var dx=W/2+(dest.x-px)*sc,dy=H/2+(dest.z-pz)*sc;
          dx=Math.max(8,Math.min(W-8,dx));
          dy=Math.max(8,Math.min(H-8,dy));
          c.fillStyle='#dc2626';
          c.beginPath();c.arc(dx,dy,5.5,0,Math.PI*2);c.fill();
          c.strokeStyle='#fff';c.lineWidth=2;c.stroke();
          c.restore();
          diag.minimapRoute16=(diag.minimapRoute16||0)+1;
        }
        /* player arrow back on top */
        c.save();c.translate(W/2,H/2);
        c.fillStyle='#2563eb';c.strokeStyle='#fff';c.lineWidth=2;
        c.beginPath();c.moveTo(0,-11);c.lineTo(7,8);c.lineTo(0,4);
        c.lineTo(-7,8);c.closePath();c.fill();c.stroke();c.restore();
      }catch(e){diag.mmErr=String(e);}
      return r;
    };
    dmm16._stage16=true;drawMinimap=dmm16;window.drawMinimap=dmm16;
    diag.drawMinimapWrapped=true;
  }
}catch(e){diag.dmmErr=String(e);}

diag.ready=true;
})();
