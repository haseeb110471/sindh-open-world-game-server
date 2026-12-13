/* GPA Sindh STAGE 6 (2026-12-13 boss: friends must SEE each other and
   sit together — 4 seats in one car).
   ROOT CAUSE of invisible friends: sendPresence sends z as "y"
   (server column y), but base updateRemotePlayers reads p.z
   (undefined -> 0 / NaN), so every remote player spawned at z=0,
   far from Sea View. Only map markers (name list) looked alive.
   Also: garage delivers the Fortuner at (+6,+4)=7.2 units while
   nearVehicle() only reaches 6, so ENTER silently did nothing;
   and the joystick can sit half off-screen in the rotated layout.
   This file: correct presence both ways (1s), remote people + their
   cars visible in 3D, 4-seat cars (driver DRIVE, friends ENTER as
   passengers, passengers ride with the car), ENTER radius 12 with
   feedback, joystick pinned on-screen. Base index untouched. */
(function(){
'use strict';
var diag=window.__gpaStage6={version:1,remoteSeen:0,passenger:false};
function $(id){return document.getElementById(id);}
function toastSafe(m){try{if(typeof toast==='function')toast(m);}catch(e){}}
function myName(){try{return (typeof S!=='undefined'&&S&&S.name)||'Player';}catch(e){return 'Player';}}
function myCarKey(){return 'car:'+myName();}
var passenger=null; /* {carKey,seat,driverName} */
var lastList=[];    /* latest presence list (others) */
var remoteCars={};  /* carKey -> {mesh,ownerName,type,lastSeen} */
var SEATS=[[-0.45,0.55],[0.45,0.55],[-0.45,-0.75],[0.45,-0.75]]; /* driver,front,back,back (x right,z fwd) */

function parseVeh(v){
  if(!v)return null;
  if(typeof v==='object')return v;
  try{var o=JSON.parse(v);if(o&&o.t)return o;}catch(e){}
  return {t:String(v)};
}
function seatPos(cx,cz,rot,seat){
  var s=SEATS[Math.max(0,Math.min(3,seat||0))];
  var sn=Math.sin(rot||0),cs=Math.cos(rot||0);
  return {x:cx+s[0]*cs+s[1]*sn, z:cz-s[0]*sn+s[1]*cs};
}
function occupants(carKey){
  var occ={};
  lastList.forEach(function(p){
    var v=parseVeh(p.vehicle);
    if(v&&v.car===carKey&&(p.mode==='car'||p.mode==='passenger'))
      occ[v.seat||0]=p.name;
  });
  if(passenger&&passenger.carKey===carKey)occ[passenger.seat]=myName();
  if(typeof inVehicle!=='undefined'&&inVehicle&&myCarKey()===carKey)occ[0]=myName();
  return occ;
}

/* ---- 1) Remote players + their cars, visible in 3D ---- */
function updateRemote6(list){
  lastList=list||[];
  if(typeof scene==='undefined'||!scene||typeof player==='undefined'||!player)return;
  var seen={},seenCars={};
  lastList.forEach(function(p){
    seen[p.gameId]=1;
    var z=(p.z!=null?p.z:p.y)||0, x=p.x||0;
    var v=parseVeh(p.vehicle);
    var inCar=(p.mode==='car'||p.mode==='passenger')&&v&&v.car;
    /* their car mesh (one per carKey, from the driver entry) */
    if(inCar&&p.mode==='car'){
      seenCars[v.car]=1;
      var rc=remoteCars[v.car];
      if(!rc&&typeof spawnVehicle==='function'){
        try{
          var mesh=spawnVehicle(v.t||'car',x,z,false,null,(p.heading||0)*Math.PI/180);
          mesh.userData.remoteCar=true;mesh.userData.carKey=v.car;
          mesh.userData.ownerName=p.name;mesh.userData.traffic=false;
          mesh.userData.route=null;mesh.userData.speed=0;
          rc=remoteCars[v.car]={mesh:mesh,ownerName:p.name,type:v.t};
          diag.remoteCars=(diag.remoteCars||0)+1;
        }catch(e){}
      }
      if(rc){rc.mesh.position.x=x;rc.mesh.position.z=z;
        rc.mesh.rotation.set(0,(p.heading||0)*Math.PI/180,0);rc.mesh.scale.set(1,1,1);
        try{if(typeof groundH==='function')rc.mesh.position.y=groundH(x,z);}catch(e){}
        rc.mesh.visible=true;rc.lastSeen=Date.now();}
    }
    /* the person */
    var rp=(typeof remotePlayers!=='undefined')?remotePlayers[p.gameId]:null;
    if(!rp&&typeof spawnNPC==='function'){
      try{
        var g=spawnNPC(p.name||('Player '+p.gameId),x,z,p.isAdmin?0xf5b301:0x22c55e,false,null);
        g.userData.remote=true;g.userData.gameId=p.gameId;
        rp=remotePlayers[p.gameId]={name:p.name,mesh:g,lastSeen:Date.now(),isAdmin:!!p.isAdmin};
        diag.remoteSeen++;
      }catch(e){return;}
    }
    if(!rp||!rp.mesh)return;
    rp.lastSeen=Date.now();rp.mode=p.mode;rp.veh=v;
    var m=rp.mesh;
    var tx=x,tz=z;
    if(inCar){var sp=seatPos(x,z,(p.heading||0)*Math.PI/180,v.seat||0);tx=sp.x;tz=sp.z;}
    /* snap if far (teleport/travel), else let NPC lerp walk them */
    if(Math.hypot(tx-m.position.x,tz-m.position.z)>60){m.position.x=tx;m.position.z=tz;}
    m.userData.tx=tx;m.userData.tz=tz;
    m.visible=true;
    try{if(typeof groundH==='function')m.position.y=groundH(m.position.x,m.position.z)+(inCar?0.55:0);}catch(e){}
  });
  Object.keys(remotePlayers||{}).forEach(function(id){
    if(!seen[id]){var rp=remotePlayers[id];
      try{if(rp.mesh){scene.remove(rp.mesh);
        var i=npcs.indexOf(rp.mesh);if(i>=0)npcs.splice(i,1);}}catch(e){}
      delete remotePlayers[id];}
  });
  Object.keys(remoteCars).forEach(function(k){
    if(!seenCars[k]&&Date.now()-(remoteCars[k].lastSeen||0)>12000){
      try{var mesh=remoteCars[k].mesh;scene.remove(mesh);
        var i=vehicles3d.indexOf(mesh);if(i>=0)vehicles3d.splice(i,1);}catch(e){}
      delete remoteCars[k];
    }
  });
  /* passenger: ride with the driver */
  if(passenger){
    var drv=null;
    lastList.forEach(function(p){var v=parseVeh(p.vehicle);
      if(v&&v.car===passenger.carKey&&p.mode==='car')drv=p;});
    if(drv){
      var sp2=seatPos(drv.x||0,(drv.z!=null?drv.z:drv.y)||0,
                      (drv.heading||0)*Math.PI/180,passenger.seat);
      player.position.x=sp2.x;player.position.z=sp2.z;
      player.rotation.y=(drv.heading||0)*Math.PI/180;
      try{if(typeof groundH==='function')
        player.position.y=groundH(sp2.x,sp2.z)+0.55;}catch(e){}
      diag.passenger=true;
    }
  }
}
try{updateRemotePlayers=updateRemote6;diag.remoteFix=true;}catch(e){diag.remoteErr=String(e);}

/* ---- 2) Presence out: correct fields + seat info, every 1s ---- */
function sendPresence6(){
  try{
    if(typeof token==='undefined'||!token||typeof S==='undefined'||!S||
       typeof player==='undefined'||!player)return;
    var mode='walk',veh=null;
    if(passenger){mode='passenger';
      veh=JSON.stringify({t:passenger.type||'car',car:passenger.carKey,seat:passenger.seat});}
    else if(typeof inVehicle!=='undefined'&&inVehicle){mode='car';
      veh=JSON.stringify({t:inVehicle.userData.type||'car',car:myCarKey(),seat:0});}
    var px=player.position.x,pz=player.position.z,rot=(typeof yaw!=='undefined'?yaw:0);
    if(typeof inVehicle!=='undefined'&&inVehicle){px=inVehicle.position.x;pz=inVehicle.position.z;rot=inVehicle.rotation.y;}
    api('syncpresence',apiBody({mode:mode,vehicle:veh,
      x:Math.round(px),y:Math.round(pz),
      heading:Math.round(((rot*180/Math.PI)%360+360)%360)})) /* Stage7: radians->degrees, car centre */
    .then(function(r){
      if(r&&r.offline){if(typeof setNet==='function')setNet(false);return;}
      if(r&&r.ok){if(typeof setNet==='function')setNet(true);
        updateRemote6(r.players||[]);}
    }).catch(function(){});
  }catch(e){}
}
try{sendPresence=sendPresence6;diag.presenceFix=true;}catch(e){diag.presenceErr=String(e);}
setInterval(sendPresence6,1000);

/* ---- 3) ENTER / DRIVE / EXIT: owner drives, friends ride (4 seats) ---- */
function nearestOwnCar(){
  if(typeof vehicles3d==='undefined'||typeof player==='undefined'||!player)return null;
  var best=null,bd=14;
  vehicles3d.forEach(function(v){
    if(v.userData.remoteCar||v.userData.traffic||!v.userData.ownedByMe)return; /* Stage7: owned only */
    var d=Math.hypot(player.position.x-v.position.x,player.position.z-v.position.z);
    if(d<bd){bd=d;best=v;}
  });
  if(best)best._s7d=bd;
  return best;
}
function nearestAnyCar(){
  if(typeof vehicles3d==='undefined'||typeof player==='undefined'||!player)return null;
  var best=null,bd=6;
  vehicles3d.forEach(function(v){
    if(v.userData.remoteCar||v.userData.traffic)return;
    var d=Math.hypot(player.position.x-v.position.x,player.position.z-v.position.z);
    if(d<bd){bd=d;best=v;}
  });
  return best;
}
function enterExact(v){
  try{ inVehicle=v; v.userData.speed=0;
    try{if(typeof engineStart==='function')engineStart();}catch(e){}
    if(typeof updateHUD==='function')updateHUD();
  }catch(e){diag.enterErr=String(e);}
}
function nearestFriendCar(){
  if(typeof player==='undefined'||!player)return null;
  var best=null,bd=12;
  Object.keys(remoteCars).forEach(function(k){
    var rc=remoteCars[k];
    var d=Math.hypot(player.position.x-rc.mesh.position.x,
                     player.position.z-rc.mesh.position.z);
    if(d<bd){bd=d;best={carKey:k,rc:rc,d:d};}
  });
  return best;
}
function exitPassenger(){
  if(!passenger)return;
  var drv=null;
  lastList.forEach(function(p){var v=parseVeh(p.vehicle);
    if(v&&v.car===passenger.carKey&&p.mode==='car')drv=p;});
  passenger=null;diag.passenger=false;
  if(drv){player.position.x=(drv.x||0)+3;
          player.position.z=((drv.z!=null?drv.z:drv.y)||0)+3;}
  try{if(typeof groundH==='function')
    player.position.y=groundH(player.position.x,player.position.z);}catch(e){}
  toastSafe('Exited vehicle');
  sendPresence6();
}
var _enterVehicle=null;
try{_enterVehicle=enterVehicle;}catch(e){}
function enter6(){
  try{
    if(passenger){exitPassenger();return;}
    if(typeof inVehicle!=='undefined'&&inVehicle){
      if(typeof exitVehicle==='function')exitVehicle();return;}
    var own=nearestOwnCar(),fr=nearestFriendCar();
    /* Stage7: at a friend's car, ENTER wins unless own car is closer */
    if(fr&&(!own||fr.d<=(own._s7d||99))){
      var occ=occupants(fr.carKey),seat=-1;
      for(var i=1;i<4;i++)if(!occ[i]){seat=i;break;}
      if(seat<0){toastSafe('🚗 Car is full — 4 seats taken');return;}
      passenger={carKey:fr.carKey,seat:seat,type:fr.rc.type,
                 driverName:fr.rc.ownerName};
      diag.passenger=true;diag.seat=seat;
      toastSafe('🚗 Sitting in '+fr.rc.ownerName+'\'s car — seat '+(seat+1)+'/4. EXIT to get out');
      try{if(typeof speakUrdu==='function')speakUrdu('گاڑی میں بیٹھ گئے');}catch(e){}
      sendPresence6();
      return;
    }
    if(own){
      enterExact(own); /* Stage7: exact owned mesh, no re-pick */
      if(typeof inVehicle!=='undefined'&&inVehicle){
        diag.driving=true;
        toastSafe('🚗 DRIVE — friends near the car can press ENTER to sit (4 seats)');
      }else toastSafe('Could not enter — stand closer to the car');
      sendPresence6();
      return;
    }
    var any=nearestAnyCar();
    if(any){ enterExact(any);
      toastSafe('🚗 DRIVE — friends near the car can press ENTER to sit (4 seats)');
      sendPresence6(); return; }
    toastSafe('No car near — GARAGE brings your car, or stand near a friend\'s car');
  }catch(e){diag.enterErr=String(e);}
}
try{enterVehicle=enter6;diag.enterFix=true;}catch(e){diag.enterErr=String(e);}
/* btnEnter + toolbar ENTER both route through enter6 */
setInterval(function(){
  try{
    var b=$('btnEnter');
    if(b&&!b._s6){b._s6=true;b.onclick=function(){enter6();};}
    var label=passenger?'EXIT':((typeof inVehicle!=='undefined'&&inVehicle)?'EXIT':
      (function(){var fr=nearestFriendCar(),own=nearestOwnCar();return fr&&(!own||fr.d<=(own._s7d||99));})()?'ENTER':'DRIVE');
    if(b){b.style.display='';if(b._s6lbl!==label){b._s6lbl=label;b.innerHTML=label;}}
    var bar=$('gpaToolbar');
    if(bar){var btns=bar.querySelectorAll('button');
      btns.forEach(function(x){if(/ENTER|DRIVE|EXIT/.test(x.textContent)){
        if(x.textContent!==label)x.textContent=label;
        if(!x._s6){x._s6=true;x.onclick=function(){enter6();};}}});}
  }catch(e){}
},700);

/* ---- 4) Joystick pinned on-screen (rotated layout pushed it off) ---- */
setInterval(function(){
  try{
    var joy=$('joy'),hud=$('hud');
    if(!joy||!hud||getComputedStyle(hud).display==='none')return;
    joy.style.position='fixed';
    joy.style.left='16px';joy.style.bottom='78px';
    joy.style.top='auto';joy.style.right='auto';
    joy.style.zIndex='9997';joy.style.pointerEvents='auto';
    joy.style.display='block';joy.style.visibility='visible';
    diag.joyPinned=true;
  }catch(e){}
},1000);

/* Stage7: GAS/BRAKE pointer capture (finger slide cancelled pedal) */
setInterval(function(){try{
  ['btnGas','btnBrake'].forEach(function(id){var b=$(id);
    if(b&&!b._s7pedal){b._s7pedal=true;b.style.touchAction='none';
      b.addEventListener('pointerdown',function(e){try{b.setPointerCapture(e.pointerId);}catch(_){}});}});
  /* passenger seat-lock between 1s presence ticks */
  if(passenger){var drv=null;
    lastList.forEach(function(p){var v=parseVeh(p.vehicle);
      if(v&&v.car===passenger.carKey&&p.mode==='car')drv=p;});
    if(drv){var sp=seatPos(drv.x||0,(drv.z!=null?drv.z:drv.y)||0,(drv.heading||0)*Math.PI/180,passenger.seat);
      player.position.x=sp.x;player.position.z=sp.z;
      try{if(typeof groundH==='function')player.position.y=groundH(sp.x,sp.z)+0.55;}catch(e){}}}
}catch(e){}},250);
diag.ready=true;
})();
