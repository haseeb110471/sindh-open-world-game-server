/* GPA Sindh STAGE 23 (2026-12-16, Stage 22 playtest failures).
   PREPARED LOCALLY ONLY — do NOT push until boss says ready for the
   approval card. Bullets/P92 STAY. Loaded last, guarded, diag
   __gpaStage23. Outer wraps/guards only; earlier passes preserved.

   Stage 22 was inconsistent (Fortuner/plate/preview sometimes
   there, sometimes not; camera tilted/under ground; Sea View
   road/sea/props missing; clock ~9x; route/taxi/POI sunk;
   character sunk). Root causes fixed here:
   - Many earlier stages keep fighting: stage2 re-hooks S.gameMin
     whenever S is replaced and overwrites stage22's hook, scans
     zero-scale / fade / hide nested GLB meshes, and interval
     lifts lose to base animate() between ticks. Stage23 therefore
     re-asserts itself every animation frame / 100 ms and wins
     the race deterministically instead of once per 400 ms.
   - Clock: ONE wall-anchored authority. Unflagged writes are
     NEVER accepted (any magnitude), explicit travel jumps are
     capped and rate-limited, and the hook is re-installed
     whenever another stage replaces the descriptor. Rate is
     exactly 1 game minute per 5 real seconds.
   - Fortuner/preview/plates: visible + scale + material guards
     on every descendant, rotation x/z forced level, exactly two
     GPA 786 plates on owned AND preview cars, preview retried
     on open spots around the player and framed by the camera.
   - Camera: up vector reset, roll removed, y clamped above the
     visual surface every frame, far plane raised so the sea
     plane is inside the frustum.
   - Sea View environment: own promenade/road/lane/sand/sea/foam/
     benches-with-legs/lamps-with-poles/palms/sign built ABOVE
     terrain (old sea planes sat at y=0.04 under the terrain
     mesh), old sea groups hidden, POI beam+pin raised.
   - Route/taxi: ribbon lifted well above surface with
     depthTest off, pin/beam at destination, taxi wheels on the
     road surface, arrival on the promenade facing the sea.
   - Character: cached standing bbox bottom (animated limbs no
     longer change the measurement), grounded every frame. */
