/* GPA Sindh STAGE 14 (2026-12-14, Stage 13 playtest + boss report).
   PREPARED LOCALLY ONLY until boss says ready for the approval card.
   Boss standing permission: keep fixing until the whole game is right.
   Bullets/P92 STAY. Loaded last, everything guarded, diag __gpaStage14.
   NO-REGRESSION RULE (boss: "one thing fixed, another breaks"): this
   file only ADDS outer wraps / final visual alignment. It never edits
   stage2-13 behaviour, never touches login/P92/clocks/Online pill,
   spawn camera, MENU/TRAVEL/MAP open-close, DRIVE/GAS/BRAKE pedal
   arbitration, LIGHTS beam, HORN, EXIT core, or the GPA 786 plate.
   Root causes (researched):
   - Car/buildings/character sunk half into ground: everything rests
     on groundH() = max(terrain, floorZones), but the VISIBLE surface
     is higher: plaza disc 0.05, road ribbons 0.09-0.11, promenade
     tiles top 0.245. Centre-only sampling also ignores footprint
     corners, so on any slope/edge the low side buries (Fortuner
     nose-down, tyre under grass, plate at soil level), city
     buildings seat on terrainH(centre)-0.05 with no foundation, and
     EXIT leaves the player at seat height residue. Fix: one
     visual-surface function + footprint sampling + pitch/roll for
     vehicles, foundation plinths + lift for buildings, exact
     surface rest for the character, applied in an outer render
     wrap so the core per-frame ground lerp cannot undo it.
   - GARAGE panel never opened (3 clicks): stage13 showed it 700ms
     after click at top:140 where topbar/minimap sit, auto-hid in
     9s. Fix: own panel, immediate on pointerdown+click, bottom-left
     above the toolbar, verified visible, DRIVE/Close inside.
   - DRIVE overlays MENU/TRAVEL panels, speed pill clipped: drive
     column z70 > panel z50, speed pill bottom:14 under toolbar.
     Fix: panel/map open hides drive column + speed; pill above GAS.
   - Route pill Sea View 0.0/finding route vs Places=Travel 2.3km
     Rs92; taxi "point not ready" no travel/charge: stage12's strict
     64x14 promenade validation can reject every candidate, so
     seaPoint() stays null, the Travel row stays the core row and
     the click dies. Fix: tiered fallback search (smaller footprint,
     then single clear dry point, wider scan) computed early, one
     point for pill/Places/Travel/trip, quote = charge verbatim.
   - Walking W/joystick dead after EXIT: focus can stay on the EXIT
     button / panel input and seat-lock residue can pin the player.
     Fix: EXIT clears keys/joystick/pedals + blurs focus + exact
     surface rest; a no-displacement watchdog applies the held
     key/joystick movement itself only when the core did not move.
   - Map: Karachi zoom centres north, Karachi off bottom, pan fail,
     blue wedge/spikes on southern Sindh coast, player dot east
     outside Sindh, portrait sea-blue rotated controls. Causes:
     zoom buttons anchor the Pakistan centre (Karachi is the south
     edge, so zooming pushes it off-screen); ordered-coast swap in
     stage12 only ran at zoom>=2 so fit view still filled the
     interleaved coast as blue triangles; dot offset by the Places
     panel width baked into mapCx. Fix: zoom anchors the player,
     pan-to-player if off-screen, ordered coast at every zoom,
     dot/route redrawn on top at the true transform. */
