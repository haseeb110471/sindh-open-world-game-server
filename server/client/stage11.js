/* GPA Sindh STAGE 11 (2026-12-14, Stage 10 live playtest).
   Boss standing permission: keep fixing until the whole game is right.
   Bullets/P92 STAY. Loaded last, everything guarded, diag __gpaStage11.
   Root causes (researched, not guessed):
   - Online pill: presence loop rewrites the LONG net text every 1 s;
     stage10 shortened it only on a 200 ms tick, so the clipped long
     text painted between ticks. Fix: wrap setNet, shorten sync.
   - LIGHTS/HORN: MENU hiding shifted the actions grid; the fixed
     BRAKE pedal (92x64, z 10002) covered LIGHTS and HORN's right side.
     Beam existed only at night and defaulted ON. Fix: own column,
     own toggle, beam day+night.
   - Reverse wedged: vehicleBlocked passed fx/fz=null so collides()
     escape-from-inside never applied to cars; centre inside a collider
     froze every direction. Fix: escape-aware wrap + stuck nudge.
   - GARAGE: stage10's single camera ray placed the car unchecked at
     7u when all spots collided (inside/behind the tower, roof only),
     overwriting stage9's clear lateral spot. Fix: 2.5 s repair window,
     full-footprint validated spots, no unchecked fallback.
   - Legs: EXIT left the player at seat xz when every exit spot
     collided (car inside tower); visual floors above groundH buried
     feet. Fix: exit repair spiral + body lift on visual roads.
   - Sea View taxi: arrival point is 0.28u from Abdullah Shah Ghazi
     Shrine centre, inside its walled room; stage9 deleted the wall
     colliders so the spot-check passed; scenery built inside the
     shrine; camera ray crossed the roof. Fix: arrival+scenery east
     on open promenade, shrine keep-out, camera validated.
   - Tea Dhaba pill: local trip never sets S.trip, core re-asserts the
     pill every 180 ms, persist() ran before S.x/S.z updated.
   - Map: openFullMap never reset zoom; coast data interleaves two
     shorelines so every sea polygon zigzags blue spikes. Fix: fit on
     open, sea repaint from ordered boundary, Karachi label redraw. */