(function(){
'use strict';
var diag=window.__gpaStage23={version:1};
function $(id){try{return document.getElementById(id);}catch(e){return null;}}
function driving(){return typeof inVehicle!=='undefined'&&!!inVehicle;}
function mapOpen(){var f=$('fullMap');return !!(f&&f.classList.contains('open'));}
function toastSafe(m){try{if(typeof toast==='function')toast(m);}catch(e){}}
function seaPoint23(){
  if(window.__gpaSea18)return window.__gpaSea18;
  if(window.__gpaSea17)return window.__gpaSea17;
  if(window.__gpaSea15)return window.__gpaSea15;
  if(window.__gpaSea12)return window.__gpaSea12;
  return {x:-346,z:100};
}
function mazar23(){return {x:(67.0408-67.5)*900,z:(24.9-24.8754)*900+43};}
function ground23(x,z){
  var y=0;
  try{if(typeof groundH==='function')y=groundH(x,z)||0;}catch(e){}
  return y;
}
var PROM_Y=0.42; /* Sea View promenade top, above terrain */
function surf23(x,z){
  var y=Math.max(0.11,ground23(x,z));
  try{if(window.__gpaStage22&&window.__gpaStage22.surf22)
    y=Math.max(y,window.__gpaStage22.surf22(x,z));}catch(e){}
  var sea=seaPoint23();
  if(Math.abs(x-sea.x)<=48&&Math.abs(z-sea.z)<=16)y=Math.max(y,PROM_Y);
  return y;
}
diag.surf23=surf23;diag.seaPoint23=seaPoint23;

/* ---------- pure helpers (unit-tested in harness) --------------- */
function fmtClock23(mins){
  mins=((Math.floor(mins)%1440)+1440)%1440;
  var h=Math.floor(mins/60),m=mins%60,ap=h>=12?'PM':'AM';
  return (h%12===0?12:h%12)+':'+String(m).padStart(2,'0')+' '+ap;
}
function signedDiff23(a,b){
  var d=((a-b)%1440+1440)%1440;
  return d>720?d-1440:d;
}
/* clock value from a wall anchor: 1 game min / 5000 real ms.
   Elapsed is clamped so a hang/background tab cannot jump. */
function clockFromAnchor23(anchorMin,anchorWall,now){
  var elapsed=Math.max(0,Math.min(now-anchorWall,60000));
  var v=anchorMin+elapsed/5000,day=0;
  while(v>=1440){v-=1440;day++;}
  return {value:v,day:day};
}
/* A write is accepted ONLY as an explicit, capped, rate-limited
   travel jump. Unflagged writes (tickClock +1, stage2/stage21
   corrections, save-sync echoes) never move the clock: that
   fight is what made the clock run ~9x. */
function clockWrite23(cur,v,explicit,msSinceJump){
  if(typeof v!=='number'||!isFinite(v))return false;
  if(!explicit)return false;
  if(msSinceJump<4000)return false;
  return Math.abs(signedDiff23(v,cur))<=240;
}
function etaMins23(km){return Math.max(1,Math.round(km/40*60));}
function fare23(km,rate){return Math.max(50,Math.round(km*rate));}
function routeLength23(pts){
  var d=0;
  for(var i=1;i<pts.length;i++)
    d+=Math.hypot(pts[i].x-pts[i-1].x,pts[i].z-pts[i-1].z);
  return d;
}
function pointAlong23(pts,dist){
  var left=Math.max(0,dist);
  for(var i=1;i<pts.length;i++){
    var seg=Math.hypot(pts[i].x-pts[i-1].x,pts[i].z-pts[i-1].z);
    if(left<=seg){
      var t=seg?left/seg:0;
      return {x:pts[i-1].x+(pts[i].x-pts[i-1].x)*t,
              z:pts[i-1].z+(pts[i].z-pts[i-1].z)*t,
              yaw:Math.atan2(pts[i].x-pts[i-1].x,pts[i].z-pts[i-1].z)};
    }
    left-=seg;
  }
  var last=pts[pts.length-1],prev=pts[pts.length-2]||last;
  return {x:last.x,z:last.z,yaw:Math.atan2(last.x-prev.x,last.z-prev.z)};
}
function remaining23(pts,px,pz){
  var best=1e18,bestRem=routeLength23(pts),acc=0,total=routeLength23(pts);
  for(var i=1;i<pts.length;i++){
    var ax=pts[i-1].x,az=pts[i-1].z,bx=pts[i].x,bz=pts[i].z;
    var dx=bx-ax,dz=bz-az,seg=Math.hypot(dx,dz);
    var t=seg?((px-ax)*dx+(pz-az)*dz)/(seg*seg):0;
    t=Math.max(0,Math.min(1,t));
    var d=Math.hypot(px-(ax+dx*t),pz-(az+dz*t));
    if(d<best){best=d;bestRem=total-acc-seg*t;}
    acc+=seg;
  }
  return Math.max(0,bestRem);
}
function smoothKm23(shown,target){
  if(shown==null)return target;
  var d=target-shown;
  if(Math.abs(d)<=0.1)return target;
  return Math.round((shown+(d>0?0.1:-0.1))*10)/10;
}
/* camera roll removal: keep yaw/pitch, zero the roll component */
function clampRoll23(z){return Math.abs(z)>0.02?0:z;}
function cameraMinY23(surf){return surf+1.8;}
/* plate placement: exactly front+rear, clear of the bumpers */
function plateSpots23(L){
  return [{y:0.58,z:L/2+0.2,ry:0},{y:0.58,z:-(L/2+0.2),ry:Math.PI}];
}
diag.pure={fmtClock23:fmtClock23,signedDiff23:signedDiff23,
  clockFromAnchor23:clockFromAnchor23,clockWrite23:clockWrite23,
  etaMins23:etaMins23,fare23:fare23,routeLength23:routeLength23,
  pointAlong23:pointAlong23,remaining23:remaining23,
  smoothKm23:smoothKm23,clampRoll23:clampRoll23,
  cameraMinY23:cameraMinY23,plateSpots23:plateSpots23};

/* ---------- CSS: own pill/trip, hide stage22 pill --------------- */
try{
  var css=document.createElement('style');
  css.textContent=
   '#gpaNavPill22,#gpaTrip22,#gpaNavPill21,#gpaTrip21'+
     '{display:none!important}'+
   '#gpaNavPill23{position:fixed;left:50%;transform:translateX(-50%);'+
     'top:64px;z-index:100009;background:rgba(10,18,28,.92);color:#fff;'+
     'border:1px solid #ffd21f;border-radius:999px;padding:7px 16px;'+
     'font:700 14px system-ui,sans-serif;display:none;'+
     'pointer-events:none;white-space:nowrap}'+
   '#gpaTrip23{position:fixed;left:50%;transform:translateX(-50%);'+
     'bottom:96px;z-index:100009;background:rgba(10,18,28,.94);'+
     'color:#fff;border:1px solid #ffd21f;border-radius:999px;'+
     'padding:8px 18px;font:700 14px system-ui,sans-serif;'+
     'display:none;pointer-events:none;white-space:nowrap}';
  document.head.appendChild(css);diag.css=true;
}catch(e){diag.cssErr=String(e);}

/* ---------- clock: wall-anchored single authority --------------- */
var clock23={obj:null,anchorMin:null,anchorWall:0,lastJump:0,getter:null};
function clockValue23(){
  if(clock23.anchorMin==null)return null;
  return clockFromAnchor23(clock23.anchorMin,clock23.anchorWall,
    Date.now()).value;
}
function canonicalClock23(){
  var v=clockValue23();
  if(v==null){
    try{if(typeof S!=='undefined'&&S&&S.gameMin!=null)
      return fmtClock23(S.gameMin);}catch(e){}
    return null;
  }
  return fmtClock23(v);
}
diag.clockValue23=clockValue23;
function normalizeClockText23(v){
  try{
    if(typeof v!=='string')return v;
    var txt=canonicalClock23();if(!txt)return v;
    var t=v.trim();
    if(/^\d{1,2}:\d{2}\s*(AM|PM)$/.test(t))return txt;
    var m=t.match(/^([A-Za-z ]+) • \d{1,2}:\d{2} [AP]M$/);
    if(m)return m[1]+' • '+txt;
  }catch(e){}
  return v;
}
function guardClockEl23(el){
  try{
    if(!el||el._gpaClock23)return;
    var desc=Object.getOwnPropertyDescriptor(Node.prototype,'textContent');
    if(!desc||!desc.get||!desc.set)return;
    el._gpaClock23=true;
    Object.defineProperty(el,'textContent',{
      configurable:true,
      get:function(){return desc.get.call(el);},
      set:function(v){desc.set.call(el,normalizeClockText23(v));}
    });
    diag.clockElGuarded23=(diag.clockElGuarded23||0)+1;
  }catch(e){diag.clockElErr=String(e);}
}
function hookClock23(){
  try{
    if(typeof S==='undefined'||!S)return;
    var desc=Object.getOwnPropertyDescriptor(S,'gameMin');
    if(clock23.obj===S&&desc&&desc.get===clock23.getter)return;
    /* first adoption only: later S replacements keep OUR time,
       save-sync echoes must not move the clock */
    if(clock23.anchorMin==null){
      var incoming=null;
      try{incoming=S.gameMin;}catch(e){}
      clock23.anchorMin=(typeof incoming==='number'&&isFinite(incoming))?
        ((incoming%1440)+1440)%1440:480;
      clock23.anchorWall=Date.now();
    }
    clock23.obj=S;
    clock23.getter=function(){
      return Math.floor(clockValue23())%1440;
    };
    Object.defineProperty(S,'gameMin',{
      configurable:true,enumerable:true,
      get:clock23.getter,
      set:function(v){
        var cur=Math.floor(clockValue23())%1440;
        var explicit=!!window.__gpaClockJump;
        if(clockWrite23(cur,v,explicit,Date.now()-clock23.lastJump)){
          window.__gpaClockJump=false;
          clock23.anchorMin=((v%1440)+1440)%1440;
          clock23.anchorWall=Date.now();
          clock23.lastJump=Date.now();
          diag.clockJump23=(diag.clockJump23||0)+1;
        }else if(explicit){
          window.__gpaClockJump=false;
          diag.clockJumpRefused23=(diag.clockJumpRefused23||0)+1;
        }else{
          diag.clockWriteBlocked23=(diag.clockWriteBlocked23||0)+1;
        }
      }
    });
    diag.clockHooked23=true;
    diag.clockRehooked23=(diag.clockRehooked23||0)+1;
  }catch(e){diag.clockHookErr=String(e);}
}
setInterval(function(){
  try{
    hookClock23();
    guardClockEl23($('hudClock'));guardClockEl23($('toast'));
    if(clock23.anchorMin==null)return;
    /* re-anchor periodically so day rollover is counted once */
    var now=Date.now();
    var adv=clockFromAnchor23(clock23.anchorMin,clock23.anchorWall,now);
    if(now-clock23.anchorWall>30000){
      clock23.anchorMin=adv.value;clock23.anchorWall=now;
      if(adv.day)try{if(S)S.gameDay=(S.gameDay||0)+adv.day;}catch(e){}
    }
    var txt=fmtClock23(adv.value);
    if(diag.clock23!==txt){
      diag.clock23=txt;
      var hc=$('hudClock');if(hc)hc.textContent=txt;
      try{if(typeof updateSky==='function')updateSky();}catch(e){}
    }
    [$('topbar'),$('hud')].forEach(function(root){
      if(!root||!root.querySelectorAll)return;
      root.querySelectorAll('div,span,b').forEach(function(el){
        if(el.children.length!==0)return;
        var t=(el.textContent||'').trim();
        if(/^\d{1,2}:\d{2}\s*(AM|PM)$/.test(t)&&t!==txt)
          el.textContent=txt;
        else if(/^[A-Za-z ]+ • \d{1,2}:\d{2} [AP]M$/.test(t)&&
                el.id!=='toast'){
          var w=t.split(' • ')[0]+' • '+txt;
          if(t!==w)el.textContent=w;
        }
      });
    });
  }catch(e){diag.clockErr=String(e);}
},100);

/* ---------- route: reuse stage22 road graph, own ribbon/pill ---- */
function roadRoute23(tx,tz){
  try{
    if(window.__gpaStage22&&window.__gpaStage22.roadRoute22){
      var pts=window.__gpaStage22.roadRoute22(tx,tz);
      if(pts&&pts.length>=2)return pts;
    }
  }catch(e){diag.route22Err=String(e);}
  try{
    if(typeof player!=='undefined'&&player&&window.ROADS_NEW&&
       window.ROADS_NEW.highways&&window.__gpaStage22&&
       window.__gpaStage22.pure&&window.__gpaStage22.pure.highwayRoute22){
      var hw=window.__gpaStage22.pure.highwayRoute22(
        window.ROADS_NEW.highways,player.position.x,player.position.z,tx,tz);
      if(hw&&hw.length>=2)return hw;
    }
  }catch(e){diag.routeHwErr=String(e);}
  return null; /* never a straight cross-country line */
}
diag.roadRoute23=roadRoute23;
function anchorOf23(x,z){
  var sea=seaPoint23(),mz=mazar23();
  var ds=Math.hypot(x-sea.x,z-sea.z),dm=Math.hypot(x-mz.x,z-mz.z);
  if(ds<90&&ds<=dm)return 'Sea View';
  if(dm<110)return 'Mazar-e-Quaid';
  return null;
}
function canonicalKm23(x,z){
  try{
    if(typeof player==='undefined'||!player)return 2.7;
    var a=anchorOf23(player.position.x,player.position.z),
        b=anchorOf23(x,z);
    if(a&&b&&a!==b)return 2.7;
    if(a&&b&&a===b)return 0.5;
    var pts=roadRoute23(x,z);
    if(pts&&pts.length>1)
      return Math.max(0.5,Math.round(routeLength23(pts)*0.05*10)/10);
    return Math.max(0.5,Math.round(
      Math.hypot(x-player.position.x,z-player.position.z)*0.05*1.18*10)/10);
  }catch(e){return 2.7;}
}
diag.km23fn=canonicalKm23;
var destFreeze23={key:'',totalKm:null,totalLen:0,shownKm:null,px:0,pz:0};
function destKm23(){
  if(typeof dest==='undefined'||!dest||
     typeof player==='undefined'||!player)return null;
  var pts=roadRoute23(dest.x,dest.z);
  if(!pts)return null;
  var key=Math.round(dest.x)+','+Math.round(dest.z);
  var teleported=Math.hypot(player.position.x-destFreeze23.px,
                            player.position.z-destFreeze23.pz)>320;
  if(destFreeze23.key!==key||destFreeze23.totalKm==null||teleported){
    destFreeze23={key:key,totalKm:canonicalKm23(dest.x,dest.z),
      totalLen:Math.max(1,routeLength23(pts)),shownKm:null,
      px:player.position.x,pz:player.position.z};
  }
  destFreeze23.px=player.position.x;destFreeze23.pz=player.position.z;
  var rem=remaining23(pts,player.position.x,player.position.z);
  var target=Math.max(0.1,Math.min(destFreeze23.totalKm,
    Math.round(destFreeze23.totalKm*
      Math.max(0,Math.min(1,rem/destFreeze23.totalLen))*10)/10));
  destFreeze23.shownKm=smoothKm23(destFreeze23.shownKm,target);
  return {km:destFreeze23.shownKm,totalKm:destFreeze23.totalKm,pts:pts};
}
diag.destKm23=destKm23;
function ribbonGeo23(pts,width,lift){
  var pos=[],idx=[];
  for(var i=0;i<pts.length;i++){
    var a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)];
    var dx=b.x-a.x,dz=b.z-a.z,L=Math.hypot(dx,dz)||1;
    dx/=L;dz/=L;
    var nx=-dz*width,nz=dx*width;
    var y=surf23(pts[i].x,pts[i].z)+lift;
    pos.push(pts[i].x+nx,y,pts[i].z+nz,pts[i].x-nx,y,pts[i].z-nz);
    if(i>0){var k=(i-1)*2;idx.push(k,k+1,k+2,k+1,k+3,k+2);}
  }
  var g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setIndex(idx);
  return g;
}
var routeGroup23=null,routeBuiltKey23='';
function hideOldRoute23(){
  try{
    if(typeof scene==='undefined'||!scene)return;
    ['gpa-route22','gpa-route21','gpa-route20','gpa-route19']
    .forEach(function(n){
      var g=scene.getObjectByName(n);if(g)g.visible=false;});
  }catch(e){}
}
function applyRoute23(){
  try{
    hideOldRoute23();
    if(typeof dest==='undefined'||!dest||
       typeof player==='undefined'||!player){
      if(routeGroup23)routeGroup23.visible=false;
      return null;
    }
    var info=destKm23();
    if(!info){
      if(routeGroup23)routeGroup23.visible=false;
      diag.routeWaiting23='no-route';
      return null;
    }
    diag.routeWaiting23=null;
    var pts=info.pts;
    try{routeCache=pts;}catch(e){}
    if(typeof THREE==='undefined'||typeof scene==='undefined'||!scene)
      return pts;
    var key=Math.round(dest.x)+','+Math.round(dest.z)+'|'+pts.length+
      '|'+Math.round(pts[0].x/40)+','+Math.round(pts[0].z/40);
    if(routeGroup23&&routeBuiltKey23===key){
      routeGroup23.visible=true;return pts;
    }
    if(routeGroup23){
      scene.remove(routeGroup23);
      routeGroup23.traverse(function(o){
        if(o.geometry)o.geometry.dispose();
        if(o.material)o.material.dispose();
      });
    }
    routeGroup23=new THREE.Group();
    routeGroup23.name='gpa-route23';
    /* lifted well above the visual surface: stage22 ribbon at
       surf+0.34 sank under slabs/roads whose tops are higher */
    var casing=new THREE.Mesh(ribbonGeo23(pts,1.15,0.95),
      new THREE.MeshBasicMaterial({color:0x111827,side:THREE.DoubleSide,
        depthTest:false,transparent:true,opacity:0.85}));
    casing.renderOrder=997;casing.frustumCulled=false;
    var line=new THREE.Mesh(ribbonGeo23(pts,0.8,1.05),
      new THREE.MeshBasicMaterial({color:0xffd21f,side:THREE.DoubleSide,
        depthTest:false}));
    line.renderOrder=998;line.frustumCulled=false;
    routeGroup23.add(casing);routeGroup23.add(line);
    var dy=surf23(dest.x,dest.z);
    var beam=new THREE.Mesh(
      new THREE.CylinderGeometry(0.6,0.6,34,10,1,true),
      new THREE.MeshBasicMaterial({color:0xdc2626,transparent:true,
        opacity:0.55,side:THREE.DoubleSide,depthTest:false}));
    beam.position.set(dest.x,dy+17,dest.z);
    beam.renderOrder=999;beam.frustumCulled=false;
    routeGroup23.add(beam);
    var pin=new THREE.Mesh(new THREE.SphereGeometry(1.4,12,10),
      new THREE.MeshBasicMaterial({color:0xdc2626,depthTest:false}));
    pin.position.set(dest.x,dy+3.2,dest.z);
    pin.renderOrder=999;pin.frustumCulled=false;
    routeGroup23.add(pin);
    scene.add(routeGroup23);
    routeBuiltKey23=key;
    diag.routeBuilt23=(diag.routeBuilt23||0)+1;
    diag.routePts23=pts.length;
    return pts;
  }catch(e){diag.ribbonErr=String(e);return null;}
}
diag.applyRoute23=applyRoute23;
try{
  if(typeof updateRoute==='function'&&!updateRoute._stage23){
    var ur23=function(){return applyRoute23();};
    ur23._stage23=true;updateRoute=ur23;window.updateRoute=ur23;
    diag.updateRouteWrapped=true;
  }
  if(typeof setDest==='function'&&!setDest._stage23){
    var _sd23=setDest;
    var sd23=function(x,z,name){
      routeBuiltKey23='';
      destFreeze23={key:'',totalKm:null,totalLen:0,shownKm:null,px:0,pz:0};
      var r=_sd23(x,z,name);
      applyRoute23();
      if(mapOpen()&&typeof drawMap==='function')drawMap();
      return r;
    };
    sd23._stage23=true;setDest=sd23;window.setDest=sd23;
    diag.setDestWrapped=true;
  }
  if(typeof clearDest==='function'&&!clearDest._stage23){
    var _cd23=clearDest;
    var cd23=function(){
      var r=_cd23.apply(this,arguments);
      if(routeGroup23)routeGroup23.visible=false;
      routeBuiltKey23='';
      destFreeze23={key:'',totalKm:null,totalLen:0,shownKm:null,px:0,pz:0};
      return r;
    };
    cd23._stage23=true;clearDest=cd23;window.clearDest=cd23;
    diag.clearDestWrapped=true;
  }
}catch(e){diag.urErr=String(e);}
var pill23El=null;
setInterval(function(){
  try{
    if(!pill23El||!pill23El.parentNode){
      pill23El=document.createElement('div');pill23El.id='gpaNavPill23';
      document.body.appendChild(pill23El);
    }
    ['gpaNavPill22','gpaNavPill21','gpaNavPill20','navHint']
    .forEach(function(id){
      var el=$(id);if(el)el.style.display='none';});
    if(typeof dest==='undefined'||!dest||
       typeof player==='undefined'||!player){
      pill23El.style.display='none';
      if(routeGroup23)routeGroup23.visible=false;
      return;
    }
    var pts=applyRoute23();
    var name=String(dest.name||dest.n||'Destination');
    if(!pts){
      pill23El.textContent='🧭 '+name+' — road route loading…';
      pill23El.style.display=mapOpen()?'none':'block';
      return;
    }
    var info=destKm23();
    var km=info?info.km:canonicalKm23(dest.x,dest.z);
    try{dest.km=km;}catch(e){}
    var want='🧭 '+name+' • '+km.toFixed(1)+' km • ~'+
             etaMins23(km)+' min';
    if(pill23El.textContent!==want)pill23El.textContent=want;
    pill23El.style.display=mapOpen()?'none':'block';
    diag.pillKm23=km;
  }catch(e){diag.pillErr=String(e);}
},300);
function drawRouteCanvas23(c,W,H,project){
  try{
    if(typeof dest==='undefined'||!dest||
       typeof player==='undefined'||!player)return;
    var pts=roadRoute23(dest.x,dest.z);
    if(!pts)return;
    c.fillStyle='rgba(10,18,28,.92)';
    c.fillRect(W/2-110,10,220,26);
    c.fillStyle='#ffd21f';c.font='700 13px system-ui';
    c.textAlign='center';
    var info=destKm23();
    c.fillText('🧭 '+(info?info.km.toFixed(1):'')+' km • ~'+
      etaMins23(info?info.km:0)+' min',W/2,27);
    c.textAlign='left';
    [['rgba(0,0,0,.7)',7],['#ffd21f',4.4]].forEach(function(style){
      c.strokeStyle=style[0];c.lineWidth=style[1];
      c.lineCap='round';c.lineJoin='round';c.beginPath();
      pts.forEach(function(p,i){
        var s=project(p.x,p.z);
        if(i)c.lineTo(s[0],s[1]);else c.moveTo(s[0],s[1]);
      });
      c.stroke();
    });
    var ds=project(dest.x,dest.z);
    ds[0]=Math.max(9,Math.min(W-9,ds[0]));
    ds[1]=Math.max(9,Math.min(H-9,ds[1]));
    c.fillStyle='#dc2626';
    c.beginPath();c.arc(ds[0],ds[1],7.5,0,Math.PI*2);c.fill();
    c.strokeStyle='#fff';c.lineWidth=2.4;c.stroke();
    var ps=project(player.position.x,player.position.z);
    c.fillStyle='#2563eb';
    c.beginPath();c.arc(ps[0],ps[1],6,0,Math.PI*2);c.fill();
    c.strokeStyle='#fff';c.lineWidth=2.2;c.stroke();
    diag.mapRoute23=(diag.mapRoute23||0)+1;
  }catch(e){diag.mapRouteErr=String(e);}
}
try{
  if(typeof drawMap==='function'&&!drawMap._stage23){
    var _dm23=drawMap;
    var dm23=function(){
      var r=_dm23.apply(this,arguments);
      try{
        var mc=$('mapCanvas');
        if(mc&&typeof mapWorldToScreen==='function'){
          var c=mc.getContext('2d');
          c.save();c.beginPath();c.rect(0,0,mc.width,mc.height);c.clip();
          drawRouteCanvas23(c,mc.width,mc.height,function(x,z){
            return mapWorldToScreen(x,z);});
          c.restore();
        }
      }catch(e){diag.dm23Err=String(e);}
      return r;
    };
    dm23._stage23=true;drawMap=dm23;window.drawMap=dm23;
    diag.drawMapWrapped=true;
  }
  if(typeof drawMinimap==='function'&&!drawMinimap._stage23){
    var _dmm23=drawMinimap;
    var dmm23=function(){
      var r=_dmm23.apply(this,arguments);
      try{
        var cv=$('minimap');
        if(cv&&typeof player!=='undefined'&&player){
          var c=cv.getContext('2d'),W=cv.width,H=cv.height,sc=0.30;
          var px=player.position.x,pz=player.position.z;
          c.save();c.beginPath();c.rect(0,0,W,H);c.clip();
          drawRouteCanvas23(c,W,H,function(x,z){
            return [W/2+(x-px)*sc,H/2+(z-pz)*sc];});
          c.restore();
        }
      }catch(e){diag.dmm23Err=String(e);}
      return r;
    };
    dmm23._stage23=true;drawMinimap=dmm23;window.drawMinimap=dmm23;
    diag.drawMinimapWrapped=true;
  }
}catch(e){diag.dmErr=String(e);}