(function(){
'use strict';
var diag=window.__gpaStage14={version:1};
function $(id){return document.getElementById(id);}
function toastSafe(m){try{if(typeof toast==='function')toast(m);}catch(e){}}
function driving(){return typeof inVehicle!=='undefined'&&!!inVehicle;}
function mapOpen(){var f=$('fullMap');return !!(f&&f.classList.contains('open'));}
function panelOpen(){var p=$('panel');return !!(p&&p.classList.contains('open'));}

/* ---------- 1) Visual surface: what the eye sees, not groundH alone --- */
function surfY(x,z){
  var gh=0;
  try{if(typeof groundH==='function')gh=groundH(x,z)||0;}catch(e){}
  /* road ribbons 0.09-0.11 / plaza 0.05 sit above groundH near cities */
  if(gh<0.2)return Math.max(gh,0.11);
  return gh;
}
function footprintSurf(cx,cz,rot,L,W){
  var s=Math.sin(rot),c=Math.cos(rot);
  var max=-1e9,front=0,rear=0,left=0,right=0,nf=0,nr=0,nl=0,nrgt=0;
  for(var ix=-1;ix<=1;ix++)for(var iz=-2;iz<=2;iz++){
    var lx=ix*(W/2),lz=iz*(L/2)/2;
    var wx=cx+lx*c+lz*s,wz=cz-lx*s+lz*c;
    var y=surfY(wx,wz);
    if(y>max)max=y;
    if(iz>0){front+=y;nf++;}else if(iz<0){rear+=y;nr++;}
    if(ix>0){right+=y;nrgt++;}else if(ix<0){left+=y;nl++;}
  }
  return {max:max,front:nf?front/nf:max,rear:nr?rear/nr:max,
    left:nl?left/nl:max,right:nrgt?right/nrgt:max};
}
diag.surfY=surfY;diag.footprintSurf=footprintSurf;

/* ---------- 2) Vehicles: tyres on the surface, level on slopes ------- */
var _qYaw=null,_qPitch=null,_qRoll=null;
function alignVehicle(car){
  try{
    if(!car||typeof THREE==='undefined')return;
    var u=car.userData||{};
    var L=u.L||5.1,W=u.W||2.35;
    var yaw=car.rotation.y;
    var fp=footprintSurf(car.position.x,car.position.z,yaw,L,W);
    var targetY=fp.max+0.02;
    /* never fight a jump/teleport: only correct sink/float near ground */
    if(Math.abs(car.position.y-targetY)<2.5)car.position.y=targetY;
    var pitch=Math.atan2(fp.front-fp.rear,L);
    var roll=Math.atan2(fp.right-fp.left,W);
    pitch=Math.max(-0.12,Math.min(0.12,pitch));
    roll=Math.max(-0.10,Math.min(0.10,roll));
    if(!_qYaw){_qYaw=new THREE.Quaternion();
      _qPitch=new THREE.Quaternion();_qRoll=new THREE.Quaternion();}
    _qYaw.setFromAxisAngle(new THREE.Vector3(0,1,0),yaw);
    _qPitch.setFromAxisAngle(new THREE.Vector3(1,0,0),-pitch);
    _qRoll.setFromAxisAngle(new THREE.Vector3(0,0,1),roll);
    car.quaternion.copy(_qYaw).multiply(_qPitch).multiply(_qRoll);
    diag.vehAligned=(diag.vehAligned||0)+1;
    diag.vehY=Math.round(targetY*100)/100;
  }catch(e){diag.vehErr=String(e);}
}
function ownCar14(){
  if(typeof vehicles3d==='undefined')return null;
  var own=null;
  vehicles3d.forEach(function(v){
    if(v.userData&&v.userData.ownedByMe)own=v;});
  return own;
}

/* ---------- 3) Character: feet exactly on the surface ---------------- */
var walkArmUntil=0;
function alignPlayer(){
  try{
    if(typeof player==='undefined'||!player||driving())return;
    if(typeof window!=='undefined'&&window._burjRide)return;
    var w=null;
    try{if(typeof waterAt==='function')
      w=waterAt(player.position.x,player.position.z);}catch(e){}
    if(w)return;                       /* wading/swimming keeps core sink */
    var sy=surfY(player.position.x,player.position.z);
    var vyv=0;try{vyv=(typeof vy!=='undefined')?vy:0;}catch(e){}
    if(vyv<=0&&player.position.y<sy)player.position.y=sy;
    if(vyv<=0&&player.position.y>sy&&player.position.y<sy+0.35&&
       Date.now()<walkArmUntil)player.position.y=sy;
    /* body lift from stage11/12 must not float the feet */
    if(typeof playerParts!=='undefined'&&playerParts&&playerParts.body){
      var cap=(Date.now()<walkArmUntil)?0.03:0.09;
      if(playerParts.body.position.y>cap)
        playerParts.body.position.y=cap;
      if(playerParts.body.position.y<0)playerParts.body.position.y=0;
    }
    player.visible=true;
    diag.playerSurfY=Math.round(sy*100)/100;
  }catch(e){diag.playerErr=String(e);}
}

/* outer render wrap: last word each frame, core lerp cannot undo it */
function wrapRenderer14(){
  try{
    if(typeof renderer==='undefined'||!renderer||
       renderer.render._stage14)return false;
    var _render=renderer.render.bind(renderer);
    var r14=function(sc,cam){
      try{
        if(driving())alignVehicle(inVehicle);
        else{var own=ownCar14();if(own)alignVehicle(own);}
        alignPlayer();
        walkWatchdog();
      }catch(e){}
      return _render(sc,cam);
    };
    r14._stage14=true;renderer.render=r14;
    diag.rendererWrapped=true;
    return true;
  }catch(e){diag.renderErr=String(e);return false;}
}
var _rw14=setInterval(function(){
  if(wrapRenderer14())clearInterval(_rw14);},200);

/* nearby traffic/parked cars level too (throttled, nearest only) */
setInterval(function(){
  try{
    if(typeof vehicles3d==='undefined'||typeof player==='undefined'||!player)
      return;
    var near=vehicles3d.filter(function(v){
      return v!==inVehicle&&
        Math.hypot(v.position.x-player.position.x,
          v.position.z-player.position.z)<130;
    }).slice(0,14);
    near.forEach(alignVehicle);
  }catch(e){}
},400);

/* ---------- 4) Buildings: foundation plinth + lift out of the soil ---- */
var bldDone={};
function liftInstancedGroup(g){
  try{
    if(!g||bldDone[g.name])return;
    var walls=null,roofs=null;
    g.children.forEach(function(o){
      if(o.isInstancedMesh){if(!walls)walls=o;else if(!roofs)roofs=o;}
    });
    if(!walls)return;
    var m4=new THREE.Matrix4(),pos=new THREE.Vector3(),
        quat=new THREE.Quaternion(),scl=new THREE.Vector3();
    var found=new THREE.InstancedMesh(
      new THREE.BoxGeometry(1,1,1),
      new THREE.MeshLambertMaterial({color:0x9a8f7a}),walls.count);
    var lifted=0;
    for(var i=0;i<walls.count;i++){
      walls.getMatrixAt(i,m4);m4.decompose(pos,quat,scl);
      var base=pos.y-scl.y/2;
      var rot=Math.atan2(2*(quat.w*quat.y+quat.x*quat.z),
        1-2*(quat.y*quat.y+quat.z*quat.z));
      var fp=footprintSurf(pos.x,pos.z,rot,scl.z,scl.x);
      var delta=Math.max(0,fp.max+0.02-base);
      if(delta>0.02){
        pos.y+=delta;m4.compose(pos,quat,scl);
        walls.setMatrixAt(i,m4);
        if(roofs){roofs.getMatrixAt(i,m4);m4.decompose(pos,quat,scl);
          pos.y+=delta;m4.compose(pos,quat,scl);roofs.setMatrixAt(i,m4);}
        lifted++;
      }
      /* foundation: from below the lowest corner to 0.35 up the wall,
         so no slope ever cuts the building at window-sill height */
      var fTop=base+delta+0.35,fBot=fp.max-0.55;
      var fh=Math.max(0.4,fTop-fBot);
      var fp2=new THREE.Vector3(pos.x,fBot+fh/2,pos.z);
      var fs=new THREE.Vector3(scl.x+0.9,fh,scl.z+0.9);
      /* pos/scl currently hold roof values if roofs existed: recompute */
      walls.getMatrixAt(i,m4);m4.decompose(pos,quat,scl);
      fp2.set(pos.x,fBot+fh/2,pos.z);
      fs.set(scl.x+0.9,fh,scl.z+0.9);
      m4.compose(fp2,quat,fs);found.setMatrixAt(i,m4);
    }
    walls.instanceMatrix.needsUpdate=true;
    if(roofs)roofs.instanceMatrix.needsUpdate=true;
    found.instanceMatrix.needsUpdate=true;
    found.userData.gpaFoundation14=true;
    g.add(found);
    bldDone[g.name]=true;
    diag.buildingsLifted=(diag.buildingsLifted||0)+lifted;
    diag.foundations=(diag.foundations||0)+walls.count;
  }catch(e){diag.bldErr=String(e);}
}
function buildingsTick(){
  try{
    if(typeof scene==='undefined'||!scene||typeof THREE==='undefined'||
       typeof player==='undefined'||!player)return;
    scene.traverse(function(o){
      if(o.isGroup&&o.name&&o.name.indexOf('city-buildings-')===0&&
         o.visible&&!bldDone[o.name])liftInstancedGroup(o);
    });
    /* placed (non-instanced) buildings near the player + dark canopy */
    var px=player.position.x,pz=player.position.z,checked=0;
    scene.traverse(function(o){
      if(checked>400||!o.isMesh||o.isInstancedMesh||!o.visible||
         !o.geometry||o.userData._g14seen)return;
      var p=o;while(p){if(p===player)return;p=p.parent;}
      if(typeof vehicles3d!=='undefined'&&
         vehicles3d.indexOf(o.parent)>=0)return;
      var wp=new THREE.Vector3();o.getWorldPosition(wp);
      if(Math.hypot(wp.x-px,wp.z-pz)>170)return;
      var bb=new THREE.Box3().setFromObject(o);
      if(!isFinite(bb.min.x))return;
      var sx=bb.max.x-bb.min.x,sz=bb.max.z-bb.min.z,
          sy=bb.max.y-bb.min.y;
      if(sx>60||sz>60)return;            /* ground/sea sheets */
      /* huge dark slab canopy floating over the street */
      if(sx>=9&&sz>=5&&sy<=1.0&&bb.min.y>2.2&&o.parent===scene){
        var col=o.material&&o.material.color;
        var lum=col?(0.3*col.r+0.59*col.g+0.11*col.b):1;
        if(lum<0.25){o.visible=false;o.userData._g14seen=true;
          diag.canopyHidden=(diag.canopyHidden||0)+1;return;}
      }
      /* sunk placed building: base below the visible surface */
      if(sx>=5&&sz>=5&&sy>=4){
        checked++;
        var fp=footprintSurf(wp.x,wp.z,0,sz,sx);
        var delta=fp.max+0.02-bb.min.y;
        if(delta>0.06&&delta<3&&o.parent){
          o.position.y+=delta;
          o.userData._g14seen=true;
          diag.placedLifted=(diag.placedLifted||0)+1;
        }else if(delta<=0.06)o.userData._g14seen=true;
      }
    });
  }catch(e){diag.bldTickErr=String(e);}
}
setInterval(buildingsTick,2500);

/* ---------- 5) GARAGE panel that actually opens ---------------------- */
try{
  var css=document.createElement('style');
  css.textContent=
   '#gpaGarage13{display:none!important}'+
   '#gpaGarage14{position:absolute;left:8px;bottom:76px;z-index:95;'+
     'width:min(280px,44%);background:rgba(10,18,28,.94);color:#fff;'+
     'border:1px solid #f5b301;border-radius:12px;padding:10px 12px;'+
     'display:none;font:600 14px system-ui,sans-serif}'+
   '#gpaGarage14 button{background:#16a34a;color:#fff;border:0;'+
     'border-radius:8px;padding:10px 16px;font:700 14px system-ui;'+
     'margin:8px 6px 0 0;cursor:pointer;min-height:44px}'+
   '#gpaGarage14 .x{background:#334155}'+
   'body.gpa14-panel #btnEnter,body.gpa14-panel #btnGas,'+
   'body.gpa14-panel #btnBrake,body.gpa14-panel #btnLights,'+
   'body.gpa14-panel #btnHorn,body.gpa14-panel #btnInd,'+
   'body.gpa14-panel #gpaSpeed13,body.gpa14-map #gpaSpeed13{'+
     'display:none!important}'+
   '#gpaSpeed13{right:118px!important;bottom:232px!important}';
  document.head.appendChild(css);
  diag.css=true;
}catch(e){diag.cssErr=String(e);}

var garagePanel14=null,garageShowUntil=0;
function ensureGaragePanel14(){
  if(garagePanel14&&garagePanel14.parentNode)return garagePanel14;
  var app=$('app');if(!app)return null;
  var d=document.createElement('div');d.id='gpaGarage14';
  d.innerHTML='<div>🚗 Garage — your car</div>'+
    '<div style="font-weight:500;font-size:13px;opacity:.85">'+
    'Fortuner beside you, on the ground. Tap DRIVE.</div>'+
    '<button id="gpaGarageDrive14">DRIVE</button>'+
    '<button class="x" id="gpaGarageClose14">Close</button>';
  app.appendChild(d);garagePanel14=d;
  d.querySelector('#gpaGarageClose14').addEventListener('click',
    function(){garageShowUntil=0;d.style.display='none';});
  d.querySelector('#gpaGarageDrive14').addEventListener('click',
    function(){
      garageShowUntil=0;d.style.display='none';
      var b=$('btnEnter');if(b)b.click();
    });
  return d;
}
function showGarage14(){
  garageShowUntil=Date.now()+12000;
  var d=ensureGaragePanel14();if(!d)return;
  if(!driving()&&!mapOpen()&&!panelOpen()){
    d.style.display='block';
    var r=d.getBoundingClientRect();
    diag.garagePanel14={w:Math.round(r.width),h:Math.round(r.height),
      visible:r.width>40&&r.height>30};
  }
}
function garageTap14(ev){
  try{
    var t=(ev.target&&ev.target.textContent||'').toUpperCase();
    if(t.indexOf('GARAGE')>=0&&t.indexOf('DRIVE')<0){
      showGarage14();
      setTimeout(showGarage14,350);
      setTimeout(showGarage14,1000);
    }
  }catch(e){}
}
document.addEventListener('pointerdown',garageTap14,true);
document.addEventListener('click',garageTap14,true);
setInterval(function(){
  try{
    document.body.classList.toggle('gpa14-panel',panelOpen());
    document.body.classList.toggle('gpa14-map',mapOpen());
    if(garagePanel14){
      var show=Date.now()<garageShowUntil&&!driving()&&
        !mapOpen()&&!panelOpen();
      garagePanel14.style.display=show?'block':'none';
    }
  }catch(e){}
},150);

/* ---------- 6) EXIT: surface rest + input reset; walk watchdog ------- */
try{
  if(typeof exitVehicle==='function'&&!exitVehicle._stage14){
    var _exit14=exitVehicle;
    var exit14=function(){
      var r=_exit14.apply(this,arguments);
      try{
        walkArmUntil=Date.now()+5000;
        try{keys={};}catch(e){}
        try{joyVec={x:0,y:0};}catch(e){}
        try{pedalGas=false;pedalBrake=false;}catch(e){}
        if(document.activeElement&&document.activeElement.blur)
          document.activeElement.blur();
        if(typeof player!=='undefined'&&player&&!driving()){
          /* clear spot beside the car, feet on the surface */
          if(typeof collides==='function'&&
             collides(player.position.x,player.position.z,
               null,null,player,0.55)){
            outer:
            for(var rad=2;rad<=10;rad+=1.5)
              for(var a=0;a<Math.PI*2;a+=Math.PI/8){
                var x=player.position.x+Math.sin(a)*rad,
                    z=player.position.z+Math.cos(a)*rad;
                if(typeof waterAt==='function'&&waterAt(x,z))continue;
                if(collides(x,z,null,null,player,0.55))continue;
                player.position.x=x;player.position.z=z;
                break outer;
              }
          }
          player.position.y=surfY(player.position.x,player.position.z);
          try{vy=0;}catch(e){}
          player.visible=true;
          diag.exitRest14=true;
        }
      }catch(e){diag.exitErr=String(e);}
      return r;
    };
    exit14._stage14=true;exitVehicle=exit14;window.exitVehicle=exit14;
    diag.exitWrapped=true;
  }
}catch(e){diag.exitWrapErr=String(e);}

var heldKeys14={};
document.addEventListener('keydown',function(ev){
  heldKeys14[ev.code]=true;
},true);
document.addEventListener('keyup',function(ev){
  heldKeys14[ev.code]=false;
},true);
window.addEventListener('blur',function(){heldKeys14={};});
var lastWalkPos=null,lastWalkT=0;
function walkWatchdog(){
  try{
    if(typeof player==='undefined'||!player||driving()||
       mapOpen()||panelOpen()){lastWalkPos=null;return;}
    if(typeof S!=='undefined'&&S&&S.trip)return;
    var now=Date.now();
    var fwd=(heldKeys14.KeyW||heldKeys14.ArrowUp)?1:0,
        back=(heldKeys14.KeyS||heldKeys14.ArrowDown)?1:0,
        left=(heldKeys14.KeyA||heldKeys14.ArrowLeft)?1:0,
        right=(heldKeys14.KeyD||heldKeys14.ArrowRight)?1:0;
    var jx=0,jy=0;
    try{if(typeof joyVec!=='undefined'&&joyVec){
      jx=joyVec.x||0;jy=joyVec.y||0;}}catch(e){}
    var want=(fwd-back)||(right-left)||Math.abs(jx)>0.2||Math.abs(jy)>0.2;
    if(!want){lastWalkPos=null;return;}
    if(!lastWalkPos){
      lastWalkPos={x:player.position.x,z:player.position.z};lastWalkT=now;
      return;
    }
    var moved=Math.hypot(player.position.x-lastWalkPos.x,
      player.position.z-lastWalkPos.z);
    var wait=(now<walkArmUntil)?180:350;
    if(moved>0.08){lastWalkPos={x:player.position.x,
      z:player.position.z};lastWalkT=now;return;}
    if(now-lastWalkT<wait)return;
    /* core did not move the player: apply the held input ourselves */
    var yawv=(typeof yaw!=='undefined')?yaw:player.rotation.y;
    var mx=0,mz=0;
    if(fwd-back){mx+=Math.sin(yawv)*(fwd-back);
      mz+=Math.cos(yawv)*(fwd-back);}
    if(right-left){mx+=Math.cos(yawv)*(right-left);
      mz-=Math.sin(yawv)*(right-left);}
    if(Math.abs(jx)>0.2||Math.abs(jy)>0.2){
      mx+=Math.sin(yawv)*(-jy)+Math.cos(yawv)*jx;
      mz+=Math.cos(yawv)*(-jy)-Math.sin(yawv)*jx;
    }
    var l=Math.hypot(mx,mz);if(l<0.01)return;
    var step=4.2/60;
    var nx=player.position.x+mx/l*step,
        nz=player.position.z+mz/l*step;
    if(typeof collides==='function'&&
       collides(nx,nz,player.position.x,player.position.z,player,0.45)){
      diag.walkBlocked14=(diag.walkBlocked14||0)+1;return;
    }
    player.position.x=nx;player.position.z=nz;
    player.position.y=surfY(nx,nz);
    diag.walkAssist14=(diag.walkAssist14||0)+1;
  }catch(e){diag.walkErr=String(e);}
}

/* ---------- 7) Sea View point always ready; quote = charge ----------- */
var SEA14=null;
function seaClear14(x,z,r){
  try{
    if(x>-290||x<-560||z<40||z>150)return false;
    /* Abdullah Shah Ghazi shrine + Karachi house plot keep-out */
    if(Math.hypot(x+413,z-78)<30)return false;
    if(x>-452&&x<-384&&z>52&&z<128)return false;
    if(typeof waterAt==='function'&&waterAt(x,z))return false;
    if(typeof collides==='function'&&
       collides(x,z,null,null,player,r))return false;
    var gh=(typeof groundH==='function')?groundH(x,z):0;
    if(gh<0||gh>0.4)return false;
    return true;
  }catch(e){return false;}
}
function seaPoint14(){
  if(SEA14)return SEA14;
  if(window.__gpaSea12){SEA14=window.__gpaSea12;return SEA14;}
  try{
    if(typeof player==='undefined'||!player)return null;
    var tiers=[
      {r:1.2,foot:32},   /* full promenade footprint */
      {r:1.0,foot:16},   /* half footprint */
      {r:0.55,foot:0}    /* single clear dry point */
    ];
    for(var t=0;t<tiers.length;t++){
      var cands=[];
      for(var x=-330;x>=-520;x-=4)
        for(var z=76;z<=124;z+=4)
          cands.push({x:x,z:z,d:Math.hypot(x+350,z-100)});
      cands.sort(function(a,b){return a.d-b.d;});
      for(var ci=0;ci<cands.length;ci++){
        var cx=cands[ci].x,cz=cands[ci].z,ok=seaClear14(cx,cz,tiers[t].r);
        if(ok&&tiers[t].foot)
          for(var dx=-tiers[t].foot;dx<=tiers[t].foot&&ok;dx+=8)
            ok=seaClear14(cx+dx,cz,0.8);
        if(ok){
          SEA14={x:cx,z:cz};window.__gpaSea12=SEA14;
          diag.sea14={x:cx,z:cz,tier:t};
          return SEA14;
        }
      }
    }
    /* last resort: known open coast east of the house plot */
    SEA14={x:-346,z:100};window.__gpaSea12=SEA14;
    diag.sea14={x:-346,z:100,tier:3};
    return SEA14;
  }catch(e){diag.seaErr=String(e);return null;}
}
setInterval(function(){try{seaPoint14();}catch(e){}},1500);
function roadKm14(x,z){
  try{
    if(window.__gpaStage9&&window.__gpaStage9.roadKmTo){
      var km=window.__gpaStage9.roadKmTo(x,z);
      if(km!=null&&isFinite(km)&&km>0)return km;
    }
  }catch(e){}
  try{return Math.max(0.1,Math.round(Math.hypot(
    x-player.position.x,z-player.position.z)*0.05*1.18*10)/10);}
  catch(e){return 1;}
}
/* own local trip: never "point not ready", fare charged = quoted */
window.__gpaLocalTrip=function(place,rate,mode,quote){
  try{
    if(window.__gpaLocalTripActive||
       (typeof S!=='undefined'&&S&&S.trip)){
      toastSafe('Already travelling — wait for arrival');return;
    }
    var isSea=(place==='Sea View');
    var pos=isSea?seaPoint14()
      :{x:(67.0408-67.5)*900,z:(24.9-24.8754)*900};
    if(!pos){toastSafe('Sea View point not ready — try again');return;}
    var km=quote&&quote.km?quote.km:roadKm14(pos.x,pos.z);
    var fare=quote&&quote.fare?quote.fare
      :Math.max(50,Math.round(km*rate));
    if(Math.hypot(player.position.x-pos.x,player.position.z-pos.z)<8||
       km<0.3){toastSafe('You are already at '+place);return;}
    var spot=null;
    var offs=[[0,0],[6,0],[-6,0],[12,0],[-12,0],[18,0],[-18,0],
      [0,3],[0,-3],[24,0],[-24,0]];
    for(var i=0;i<offs.length;i++){
      var x=pos.x+offs[i][0],z=pos.z+offs[i][1];
      if(isSea&&!seaClear14(x,z,0.55))continue;
      if(!isSea&&typeof collides==='function'&&
         collides(x,z,null,null,player,0.55))continue;
      spot=[x,z];break;
    }
    if(!spot)spot=[pos.x,pos.z];
    if(typeof S==='undefined'||!S)return;
    if(S.cash+S.bank<fare){
      toastSafe('Not enough money — fare '+fare);return;}
    var pay=Math.min(S.cash,fare);S.cash-=pay;S.bank-=(fare-pay);
    window.__gpaLocalTripActive={place:place,fare:fare,km:km,mode:mode};
    diag.quoteCharged14=fare;diag.quoteKm14=km;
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
        player.position.x=spot[0];player.position.z=spot[1];
        player.position.y=surfY(spot[0],spot[1]);
        player.visible=true;
        try{yaw=isSea?Math.PI/2:Math.PI;}catch(e){}
        player.rotation.y=(typeof yaw!=='undefined')?yaw:0;
        S.city='Karachi';S.x=spot[0];S.z=spot[1];
        if(typeof clearDest==='function')clearDest(true);
        else try{dest=null;}catch(e){}
        var nh=$('navHint');if(nh)nh.style.display='none';
        try{window.__gpaClockJump=true;
          S.gameMin=(S.gameMin+gameMins)%1440;}catch(e){}
        window.__gpaLocalTripActive=null;
        window.__gpaArrivedAt=Date.now();
        walkArmUntil=Date.now()+5000;
        toastSafe('Arrived: '+place);
        if(typeof updateHUD==='function')updateHUD();
        if(typeof persist==='function')persist();
        diag.arrivedSpot14=spot;
      }catch(e){window.__gpaLocalTripActive=null;
        diag.localErr=String(e);}
    },waitMs);
  }catch(e){window.__gpaLocalTripActive=null;diag.localErr=String(e);}
};
diag.localTrip14=true;
/* Travel row + pill use the same point/km as Places */
try{
  if(typeof openTravel==='function'&&!openTravel._stage14){
    var _ot14=openTravel;
    var ot14=function(kind){
      var r=_ot14(kind);
      try{
        var pb=$('panelBody');
        if(pb&&kind!=='airport'&&typeof S!=='undefined'&&S&&
           S.city==='Karachi'){
          var sea=seaPoint14();
          if(sea){
            var km=roadKm14(sea.x,sea.z);
            var fareT=Math.max(50,Math.round(km*40)),
                fareB=Math.max(50,Math.round(km*5));
            var here=Math.hypot(player.position.x-sea.x,
              player.position.z-sea.z)<8;
            pb.querySelectorAll('.item').forEach(function(it){
              if(it.textContent.indexOf('Sea View (Karachi)')<0)return;
              it.innerHTML='<b>Sea View (Karachi)</b><p>'+
                (here?'You are here ✓':km.toFixed(1)+' km')+'</p>'+
                (here?'':'<button class="btnSmall" '+
                  'onclick="__gpaLocalTrip(\'Sea View\',40,\'Taxi\','+
                  '{km:'+km+',fare:'+fareT+'})">Taxi Rs '+fareT+
                  '</button> <button class="btnSmall" '+
                  'onclick="__gpaLocalTrip(\'Sea View\',5,\'Bus\','+
                  '{km:'+km+',fare:'+fareB+'})">Bus Rs '+fareB+
                  '</button>');
            });
            diag.travelRow14={km:km,fare:fareT};
          }
        }
      }catch(e){diag.travelRowErr=String(e);}
      return r;
    };
    ot14._stage14=true;openTravel=ot14;window.openTravel=ot14;
    diag.openTravelWrapped=true;
  }
}catch(e){diag.otErr=String(e);}
setInterval(function(){
  try{
    if(typeof dest==='undefined'||!dest||
       !/Sea View/.test(String(dest.name||dest.n||'')))return;
    var sea=seaPoint14();if(!sea)return;
    dest.x=sea.x;dest.z=sea.z;
    if(typeof player!=='undefined'&&player&&
       Math.hypot(player.position.x-sea.x,
         player.position.z-sea.z)<38){
      if(typeof clearDest==='function')clearDest(true);
      return;
    }
    var pill=$('gpaNavPill');
    if(pill){
      var km=roadKm14(sea.x,sea.z);
      var mins=Math.max(1,Math.round(km/40*60));
      var want='🏖️ Sea View • '+km.toFixed(1)+' km • ~'+mins+' min';
      if(pill.textContent!==want)pill.textContent=want;
      pill.style.display='';
      diag.pillKm14=km;
    }
  }catch(e){diag.pillErr=String(e);}
},300);