(function(){
'use strict';
var diag=window.__gpaStage11={version:1};
function $(id){return document.getElementById(id);}
function toastSafe(m){try{if(typeof toast==='function')toast(m);}catch(e){}}
function hudUp(){var h=$('hud');return h&&getComputedStyle(h).display!=='none';}
function mapOpen(){var f=$('fullMap');return !!(f&&f.classList.contains('open'));}
function panelOpen(){var p=$('panel');return !!(p&&p.classList.contains('open'));}
function driving(){return typeof inVehicle!=='undefined'&&!!inVehicle;}
var SHRINE={x:-422.7,z:78.2};
var SEA_ARRIVE={x:-405,z:92};           /* dry, open, east of shrine */
function inShrine(x,z){return Math.abs(x-SHRINE.x)<11&&Math.abs(z-SHRINE.z)<11;}

/* ---------- 1) CSS: pill never clips, LIGHTS/HORN/IND own column ---------- */
try{
  var css=document.createElement('style');
  css.textContent=
   '#topbar{max-width:none!important}'+
   '#topbar .pill{flex:0 0 auto!important}'+
   '#netPill{max-width:none!important;overflow:visible!important}'+
   '#btnLights,#btnHorn,#btnInd{position:fixed!important;right:118px!important;'+
     'width:92px!important;height:56px!important;z-index:10002!important;'+
     'font-size:11px!important;padding:0!important;white-space:nowrap!important;'+
     'border-radius:14px!important}'+
   '#btnLights{bottom:226px!important}'+
   '#btnHorn{bottom:150px!important}'+
   '#btnInd{bottom:78px!important}';
  document.head.appendChild(css);
  diag.css=true;
}catch(e){diag.cssErr=String(e);}

/* ---------- 2) Online pill: shorten in the same synchronous moment ---------- */
function shortenPill(){
  var np=$('netPill');if(!np)return;
  var on=/Online/.test(np.textContent||'');
  var want=on?'🟢 Online':'🔴 Offline';
  if(np.textContent!==want){np.title=np.textContent;np.textContent=want;}
}
try{
  if(typeof setNet==='function'&&!setNet._stage11){
    var _setNet11=setNet;
    var setNet11=function(on){var r=_setNet11(on);shortenPill();return r;};
    setNet11._stage11=true;setNet=setNet11;
    diag.setNetWrapped=true;
  }
}catch(e){diag.setNetErr=String(e);}

/* ---------- 3) LIGHTS: own toggle + beam day and night ---------- */
var beamCone=null,beamSpot=null,beamCar=null;
function ensureBeam(car){
  if(typeof THREE==='undefined'||typeof scene==='undefined'||!scene)return;
  if(beamCar!==car){
    if(beamCone&&beamCone.parent)beamCone.parent.remove(beamCone);
    beamCar=car;
    var L=(car.userData&&car.userData.L)||5;
    beamCone=new THREE.Mesh(
      new THREE.ConeGeometry(3.4,15,18,1,true),
      new THREE.MeshBasicMaterial({color:0xfff2b0,transparent:true,opacity:0.14,
        depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending}));
    beamCone.rotation.x=-Math.PI/2;      /* apex at car, base forward (+z) */
    beamCone.position.set(0,0.85,L/2+7.2);
    beamCone.frustumCulled=false;
    car.add(beamCone);
  }
  if(!beamSpot){
    beamSpot=new THREE.SpotLight(0xfff3c4,2.2,42,0.46,0.55,1.2);
    scene.add(beamSpot);scene.add(beamSpot.target);
  }
}
function lightsTick(){
  try{
    var on=driving()&&inVehicle.userData.lightsOn!==false;
    ['btnLights','btnHorn','btnInd'].forEach(function(id){
      var b=$(id);if(b)b.style.display=driving()?'block':'none';
    });
    var lb=$('btnLights');
    if(lb&&driving()){
      var lbl=on?'💡 LIGHTS ON':'💡 LIGHTS OFF';
      if(lb.textContent!==lbl)lb.textContent=lbl;
    }
    if(driving()&&on){
      ensureBeam(inVehicle);
      if(beamCone)beamCone.visible=true;
      if(beamSpot){
        var v=inVehicle,s=Math.sin(v.rotation.y),c=Math.cos(v.rotation.y);
        beamSpot.visible=true;
        beamSpot.position.set(v.position.x+s*2.6,v.position.y+1.1,v.position.z+c*2.6);
        beamSpot.target.position.set(v.position.x+s*24,v.position.y+0.2,v.position.z+c*24);
      }
      diag.beamOn=true;
    }else{
      if(beamCone)beamCone.visible=false;
      if(beamSpot)beamSpot.visible=false;
      diag.beamOn=false;
    }
  }catch(e){diag.lightsErr=String(e);}
}
try{
  var lb0=$('btnLights');
  if(lb0)lb0.addEventListener('click',function(ev){
    ev.preventDefault();ev.stopImmediatePropagation();
    if(!driving())return;
    var u=inVehicle.userData;
    u.lightsOn=(u.lightsOn===false)?true:false;
    toastSafe(u.lightsOn?'💡 Lights ON':'💡 Lights OFF');
    lightsTick();
    diag.lightsToggled=(diag.lightsToggled||0)+1;
  },true);
}catch(e){diag.lightsBtnErr=String(e);}

/* ---------- 4) vehicleBlocked escape-aware + stuck nudge ---------- */
try{
  if(typeof vehicleBlocked==='function'&&!vehicleBlocked._stage11){
    var _vb11=vehicleBlocked;
    var vb11=function(v,nx,nz,rot,dir){
      try{
        var L=v.userData.L,W=v.userData.W,s=Math.sin(rot),c=Math.cos(rot);
        var cs=Math.sin(v.rotation.y),cc=Math.cos(v.rotation.y);
        var pts=[[0,0],[W/2-.2,L/2-.2],[-W/2+.2,L/2-.2],[W/2-.2,-L/2+.2],
                 [-W/2+.2,-L/2+.2],[0,L/2],[0,-L/2]];
        for(var i=0;i<pts.length;i++){
          var pt=pts[i];
          if(dir===1&&pt[1]<-0.3)continue;
          if(dir===-1&&pt[1]>0.3)continue;
          var wx=nx+pt[0]*c+pt[1]*s, wz=nz-pt[0]*s+pt[1]*c;
          var fx=v.position.x+pt[0]*cc+pt[1]*cs,
              fz=v.position.z-pt[0]*cs+pt[1]*cc;
          if(collides(wx,wz,fx,fz,v,.3))return true;
        }
        return false;
      }catch(e){return _vb11(v,nx,nz,rot,dir);}
    };
    vb11._stage11=true;vehicleBlocked=vb11;
    diag.vehicleBlockedWrapped=true;
  }
}catch(e){diag.vbErr=String(e);}
var stuckSince=0,stuckCooldown=0;
function stuckTick(){
  try{
    if(!driving()||window._travelling||
       (typeof S!=='undefined'&&S&&S.trip)||window.__gpaLocalTripActive){
      stuckSince=0;return;
    }
    var v=inVehicle,u=v.userData;
    var want=0;
    try{
      if(typeof pedalGas!=='undefined'&&pedalGas)want=1;
      if(typeof pedalBrake!=='undefined'&&pedalBrake)want=-1;
      if(typeof keys!=='undefined'&&keys){
        if(keys.KeyW)want=1; if(keys.KeyS)want=-1;
      }
    }catch(e){}
    if(!want||Math.abs(u.speed||0)>=0.2){stuckSince=0;return;}
    if(!stuckSince){stuckSince=Date.now();return;}
    if(Date.now()-stuckSince<700||Date.now()<stuckCooldown)return;
    /* wedged: step out along desired direction / sideways until free */
    var s=Math.sin(v.rotation.y),c=Math.cos(v.rotation.y);
    var dirs=[[s*want,c*want],[c,-s],[-c,s],[s*want+c*0.7,c*want-s*0.7],
              [s*want-c*0.7,c*want+s*0.7],[-s*want,-c*want]];
    for(var d=0;d<dirs.length;d++){
      for(var step=0.3;step<=4.01;step+=0.35){
        var nx=v.position.x+dirs[d][0]*step,nz=v.position.z+dirs[d][1]*step;
        if(inShrine(nx,nz))continue;
        if(vehicleBlocked(v,nx,nz,v.rotation.y,1))continue;
        if(vehicleBlocked(v,nx,nz,v.rotation.y,-1))continue;
        var npcNear=false;
        try{
          if(typeof npcs!=='undefined')npcNear=npcs.some(function(n){
            return n.userData&&n.userData.fall<=0&&
              Math.hypot(nx-n.position.x,nz-n.position.z)<(u.L/2+0.6);
          });
        }catch(e){}
        if(npcNear)continue;
        v.position.x=nx;v.position.z=nz;
        if(typeof groundH==='function')v.position.y=groundH(nx,nz);
        u.speed=want*1.2;
        stuckSince=0;stuckCooldown=Date.now()+2500;
        diag.stuckNudged=(diag.stuckNudged||0)+1;
        toastSafe(want<0?'Reverse free — BRAKE again to keep reversing'
                          :'Car freed — GAS again');
        return;
      }
    }
    stuckCooldown=Date.now()+2500;
  }catch(e){diag.stuckErr=String(e);}
}

/* ---------- 5) GARAGE: validated placement, repair window ---------- */
function ownCar(){
  if(typeof vehicles3d==='undefined')return null;
  var own=null;
  vehicles3d.forEach(function(v){if(v.userData&&v.userData.ownedByMe)own=v;});
  return own;
}
function footprintOk(car,x,z,rot){
  /* full OBB footprint + ground variance + level + water + shrine */
  try{
    if(inShrine(x,z))return false;
    if(typeof waterAt==='function'&&waterAt(x,z))return false;
    var L=(car.userData&&car.userData.L)||5.1,W=(car.userData&&car.userData.W)||2.35;
    var s=Math.sin(rot),c=Math.cos(rot);
    var pts=[[0,0],[W/2,L/2],[-W/2,L/2],[W/2,-L/2],[-W/2,-L/2],[0,L/2],[0,-L/2]];
    var gmin=1e9,gmax=-1e9;
    for(var i=0;i<pts.length;i++){
      var wx=x+pts[i][0]*c+pts[i][1]*s, wz=z-pts[i][0]*s+pts[i][1]*c;
      if(inShrine(wx,wz))return false;
      if(typeof collides==='function'&&collides(wx,wz,null,null,car,0.4))return false;
      if(typeof groundH==='function'){
        var g=groundH(wx,wz); if(g<gmin)gmin=g; if(g>gmax)gmax=g;
      }
    }
    if(gmax-gmin>0.35)return false;
    if(typeof player!=='undefined'&&player&&Math.abs(gmin-player.position.y)>0.9)
      return false;
    return true;
  }catch(e){return false;}
}
function losClear(car,x,z){
  try{
    if(typeof collides!=='function'||typeof player==='undefined'||!player)return true;
    for(var t=0.25;t<0.9;t+=0.15){
      var px=player.position.x+(x-player.position.x)*t;
      var pz=player.position.z+(z-player.position.z)*t;
      if(collides(px,pz,null,null,car,0.35))return false;
    }
    return true;
  }catch(e){return true;}
}
var garageWindowUntil=0,garageSaved=null,garagePlacedAt=0;
function garageRepair(){
  try{
    if(Date.now()>garageWindowUntil)return;
    if(typeof player==='undefined'||!player||driving())return;
    var car=ownCar();
    if(!car&&typeof vehicles3d!=='undefined'){
      /* adopt nearest unflagged non-traffic car (house duplicate) */
      var best=null,bd=26;
      vehicles3d.forEach(function(v){
        if(!v.userData||v.userData.traffic||v.userData.remoteCar)return;
        var d=Math.hypot(player.position.x-v.position.x,
                         player.position.z-v.position.z);
        if(d<bd){bd=d;best=v;}
      });
      if(best){best.userData.ownedByMe=true;car=best;diag.garageAdopted=true;}
    }
    if(!car)return;
    var dx=0,dz=1;
    if(typeof camera!=='undefined'&&camera){
      dx=player.position.x-camera.position.x;
      dz=player.position.z-camera.position.z;
      var l=Math.hypot(dx,dz);if(l>0.1){dx/=l;dz/=l;}else{dx=0;dz=1;}
    }
    var base=Math.atan2(dx,dz);
    var offs=[0,0.44,-0.44,0.87,-0.87,1.57,-1.57,2.6,-2.6,Math.PI];
    var dists=[8,9.5,7,11];
    var placed=false;
    for(var oi=0;oi<offs.length&&!placed;oi++){
      for(var di=0;di<dists.length&&!placed;di++){
        var a=base+offs[oi];
        var x=player.position.x+Math.sin(a)*dists[di];
        var z=player.position.z+Math.cos(a)*dists[di];
        var rot=Math.atan2(player.position.x-x,player.position.z-z);
        if(!footprintOk(car,x,z,rot))continue;
        if(!losClear(car,x,z))continue;
        car.position.x=x;car.position.z=z;
        car.rotation.set(0,rot,0);
        car.scale.set(1,1,1);
        var gh=(typeof groundH==='function')?groundH(x,z):0;
        car.position.y=gh+(gh<0.2?0.10:0.02);
        car.visible=true;
        placed=true;garagePlacedAt=Date.now();
        diag.garagePlaced={x:Math.round(x),z:Math.round(z)};
      }
    }
    if(!placed&&garageSaved){
      /* never leave it inside a tower: restore pre-click spot */
      car.position.x=garageSaved.x;car.position.z=garageSaved.z;
      car.rotation.set(0,garageSaved.rot,0);
      if(typeof groundH==='function')
        car.position.y=groundH(garageSaved.x,garageSaved.z)+0.1;
      car.visible=true;
      diag.garageRestored=true;
    }
    if(!placed)diag.garageNoSpot=(diag.garageNoSpot||0)+1;
    wheelSlabFix(car);
    /* garage panel must not cover the car it just delivered */
    if(panelOpen()&&Date.now()>garageWindowUntil-1300&&
       typeof closePanel==='function')closePanel();
  }catch(e){diag.garageErr=String(e);}
}
document.addEventListener('click',function(ev){
  var t=(ev.target&&ev.target.textContent||'').toUpperCase();
  if(t.indexOf('GARAGE')>=0){
    var car=ownCar();
    garageSaved=car?{x:car.position.x,z:car.position.z,rot:car.rotation.y}:null;
    garageWindowUntil=Date.now()+2500;
    diag.garageWindow=true;
  }
},true);
/* wheels protruding sideways + floating plate slab */
function wheelSlabFix(car){
  try{
    if(!car||car.userData._stage11Wheels)return;
    car.userData._stage11Wheels=true;
    car.traverse(function(o){
      if(o.isMesh&&o.geometry&&o.geometry.type==='CylinderGeometry'){
        var p=o.geometry.parameters||{};
        /* stage9 added tyre 0.36 / rim 0.38 wide at pivot: narrow them */
        if(Math.abs((p.radiusTop||0)-0.55)<0.03&&Math.abs((p.height||0)-0.36)<0.03)
          o.scale.y=0.24/0.36;
        if(Math.abs((p.radiusTop||0)-0.30)<0.03&&Math.abs((p.height||0)-0.38)<0.03)
          o.scale.y=0.26/0.38;
      }
      if(o.isMesh&&o.userData&&o.userData._vehOverlay&&o.position.y>0.55){
        o.position.y=0.42;diag.plateReset=(diag.plateReset||0)+1;
      }
    });
  }catch(e){diag.wheelErr=String(e);}
}

/* ---------- 6) Player legs: exit repair + visual-floor lift ---------- */
function exitRepair(){
  try{
    if(typeof player==='undefined'||!player||driving())return false;
    var px=player.position.x,pz=player.position.z;
    var bad=inShrine(px,pz);
    if(!bad&&typeof collides==='function')
      bad=collides(px,pz,null,null,player,0.55);
    if(!bad)return false;
    for(var r=2.5;r<=13;r+=1.5){
      for(var a=0;a<Math.PI*2;a+=Math.PI/8){
        var x=px+Math.sin(a)*r,z=pz+Math.cos(a)*r;
        if(inShrine(x,z))continue;
        if(typeof waterAt==='function'&&waterAt(x,z))continue;
        if(typeof collides==='function'&&collides(x,z,null,null,player,0.55))
          continue;
        /* camera-back point must be clear too */
        var yawv=(typeof yaw!=='undefined')?yaw:0;
        var cx=x-Math.sin(yawv)*10,cz=z-Math.cos(yawv)*10;
        if(typeof collides==='function'&&collides(cx,cz,null,null,player,0.4))
          continue;
        player.position.x=x;player.position.z=z;
        if(typeof groundH==='function')player.position.y=groundH(x,z);
        player.visible=true;
        diag.exitRepaired=(diag.exitRepaired||0)+1;
        return true;
      }
    }
    return false;
  }catch(e){diag.exitErr=String(e);return false;}
}
try{
  if(typeof exitVehicle==='function'&&!exitVehicle._stage11){
    var _exit11=exitVehicle;
    var exit11=function(){
      var r=_exit11.apply(this,arguments);
      exitRepair();
      try{
        if(typeof S!=='undefined'&&S&&typeof player!=='undefined'&&player){
          S.x=player.position.x;S.z=player.position.z;
        }
      }catch(e){}
      return r;
    };
    exit11._stage11=true;exitVehicle=exit11;
    diag.exitWrapped=true;
  }
}catch(e){diag.exitWrapErr=String(e);}
function legsTick(){
  try{
    if(typeof player==='undefined'||!player||driving())return;
    if(typeof camMode!=='undefined'&&camMode===1)return; /* first person */
    player.visible=true;
    if(typeof playerParts!=='undefined'&&playerParts){
      var pp=playerParts;
      [pp.body,pp.legL,pp.legR,pp.shinL,pp.shinR].forEach(function(o){
        if(o){o.visible=true;o.frustumCulled=false;
          if(o.traverse)o.traverse(function(m){m.visible=true;m.frustumCulled=false;});}
      });
      /* visual road/promenade top sits ~0.1 above groundH: lift body,
         not player.y (core gravity would fight it) */
      var gh=(typeof groundH==='function')?
        groundH(player.position.x,player.position.z):0;
      var inWater=false;
      try{inWater=typeof waterAt==='function'&&!!waterAt(player.position.x,player.position.z);}catch(e){}
      if(pp.body)pp.body.position.y=(!inWater&&gh<0.2)?0.10:0;
    }
    /* waist-deep sink backstop (not in water, not jumping) */
    if(typeof groundH==='function'){
      var g2=groundH(player.position.x,player.position.z);
      var w2=null;
      try{if(typeof waterAt==='function')w2=waterAt(player.position.x,player.position.z);}catch(e){}
      if(!w2&&player.position.y<g2-0.05)player.position.y=g2;
    }
  }catch(e){diag.legsErr=String(e);}
}

/* ---------- 7) Sea View scenery on OPEN promenade (east of shrine) ---------- */
var scenery11=false;
function sceneryTick11(){
  try{
    if(scenery11||typeof THREE==='undefined'||typeof scene==='undefined'||!scene||
       typeof player==='undefined'||!player)return;
    if(Math.hypot(player.position.x-SEA_ARRIVE.x,
                  player.position.z-SEA_ARRIVE.z)>700)return;
    scenery11=true;
    function box(w,h,d,color,x,y,z){
      var m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),
        new THREE.MeshLambertMaterial({color:color}));
      m.position.set(x,y,z);scene.add(m);return m;
    }
    var ax=SEA_ARRIVE.x,az=SEA_ARRIVE.z;
    /* promenade slab + yellow edge + road strip, all east of shrine */
    box(120,0.25,16,0x9aa0a3,ax,0.12,az+4);
    box(120,0.3,1.2,0xf5b301,ax,0.3,az+11);
    box(120,0.14,7,0x2b2f36,ax,0.07,az-8);       /* road */
    box(120,0.16,0.35,0xffffff,ax,0.16,az-8);    /* lane line */
    if(typeof makeNameSprite==='function'){
      var sign=makeNameSprite('Sea View','#ffffff');
      sign.position.set(ax,7.5,az+12);sign.scale.set(16,3.4,1);scene.add(sign);
    }
    box(0.5,6.5,0.5,0x3a4149,ax-6,3.25,az+12);
    box(0.5,6.5,0.5,0x3a4149,ax+6,3.25,az+12);
    for(var i=0;i<7;i++){
      var tx=ax-48+i*16,tz=az+8;
      var trunk=new THREE.Mesh(new THREE.CylinderGeometry(0.22,0.32,6.5,6),
        new THREE.MeshLambertMaterial({color:0x8a6b45}));
      trunk.position.set(tx,3.25,tz);trunk.rotation.z=0.12;scene.add(trunk);
      var crown=new THREE.Mesh(new THREE.ConeGeometry(3.2,2.2,8),
        new THREE.MeshLambertMaterial({color:0x2e8b57}));
      crown.position.set(tx+0.8,7.2,tz);scene.add(crown);
      box(3,0.35,1,0x9a7b4f,tx+5,0.8,tz-4);       /* bench */
      box(0.18,4.6,0.18,0x3a4149,tx+8,2.3,az-4);  /* lamp pole */
      var lamp=new THREE.Mesh(new THREE.SphereGeometry(0.32,8,6),
        new THREE.MeshBasicMaterial({color:0xffe9a8}));
      lamp.position.set(tx+8,4.8,az-4);scene.add(lamp);
    }
    /* stand ON the promenade, not sunk into it */
    try{
      if(typeof floorZones!=='undefined'&&Array.isArray(floorZones))
        floorZones.push({x:ax,z:az+4,hw:60,hd:8,h:0.25});
    }catch(e){}
    diag.seaViewScenery11=true;
  }catch(e){diag.sceneryErr=String(e);}
}