/* ---------- Sea View environment above terrain ------------------ */
var seaBuilt23=null;
function buildSea23(){
  try{
    if(typeof THREE==='undefined'||typeof scene==='undefined'||!scene||
       typeof player==='undefined'||!player)return;
    var sea=seaPoint23();window.__gpaSea23=sea;
    ['gpa-sea18','gpa-sea17','gpa-sea15'].forEach(function(n){
      var g=scene.getObjectByName(n);if(g)g.visible=false;});
    if(seaBuilt23&&Math.hypot(seaBuilt23.x-sea.x,seaBuilt23.z-sea.z)<2){
      seaBuilt23.group.visible=true;
      seaBuilt23.group.traverse(function(o){
        o.visible=true;o.frustumCulled=false;});
      return;
    }
    if(Math.hypot(player.position.x-sea.x,player.position.z-sea.z)>1200)
      return;
    if(seaBuilt23&&seaBuilt23.group.parent)
      seaBuilt23.group.parent.remove(seaBuilt23.group);
    var g=new THREE.Group();g.name='gpa-sea23';
    function box(w,h,d,color,x,y,z,basic){
      var m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),
        basic?new THREE.MeshBasicMaterial({color:color})
             :new THREE.MeshLambertMaterial({color:color}));
      m.position.set(x,y,z);m.frustumCulled=false;
      m.userData.gpaSea23=true;g.add(m);return m;
    }
    var ax=sea.x,az=sea.z,i,j,f;
    /* promenade slab: top exactly PROM_Y, road behind it (az-10)
       with lane dashes, sand + sea in front (+z) */
    box(96,0.5,13,0xc9b18c,ax,PROM_Y-0.25,az);
    box(96,0.34,8,0x2b2f36,ax,PROM_Y-0.17,az-10.5);
    for(i=0;i<12;i++)
      box(4.5,0.06,0.45,0xffffff,ax-44+i*8,PROM_Y+0.03,az-10.5,true);
    box(96,0.6,1.2,0xf5b301,ax,PROM_Y+0.3,az+6.8);
    box(96,0.3,7,0xe8d9a8,ax,PROM_Y-0.15,az+10.5);
    /* sea: basic material, ABOVE terrain, foam lines on top */
    var seaPlane=new THREE.Mesh(new THREE.PlaneGeometry(1600,520),
      new THREE.MeshBasicMaterial({color:0x0e6ea8}));
    seaPlane.rotation.x=-Math.PI/2;
    seaPlane.position.set(ax,PROM_Y-0.12,az+14+260);
    seaPlane.frustumCulled=false;seaPlane.renderOrder=2;
    seaPlane.userData.gpaSea23=true;g.add(seaPlane);
    for(i=0;i<4;i++)
      box(300,0.05,1.1,0xe0f2fe,ax,PROM_Y-0.06,az+16+i*9,true);
    if(typeof makeNameSprite==='function'){
      var sign=makeNameSprite('Sea View','#ffffff');
      sign.position.set(ax,PROM_Y+7.5,az+7);sign.scale.set(17,3.6,1);
      sign.frustumCulled=false;sign.userData.gpaSea23=true;g.add(sign);
    }
    box(0.5,7.2,0.5,0x3a4149,ax-6.5,PROM_Y+3.6,az+7);
    box(0.5,7.2,0.5,0x3a4149,ax+6.5,PROM_Y+3.6,az+7);
    for(j=0;j<6;j++){
      var tx=ax-35+j*14,tz=az+3.4;
      var trunk=new THREE.Mesh(
        new THREE.CylinderGeometry(0.22,0.34,6.2,6),
        new THREE.MeshLambertMaterial({color:0x8a6b45}));
      trunk.position.set(tx,PROM_Y+3.1,tz);trunk.rotation.z=0.08;
      trunk.frustumCulled=false;trunk.userData.gpaSea23=true;g.add(trunk);
      for(f=0;f<7;f++){
        var frond=new THREE.Mesh(new THREE.ConeGeometry(0.6,3.8,5),
          new THREE.MeshLambertMaterial({color:0x2e8b57}));
        var fa=f/7*Math.PI*2;
        frond.position.set(tx+0.5+Math.sin(fa)*1.6,PROM_Y+6.7,
          tz+Math.cos(fa)*1.6);
        frond.rotation.set(Math.cos(fa)*1.15,0,-Math.sin(fa)*1.15);
        frond.scale.set(1,1,0.35);frond.frustumCulled=false;
        frond.userData.gpaSea23=true;g.add(frond);
      }
      /* bench WITH legs, seat above promenade */
      var bx=tx+6,bz=az+1.2;
      box(3.2,0.16,0.95,0x9a7b4f,bx,PROM_Y+0.68,bz);
      box(3.2,0.7,0.14,0x9a7b4f,bx,PROM_Y+1.15,bz-0.55);
      box(0.18,0.68,0.9,0x6b543a,bx-1.3,PROM_Y+0.34,bz);
      box(0.18,0.68,0.9,0x6b543a,bx+1.3,PROM_Y+0.34,bz);
      /* lamp WITH pole grounded on promenade */
      var lx=tx+10.5,lz=az-5.8;
      box(0.5,0.3,0.5,0x3a4149,lx,PROM_Y+0.15,lz);
      box(0.18,4.9,0.18,0x3a4149,lx,PROM_Y+2.45,lz);
      var lamp=new THREE.Mesh(new THREE.SphereGeometry(0.36,8,6),
        new THREE.MeshBasicMaterial({color:0xffe9a8}));
      lamp.position.set(lx,PROM_Y+5.1,lz);lamp.frustumCulled=false;
      lamp.userData.gpaSea23=true;g.add(lamp);
    }
    /* POI beam + pin, raised so it can never read as sunk */
    var beam=new THREE.Mesh(
      new THREE.CylinderGeometry(0.7,0.7,40,10,1,true),
      new THREE.MeshBasicMaterial({color:0x0ea5e9,transparent:true,
        opacity:0.4,side:THREE.DoubleSide,depthTest:false}));
    beam.position.set(ax,PROM_Y+20,az);
    beam.renderOrder=996;beam.frustumCulled=false;
    beam.userData.gpaSea23=true;g.add(beam);
    scene.add(g);
    seaBuilt23={x:ax,z:az,group:g};
    diag.seaScenery23={x:ax,z:az,promY:PROM_Y};
  }catch(e){diag.seaErr=String(e);}
}
setInterval(buildSea23,900);
diag.buildSea23=buildSea23;