/* ---------- 8) Map: player-anchored zoom, ordered coast, true dot ---- */
var orderedCoast14=null;
function buildOrderedCoast14(){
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
    return pts.length>40?pts:null;
  }catch(e){return null;}
}
try{
  if(typeof drawMap==='function'&&!drawMap._stage14){
    var _dm14=drawMap;
    var dm14=function(){
      var savedCoast=null;
      try{
        if(!orderedCoast14)orderedCoast14=buildOrderedCoast14();
        if(orderedCoast14&&typeof REALMAP!=='undefined'){
          savedCoast=REALMAP.coast;REALMAP.coast=orderedCoast14;
        }
      }catch(e){}
      var r;
      try{r=_dm14.apply(this,arguments);}
      finally{
        try{if(savedCoast)REALMAP.coast=savedCoast;}catch(e){}
      }
      /* player dot + route back on top at the true transform */
      try{
        var mc=$('mapCanvas');
        if(mc&&typeof mapWorldToScreen==='function'&&
           typeof player!=='undefined'&&player){
          var c=mc.getContext('2d');
          if(typeof dest!=='undefined'&&dest&&
             typeof routeCache!=='undefined'&&routeCache.length>1){
            c.save();c.strokeStyle='#ffd21f';c.lineWidth=3.6;
            c.beginPath();
            routeCache.forEach(function(p,i){
              var s=mapWorldToScreen(p.x,p.z);
              if(i)c.lineTo(s[0],s[1]);else c.moveTo(s[0],s[1]);
            });c.stroke();c.restore();
          }
          var ps=mapWorldToScreen(player.position.x,player.position.z);
          if(ps[0]>=-20&&ps[0]<=mc.width+20&&
             ps[1]>=-20&&ps[1]<=mc.height+20){
            c.save();
            c.fillStyle='#2563eb';
            c.beginPath();c.arc(ps[0],ps[1],6,0,Math.PI*2);c.fill();
            c.strokeStyle='#fff';c.lineWidth=2.2;c.stroke();
            c.font='bold 11.5px system-ui';c.lineWidth=3;
            c.strokeStyle='rgba(0,0,0,.75)';
            c.strokeText('You',ps[0]+9,ps[1]+4);
            c.fillStyle='#bfdbfe';c.fillText('You',ps[0]+9,ps[1]+4);
            c.restore();
            diag.mapDot14=[Math.round(ps[0]),Math.round(ps[1])];
          }
        }
      }catch(e){diag.mapDotErr=String(e);}
      return r;
    };
    dm14._stage14=true;drawMap=dm14;window.drawMap=dm14;
    diag.drawMapWrapped=true;
  }
}catch(e){diag.dmErr=String(e);}
function zoomAnchored14(factor){
  try{
    var mc=$('mapCanvas');
    if(!mc||typeof zoomMapAt!=='function')return;
    var px=(typeof mapCx==='function')?mapCx():mc.width/2,
        py=mc.height/2;
    if(typeof player!=='undefined'&&player&&
       typeof mapWorldToScreen==='function'){
      var ps=mapWorldToScreen(player.position.x,player.position.z);
      var availW=(typeof mapAvailW==='function')?mapAvailW():mc.width;
      px=Math.max(50,Math.min(availW-50,ps[0]));
      py=Math.max(50,Math.min(mc.height-50,ps[1]));
    }
    zoomMapAt(factor,px,py);
    /* Karachi must never fall off the bottom: pan player into view */
    if(typeof player!=='undefined'&&player&&
       typeof mapWorldToScreen==='function'){
      var ps2=mapWorldToScreen(player.position.x,player.position.z);
      var availW2=(typeof mapAvailW==='function')?mapAvailW():mc.width;
      var dx=0,dy=0;
      if(ps2[0]<40)dx=availW2/2-ps2[0];
      else if(ps2[0]>availW2-40)dx=availW2/2-ps2[0];
      if(ps2[1]<40)dy=mc.height/2-ps2[1];
      else if(ps2[1]>mc.height-40)dy=mc.height/2-ps2[1];
      if((dx||dy)&&typeof mapOff!=='undefined'){
        mapOff.x+=dx;mapOff.y+=dy;
        if(typeof drawMap==='function')drawMap();
        diag.mapPanned14=true;
      }
    }
  }catch(e){diag.zoomErr=String(e);}
}
setInterval(function(){
  try{
    var zi=$('mapZoomIn'),zo=$('mapZoomOut');
    if(zi&&!zi._stage14){zi._stage14=true;
      zi.onclick=function(){zoomAnchored14(1.4);};}
    if(zo&&!zo._stage14){zo._stage14=true;
      zo.onclick=function(){zoomAnchored14(1/1.4);};}
  }catch(e){}
},800);

diag.ready=true;
})();