/* ---------- 8) Local trip: arrival validated, pill killed, S.x/S.z set ---------- */
function roadKm11(x,z){
  try{
    if(window.__gpaStage9&&window.__gpaStage9.roadKmTo)
      return window.__gpaStage9.roadKmTo(x,z);
  }catch(e){}
  try{return Math.round(Math.hypot(x-player.position.x,z-player.position.z)*0.05*1.18*10)/10;}
  catch(e){return 1;}
}
window.__gpaLocalTrip=function(place,rate,mode){
  try{
    if(window.__gpaLocalTripActive||(typeof S!=='undefined'&&S&&S.trip)){
      toastSafe('Already travelling — wait for arrival');return;
    }
    var isSea=(place==='Sea View');
    var pos=isSea?SEA_ARRIVE:{x:(67.0408-67.5)*900,z:(24.9-24.8754)*900};
    var d=roadKm11(pos.x,pos.z)||0;
    if(Math.hypot(player.position.x-pos.x,player.position.z-pos.z)<8||d<0.3){
      toastSafe('You are already at '+place);return;
    }
    var fare=Math.max(50,Math.round(d*rate));
    if(typeof S==='undefined'||!S)return;
    if(S.cash+S.bank<fare){toastSafe('Not enough money — fare '+fare);return;}
    var pay=Math.min(S.cash,fare);S.cash-=pay;S.bank-=(fare-pay);
    window.__gpaLocalTripActive={place:place,fare:fare,km:d,mode:mode};
    hideInteract();
    var f=$('fullMap');if(f)f.classList.remove('open');
    var mp=$('mapPlaces');if(mp)mp.style.display='none';
    if(typeof closePanel==='function')closePanel();
    if(driving()&&typeof exitVehicle==='function')exitVehicle();
    var gameMins=Math.max(2,Math.round(d/(mode==='Taxi'?70:60)*60));
    var waitMs=Math.min(15000,Math.max(3000,gameMins*400));
    toastSafe(mode+' to '+place+' — '+d.toFixed(1)+' km, fare Rs '+fare);
    if(typeof updateHUD==='function')updateHUD();
    if(typeof persist==='function')persist();
    setTimeout(function(){
      try{
        var spots=[[0,0],[6,0],[-6,0],[12,0],[-12,0],[0,-6],[0,6],[18,0],[-18,0]];
        var spot=null;
        for(var i=0;i<spots.length;i++){
          var x=pos.x+spots[i][0],z=pos.z+spots[i][1];
          if(inShrine(x,z))continue;
          if(typeof waterAt==='function'&&waterAt(x,z))continue;
          if(typeof collides==='function'&&collides(x,z,null,null,player,1.2))
            continue;
          /* camera point (behind player, facing sea SW) must be clear */
          var cx=x+7.8,cz=z-7.8;
          if(inShrine(cx,cz))continue;
          if(typeof collides==='function'&&collides(cx,cz,null,null,player,0.4))
            continue;
          spot=[x,z];break;
        }
        if(!spot)spot=[pos.x,pos.z];
        player.position.x=spot[0];player.position.z=spot[1];
        if(typeof groundH==='function')
          player.position.y=groundH(spot[0],spot[1]);
        player.visible=true;
        try{yaw=isSea?-0.785:Math.PI;}catch(e){}
        player.rotation.y=(typeof yaw!=='undefined')?yaw:0;
        S.city='Karachi';
        S.x=spot[0];S.z=spot[1];          /* before persist: no resurrect */
        if(typeof clearDest==='function')clearDest(true);
        else try{dest=null;}catch(e){}
        var nh=$('navHint');if(nh)nh.style.display='none';
        try{window.__gpaClockJump=true;S.gameMin=(S.gameMin+gameMins)%1440;}catch(e){}
        window.__gpaLocalTripActive=null;
        window.__gpaArrivedAt=Date.now();
        hideInteract();
        scenery11=false;sceneryTick11();
        toastSafe('Arrived: '+place);
        if(typeof updateHUD==='function')updateHUD();
        if(typeof persist==='function')persist();
        diag.localArrived11=place;
      }catch(e){window.__gpaLocalTripActive=null;diag.localErr=String(e);}
    },waitMs);
  }catch(e){window.__gpaLocalTripActive=null;diag.localErr=String(e);}
};
function hideInteract(){
  var ib=$('interact');if(ib)ib.style.display='none';
  var it=$('interactTxt');if(it)it.textContent='';
}
/* core re-asserts the pill every 180 ms; guard faster + block source */
try{
  if(typeof nearestKind==='function'&&!nearestKind._stage11){
    var _nk11=nearestKind;
    var nk11=function(){
      if(window.__gpaLocalTripActive||mapOpen()||panelOpen())return null;
      return _nk11();
    };
    nk11._stage11=true;nearestKind=nk11;
    diag.nearestKindWrapped=true;
  }
}catch(e){diag.nkErr=String(e);}
function pillGuard11(){
  try{
    shortenPill();
    if(window.__gpaLocalTripActive||
       (window.__gpaArrivedAt&&Date.now()-window.__gpaArrivedAt<2500))
      hideInteract();
  }catch(e){}
}