/* ---------- protected cars: guards + level + plates ------------- */
function ownCar23(){
  try{
    if(window.__gpaStage22&&window.__gpaStage22.ownCar22)
      return window.__gpaStage22.ownCar22();
  }catch(e){}
  if(typeof vehicles3d==='undefined')return null;
  var own=null;
  vehicles3d.forEach(function(v){
    if(v.userData&&v.userData.ownedByMe&&!own)own=v;});
  return own;
}
diag.ownCar23=ownCar23;
function protectedCars23(){
  var out=[],seen=[];
  function add(v){if(v&&seen.indexOf(v)<0){seen.push(v);out.push(v);}}
  add(ownCar23());
  try{if(window._fortunerPreview)add(window._fortunerPreview.car);}catch(e){}
  if(driving())add(inVehicle);
  if(typeof vehicles3d!=='undefined')
    vehicles3d.forEach(function(v){
      if(v.userData&&v.userData.isFortunerGLB)add(v);});
  return out;
}
function inBeam23(o){
  var p=o;
  while(p){
    if(p.userData&&(p.userData.gpaBeam21||p.name==='gpa-beam21'))
      return true;
    p=p.parent;
  }
  return false;
}
function guardVisible23(o){
  try{
    if(!o||inBeam23(o))return;
    if(o._gpaVis23)return;
    o._gpaVis23=true;
    var val=true;
    Object.defineProperty(o,'visible',{
      configurable:true,enumerable:true,
      get:function(){return val;},
      set:function(v){val=true;if(!v)
        diag.visGuardBlocked23=(diag.visGuardBlocked23||0)+1;}
    });
  }catch(e){diag.visGuardErr=String(e);}
}
function restoreMesh23(o){
  try{
    o.frustumCulled=false;
    if(o.matrixAutoUpdate===false)o.matrixAutoUpdate=true;
    /* scans zero-scale junk: a Fortuner part is never junk */
    if(o.scale&&(Math.abs(o.scale.x)<0.05||
       Math.abs(o.scale.y)<0.05||Math.abs(o.scale.z)<0.05)){
      o.scale.set(Math.abs(o.scale.x)<0.05?1:o.scale.x,
                  Math.abs(o.scale.y)<0.05?1:o.scale.y,
                  Math.abs(o.scale.z)<0.05?1:o.scale.z);
      diag.scaleRestored23=(diag.scaleRestored23||0)+1;
    }
    var mats=o.material?(Array.isArray(o.material)?o.material:[o.material]):[];
    mats.forEach(function(m){
      if(!m||inBeam23(o))return;
      if(m.visible===false)m.visible=true;
      /* faded-out body paint restored; glass (0.2-0.7) untouched */
      if(m.transparent&&typeof m.opacity==='number'&&m.opacity<0.12){
        m.opacity=1;m.transparent=false;
        diag.opacityRestored23=(diag.opacityRestored23||0)+1;
      }
      if(m.colorWrite===false)m.colorWrite=true;
    });
    if(o.layers&&o.layers.mask===0)o.layers.set(0);
  }catch(e){}
}
function plateTexture23(){
  var cv=document.createElement('canvas');cv.width=360;cv.height=96;
  var c=cv.getContext('2d');
  c.fillStyle='#f8fafc';c.fillRect(0,0,360,96);
  c.strokeStyle='#111827';c.lineWidth=7;c.strokeRect(5,5,350,86);
  c.fillStyle='#111827';c.font='bold 60px system-ui,sans-serif';
  c.textAlign='center';c.textBaseline='middle';
  c.fillText('GPA 786',180,52);
  var tex=new THREE.CanvasTexture(cv);tex.needsUpdate=true;
  return tex;
}
var plateTex23=null;
function fixCar23(car,isPreview){
  try{
    if(!car||typeof THREE==='undefined')return null;
    if(typeof scene!=='undefined'&&scene&&!car.parent){
      scene.add(car);diag.carReadded23=(diag.carReadded23||0)+1;
    }
    if(!isFinite(car.position.x)||!isFinite(car.position.z)){
      if(typeof player!=='undefined'&&player){
        car.position.x=player.position.x+7;
        car.position.z=player.position.z;
      }
    }
    if(Math.abs(car.scale.x)<0.5||Math.abs(car.scale.x)>2)
      car.scale.set(1,1,1);
    /* level on the ground: no tilt, ever (boss rule) */
    if(car.rotation.x!==0||car.rotation.z!==0){
      car.rotation.x=0;car.rotation.z=0;
      diag.carLevelled23=(diag.carLevelled23||0)+1;
    }
    /* exactly two plate23, on owned AND preview; older plates go */
    var plates23=[],oldPlates=[];
    car.traverse(function(o){
      if(o.userData&&o.userData.gpaPlate23)plates23.push(o);
      else if(o.userData&&(o.userData.gpaPlate21||
              o.userData.gpaPlate22))oldPlates.push(o);
    });
    oldPlates.forEach(function(o){if(o.parent)o.parent.remove(o);});
    if(oldPlates.length)
      diag.oldPlatesRemoved23=(diag.oldPlatesRemoved23||0)+oldPlates.length;
    var L=(car.userData&&car.userData.L)||5.09;
    if(plates23.length!==2){
      plates23.forEach(function(o){if(o.parent)o.parent.remove(o);});
      if(!plateTex23)plateTex23=plateTexture23();
      plates23=plateSpots23(L).map(function(spot){
        var plate=new THREE.Mesh(
          new THREE.PlaneGeometry(1.1,0.3),
          new THREE.MeshBasicMaterial({map:plateTex23,
            side:THREE.DoubleSide}));
        plate.position.set(0,spot.y,spot.z);
        plate.rotation.y=spot.ry;
        plate.renderOrder=999;plate.frustumCulled=false;
        plate.userData.gpaPlate23=true;
        car.add(plate);
        return plate;
      });
      diag.plates23=(isPreview?'preview':'owned')+' two GPA 786 plates';
    }
    guardVisible23(car);restoreMesh23(car);
    car.traverse(function(o){
      if(inBeam23(o))return;
      guardVisible23(o);restoreMesh23(o);
    });
    /* grounding: measure body bbox (no plates/beam/transparent),
       then set car y so tyres sit on the visual surface. The
       stage22 offset group, if present, is folded into the
       measurement and then zeroed so there is ONE authority. */
    var off=null;
    car.children.forEach(function(o){
      if(o.userData&&o.userData.gpaCarOffset22)off=o;});
    var bb=new THREE.Box3(),tmp=new THREE.Box3(),any=false;
    car.traverse(function(o){
      if(!o.isMesh||!o.geometry||inBeam23(o))return;
      if(o.userData&&(o.userData.gpaPlate23||o.userData.gpaPlate21||
         o.userData.gpaPlate22))return;
      if(o.material&&o.material.transparent)return;
      tmp.setFromObject(o);
      if(isFinite(tmp.min.y)&&tmp.max.y-tmp.min.y<4){
        bb.union(tmp);any=true;
      }
    });
    if(any&&isFinite(bb.min.y)){
      var sy=surf23(car.position.x,car.position.z);
      var bottom=bb.min.y;
      var wantY=car.position.y+(sy+0.02-bottom);
      /* only correct real sink/float, never fight stage22's
         offset or driving physics for centimetres */
      if((bottom<sy-0.04||bottom>sy+0.35)&&
         Math.abs(wantY-car.position.y)<2.5){
        car.position.y=wantY;
        diag.carGrounded23=(diag.carGrounded23||0)+1;
      }
      diag.fortuner23={
        type:car.userData&&car.userData.type,
        preview:!!isPreview,inScene:!!car.parent,
        bottom:Math.round((bottom+(car.position.y-
          (car.position.y)))*100)/100,
        surf:Math.round(sy*100)/100,
        height:Math.round((bb.max.y-bb.min.y)*100)/100,
        plates:plates23.length};
    }
    /* plates follow the body height after grounding */
    plates23.forEach(function(p,i){
      var spot=plateSpots23(L)[i];
      if(spot){p.position.y=spot.y;p.position.z=spot.z;}
    });
    return car;
  }catch(e){diag.carErr=String(e);return null;}
}
diag.fixCar23=fixCar23;
function fixProtected23(){
  try{
    var preview=null;
    try{if(window._fortunerPreview)preview=window._fortunerPreview.car;}
    catch(e){}
    protectedCars23().forEach(function(car){
      fixCar23(car,car===preview);});
  }catch(e){diag.protectErr=String(e);}
}
setInterval(fixProtected23,250);
try{
  if(typeof window.previewFortuner==='function'&&
     !window.previewFortuner._stage23){
    var _pf23=window.previewFortuner;
    var pf23=function(variant){
      var r=_pf23.apply(this,arguments);
      /* original failed (no clear space / still loading): try
         open spots all around the player ourselves */
      if(!window._fortunerPreview&&typeof spawnVehicle==='function'&&
         typeof player!=='undefined'&&player&&!driving()){
        var placed=false;
        for(var k=0;k<12&&!placed;k++){
          var ang=k/12*Math.PI*2,rad=k<6?8.5:11;
          var x=player.position.x+Math.sin(ang)*rad;
          var z=player.position.z+Math.cos(ang)*rad;
          var blocked=false;
          try{blocked=(typeof collides==='function')&&
            collides(x,z,null,null,null,2.6);}catch(e){}
          if(blocked)continue;
          var car=spawnVehicle(variant,x,z,false,null,ang+Math.PI);
          if(car&&car.userData&&car.userData.isFortunerGLB){
            window._fortunerPreview={car:car,variant:variant};
            var bar=$('fortPreviewBar');
            if(bar){
              var nm=$('fortPreviewName');
              if(nm)nm.textContent=variant+' — Rs 12,400,000';
              bar.style.display='flex';
            }
            if(typeof closePanel==='function')closePanel();
            toastSafe(variant+' — rotating preview. Tap Buy to own it, Close to stop.');
            placed=true;
            diag.previewPlaced23=variant;
          }
        }
      }
      fixProtected23();
      /* frame the preview: camera behind player, car in view */
      try{
        if(window._fortunerPreview&&typeof camera!=='undefined'&&camera&&
           typeof player!=='undefined'&&player){
          var pc=window._fortunerPreview.car;
          var yawTo=Math.atan2(pc.position.x-player.position.x,
                               pc.position.z-player.position.z);
          try{yaw=yawTo;}catch(e){}
          player.rotation.y=yawTo;
          camera.position.set(
            player.position.x-Math.sin(yawTo)*7,
            surf23(player.position.x,player.position.z)+4.2,
            player.position.z-Math.cos(yawTo)*7);
          camera.lookAt(pc.position.x,pc.position.y+1,pc.position.z);
          diag.previewFramed23=true;
        }
      }catch(e){diag.previewFrameErr=String(e);}
      setTimeout(fixProtected23,200);
      setTimeout(fixProtected23,600);
      return r;
    };
    pf23._stage23=true;window.previewFortuner=pf23;
    diag.previewWrapped=true;
  }
  if(typeof window.buyFortunerFromPreview==='function'&&
     !window.buyFortunerFromPreview._stage23){
    var _bf23=window.buyFortunerFromPreview;
    var bf23=function(){
      var r=_bf23.apply(this,arguments);
      fixProtected23();
      setTimeout(fixProtected23,300);
      setTimeout(fixProtected23,900);
      return r;
    };
    bf23._stage23=true;window.buyFortunerFromPreview=bf23;
    diag.buyPreviewWrapped=true;
  }
}catch(e){diag.previewWrapErr=String(e);}