/* ---------- 9) Map: fit on open, sea spikes repaint, Karachi label ---------- */
try{
  if(typeof openFullMap==='function'&&!openFullMap._stage11){
    var _ofm11=openFullMap;
    var ofm11=function(){
      try{mapZoom=1;mapOff={x:0,y:0};}catch(e){}
      var r=_ofm11.apply(this,arguments);
      try{if(typeof drawMap==='function')drawMap();}catch(e){}
      diag.mapFitOnOpen=true;
      return r;
    };
    ofm11._stage11=true;openFullMap=ofm11;window.openFullMap=ofm11;
  }
}catch(e){diag.ofmErr=String(e);}
try{
  if(typeof drawMap==='function'&&!drawMap._stage11){
    var _dm11=drawMap;
    var dm11=function(){
      var r=_dm11.apply(this,arguments);
      try{
        var mc=$('mapCanvas');if(!mc)return r;
        var c=mc.getContext('2d'),W=mc.width,H=mc.height;
        if(typeof REALMAP!=='undefined'&&REALMAP.boundary&&
           typeof mapWorldToScreen==='function'){
          /* ordered boundary coast stretch: min-lon point eastward
             while lat stays coastal; close to bottom corners */
          var b=REALMAP.boundary,mi=0;
          for(var i=1;i<b.length;i++)if(b[i][0]<b[mi][0])mi=i;
          var pts=[];
          for(var j=mi;j<b.length;j++){
            if(b[j][1]>25.05&&pts.length>8)break;
            pts.push([(b[j][0]-67.5)*900,(24.9-b[j][1])*900]);
          }
          if(pts.length>8){
            c.save();
            c.fillStyle='#0e5e8a';c.beginPath();
            var p0=mapWorldToScreen(pts[0][0],pts[0][1]);
            c.moveTo(-40,H+40);c.lineTo(p0[0],p0[1]);
            pts.forEach(function(p){
              var s=mapWorldToScreen(p[0],p[1]);c.lineTo(s[0],s[1]);
            });
            c.lineTo(W+40,H+40);c.closePath();c.fill();
            c.restore();
            diag.seaRepainted11=(diag.seaRepainted11||0)+1;
          }
          /* route back on top of repaint */
          if(typeof dest!=='undefined'&&dest&&
             typeof routeCache!=='undefined'&&routeCache.length>1){
            c.save();c.strokeStyle='#ffd21f';c.lineWidth=3.6;c.beginPath();
            routeCache.forEach(function(p,i){
              var s=mapWorldToScreen(p.x,p.z);
              if(i)c.lineTo(s[0],s[1]);else c.moveTo(s[0],s[1]);
            });c.stroke();c.restore();
          }
          /* authoritative Karachi label, clamped with stroke padding */
          if(typeof CITY_POS!=='undefined'&&CITY_POS.Karachi){
            var kp=CITY_POS.Karachi;
            var ks=mapWorldToScreen(kp.x,kp.z);
            var avail=W;
            try{if(typeof mapAvailW==='function')avail=mapAvailW();}catch(e){}
            c.save();
            c.font='bold 13px system-ui';
            var label='Karachi',tw=c.measureText(label).width;
            var lx=ks[0]+8;
            if(ks[0]>avail*0.66)lx=ks[0]-tw-8;
            lx=Math.max(4,Math.min(lx,avail-tw-6));
            var ly=Math.max(17,Math.min(ks[1]+4,H-6));
            c.lineWidth=3;c.strokeStyle='rgba(0,0,0,.75)';
            c.strokeText(label,lx,ly);
            c.fillStyle='#fff';c.fillText(label,lx,ly);
            c.fillStyle='#ffd21f';
            c.beginPath();c.arc(ks[0],ks[1],3.4,0,Math.PI*2);c.fill();
            c.restore();
            diag.karachiLabel11=true;
          }
        }
      }catch(e){diag.mapErr=String(e);}
      return r;
    };
    dm11._stage11=true;drawMap=dm11;
    diag.drawMapWrapped=true;
  }
}catch(e){diag.dmErr=String(e);}

setInterval(pillGuard11,90);
setInterval(function(){lightsTick();stuckTick();garageRepair();},120);
setInterval(function(){legsTick();sceneryTick11();exitRepair();},600);
diag.ready=true;
})();