/* ---------- character grounding + camera guard (every frame) ---- */
var playerBottom23=null,playerBottomAt=0;
function playerGround23(){
  try{
    if(typeof player==='undefined'||!player||driving()||
       window._burjRide||trip23||arrivalHold23)return;
    var w=null;
    try{if(typeof waterAt==='function')
      w=waterAt(player.position.x,player.position.z);}catch(e){}
    var vyv=0;try{vyv=(typeof vy!=='undefined')?vy:0;}catch(e){}
    if(player.rotation.x!==0||player.rotation.z!==0){
      player.rotation.x=0;player.rotation.z=0;
    }
    var gh=ground23(player.position.x,player.position.z);
    var sy=surf23(player.position.x,player.position.z);
    var onGround=!w&&vyv<=0.1&&player.position.y<=gh+0.35;
    if(onGround&&Math.abs(player.position.y-sy)>0.03){
      player.position.y=sy;
      diag.playerSeated23=(diag.playerSeated23||0)+1;
    }
    /* cached standing measurement: animated limbs must not
       change the offset and sink the body between frames */
    if(typeof THREE!=='undefined'&&
       (playerBottom23==null||Date.now()-playerBottomAt>20000)){
      var bb=new THREE.Box3().setFromObject(player);
      if(isFinite(bb.min.y)){
        playerBottom23=Math.round((bb.min.y-player.position.y)*100)/100;
        playerBottomAt=Date.now();
        diag.playerBottom23=playerBottom23;
      }
    }
    var fp=(typeof camMode!=='undefined'&&camMode===1);
    if(!fp&&!player.visible)player.visible=true;
    diag.playerSurf23=Math.round(sy*100)/100;
  }catch(e){diag.playerGroundErr=String(e);}
}
diag.playerGround23=playerGround23;
function guardCamera23(){
  try{
    if(typeof camera==='undefined'||!camera)return;
    if(camera.up&&(camera.up.x!==0||camera.up.y!==1||camera.up.z!==0))
      camera.up.set(0,1,0);
    if(camera.near>0.1||camera.far<1600){
      camera.near=Math.min(camera.near,0.1);
      camera.far=Math.max(camera.far,1600);
      camera.updateProjectionMatrix();
      diag.cameraFrustum23=camera.far;
    }
    if(!window._burjRide&&isFinite(camera.position.x)&&
       isFinite(camera.position.z)){
      var minY=cameraMinY23(surf23(camera.position.x,camera.position.z));
      if(camera.position.y<minY){
        camera.position.y=minY;
        diag.cameraClamped23=(diag.cameraClamped23||0)+1;
      }
    }
    /* no tilted horizon */
    var rz=clampRoll23(camera.rotation.z);
    if(rz!==camera.rotation.z){
      camera.rotation.z=rz;
      diag.cameraRollFixed23=(diag.cameraRollFixed23||0)+1;
    }
  }catch(e){diag.cameraGuardErr=String(e);}
}
diag.guardCamera23=guardCamera23;
function frameGuard23(){
  playerGround23();
  guardCamera23();
  requestAnimationFrame(frameGuard23);
}
try{requestAnimationFrame(frameGuard23);diag.frameGuard=true;}
catch(e){setInterval(function(){playerGround23();guardCamera23();},50);}
function seatCamera23(){
  try{
    if(typeof camera==='undefined'||!camera||
       typeof player==='undefined'||!player||driving())return;
    if(typeof camMode!=='undefined'&&camMode===1)return;
    var yawv=(typeof yaw!=='undefined')?yaw:player.rotation.y;
    var sy=surf23(player.position.x,player.position.z);
    camera.position.set(
      player.position.x-Math.sin(yawv)*9,
      Math.max(sy+3.8,player.position.y+3.8),
      player.position.z-Math.cos(yawv)*9);
    camera.up.set(0,1,0);
    camera.lookAt(player.position.x,player.position.y+1.05,
                  player.position.z);
    camera.rotation.z=0;
    diag.cameraSeated23=(diag.cameraSeated23||0)+1;
  }catch(e){diag.cameraSeatErr=String(e);}
}
try{
  if(typeof exitVehicle==='function'&&!exitVehicle._stage23){
    var _ev23=exitVehicle;
    var ev23=function(){
      var r=_ev23.apply(this,arguments);
      try{
        if(typeof player!=='undefined'&&player&&!driving()){
          player.visible=true;
          player.position.y=surf23(player.position.x,player.position.z);
          playerBottom23=null;
          playerGround23();seatCamera23();fixProtected23();
          setTimeout(function(){playerGround23();seatCamera23();},90);
          setTimeout(playerGround23,300);
          diag.exitSeated23=(diag.exitSeated23||0)+1;
        }
      }catch(e){diag.exitSeatErr=String(e);}
      return r;
    };
    ev23._stage23=true;exitVehicle=ev23;window.exitVehicle=ev23;
    diag.exitVehicleWrapped=true;
  }
  if(typeof enterVehicle==='function'&&!enterVehicle._stage23){
    var _en23=enterVehicle;
    var en23=function(){
      var r=_en23.apply(this,arguments);
      if(driving())fixCar23(inVehicle,false);
      return r;
    };
    en23._stage23=true;enterVehicle=en23;window.enterVehicle=en23;
    diag.enterVehicleWrapped=true;
  }
  if(typeof toggleCamView==='function'&&!toggleCamView._stage23){
    var _tc23=toggleCamView;
    var tc23=function(){
      var r=_tc23.apply(this,arguments);
      playerGround23();guardCamera23();
      if(!(typeof camMode!=='undefined'&&camMode===1)&&!driving()){
        if(typeof player!=='undefined'&&player)player.visible=true;
        seatCamera23();
      }
      return r;
    };
    tc23._stage23=true;toggleCamView=tc23;window.toggleCamView=tc23;
    diag.toggleCamWrapped=true;
  }
}catch(e){diag.tcErr=String(e);}

/* ---------- taxi: route first, charge quote, visible drive ------ */
var trip23=null,arrivalHold23=null;
function tripPill23(txt){
  var el=$('gpaTrip23');
  if(!el){
    el=document.createElement('div');el.id='gpaTrip23';
    document.body.appendChild(el);
  }
  if(txt){el.textContent=txt;el.style.display='block';}
  else el.style.display='none';
}
function buildTaxi23(){
  var g=new THREE.Group();g.name='gpa-taxi23';
  function box(w,h,d,color,x,y,z){
    var m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),
      new THREE.MeshLambertMaterial({color:color}));
    m.position.set(x,y,z);m.frustumCulled=false;g.add(m);return m;
  }
  box(1.85,0.62,4.5,0xf5b301,0,0.68,0);
  box(1.65,0.62,2.3,0xf5b301,0,1.28,-0.15);
  box(1.5,0.5,2.1,0x1f2937,0,1.3,-0.15);
  box(0.9,0.28,0.5,0x111827,0,1.74,-0.15);
  [[-0.82,1.45],[0.82,1.45],[-0.82,-1.45],[0.82,-1.45]]
  .forEach(function(w){
    var wheel=new THREE.Mesh(
      new THREE.CylinderGeometry(0.37,0.37,0.26,12),
      new THREE.MeshLambertMaterial({color:0x111827}));
    wheel.rotation.z=Math.PI/2;
    wheel.position.set(w[0],0.37,w[1]); /* tyre bottom = group y */
    wheel.frustumCulled=false;g.add(wheel);
  });
  if(typeof makeNameSprite==='function'){
    var sign=makeNameSprite('TAXI','#111827');
    sign.position.set(0,2.35,-0.15);sign.scale.set(2.4,0.7,1);
    sign.frustumCulled=false;g.add(sign);
  }
  g.userData={type:'Taxi',L:4.5,W:1.85,speed:0,gpaTaxi23:true};
  return g;
}
window.__gpaLocalTrip=function(place,rate,mode,quote){
  try{
    if(window.__gpaLocalTripActive||trip23||
       (typeof S!=='undefined'&&S&&S.trip)){
      toastSafe('Already travelling — wait for arrival');return;
    }
    if(typeof player==='undefined'||!player||
       typeof S==='undefined'||!S)return;
    var isSea=(place==='Sea View');
    var pos=isSea?seaPoint23():mazar23();
    var km=(quote&&quote.km!=null)?quote.km:canonicalKm23(pos.x,pos.z);
    var fare=(quote&&quote.fare!=null)?quote.fare:fare23(km,rate);
    if(Math.hypot(player.position.x-pos.x,player.position.z-pos.z)<8){
      toastSafe('You are already at '+place+' ('+km.toFixed(1)+' km)');
      return;
    }
    if(S.cash+S.bank<fare){
      toastSafe('Not enough money — fare Rs '+fare);return;
    }
    /* Sea View drop-off ON the road beside the promenade */
    var destX=pos.x,destZ=isSea?pos.z-10.5:pos.z;
    var pts=roadRoute23(destX,destZ);
    if(!pts){
      tripPill23('🚕 Finding road route to '+place+'…');
      var tries=0;
      var wait=setInterval(function(){
        tries++;
        var p2=roadRoute23(destX,destZ);
        if(p2){
          clearInterval(wait);tripPill23(null);
          window.__gpaLocalTrip(place,rate,mode,{km:km,fare:fare});
        }else if(tries>40){
          clearInterval(wait);tripPill23(null);
          toastSafe('Road route not ready — no fare charged, try again');
          diag.taxiNoRoute23=place;
        }
      },500);
      return;
    }
    var pay=Math.min(S.cash,fare);S.cash-=pay;S.bank-=(fare-pay);
    window.__gpaLocalTripActive={place:place,fare:fare,km:km,mode:mode};
    diag.quoteCharged23=fare;diag.quoteKm23=km;
    var ib=$('interact');if(ib)ib.style.display='none';
    var f=$('fullMap');if(f)f.classList.remove('open');
    var mp=$('mapPlaces');if(mp)mp.style.display='none';
    if(typeof closePanel==='function')closePanel();
    if(driving()&&typeof exitVehicle==='function')exitVehicle();
    buildSea23();
    var total=Math.max(1,routeLength23(pts));
    var durMs=Math.min(16000,Math.max(6000,total/28*1000));
    var taxi=null;
    if(typeof THREE!=='undefined'&&typeof scene!=='undefined'&&scene){
      taxi=buildTaxi23();
      var start=pointAlong23(pts,0);
      taxi.position.set(start.x,surf23(start.x,start.z)+0.03,start.z);
      taxi.rotation.y=start.yaw;
      taxi.visible=true;
      scene.add(taxi);
    }
    trip23={place:place,mode:mode,km:km,fare:fare,pts:pts,total:total,
      start:Date.now(),dur:durMs,taxi:taxi,destX:destX,destZ:destZ,
      isSea:isSea,gameMins:etaMins23(km)};
    player.visible=false;
    toastSafe(mode+' to '+place+' — '+km.toFixed(1)+
      ' km, fare Rs '+fare);
    tripPill23('🚕 '+mode+' → '+place+' • 0%');
    if(typeof updateHUD==='function')updateHUD();
    if(typeof persist==='function')persist();
    diag.tripStarted23={place:place,pts:pts.length,
      total:Math.round(total),fare:fare,km:km};
  }catch(e){
    window.__gpaLocalTripActive=null;trip23=null;
    tripPill23(null);diag.localErr=String(e);
  }
};
diag.localTrip23=true;
setInterval(function(){
  try{
    if(arrivalHold23){
      var moving=false;
      try{moving=(typeof joyVec!=='undefined'&&
        Math.hypot(joyVec.x,joyVec.y)>0.25)||
        (typeof keys!=='undefined'&&
         (keys.KeyW||keys.KeyA||keys.KeyS||keys.KeyD));}catch(e){}
      if(moving||Date.now()>arrivalHold23.until){
        arrivalHold23=null;
      }else if(typeof player!=='undefined'&&player&&!driving()){
        var a=arrivalHold23;
        if(Math.hypot(player.position.x-a.x,player.position.z-a.z)>1.5){
          player.position.x=a.x;player.position.z=a.z;
          diag.arrivalReheld23=(diag.arrivalReheld23||0)+1;
        }
        player.position.y=Math.max(player.position.y,a.y);
        player.visible=true;
        try{yaw=a.yaw;}catch(e){}
        player.rotation.y=a.yaw;
        player.rotation.x=0;player.rotation.z=0;
        if(typeof camera!=='undefined'&&camera){
          camera.position.set(a.x-Math.sin(a.yaw)*13,
            Math.max(a.y+5.4,surf23(a.x,a.z)+5.4),
            a.z-Math.cos(a.yaw)*13);
          camera.up.set(0,1,0);
          camera.lookAt(a.x+Math.sin(a.yaw)*34,a.y+0.6,
            a.z+Math.cos(a.yaw)*34);
          camera.rotation.z=0;
        }
      }
    }
    if(!trip23)return;
    var t=trip23,now=Date.now();
    var p=Math.min(1,(now-t.start)/t.dur);
    var eased=p<0.5?2*p*p:1-Math.pow(-2*p+2,2)/2;
    var at=pointAlong23(t.pts,eased*t.total);
    if(t.taxi){
      t.taxi.position.set(at.x,surf23(at.x,at.z)+0.03,at.z);
      t.taxi.rotation.y=at.yaw;
      t.taxi.rotation.x=0;t.taxi.rotation.z=0;
      t.taxi.visible=true;
    }
    if(typeof player!=='undefined'&&player){
      player.position.x=at.x;player.position.z=at.z;
      player.position.y=surf23(at.x,at.z)+0.6;
      player.visible=false;
    }
    if(typeof camera!=='undefined'&&camera){
      camera.position.set(at.x-Math.sin(at.yaw)*15,
        surf23(at.x,at.z)+6.8,at.z-Math.cos(at.yaw)*15);
      camera.up.set(0,1,0);
      camera.lookAt(at.x+Math.sin(at.yaw)*18,
        surf23(at.x,at.z)+1.2,at.z+Math.cos(at.yaw)*18);
      camera.rotation.z=0;
    }
    tripPill23('🚕 '+t.mode+' → '+t.place+' • '+
      Math.round(p*100)+'% • '+t.km.toFixed(1)+' km');
    diag.tripProgress23=Math.round(p*100);
    if(p<1)return;
    /* Sea View: stand on promenade facing sea (+z);
       Mazar: face the tomb (-z from forecourt) */
    var faceYaw=t.isSea?0:Math.PI;
    var sideX=t.isSea?t.destX+3.2:t.destX+3.2;
    var sideZ=t.isSea?seaPoint23().z+1.2:t.destZ;
    if(!t.isSea){
      var sideChosen=false;
      [[3.2,0],[-3.2,0],[0,3.4],[0,-3.4]].forEach(function(off){
        if(sideChosen)return;
        if(typeof collides==='function'&&
           collides(t.destX+off[0],t.destZ+off[1],null,null,player,0.55))
          return;
        sideX=t.destX+off[0];sideZ=t.destZ+off[1];sideChosen=true;
      });
    }
    var y=surf23(sideX,sideZ);
    if(t.taxi){
      t.taxi.position.set(t.destX,surf23(t.destX,t.destZ)+0.03,t.destZ);
      t.taxi.rotation.y=t.isSea?Math.PI/2:faceYaw;
      t.taxi.visible=true;
      var parked=t.taxi;
      setTimeout(function(){
        try{if(parked.parent)parked.parent.remove(parked);}catch(e){}
      },20000);
    }
    buildSea23();
    player.position.x=sideX;player.position.z=sideZ;
    player.position.y=y;player.visible=true;
    player.rotation.x=0;player.rotation.z=0;
    try{yaw=faceYaw;}catch(e){}
    player.rotation.y=faceYaw;
    playerBottom23=null;
    S.city='Karachi';S.x=sideX;S.z=sideZ;
    if(typeof clearDest==='function')clearDest(true);
    else try{dest=null;}catch(e){}
    routeBuiltKey23='';
    try{window.__gpaClockJump=true;
      S.gameMin=(S.gameMin+t.gameMins)%1440;}catch(e){}
    if(typeof updateSky==='function')updateSky();
    window.__gpaLocalTripActive=null;
    window.__gpaArrivedAt=Date.now();
    arrivalHold23={place:t.place,x:sideX,z:sideZ,y:y,yaw:faceYaw,
      until:Date.now()+3500};
    tripPill23(null);
    toastSafe('Arrived: '+t.place+' — fare Rs '+t.fare);
    if(typeof updateHUD==='function')updateHUD();
    if(typeof persist==='function')persist();
    diag.arrived23={place:t.place,x:Math.round(sideX),
      z:Math.round(sideZ),fare:t.fare};
    trip23=null;
  }catch(e){
    diag.tripErr=String(e);
    if(trip23&&Date.now()-trip23.start>trip23.dur+8000){
      window.__gpaLocalTripActive=null;trip23=null;tripPill23(null);
      if(typeof player!=='undefined'&&player)player.visible=true;
    }
  }
},50);
/* travel rows: same canonical km / fare / eta as pill + taxi */
try{
  if(typeof openTravel==='function'&&!openTravel._stage23){
    var _ot23=openTravel;
    var ot23=function(kind){
      var r=_ot23(kind);
      try{
        var pb=$('panelBody');
        if(pb&&kind!=='airport'&&typeof S!=='undefined'&&S&&
           S.city==='Karachi'&&typeof player!=='undefined'&&player){
          var sea=seaPoint23(),mz=mazar23();
          [['Sea View (Karachi)','Sea View',sea],
           ['Mazar-e-Quaid','Mazar-e-Quaid',mz]].forEach(function(row){
            var km=canonicalKm23(row[2].x,row[2].z);
            var fareT=fare23(km,40),fareB=fare23(km,5);
            var here=Math.hypot(player.position.x-row[2].x,
              player.position.z-row[2].z)<8;
            pb.querySelectorAll('.item').forEach(function(it){
              if(it.textContent.indexOf(row[0])<0)return;
              it.innerHTML='<b>'+row[0]+'</b><p>'+km.toFixed(1)+
                ' km • ~'+etaMins23(km)+' min'+
                (here?' • You are here ✓':'')+'</p>'+
                (here?'':'<button class="btnSmall" '+
                  'onclick="__gpaLocalTrip(\''+row[1]+'\',40,\'Taxi\','+
                  '{km:'+km+',fare:'+fareT+'})">Taxi Rs '+fareT+
                  '</button> <button class="btnSmall" '+
                  'onclick="__gpaLocalTrip(\''+row[1]+'\',5,\'Bus\','+
                  '{km:'+km+',fare:'+fareB+'})">Bus Rs '+fareB+
                  '</button>');
            });
          });
        }
      }catch(e){diag.travelRowErr=String(e);}
      return r;
    };
    ot23._stage23=true;openTravel=ot23;window.openTravel=ot23;
    diag.openTravelWrapped=true;
  }
}catch(e){diag.otErr=String(e);}

diag.ready=true;
})();
