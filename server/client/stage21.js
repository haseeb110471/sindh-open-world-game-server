/* GPA Sindh STAGE 21 (2026-12-16, Stage 20 playtest failures).
   PREPARED LOCALLY ONLY — do NOT push until boss says ready for the
   approval card. Bullets/P92 STAY. Loaded last, guarded, diag
   __gpaStage21. Outer wraps/guards only; earlier passes preserved.
   Root causes fixed here (not cosmetics):
   - White Fortuner invisible: earlier scene scans only excluded
     DIRECT children of vehicles, so nested GLB parts (roof/bonnet =
     "canopy", seat-height panels = "bench") were hidden/zero-scaled;
     buyVeh never set ownedByMe, so GARAGE/plate logic adopted any
     white Fortuner (incl. preview). Stage21 excludes every vehicle
     descendant, restores own-car children, adopts/marks the bought
     car, guarantees it is in the scene, whole, grounded, with
     exactly two readable GPA 786 plates. Showroom buy is wrapped:
     duplicate-charge guard, already-owned guard, clear success /
     failure banner, owned state annotated + persisted.
   - Headlight detached: stage20 beam was a world-space group synced
     on an 80 ms timer. Stage21 beam + spotlight are CHILDREN of the
     driven car, so they follow every frame by construction, start
     at the headlights and extend only forward.
   - Clock / ETA / km jump: stage2 hook already runs 1 game minute
     per 5 real seconds; stage21 guards against unflagged jumps and
     uses ONE eta (km at 40 km/h) for pill + taxi clock advance.
     km19 jumped (0.5 same-anchor <-> route km). Stage21 freezes a
     canonical total per destination and derives remaining km from
     the player's projection along the road polyline, smoothed.
   - Route line: own road-graph route only; a long straight segment
     (cross-country fallback) is rejected and the pill/map say
     "loading" instead of drawing a straight line. Ribbon + full
     map + minimap all draw the same pts.
   - Map: zoomMapAt re-anchored by screen-space correction (world
     point under centre/pointer stays put), Fit Pakistan, own
     recenter-on-player button, pan clamped to Pakistan bbox, drag
     never marks (click suppressor), tap marks once (stage20).
   - Canopy/foundations: instanced dims now include geometry size,
     dark-sheet test, city-building roofs restored from walls when
     earlier scans zero-scaled them, walls+roofs lifted together so
     bases sit flush, own foundation, old foundations hidden.
   - Benches/lamps: floating bench slabs get legs (and are re-shown
     if an earlier scan hid them), globes get poles, poles grounded.
   - Taxi: no charge until a real road route exists, visible taxi
     drives it with camera follow + progress, arrival beside the
     taxi facing Sea View/Mazar, fare exactly the quote.
   - Character: bbox-bottom seating at spawn/Sea View/EXIT/CAM,
     walking watchdog for joystick+keys. */
(function(){
'use strict';
var diag=window.__gpaStage21={version:1};
function $(id){try{return document.getElementById(id);}catch(e){return null;}}
function driving(){return typeof inVehicle!=='undefined'&&!!inVehicle;}
function mapOpen(){var f=$('fullMap');return !!(f&&f.classList.contains('open'));}
function toastSafe(m){try{if(typeof toast==='function')toast(m);}catch(e){}}
function seaPoint21(){
  if(window.__gpaSea19)return window.__gpaSea19;
  if(window.__gpaSea18)return window.__gpaSea18;
  if(window.__gpaSea17)return window.__gpaSea17;
  if(window.__gpaSea15)return window.__gpaSea15;
  return {x:-346,z:100};
}
function mazar21(){return {x:(67.0408-67.5)*900,z:(24.9-24.8754)*900+43};}
function surfY21(x,z){
  var y=0.11;
  try{if(window.__gpaStage20&&window.__gpaStage20.surfY20)
    y=Math.max(y,window.__gpaStage20.surfY20(x,z));}catch(e){}
  try{if(typeof groundH==='function')y=Math.max(y,groundH(x,z)||0);}catch(e){}
  var sea=seaPoint21();
  if(Math.abs(x-sea.x)<=48&&Math.abs(z-sea.z)<=7)y=Math.max(y,0.37);
  return y;
}
diag.surfY21=surfY21;

/* ---------- pure helpers (unit-tested in harness) --------------- */
function fmtClock21(mins){
  mins=((Math.floor(mins)%1440)+1440)%1440;
  var h=Math.floor(mins/60),m=mins%60,ap=h>=12?'PM':'AM';
  return (h%12===0?12:h%12)+':'+String(m).padStart(2,'0')+' '+ap;
}
/* 1 game minute per 5 real seconds; catch-up capped per check so a
   hang/tab-switch can never jump the clock. */
function clockAdvance21(value,elapsedMs){
  var step=Math.min(Math.max(elapsedMs,0),1500)/5000;
  var v=value+step,day=0;
  while(v>=1440){v-=1440;day++;}
  return {value:v,day:day};
}
function etaMins21(km){return Math.max(1,Math.round(km/40*60));}
function fare21(km,rate){return Math.max(50,Math.round(km*rate));}
function routeLength21(pts){
  var d=0;
  for(var i=1;i<pts.length;i++)
    d+=Math.hypot(pts[i].x-pts[i-1].x,pts[i].z-pts[i-1].z);
  return d;
}
function maxSegment21(pts){
  var m=0;
  for(var i=1;i<pts.length;i++)
    m=Math.max(m,Math.hypot(pts[i].x-pts[i-1].x,pts[i].z-pts[i-1].z));
  return m;
}
/* remaining length from the player's projection on the polyline */
function remainingLength21(pts,px,pz){
  var best=1e18,bestRem=routeLength21(pts),acc=0;
  for(var i=1;i<pts.length;i++){
    var ax=pts[i-1].x,az=pts[i-1].z,bx=pts[i].x,bz=pts[i].z;
    var dx=bx-ax,dz=bz-az,seg=Math.hypot(dx,dz);
    var t=seg?((px-ax)*dx+(pz-az)*dz)/(seg*seg):0;
    t=Math.max(0,Math.min(1,t));
    var qx=ax+dx*t,qz=az+dz*t;
    var d=Math.hypot(px-qx,pz-qz);
    if(d<best){best=d;bestRem=routeLength21(pts)-acc-seg*t;}
    acc+=seg;
  }
  return Math.max(0,bestRem);
}
function remainingKm21(totalKm,totalLen,remLen){
  if(!totalLen)return totalKm;
  var km=totalKm*Math.max(0,Math.min(1,remLen/totalLen));
  return Math.max(0.1,Math.min(totalKm,Math.round(km*10)/10));
}
/* displayed km moves at most one 0.1 step per tick: never jumps */
function smoothKm21(shown,target){
  if(shown==null)return target;
  var d=target-shown;
  if(Math.abs(d)<=0.1)return target;
  return Math.round((shown+(d>0?0.1:-0.1))*10)/10;
}
function pointAlong21(pts,dist){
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
/* dark thin broad sheet floating above the surface = canopy.
   lum: material luminance 0..1, or null when unknown. A light
   sheet (roof/sign) is not treated as canopy. */
function isCanopy21(sx,sy,sz,minY,surf,lum){
  if(minY<=surf+1.0)return false;
  if(lum!=null&&lum>0.55)return false;
  var dims=[sx,sy,sz].sort(function(a,b){return a-b;});
  return dims[0]<=1.35&&dims[1]>=1.6&&dims[2]>=3&&
         dims[0]<dims[2]*0.5;
}
function clampCentre21(cx,cz,bb,margin){
  return {x:Math.max(bb.x0-margin,Math.min(bb.x1+margin,cx)),
          z:Math.max(bb.z0-margin,Math.min(bb.z1+margin,cz))};
}
/* after changing zoom, shift mapOff so the anchored world point
   returns to the anchor pixel */
function zoomAnchorOff21(off,anchorPx,anchorPy,screenX,screenY){
  return {x:off.x+(anchorPx-screenX),y:off.y+(anchorPy-screenY)};
}
function benchAction21(sx,sy,sz,minY,surf){
  if(!(sx>=1.8&&sx<=4.5&&sz>=0.4&&sz<=1.6&&sy<=1.4))return 'none';
  if(minY<=surf+0.3)return 'none';
  return minY<=surf+0.95?'legs':'hide';
}
diag.pure={fmtClock21:fmtClock21,clockAdvance21:clockAdvance21,
  etaMins21:etaMins21,fare21:fare21,routeLength21:routeLength21,
  maxSegment21:maxSegment21,remainingLength21:remainingLength21,
  remainingKm21:remainingKm21,smoothKm21:smoothKm21,
  pointAlong21:pointAlong21,isCanopy21:isCanopy21,
  clampCentre21:clampCentre21,zoomAnchorOff21:zoomAnchorOff21,
  benchAction21:benchAction21};
diag.fmtClock21=fmtClock21;diag.etaMins21=etaMins21;
diag.fare21=fare21;diag.pointAlong21=pointAlong21;

/* ---------- CSS: only stage21 pill/garage/trip/banner ----------- */
try{
  var css=document.createElement('style');
  css.textContent=
   '#gpaNavPill,#gpaNavPill16,#gpaNavPill17,#gpaNavPill18,'+
   '#gpaNavPill19,#gpaNavPill20,#gpaGarage14,#gpaGarage16,'+
   '#gpaGarage17,#gpaGarage19,#gpaTrip20,#navHint'+
   '{display:none!important}'+
   '#gpaNavPill21{position:fixed;left:50%;transform:translateX(-50%);'+
     'top:64px;z-index:100006;background:rgba(10,18,28,.92);color:#fff;'+
     'border:1px solid #ffd21f;border-radius:999px;padding:7px 16px;'+
     'font:700 14px system-ui,sans-serif;display:none;'+
     'pointer-events:none;white-space:nowrap}'+
   '#gpaTrip21{position:fixed;left:50%;transform:translateX(-50%);'+
     'bottom:96px;z-index:100006;background:rgba(10,18,28,.94);'+
     'color:#fff;border:1px solid #ffd21f;border-radius:999px;'+
     'padding:8px 18px;font:700 14px system-ui,sans-serif;'+
     'display:none;pointer-events:none;white-space:nowrap}'+
   '#gpaGarage21{position:fixed;left:14px;bottom:120px;z-index:100006;'+
     'background:rgba(10,18,28,.95);color:#fff;border:1px solid #ffd21f;'+
     'border-radius:14px;padding:12px 14px;font:700 15px system-ui;'+
     'display:none;max-width:320px}'+
   '#gpaGarage21 button{margin:8px 6px 0 0;padding:10px 20px;'+
     'border-radius:10px;border:0;background:#16a34a;color:#fff;'+
     'font:700 15px system-ui}'+
   '#gpaGarage21 button.x{background:#334155}'+
   '#gpaBuy21{position:fixed;left:50%;transform:translateX(-50%);'+
     'top:108px;z-index:100007;background:rgba(10,18,28,.96);color:#fff;'+
     'border:2px solid #22c55e;border-radius:14px;padding:12px 18px;'+
     'font:700 15px system-ui,sans-serif;display:none;max-width:92vw;'+
     'text-align:center;pointer-events:none}'+
   '#gunPill{left:8px!important;top:76px!important;z-index:100003!important;'+
     'white-space:nowrap!important}'+
   '#btnCam{display:block!important;visibility:visible!important}';
  document.head.appendChild(css);diag.css=true;
}catch(e){diag.cssErr=String(e);}

/* ---------- clock guard: rate + no unflagged jumps -------------- */
var clock21={obj:null,expected:null,last:0,lastSeen:null};
function signedDiff21(a,b){
  var d=((a-b)%1440+1440)%1440;
  return d>720?d-1440:d;
}
setInterval(function(){
  try{
    if(typeof S==='undefined'||!S||S.gameMin==null){
      clock21.obj=null;clock21.expected=null;return;
    }
    var now=Date.now();
    if(clock21.obj!==S||clock21.expected==null){
      /* new save object: adopt its time, never fight the load */
      clock21.obj=S;clock21.expected=S.gameMin;
      clock21.last=now;clock21.lastSeen=S.gameMin;
      diag.clockAdopted21=S.gameMin;return;
    }
    var adv=clockAdvance21(clock21.expected,now-clock21.last);
    clock21.expected=adv.value;clock21.last=now;
    var explicit=window.__gpaClockJump||window.__gpaLocalTripActive||
      window._travelling||S.trip;
    var diff=signedDiff21(S.gameMin,Math.floor(clock21.expected));
    if(explicit&&Math.abs(diff)>1){
      clock21.expected=S.gameMin;diag.clockTravel21=S.gameMin;
    }else if(diff>=3||diff<=-3){
      /* unflagged jump (or unhooked 1s ticker racing ahead):
         pull back to the 5s-per-minute expectation. Stage2's
         setter accepts >10 corrections; a plain (unhooked)
         gameMin accepts any. Verify, and re-anchor only if the
         write was refused so we never fight every tick. */
      var want=Math.floor(clock21.expected)%1440;
      try{S.gameMin=want;}catch(e){}
      if(signedDiff21(S.gameMin,want)===0){
        diag.clockJumpFixed21=(diag.clockJumpFixed21||0)+1;
      }else{
        clock21.expected=S.gameMin;
        diag.clockReanchored21=(diag.clockReanchored21||0)+1;
      }
    }
    clock21.lastSeen=S.gameMin;
    var txt=fmtClock21(S.gameMin);
    var hc=$('hudClock');
    if(hc&&hc.textContent!==txt)hc.textContent=txt;
    diag.clock21=txt;
  }catch(e){diag.clockErr=String(e);}
},250);

/* ---------- road route + canonical km --------------------------- */
var route21={key:'',pts:null,at:0};
function roadRoute21(tx,tz){
  try{
    if(typeof player==='undefined'||!player)return null;
    var px=player.position.x,pz=player.position.z;
    var key=Math.round(px/10)+','+Math.round(pz/10)+'->'+
            Math.round(tx)+','+Math.round(tz);
    if(route21.key===key&&route21.pts)return route21.pts;
    if(!window._graph||typeof findRoute!=='function'){
      diag.routeWaiting21='graph';return null;
    }
    var path=findRoute(window._graph,px,pz,tx,tz);
    if(!path||path.length<2){diag.routeWaiting21='no-path';return null;}
    var pts=[{x:px,z:pz}].concat(path).concat([{x:tx,z:tz}]);
    var out=[pts[0]];
    for(var i=1;i<pts.length;i++)
      if(Math.hypot(pts[i].x-out[out.length-1].x,
                    pts[i].z-out[out.length-1].z)>1.5)out.push(pts[i]);
    if(out.length<2){diag.routeWaiting21='degenerate';return null;}
    /* reject cross-country straight fallback: one huge segment
       with almost no intermediate road nodes is not a road route */
    if(maxSegment21(out)>380&&out.length<6){
      diag.routeWaiting21='straight-rejected';return null;
    }
    route21={key:key,pts:out,at:Date.now()};
    diag.routePts21=out.length;diag.routeWaiting21=null;
    return out;
  }catch(e){diag.routeErr=String(e);return null;}
}
diag.roadRoute21=roadRoute21;
function anchorOf21(x,z){
  var sea=seaPoint21(),mz=mazar21();
  var ds=Math.hypot(x-sea.x,z-sea.z),dm=Math.hypot(x-mz.x,z-mz.z);
  if(ds<90&&ds<=dm)return 'Sea View';
  if(dm<110)return 'Mazar-e-Quaid';
  return null;
}
/* canonical total km from here to (x,z): stable for quotes */
function canonicalKm21(x,z){
  try{
    if(typeof player==='undefined'||!player)return 2.7;
    var a=anchorOf21(player.position.x,player.position.z),
        b=anchorOf21(x,z);
    if(a&&b&&a!==b)return 2.7;
    if(a&&b&&a===b)return 0.5;
    var pts=roadRoute21(x,z);
    if(pts&&pts.length>1)
      return Math.max(0.5,Math.round(routeLength21(pts)*0.05*10)/10);
    return Math.max(0.5,Math.round(
      Math.hypot(x-player.position.x,z-player.position.z)*0.05*1.18*10)/10);
  }catch(e){return 2.7;}
}
diag.km21fn=canonicalKm21;
var destFreeze21={key:'',totalKm:null,totalLen:0,shownKm:null,px:0,pz:0};
function destKm21(){
  /* returns {km,totalKm,pts} with frozen total + smoothed remaining */
  if(typeof dest==='undefined'||!dest||
     typeof player==='undefined'||!player)return null;
  var pts=roadRoute21(dest.x,dest.z);
  if(!pts)return null;
  var key=Math.round(dest.x)+','+Math.round(dest.z);
  var teleported=Math.hypot(player.position.x-destFreeze21.px,
                            player.position.z-destFreeze21.pz)>320;
  if(destFreeze21.key!==key||destFreeze21.totalKm==null||teleported){
    destFreeze21={key:key,totalKm:canonicalKm21(dest.x,dest.z),
      totalLen:Math.max(1,routeLength21(pts)),shownKm:null,
      px:player.position.x,pz:player.position.z};
  }
  destFreeze21.px=player.position.x;destFreeze21.pz=player.position.z;
  var rem=remainingLength21(pts,player.position.x,player.position.z);
  var target=remainingKm21(destFreeze21.totalKm,
                           destFreeze21.totalLen,rem);
  destFreeze21.shownKm=smoothKm21(destFreeze21.shownKm,target);
  return {km:destFreeze21.shownKm,totalKm:destFreeze21.totalKm,pts:pts};
}
diag.destKm21=destKm21;

/* ribbon in 3D */
function ribbonGeo21(pts,width,lift){
  var pos=[],idx=[];
  for(var i=0;i<pts.length;i++){
    var a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)];
    var dx=b.x-a.x,dz=b.z-a.z,L=Math.hypot(dx,dz)||1;
    dx/=L;dz/=L;
    var nx=-dz*width,nz=dx*width;
    var y=surfY21(pts[i].x,pts[i].z)+lift;
    pos.push(pts[i].x+nx,y,pts[i].z+nz,pts[i].x-nx,y,pts[i].z-nz);
    if(i>0){var k=(i-1)*2;idx.push(k,k+1,k+2,k+1,k+3,k+2);}
  }
  var g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setIndex(idx);
  return g;
}
var routeGroup21=null,routeBuiltKey21='';
function hideOldRoute21(){
  try{
    if(typeof scene==='undefined'||!scene)return;
    ['gpa-route20','gpa-route19'].forEach(function(n){
      var g=scene.getObjectByName(n);if(g)g.visible=false;});
  }catch(e){}
}
function applyRoute21(){
  try{
    hideOldRoute21();
    if(typeof dest==='undefined'||!dest||
       typeof player==='undefined'||!player){
      if(routeGroup21)routeGroup21.visible=false;
      return null;
    }
    var info=destKm21();
    if(!info){
      if(routeGroup21)routeGroup21.visible=false;
      return null;
    }
    var pts=info.pts;
    try{routeCache=pts;}catch(e){}
    if(typeof THREE==='undefined'||typeof scene==='undefined'||!scene)
      return pts;
    var key=route21.key+'|'+pts.length;
    if(routeGroup21&&routeBuiltKey21===key){
      routeGroup21.visible=true;return pts;
    }
    if(routeGroup21){
      scene.remove(routeGroup21);
      routeGroup21.traverse(function(o){
        if(o.geometry)o.geometry.dispose();
        if(o.material)o.material.dispose();
      });
    }
    routeGroup21=new THREE.Group();
    routeGroup21.name='gpa-route21';
    var casing=new THREE.Mesh(ribbonGeo21(pts,1.05,0.30),
      new THREE.MeshBasicMaterial({color:0x111827,side:THREE.DoubleSide,
        depthTest:false,transparent:true,opacity:0.85}));
    casing.renderOrder=997;casing.frustumCulled=false;
    var line=new THREE.Mesh(ribbonGeo21(pts,0.72,0.37),
      new THREE.MeshBasicMaterial({color:0xffd21f,side:THREE.DoubleSide,
        depthTest:false}));
    line.renderOrder=998;line.frustumCulled=false;
    routeGroup21.add(casing);routeGroup21.add(line);
    var beam=new THREE.Mesh(
      new THREE.CylinderGeometry(0.55,0.55,26,10,1,true),
      new THREE.MeshBasicMaterial({color:0xdc2626,transparent:true,
        opacity:0.55,side:THREE.DoubleSide,depthTest:false}));
    beam.position.set(dest.x,surfY21(dest.x,dest.z)+13,dest.z);
    beam.renderOrder=999;beam.frustumCulled=false;
    routeGroup21.add(beam);
    var pin=new THREE.Mesh(new THREE.SphereGeometry(1.15,12,10),
      new THREE.MeshBasicMaterial({color:0xdc2626,depthTest:false}));
    pin.position.set(dest.x,surfY21(dest.x,dest.z)+2.2,dest.z);
    pin.renderOrder=999;pin.frustumCulled=false;
    routeGroup21.add(pin);
    scene.add(routeGroup21);
    routeBuiltKey21=key;
    diag.routeBuilt21=(diag.routeBuilt21||0)+1;
    return pts;
  }catch(e){diag.ribbonErr=String(e);return null;}
}
diag.applyRoute21=applyRoute21;
try{
  if(typeof updateRoute==='function'&&!updateRoute._stage21){
    var ur21=function(){return applyRoute21();};
    ur21._stage21=true;updateRoute=ur21;window.updateRoute=ur21;
    diag.updateRouteWrapped=true;
  }
  if(typeof setDest==='function'&&!setDest._stage21){
    var _sd21=setDest;
    var sd21=function(x,z,name){
      route21={key:'',pts:null,at:0};routeBuiltKey21='';
      destFreeze21={key:'',totalKm:null,totalLen:0,shownKm:null,px:0,pz:0};
      var r=_sd21(x,z,name);
      applyRoute21();
      if(mapOpen()&&typeof drawMap==='function')drawMap();
      return r;
    };
    sd21._stage21=true;setDest=sd21;window.setDest=sd21;
    diag.setDestWrapped=true;
  }
  if(typeof clearDest==='function'&&!clearDest._stage21){
    var _cd21=clearDest;
    var cd21=function(){
      var r=_cd21.apply(this,arguments);
      if(routeGroup21)routeGroup21.visible=false;
      route21={key:'',pts:null,at:0};routeBuiltKey21='';
      destFreeze21={key:'',totalKm:null,totalLen:0,shownKm:null,px:0,pz:0};
      return r;
    };
    cd21._stage21=true;clearDest=cd21;window.clearDest=cd21;
    diag.clearDestWrapped=true;
  }
}catch(e){diag.urErr=String(e);}

/* one pill21 */
var pill21El=null;
setInterval(function(){
  try{
    if(!pill21El||!pill21El.parentNode){
      pill21El=document.createElement('div');pill21El.id='gpaNavPill21';
      document.body.appendChild(pill21El);
    }
    ['gpaNavPill','gpaNavPill16','gpaNavPill17','gpaNavPill18',
     'gpaNavPill19','gpaNavPill20','navHint'].forEach(function(id){
      var el=$(id);if(el)el.style.display='none';});
    if(typeof dest==='undefined'||!dest||
       typeof player==='undefined'||!player){
      pill21El.style.display='none';
      if(routeGroup21)routeGroup21.visible=false;
      return;
    }
    var pts=applyRoute21();
    var name=String(dest.name||dest.n||'Destination');
    if(!pts){
      pill21El.textContent='🧭 '+name+' — road route loading…';
      pill21El.style.display=mapOpen()?'none':'block';
      return;
    }
    var info=destKm21();
    var km=info?info.km:canonicalKm21(dest.x,dest.z);
    try{dest.km=km;}catch(e){}
    var want='🧭 '+name+' • '+km.toFixed(1)+' km • ~'+
             etaMins21(km)+' min';
    if(pill21El.textContent!==want)pill21El.textContent=want;
    pill21El.style.display=mapOpen()?'none':'block';
    diag.pillKm21=km;
  }catch(e){diag.pillErr=String(e);}
},400);

/* map + minimap: highways + same road route on top */
function drawRouteOnCanvas21(c,W,H,project){
  try{
    if(window.ROADS_NEW&&window.ROADS_NEW.highways){
      c.lineCap='round';c.lineJoin='round';
      [['rgba(17,24,39,.95)',3.4],['rgba(254,243,199,.95)',1.5]]
      .forEach(function(style){
        c.strokeStyle=style[0];c.lineWidth=style[1];
        window.ROADS_NEW.highways.forEach(function(run){
          c.beginPath();var pen=false;
          run.forEach(function(p){
            var s=project(p[0],p[1]);
            if(s[0]<-70||s[0]>W+70||s[1]<-70||s[1]>H+70){pen=false;return;}
            if(!pen){c.moveTo(s[0],s[1]);pen=true;}
            else c.lineTo(s[0],s[1]);
          });
          c.stroke();
        });
      });
    }
    if(typeof dest==='undefined'||!dest||
       typeof player==='undefined'||!player)return;
    var pts=roadRoute21(dest.x,dest.z);
    if(!pts){
      c.fillStyle='rgba(10,18,28,.9)';
      c.fillRect(W/2-110,10,220,26);
      c.fillStyle='#ffd21f';c.font='700 13px system-ui';
      c.textAlign='center';
      c.fillText('Road route loading…',W/2,27);
      c.textAlign='left';
      return;
    }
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
    diag.mapRoute21=(diag.mapRoute21||0)+1;
  }catch(e){diag.mapRouteErr=String(e);}
}
try{
  if(typeof drawMap==='function'&&!drawMap._stage21){
    var _dm21=drawMap;
    var dm21=function(){
      var r=_dm21.apply(this,arguments);
      try{
        var mc=$('mapCanvas');
        if(mc&&typeof mapWorldToScreen==='function'){
          var c=mc.getContext('2d');
          c.save();c.beginPath();c.rect(0,0,mc.width,mc.height);c.clip();
          drawRouteOnCanvas21(c,mc.width,mc.height,function(x,z){
            return mapWorldToScreen(x,z);});
          c.restore();
        }
      }catch(e){diag.dm21Err=String(e);}
      return r;
    };
    dm21._stage21=true;drawMap=dm21;window.drawMap=dm21;
    diag.drawMapWrapped=true;
  }
  if(typeof drawMinimap==='function'&&!drawMinimap._stage21){
    var _dmm21=drawMinimap;
    var dmm21=function(){
      var r=_dmm21.apply(this,arguments);
      try{
        var cv=$('minimap');
        if(cv&&typeof player!=='undefined'&&player){
          var c=cv.getContext('2d'),W=cv.width,H=cv.height,sc=0.30;
          var px=player.position.x,pz=player.position.z;
          c.save();c.beginPath();c.rect(0,0,W,H);c.clip();
          drawRouteOnCanvas21(c,W,H,function(x,z){
            return [W/2+(x-px)*sc,H/2+(z-pz)*sc];});
          c.restore();
        }
      }catch(e){diag.dmm21Err=String(e);}
      return r;
    };
    dmm21._stage21=true;drawMinimap=dmm21;window.drawMinimap=dmm21;
    diag.drawMinimapWrapped=true;
  }
}catch(e){diag.dmErr=String(e);}

/* ---------- own car: adopt, restore, plates, ground ------------- */
function ownCar21(){
  if(typeof vehicles3d==='undefined')return null;
  var own=null;
  vehicles3d.forEach(function(v){
    if(v.userData&&v.userData.ownedByMe&&!own)own=v;});
  if(own)return own;
  /* adopt: a non-traffic, non-preview car matching S.vehicles */
  try{
    if(typeof S!=='undefined'&&S&&S.vehicles&&S.vehicles.length){
      var want=S.vehicles[S.vehicles.length-1];
      var cand=null;
      vehicles3d.forEach(function(v){
        if(!v.userData||v.userData.traffic)return;
        if(window._fortunerPreview&&window._fortunerPreview.car===v)
          return;
        if(v.userData.type===want)cand=v;
      });
      if(cand){
        cand.userData.ownedByMe=true;
        cand.userData.ownerName=S.name||'Player';
        diag.carAdopted21=want;
        return cand;
      }
    }
  }catch(e){}
  return null;
}
diag.ownCar21=ownCar21;
function plateTexture21(){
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
function isBeamRemnant21(o){
  if(o.userData&&(o.userData.gpaBeam21))return false;
  if(o.userData&&(o.userData.gpaBeam19||o.userData.gpaBeam20||
     o.userData.gpaBeam18||o.userData.gpaBeam17))return true;
  var gt=(o.geometry&&o.geometry.type)||'';
  return !!(o.isMesh&&o.material&&o.material.transparent&&
    (gt.indexOf('Circle')>=0||gt.indexOf('Cone')>=0));
}
function fixCar21(){
  try{
    var car=ownCar21();
    if(!car||typeof THREE==='undefined')return null;
    if(typeof scene!=='undefined'&&scene&&!car.parent){
      scene.add(car);diag.carReadded21=(diag.carReadded21||0)+1;
    }
    /* exactly one owned car */
    if(typeof vehicles3d!=='undefined')
      vehicles3d.forEach(function(v){
        if(v!==car&&v.userData&&v.userData.ownedByMe){
          v.userData.ownedByMe=false;
          diag.carDupUnmarked21=(diag.carDupUnmarked21||0)+1;
        }});
    car.visible=true;
    if(Math.abs(car.scale.x)<0.5||Math.abs(car.scale.x)>2)
      car.scale.set(1,1,1);
    var speed=Math.abs((car.userData&&car.userData.speed)||0);
    if(speed<3){car.rotation.x=0;car.rotation.z=0;}
    var dead=[];
    car.traverse(function(o){
      o.frustumCulled=false;
      if(o.userData&&o.userData.gpaBeam21)return;
      if(isBeamRemnant21(o)){o.visible=false;return;}
      if(o!==car)o.visible=true;   /* undo earlier scan hiding */
      if(o.userData&&(o.userData.gpaPlate18||o.userData.gpaPlate19||
         o.userData.gpaPlate20))dead.push(o);
      else if(o.isMesh&&o.material&&o.material.map&&o.geometry&&
              (o.geometry.type||'').indexOf('Plane')>=0&&
              !o.userData.gpaPlate21&&
              Math.abs(o.position.z)>1.8&&
              o.geometry.parameters&&
              o.geometry.parameters.width>0.3&&
              o.geometry.parameters.width<1.05&&
              o.geometry.parameters.height<0.4)dead.push(o);
    });
    dead.forEach(function(o){if(o.parent)o.parent.remove(o);});
    if(dead.length)diag.oldPlatesRemoved21=
      (diag.oldPlatesRemoved21||0)+dead.length;
    if(car.userData){car.userData.gpaPlate18=true;
      car.userData.gpaPlate19=true;}
    var plates=0;
    car.traverse(function(o){
      if(o.userData&&o.userData.gpaPlate21)plates++;});
    if(plates!==2){
      var old=[];
      car.traverse(function(o){
        if(o.userData&&o.userData.gpaPlate21)old.push(o);});
      old.forEach(function(o){if(o.parent)o.parent.remove(o);});
      var L=(car.userData&&car.userData.L)||5.09;
      var tex=plateTexture21();
      [1,-1].forEach(function(side){
        var plate=new THREE.Mesh(
          new THREE.PlaneGeometry(1.0,0.27),
          new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide}));
        plate.position.set(0,0.55,side*(L/2+0.13));
        if(side<0)plate.rotation.y=Math.PI;
        plate.renderOrder=999;plate.frustumCulled=false;
        plate.userData.gpaPlate21=true;
        car.add(plate);
      });
      diag.plate21='two readable GPA 786 plates';
    }
    /* tyres on surface: bbox over solid parts only */
    var bb=new THREE.Box3(),tmp=new THREE.Box3(),any=false;
    car.traverse(function(o){
      if(!o.isMesh||!o.geometry)return;
      if(o.userData&&(o.userData.gpaPlate21||o.userData.gpaBeam21))
        return;
      if(o.material&&o.material.transparent)return;
      tmp.setFromObject(o);
      if(isFinite(tmp.min.y)){bb.union(tmp);any=true;}
    });
    if(any&&isFinite(bb.min.y)){
      var sy=surfY21(car.position.x,car.position.z);
      if(speed<3&&Math.abs(bb.min.y-(sy+0.01))>0.04){
        car.position.y+=(sy+0.01-bb.min.y);
        diag.carGrounded21=(diag.carGrounded21||0)+1;
      }
      diag.fortunerBBox21={
        h:Math.round((bb.max.y-bb.min.y)*100)/100,
        bottom:Math.round(bb.min.y*100)/100,
        surf:Math.round(sy*100)/100,
        type:car.userData&&car.userData.type,
        inScene:!!car.parent,visible:car.visible};
    }
    return car;
  }catch(e){diag.carErr=String(e);return null;}
}
diag.fixCar21=fixCar21;
setInterval(fixCar21,700);

/* bring own car beside player (GARAGE + DRIVE + after buy) */
function bringCarBeside21(){
  try{
    var car=ownCar21();
    if(!car){
      /* owned in save but not spawned: spawn via stage4 helper */
      if(typeof S!=='undefined'&&S&&S.vehicles&&S.vehicles.length&&
         typeof window.__gpaGarageSpawn==='function'&&!driving()){
        window.__gpaGarageSpawn();
        car=ownCar21();
      }
      if(!car)return false;
    }
    if(typeof player==='undefined'||!player||driving())return false;
    var d=Math.hypot(car.position.x-player.position.x,
                     car.position.z-player.position.z);
    if(d<=9){fixCar21();return true;}
    var yawv=(typeof yaw!=='undefined')?yaw:player.rotation.y;
    var spots=[];
    [0,0.6,-0.6,1.2,-1.2,1.8,-1.8,2.6,-2.6,Math.PI].forEach(function(off){
      [7.5,9,6].forEach(function(dist){
        spots.push([player.position.x+Math.sin(yawv+off)*dist,
                    player.position.z+Math.cos(yawv+off)*dist]);
      });
    });
    for(var i=0;i<spots.length;i++){
      var x=spots[i][0],z=spots[i][1];
      if(typeof waterAt==='function'&&waterAt(x,z))continue;
      if(typeof collides==='function'&&
         collides(x,z,player.position.x,player.position.z,car,1.4))
        continue;
      car.position.x=x;car.position.z=z;
      car.rotation.set(0,Math.atan2(player.position.x-x,
        player.position.z-z),0);
      car.position.y=surfY21(x,z);
      if(car.userData)car.userData.speed=0;
      car.visible=true;
      fixCar21();
      diag.garageBrought21={from:Math.round(d),
        to:Math.round(Math.hypot(x-player.position.x,
                                 z-player.position.z))};
      return true;
    }
    diag.garageNoSpot21=(diag.garageNoSpot21||0)+1;
    return false;
  }catch(e){diag.garageErr=String(e);return false;}
}
diag.bringCarBeside21=bringCarBeside21;

/* GARAGE panel21: one panel, true state */
var garage21Open=false,garage21El=null;
function ensureGarage21(){
  if(garage21El&&garage21El.parentNode)return garage21El;
  var d=document.createElement('div');d.id='gpaGarage21';
  d.innerHTML='<div>🚗 Garage — your car</div>'+
    '<div id="gpaGarageTxt21" style="font-weight:500;font-size:13px;'+
    'opacity:.92"></div>'+
    '<button id="gpaGarageDrive21">DRIVE</button>'+
    '<button class="x" id="gpaGarageClose21">Close</button>';
  document.body.appendChild(d);garage21El=d;
  d.querySelector('#gpaGarageClose21').addEventListener('click',
    function(){garage21Open=false;d.style.display='none';});
  d.querySelector('#gpaGarageDrive21').addEventListener('click',
    function(){
      bringCarBeside21();
      var car=ownCar21();
      if(!car||typeof player==='undefined'||!player){
        toastSafe('Garage: no car yet — buy one in Showroom');
        return;
      }
      var rot=car.rotation.y;
      player.position.x=car.position.x+Math.cos(rot)*2.6;
      player.position.z=car.position.z-Math.sin(rot)*2.6;
      player.position.y=surfY21(player.position.x,player.position.z);
      player.visible=true;
      if(typeof enterVehicle==='function')enterVehicle();
      if(driving()&&inVehicle===car){
        garage21Open=false;d.style.display='none';
        diag.garageDrive21=true;
      }else{
        /* enterVehicle picks nearest; if it took another car or
           none, say so honestly instead of faking DRIVE */
        toastSafe('Your car is beside you — tap DRIVE again');
        diag.garageDriveRetry21=(diag.garageDriveRetry21||0)+1;
      }
    });
  return d;
}
function updateGarage21(){
  try{
    var d=ensureGarage21();
    var old=$('gpaGarage19');if(old)old.style.display='none';
    if(!garage21Open||driving()||mapOpen()){
      d.style.display='none';return;
    }
    d.style.display='block';
    var t=$('gpaGarageTxt21');if(!t)return;
    var car=ownCar21();
    if(!car){
      t.textContent=(typeof S!=='undefined'&&S&&S.vehicles&&
        S.vehicles.length)?
        'Bringing your '+S.vehicles[S.vehicles.length-1]+' to you…':
        'No car yet — buy one in Showroom (MENU).';
      return;
    }
    var dist=(typeof player!=='undefined'&&player)?
      Math.hypot(car.position.x-player.position.x,
                 car.position.z-player.position.z):0;
    var name=(car.userData&&car.userData.type)||'Your car';
    t.textContent=dist<=9?
      name+' beside you ('+Math.round(dist)+' m), plate GPA 786. Tap DRIVE.':
      name+' is '+Math.round(dist)+' m away — bringing it beside you…';
    diag.garageDist21=Math.round(dist);
    diag.garageVisible21=d.style.display!=='none';
  }catch(e){diag.garageUiErr=String(e);}
}
function showGarage21(){
  garage21Open=true;
  bringCarBeside21();
  updateGarage21();
}
diag.showGarage21=showGarage21;
try{
  document.addEventListener('pointerdown',function(ev){
    try{
      var t=(ev.target&&ev.target.textContent||'').toUpperCase();
      if(t.indexOf('GARAGE')>=0&&t.indexOf('DRIVE')<0&&
         ev.target.id!=='gpaGarageDrive21'){
        showGarage21();
        setTimeout(showGarage21,600);
      }
    }catch(e){}
  },true);
}catch(e){}
setInterval(function(){
  if(garage21Open){
    if(!driving())bringCarBeside21();
    updateGarage21();
  }
},600);

/* ---------- showroom buy: feedback, no duplicate charge --------- */
var buyBanner21El=null,buyBannerUntil21=0;
function buyBanner21(msg,ok){
  try{
    if(!buyBanner21El||!buyBanner21El.parentNode){
      buyBanner21El=document.createElement('div');
      buyBanner21El.id='gpaBuy21';
      document.body.appendChild(buyBanner21El);
    }
    buyBanner21El.textContent=msg;
    buyBanner21El.style.borderColor=ok?'#22c55e':'#ef4444';
    buyBanner21El.style.display='block';
    buyBannerUntil21=Date.now()+7000;
    diag.buyBanner21=msg;
  }catch(e){}
}
setInterval(function(){
  if(buyBanner21El&&Date.now()>buyBannerUntil21)
    buyBanner21El.style.display='none';
},500);
function annotateShowroom21(){
  try{
    var pb=$('panelBody');
    if(!pb||typeof S==='undefined'||!S||!S.vehicles)return;
    pb.querySelectorAll('.item').forEach(function(it){
      var owned=S.vehicles.some(function(n){
        return it.textContent.indexOf(n)>=0;});
      if(!owned)return;
      it.querySelectorAll('button').forEach(function(b){
        if(b.textContent.trim()==='Buy'){
          b.textContent='Owned ✓';
          b.disabled=true;b.style.opacity='0.65';
        }
      });
    });
  }catch(e){}
}
try{
  if(typeof openShowroom==='function'&&!openShowroom._stage21){
    var _os21=openShowroom;
    var os21=function(){
      var r=_os21.apply(this,arguments);
      annotateShowroom21();
      setTimeout(annotateShowroom21,300);
      return r;
    };
    os21._stage21=true;openShowroom=os21;window.openShowroom=os21;
    diag.openShowroomWrapped=true;
  }
}catch(e){diag.osErr=String(e);}
var lastBuy21={name:'',at:0};
try{
  if(typeof window.buyVeh==='function'&&!window.buyVeh._stage21){
    var _bv21=window.buyVeh;
    var bv21=function(name,price){
      var now=Date.now();
      if(lastBuy21.name===name&&now-lastBuy21.at<1800){
        buyBanner21('⏳ Purchase already processing — no second charge',true);
        diag.buyDupBlocked21=(diag.buyDupBlocked21||0)+1;
        return;
      }
      if(typeof S!=='undefined'&&S&&S.vehicles&&
         S.vehicles.indexOf(name)>=0&&/Fortuner/.test(name)){
        buyBanner21('✅ Already owned: '+name+
          ' — plate GPA 786, use GARAGE / DRIVE',true);
        diag.buyAlreadyOwned21=name;
        return;
      }
      lastBuy21={name:name,at:now};
      var beforeVeh=(typeof S!=='undefined'&&S&&S.vehicles)?
        S.vehicles.length:0;
      var beforeCars=(typeof vehicles3d!=='undefined')?
        vehicles3d.slice():[];
      var beforeMoney=(typeof S!=='undefined'&&S)?
        (S.cash+S.bank):0;
      var r=_bv21(name,price);
      var afterVeh=(typeof S!=='undefined'&&S&&S.vehicles)?
        S.vehicles.length:0;
      if(afterVeh>beforeVeh){
        /* adopt the newly spawned car as owned */
        if(typeof vehicles3d!=='undefined'){
          var fresh=null;
          vehicles3d.forEach(function(v){
            if(beforeCars.indexOf(v)<0&&v.userData&&
               v.userData.type===name)fresh=v;});
          if(fresh){
            vehicles3d.forEach(function(v){
              if(v.userData)v.userData.ownedByMe=(v===fresh);});
            fresh.userData.ownerName=S.name||'Player';
          }
        }
        if(typeof persist==='function')persist();
        if(typeof updateHUD==='function')updateHUD();
        annotateShowroom21();
        bringCarBeside21();fixCar21();
        buyBanner21('✅ Bought: '+name+
          ' — delivered beside you, plate GPA 786. GARAGE → DRIVE',true);
        diag.buySuccess21=name;
        showGarage21();
      }else{
        var money=(typeof S!=='undefined'&&S)?(S.cash+S.bank):0;
        var why=(price&&money<price&&beforeMoney<price)?
          'not enough money (need Rs '+Number(price).toLocaleString()+')':
          'model still loading — wait a moment, then tap Buy once';
        buyBanner21('❌ Not bought: '+name+' — '+why+
          '. No money was charged.',false);
        diag.buyFailed21=name+': '+why;
        lastBuy21={name:'',at:0};
      }
      return r;
    };
    bv21._stage21=true;window.buyVeh=bv21;
    diag.buyVehWrapped=true;
  }
}catch(e){diag.buyErr=String(e);}

/* ---------- headlight: child of the car, forward only ----------- */
var beam21={group:null,car:null,spot:null};
function beamTexture21(){
  var cv=document.createElement('canvas');cv.width=64;cv.height=128;
  var c=cv.getContext('2d');
  var gr=c.createLinearGradient(0,128,0,0);
  gr.addColorStop(0,'rgba(255,240,180,0.85)');
  gr.addColorStop(1,'rgba(255,240,180,0)');
  c.fillStyle=gr;c.fillRect(0,0,64,128);
  var tex=new THREE.CanvasTexture(cv);tex.needsUpdate=true;
  return tex;
}
function ensureBeam21(car){
  if(typeof THREE==='undefined'||!car)return false;
  if(beam21.group&&beam21.car===car&&beam21.group.parent===car)
    return true;
  if(beam21.group&&beam21.group.parent)
    beam21.group.parent.remove(beam21.group);
  var L=(car.userData&&car.userData.L)||5.09;
  var g=new THREE.Group();g.name='gpa-beam21';
  g.userData.gpaBeam21=true;
  var tex=beamTexture21();
  [-0.62,0.62].forEach(function(off){
    var pool=new THREE.Mesh(new THREE.PlaneGeometry(2.2,15),
      new THREE.MeshBasicMaterial({map:tex,transparent:true,
        opacity:0.42,depthWrite:false,side:THREE.DoubleSide}));
    pool.rotation.x=-Math.PI/2;
    /* local +z = car forward; pool starts at headlight, ends ahead */
    pool.position.set(off,0.24,L/2+7.5);
    pool.renderOrder=996;pool.frustumCulled=false;
    pool.userData.gpaBeam21=true;
    g.add(pool);
  });
  var spot=new THREE.SpotLight(0xfff3c4,260,80,0.46,0.55,1);
  spot.position.set(0,1.05,L/2+0.25);
  spot.userData.gpaBeam21=true;
  g.add(spot);
  spot.target.position.set(0,0.15,L/2+30);
  spot.target.userData.gpaBeam21=true;
  g.add(spot.target);
  car.add(g);
  beam21={group:g,car:car,spot:spot};
  diag.beamParented21=true;
  return true;
}
function hideOldBeams21(){
  try{
    if(typeof scene==='undefined'||!scene)return;
    ['gpa-beam19','gpa-beam20'].forEach(function(n){
      var g=scene.getObjectByName(n);if(g)g.visible=false;});
  }catch(e){}
}
function beamTick21(){
  try{
    var on=driving()&&inVehicle.userData.lightsOn!==false;
    if(!on){
      if(beam21.group)beam21.group.visible=false;
      diag.beam21=false;return;
    }
    if(!ensureBeam21(inVehicle))return;
    beam21.group.visible=true;
    if(beam21.spot){
      beam21.spot.visible=true;
      beam21.spot.target.updateMatrixWorld();
    }
    var L=(inVehicle.userData&&inVehicle.userData.L)||5.09;
    diag.beam21={parented:true,forwardFrom:Math.round(L/2*10)/10,
      forwardTo:Math.round((L/2+15)*10)/10};
  }catch(e){diag.beamErr=String(e);}
}
(function beamLoop21(){
  try{requestAnimationFrame(beamLoop21);}catch(e){}
  beamTick21();
})();
setInterval(hideOldBeams21,1500);

/* ---------- foundations / canopy / benches / lamps -------------- */
function lum21(o){
  try{
    var m=o.material;
    if(Array.isArray(m))m=m[0];
    if(m&&m.color)
      return 0.2126*m.color.r+0.7152*m.color.g+0.0722*m.color.b;
  }catch(e){}
  return null;
}
function baseDims21(o){
  try{
    var p=o.geometry&&o.geometry.parameters;
    if(p){
      var w=p.width!=null?p.width:(p.radiusTop!=null?p.radiusTop*2:
            (p.radius!=null?p.radius*2:null));
      var h=p.height!=null?p.height:(p.radius!=null?p.radius*2:null);
      var d=p.depth!=null?p.depth:(p.radiusTop!=null?p.radiusTop*2:
            (p.radius!=null?p.radius*2:null));
      if(w!=null&&h!=null&&d!=null)return [w,h,d];
    }
    if(o.geometry){
      if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
      var bb=o.geometry.boundingBox;
      if(bb)return [bb.max.x-bb.min.x,bb.max.y-bb.min.y,
                    bb.max.z-bb.min.z];
    }
  }catch(e){}
  return [1,1,1];
}
function footprintMax21(cx,cz,rot,L,W,margin){
  var s=Math.sin(rot),c=Math.cos(rot),max=-1e9;
  var hl=L/2+(margin||0),hw=W/2+(margin||0);
  for(var ix=-2;ix<=2;ix++)for(var iz=-2;iz<=2;iz++){
    var lx=ix*hw/2,lz=iz*hl/2;
    var y=surfY21(cx+lx*c+lz*s,cz-lx*s+lz*c);
    if(y>max)max=y;
  }
  return max;
}
var bldKey21={};
function foundation21(g){
  try{
    if(!g||typeof THREE==='undefined')return;
    var walls=null,roofs=null;
    g.children.forEach(function(o){
      if(o.isInstancedMesh&&o.userData&&
         /gpaFoundation(1[4-9]|20)/.test(JSON.stringify(o.userData)))
        o.visible=false;
      else if(o.isInstancedMesh&&!(o.userData&&o.userData.gpaFoundation21)){
        if(!walls)walls=o;else if(!roofs)roofs=o;
      }
    });
    if(!walls)return;
    var key=g.name+'|'+walls.count;
    if(bldKey21[g.name]===key){
      if(roofs){
        var rm=new THREE.Matrix4(),rp=new THREE.Vector3(),
            rq=new THREE.Quaternion(),rs=new THREE.Vector3();
        var wm=new THREE.Matrix4(),wp2=new THREE.Vector3(),
            wq=new THREE.Quaternion(),ws=new THREE.Vector3();
        var fixed=false;
        for(var ri=0;ri<Math.min(roofs.count,walls.count);ri++){
          roofs.getMatrixAt(ri,rm);rm.decompose(rp,rq,rs);
          if(Math.abs(rs.x)>=0.01&&Math.abs(rs.z)>=0.01)continue;
          walls.getMatrixAt(ri,wm);wm.decompose(wp2,wq,ws);
          rm.compose(new THREE.Vector3(wp2.x,
            wp2.y+Math.abs(ws.y)/2+0.18,wp2.z),wq,
            new THREE.Vector3(Math.abs(ws.x)+0.5,0.36,
                              Math.abs(ws.z)+0.5));
          roofs.setMatrixAt(ri,rm);fixed=true;
          diag.roofsRestored21=(diag.roofsRestored21||0)+1;
        }
        if(fixed)roofs.instanceMatrix.needsUpdate=true;
      }
      return;
    }
    g.children.forEach(function(o){
      if(o.userData&&o.userData.gpaFoundation21)o.visible=false;});
    var m4=new THREE.Matrix4(),pos=new THREE.Vector3(),
        quat=new THREE.Quaternion(),scl=new THREE.Vector3();
    var m4r=new THREE.Matrix4(),posr=new THREE.Vector3(),
        quatr=new THREE.Quaternion(),sclr=new THREE.Vector3();
    var found=new THREE.InstancedMesh(
      new THREE.BoxGeometry(1,1,1),
      new THREE.MeshLambertMaterial({color:0x8f8271}),walls.count);
    var wallsChanged=false,roofsChanged=false,roofsRestored=0;
    for(var i=0;i<walls.count;i++){
      walls.getMatrixAt(i,m4);m4.decompose(pos,quat,scl);
      var rot=Math.atan2(2*(quat.w*quat.y+quat.x*quat.z),
        1-2*(quat.y*quat.y+quat.z*quat.z));
      var fp=footprintMax21(pos.x,pos.z,rot,
                            Math.abs(scl.z),Math.abs(scl.x),1.6);
      var base=pos.y-Math.abs(scl.y)/2;
      var delta=(fp+0.02)-base;
      if(Math.abs(delta)>0.05&&delta>-1.5&&delta<2.5){
        pos.y+=delta;
        m4.compose(pos,quat,scl);
        walls.setMatrixAt(i,m4);wallsChanged=true;
        base=fp+0.02;
      }
      if(roofs&&i<roofs.count){
        roofs.getMatrixAt(i,m4r);m4r.decompose(posr,quatr,sclr);
        if(Math.abs(sclr.x)<0.01||Math.abs(sclr.z)<0.01){
          /* roof zero-scaled by an earlier canopy scan: restore
             it from its wall (same instance index) */
          var top=pos.y+Math.abs(scl.y)/2;
          m4r.compose(new THREE.Vector3(pos.x,top+0.18,pos.z),quat,
            new THREE.Vector3(Math.abs(scl.x)+0.5,0.36,
                              Math.abs(scl.z)+0.5));
          roofs.setMatrixAt(i,m4r);roofsChanged=true;roofsRestored++;
        }else if(wallsChanged&&Math.abs(delta)>0.05){
          posr.y+=delta;
          m4r.compose(posr,quatr,sclr);
          roofs.setMatrixAt(i,m4r);roofsChanged=true;
        }
      }
      var fTop=fp+0.02,fBot=fp-5,fh=fTop-fBot;
      m4.compose(new THREE.Vector3(pos.x,fBot+fh/2,pos.z),quat,
        new THREE.Vector3(Math.abs(scl.x)+2.0,fh,Math.abs(scl.z)+2.0));
      found.setMatrixAt(i,m4);
    }
    if(wallsChanged)walls.instanceMatrix.needsUpdate=true;
    if(roofsChanged)roofs.instanceMatrix.needsUpdate=true;
    found.instanceMatrix.needsUpdate=true;
    found.userData.gpaFoundation21=true;
    found.frustumCulled=false;
    g.add(found);bldKey21[g.name]=key;
    diag.foundations21=(diag.foundations21||0)+walls.count;
    if(roofsRestored)diag.roofsRestored21=
      (diag.roofsRestored21||0)+roofsRestored;
  }catch(e){diag.bldErr=String(e);}
}
var furnitureFixed21={};
function addLegs21(o,bb,surf){
  try{
    if(furnitureFixed21[o.uuid])return;
    furnitureFixed21[o.uuid]=true;
    var cx=(bb.min.x+bb.max.x)/2,cz=(bb.min.z+bb.max.z)/2;
    var sx=bb.max.x-bb.min.x,sz=bb.max.z-bb.min.z;
    var legH=Math.max(0.1,bb.min.y-surf);
    [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(function(q){
      var leg=new THREE.Mesh(new THREE.BoxGeometry(0.14,legH,0.14),
        new THREE.MeshLambertMaterial({color:0x6b543a}));
      leg.position.set(cx+q[0]*(sx/2-0.18),surf+legH/2,
        cz+q[1]*(Math.max(sz,0.5)/2-0.12));
      leg.userData.gpaFurniture21=true;
      scene.add(leg);
    });
    o.visible=true;
    diag.benchLegs21=(diag.benchLegs21||0)+1;
  }catch(e){diag.legErr=String(e);}
}
function addPole21(o,bb,surf){
  try{
    if(furnitureFixed21[o.uuid])return;
    furnitureFixed21[o.uuid]=true;
    var cx=(bb.min.x+bb.max.x)/2,cz=(bb.min.z+bb.max.z)/2;
    var h=Math.max(0.2,bb.min.y-surf);
    var pole=new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.11,h,6),
      new THREE.MeshLambertMaterial({color:0x3a4149}));
    pole.position.set(cx,surf+h/2,cz);
    pole.userData.gpaFurniture21=true;
    scene.add(pole);
    o.visible=true;
    diag.lampPoles21=(diag.lampPoles21||0)+1;
  }catch(e){diag.poleErr=String(e);}
}
function inExcludedTree21(o){
  var p=o;
  while(p){
    if(p===player)return true;
    if(p.userData&&(p.userData.gpaBeam21||p.userData.gpaRoute21||
       p.userData.gpaFurniture21||p.userData.gpaFoundation21||
       p.userData.ownedByMe||p.userData.traffic||
       p.userData.type))return true;
    if(p.name&&(p.name.indexOf('gpa-')===0||
       p.name.indexOf('city-buildings-')===0))return true;
    p=p.parent;
  }
  return false;
}
function sceneScan21(){
  try{
    if(typeof scene==='undefined'||!scene||typeof THREE==='undefined'||
       typeof player==='undefined'||!player)return;
    scene.traverse(function(o){
      if(o.isGroup&&o.name&&o.name.indexOf('city-buildings-')===0&&
         o.visible)foundation21(o);
    });
    var px=player.position.x,pz=player.position.z,sea=seaPoint21();
    var poles=[];
    scene.traverse(function(o){
      if(!o.isMesh||o.isInstancedMesh||!o.visible||!o.geometry)return;
      if(inExcludedTree21(o))return;
      var wp=new THREE.Vector3();o.getWorldPosition(wp);
      if(Math.hypot(wp.x-px,wp.z-pz)>170)return;
      var bb=new THREE.Box3().setFromObject(o);
      if(!isFinite(bb.min.x))return;
      var sx=bb.max.x-bb.min.x,sz=bb.max.z-bb.min.z,
          sy=bb.max.y-bb.min.y;
      if(sx<=0.9&&sz<=0.9&&sy>=2.2)
        poles.push({x:wp.x,z:wp.z,top:bb.max.y});
    });
    scene.traverse(function(o){
      if(!o.isMesh||!o.geometry)return;
      if(inExcludedTree21(o))return;
      if(o.userData&&(o.userData.gpaSea19||o.userData.gpaBeam20||
         o.userData.gpaFoundation20))return;
      var wp=new THREE.Vector3();o.getWorldPosition(wp);
      if(Math.hypot(wp.x-px,wp.z-pz)>170&&
         Math.hypot(wp.x-sea.x,wp.z-sea.z)>100)return;
      if(o.isInstancedMesh){
        var bd=baseDims21(o),lum=lum21(o);
        var m4=new THREE.Matrix4(),pos=new THREE.Vector3(),
            quat=new THREE.Quaternion(),scl=new THREE.Vector3();
        var changed=false;
        for(var i=0;i<o.count;i++){
          o.getMatrixAt(i,m4);m4.decompose(pos,quat,scl);
          if(Math.abs(scl.x)<0.01)continue;
          if(Math.hypot(pos.x-px,pos.z-pz)>190)continue;
          var dx=Math.abs(scl.x)*bd[0],dy=Math.abs(scl.y)*bd[1],
              dz=Math.abs(scl.z)*bd[2];
          if(isCanopy21(dx,dy,dz,pos.y-dy/2,surfY21(pos.x,pos.z),lum)){
            m4.compose(pos,quat,new THREE.Vector3(0.001,0.001,0.001));
            o.setMatrixAt(i,m4);changed=true;
            diag.canopyInst21=(diag.canopyInst21||0)+1;
          }
        }
        if(changed)o.instanceMatrix.needsUpdate=true;
        return;
      }
      var bb=new THREE.Box3().setFromObject(o);
      if(!isFinite(bb.min.x))return;
      var sx=bb.max.x-bb.min.x,sz=bb.max.z-bb.min.z,
          sy=bb.max.y-bb.min.y,surf=surfY21(wp.x,wp.z);
      if(sx>90||sz>90)return;
      var bd2=baseDims21(o);
      var ld=[Math.abs(bd2[0]*o.scale.x),Math.abs(bd2[1]*o.scale.y),
              Math.abs(bd2[2]*o.scale.z)];
      if(o.visible&&
         (isCanopy21(sx,sy,sz,bb.min.y,surf,lum21(o))||
          isCanopy21(ld[0],ld[1],ld[2],bb.min.y,surf,lum21(o)))){
        o.visible=false;
        diag.canopyHidden21=(diag.canopyHidden21||0)+1;return;
      }
      var ba=benchAction21(sx,sy,sz,bb.min.y,surf);
      if(ba==='legs'){addLegs21(o,bb,surf);return;}
      if(ba==='hide'&&o.visible){
        o.visible=false;
        diag.benchHidden21=(diag.benchHidden21||0)+1;return;
      }
      if(o.visible&&sx<=0.9&&sz<=0.9&&sy>=2.2&&
         bb.min.y>surf+0.3&&o.parent===scene){
        o.position.y-=(bb.min.y-surf);
        diag.poleGrounded21=(diag.poleGrounded21||0)+1;
      }
      if((o.geometry.type||'').indexOf('Sphere')>=0&&sx<=1&&
         bb.min.y>surf+1.5&&!(o.material&&o.material.transparent)){
        var supported=poles.some(function(pl){
          return Math.hypot(pl.x-wp.x,pl.z-wp.z)<1.2&&
                 Math.abs(pl.top-bb.min.y)<1.2;});
        if(!supported)addPole21(o,bb,surf);
      }
    });
  }catch(e){diag.scanErr=String(e);}
}
setInterval(sceneScan21,1500);

/* ---------- taxi: route first, charge quote, visible drive ------ */
var trip21=null,arrivalHold21=null;
function tripPill21(txt){
  var el=$('gpaTrip21');
  if(!el){
    el=document.createElement('div');el.id='gpaTrip21';
    document.body.appendChild(el);
  }
  if(txt){el.textContent=txt;el.style.display='block';}
  else el.style.display='none';
}
function buildTaxi21(){
  var g=new THREE.Group();g.name='gpa-taxi21';
  function box(w,h,d,color,x,y,z){
    var m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),
      new THREE.MeshLambertMaterial({color:color}));
    m.position.set(x,y,z);m.frustumCulled=false;g.add(m);return m;
  }
  box(1.85,0.62,4.5,0xf5b301,0,0.62,0);
  box(1.65,0.62,2.3,0xf5b301,0,1.22,-0.15);
  box(1.5,0.5,2.1,0x1f2937,0,1.24,-0.15);
  box(0.9,0.28,0.5,0x111827,0,1.68,-0.15);
  [[-0.82,1.45],[0.82,1.45],[-0.82,-1.45],[0.82,-1.45]]
  .forEach(function(w){
    var wheel=new THREE.Mesh(
      new THREE.CylinderGeometry(0.36,0.36,0.26,12),
      new THREE.MeshLambertMaterial({color:0x111827}));
    wheel.rotation.z=Math.PI/2;
    wheel.position.set(w[0],0.36,w[1]);
    wheel.frustumCulled=false;g.add(wheel);
  });
  if(typeof makeNameSprite==='function'){
    var sign=makeNameSprite('TAXI','#111827');
    sign.position.set(0,2.25,-0.15);sign.scale.set(2.4,0.7,1);
    g.add(sign);
  }
  g.userData={type:'Taxi',L:4.5,W:1.85,speed:0,gpaTaxi21:true};
  return g;
}
window.__gpaLocalTrip=function(place,rate,mode,quote){
  try{
    if(window.__gpaLocalTripActive||trip21||
       (typeof S!=='undefined'&&S&&S.trip)){
      toastSafe('Already travelling — wait for arrival');return;
    }
    if(typeof player==='undefined'||!player||
       typeof S==='undefined'||!S)return;
    var isSea=(place==='Sea View');
    var pos=isSea?seaPoint21():mazar21();
    var km=(quote&&quote.km!=null)?quote.km:canonicalKm21(pos.x,pos.z);
    var fare=(quote&&quote.fare!=null)?quote.fare:fare21(km,rate);
    if(Math.hypot(player.position.x-pos.x,player.position.z-pos.z)<8){
      toastSafe('You are already at '+place+' ('+km.toFixed(1)+' km)');
      return;
    }
    if(S.cash+S.bank<fare){
      toastSafe('Not enough money — fare Rs '+fare);return;
    }
    var destX=pos.x,destZ=isSea?pos.z-2:pos.z;
    /* route BEFORE charging: never charge for a teleport */
    route21={key:'',pts:null,at:0};
    var pts=roadRoute21(destX,destZ);
    if(!pts){
      tripPill21('🚕 Finding road route to '+place+'…');
      var tries=0;
      var wait=setInterval(function(){
        tries++;
        var p2=roadRoute21(destX,destZ);
        if(p2){
          clearInterval(wait);tripPill21(null);
          window.__gpaLocalTrip(place,rate,mode,{km:km,fare:fare});
        }else if(tries>15){
          clearInterval(wait);tripPill21(null);
          toastSafe('Road route not ready — no fare charged, try again');
          diag.taxiNoRoute21=place;
        }
      },400);
      return;
    }
    var pay=Math.min(S.cash,fare);S.cash-=pay;S.bank-=(fare-pay);
    window.__gpaLocalTripActive={place:place,fare:fare,km:km,mode:mode};
    diag.quoteCharged21=fare;diag.quoteKm21=km;
    var ib=$('interact');if(ib)ib.style.display='none';
    var f=$('fullMap');if(f)f.classList.remove('open');
    var mp=$('mapPlaces');if(mp)mp.style.display='none';
    if(typeof closePanel==='function')closePanel();
    if(driving()&&typeof exitVehicle==='function')exitVehicle();
    var total=Math.max(1,routeLength21(pts));
    var durMs=Math.min(16000,Math.max(6000,total/28*1000));
    var taxi=null;
    if(typeof THREE!=='undefined'&&typeof scene!=='undefined'&&scene){
      taxi=buildTaxi21();
      var start=pointAlong21(pts,0);
      taxi.position.set(start.x,surfY21(start.x,start.z),start.z);
      taxi.rotation.y=start.yaw;
      taxi.visible=true;
      scene.add(taxi);
    }
    trip21={place:place,mode:mode,km:km,fare:fare,pts:pts,total:total,
      start:Date.now(),dur:durMs,taxi:taxi,destX:destX,destZ:destZ,
      isSea:isSea,gameMins:etaMins21(km)};
    player.visible=false;
    toastSafe(mode+' to '+place+' — '+km.toFixed(1)+
      ' km, fare Rs '+fare);
    tripPill21('🚕 '+mode+' → '+place+' • 0%');
    if(typeof updateHUD==='function')updateHUD();
    if(typeof persist==='function')persist();
    diag.tripStarted21={place:place,pts:pts.length,
      total:Math.round(total),fare:fare,km:km};
  }catch(e){
    window.__gpaLocalTripActive=null;trip21=null;
    tripPill21(null);diag.localErr=String(e);
  }
};
diag.localTrip21=true;
setInterval(function(){
  try{
    if(arrivalHold21){
      var moving=false;
      try{moving=(typeof joyVec!=='undefined'&&
        Math.hypot(joyVec.x,joyVec.y)>0.25)||
        (typeof keys!=='undefined'&&
         (keys.KeyW||keys.KeyA||keys.KeyS||keys.KeyD));}catch(e){}
      if(moving||Date.now()>arrivalHold21.until){
        arrivalHold21=null;
      }else if(typeof player!=='undefined'&&player&&!driving()){
        var a=arrivalHold21;
        if(Math.hypot(player.position.x-a.x,player.position.z-a.z)>1.5){
          player.position.x=a.x;player.position.z=a.z;
          diag.arrivalReheld21=(diag.arrivalReheld21||0)+1;
        }
        player.position.y=Math.max(player.position.y,a.y);
        player.visible=true;
        try{yaw=a.yaw;}catch(e){}
        player.rotation.y=a.yaw;
        if(typeof camera!=='undefined'&&camera){
          camera.position.set(a.x-Math.sin(a.yaw)*13,a.y+5.2,
            a.z-Math.cos(a.yaw)*13);
          camera.lookAt(a.x+Math.sin(a.yaw)*30,a.y+0.8,
            a.z+Math.cos(a.yaw)*30);
        }
      }
    }
    if(!trip21)return;
    var t=trip21,now=Date.now();
    var p=Math.min(1,(now-t.start)/t.dur);
    var eased=p<0.5?2*p*p:1-Math.pow(-2*p+2,2)/2;
    var at=pointAlong21(t.pts,eased*t.total);
    if(t.taxi){
      t.taxi.position.set(at.x,surfY21(at.x,at.z),at.z);
      t.taxi.rotation.y=at.yaw;
      t.taxi.visible=true;
    }
    if(typeof player!=='undefined'&&player){
      player.position.x=at.x;player.position.z=at.z;
      player.position.y=surfY21(at.x,at.z)+0.6;
      player.visible=false;
    }
    if(typeof camera!=='undefined'&&camera){
      camera.position.set(at.x-Math.sin(at.yaw)*15,
        surfY21(at.x,at.z)+6.5,at.z-Math.cos(at.yaw)*15);
      camera.lookAt(at.x+Math.sin(at.yaw)*18,
        surfY21(at.x,at.z)+1.2,at.z+Math.cos(at.yaw)*18);
    }
    tripPill21('🚕 '+t.mode+' → '+t.place+' • '+
      Math.round(p*100)+'% • '+t.km.toFixed(1)+' km');
    diag.tripProgress21=Math.round(p*100);
    if(p<1)return;
    var faceYaw=t.isSea?0:Math.PI;
    /* step out BESIDE the taxi, on a clear spot */
    var sideX=t.destX+3.2,sideZ=t.destZ,sideChosen=false;
    [[3.2,0],[-3.2,0],[0,3.4],[0,-3.4]].forEach(function(off){
      if(sideChosen)return;
      if(typeof collides==='function'&&
         collides(t.destX+off[0],t.destZ+off[1],null,null,player,0.55))
        return;
      sideX=t.destX+off[0];sideZ=t.destZ+off[1];sideChosen=true;
    });
    var y=Math.max(0.37,surfY21(sideX,sideZ));
    if(t.taxi){
      t.taxi.position.set(t.destX,surfY21(t.destX,t.destZ),t.destZ);
      t.taxi.rotation.y=faceYaw;
      t.taxi.visible=true;
      var parked=t.taxi;
      setTimeout(function(){
        try{if(parked.parent)parked.parent.remove(parked);}catch(e){}
      },20000);
    }
    player.position.x=sideX;player.position.z=sideZ;
    player.position.y=y;player.visible=true;
    try{yaw=faceYaw;}catch(e){}
    player.rotation.y=faceYaw;
    S.city='Karachi';S.x=sideX;S.z=sideZ;
    if(typeof clearDest==='function')clearDest(true);
    else try{dest=null;}catch(e){}
    route21={key:'',pts:null,at:0};routeBuiltKey21='';
    try{window.__gpaClockJump=true;
      S.gameMin=(S.gameMin+t.gameMins)%1440;}catch(e){}
    if(typeof updateSky==='function')updateSky();
    window.__gpaLocalTripActive=null;
    window.__gpaArrivedAt=Date.now();
    arrivalHold21={place:t.place,x:sideX,z:sideZ,y:y,yaw:faceYaw,
      until:Date.now()+3000};
    tripPill21(null);
    toastSafe('Arrived: '+t.place+' — fare Rs '+t.fare);
    if(typeof updateHUD==='function')updateHUD();
    if(typeof persist==='function')persist();
    diag.arrived21={place:t.place,x:Math.round(sideX),
      z:Math.round(sideZ),fare:t.fare};
    trip21=null;
  }catch(e){
    diag.tripErr=String(e);
    if(trip21&&Date.now()-trip21.start>trip21.dur+8000){
      window.__gpaLocalTripActive=null;trip21=null;tripPill21(null);
      if(typeof player!=='undefined'&&player)player.visible=true;
    }
  }
},50);
/* travel rows: same canonical km / fare / eta as pill + taxi */
try{
  if(typeof openTravel==='function'&&!openTravel._stage21){
    var _ot21=openTravel;
    var ot21=function(kind){
      var r=_ot21(kind);
      try{
        var pb=$('panelBody');
        if(pb&&kind!=='airport'&&typeof S!=='undefined'&&S&&
           S.city==='Karachi'&&typeof player!=='undefined'&&player){
          var sea=seaPoint21(),mz=mazar21();
          [['Sea View (Karachi)','Sea View',sea],
           ['Mazar-e-Quaid','Mazar-e-Quaid',mz]].forEach(function(row){
            var km=canonicalKm21(row[2].x,row[2].z);
            var fareT=fare21(km,40),fareB=fare21(km,5);
            var here=Math.hypot(player.position.x-row[2].x,
              player.position.z-row[2].z)<8;
            pb.querySelectorAll('.item').forEach(function(it){
              if(it.textContent.indexOf(row[0])<0)return;
              it.innerHTML='<b>'+row[0]+'</b><p>'+km.toFixed(1)+
                ' km • ~'+etaMins21(km)+' min'+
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
    ot21._stage21=true;openTravel=ot21;window.openTravel=ot21;
    diag.openTravelWrapped=true;
  }
}catch(e){diag.otErr=String(e);}

/* ---------- map: anchored zoom, fit, recenter, bounds ----------- */
var pakBB21=null;
function buildBB21(){
  try{
    if(!window.PAK_BOUNDARIES)return false;
    var x0=1e18,z0=1e18,x1=-1e18,z1=-1e18;
    window.PAK_BOUNDARIES.forEach(function(p){
      p.rings.forEach(function(r){r.forEach(function(q){
        var x=(q[0]-67.5)*900,z=(24.9-q[1])*900;
        if(x<x0)x0=x;if(z<z0)z0=z;if(x>x1)x1=x;if(z>z1)z1=z;
      });});
    });
    pakBB21={x0:x0,z0:z0,x1:x1,z1:z1};
    diag.pakBB21=[Math.round(x0),Math.round(z0),
                  Math.round(x1),Math.round(z1)];
    return true;
  }catch(e){return false;}
}
function clampMap21(){
  try{
    if(!pakBB21)buildBB21();
    var mc=$('mapCanvas');
    if(!pakBB21||!mc||typeof mapScreenToWorld!=='function'||
       typeof mapScale!=='function'||typeof mapOff==='undefined')
      return false;
    var cxPx=(typeof mapCx==='function')?mapCx():mc.width/2;
    var centre=mapScreenToWorld(cxPx,mc.height/2);
    var cl=clampCentre21(centre.x,centre.z,pakBB21,120);
    if(cl.x===centre.x&&cl.z===centre.z)return false;
    var sc=mapScale();
    mapOff.x+=(centre.x-cl.x)*sc;
    mapOff.y+=(centre.z-cl.z)*sc;
    diag.mapClamped21=(diag.mapClamped21||0)+1;
    return true;
  }catch(e){diag.mapClampErr=String(e);return false;}
}
diag.clampMap21=clampMap21;
try{
  if(typeof zoomMapAt==='function'&&!zoomMapAt._stage21){
    var zm21=function(factor,px,py){
      try{
        var mc=$('mapCanvas');
        if(!mc||typeof mapScreenToWorld!=='function'||
           typeof mapWorldToScreen!=='function')return;
        if(px==null){px=(typeof mapCx==='function')?mapCx():mc.width/2;
                     py=mc.height/2;}
        var w=mapScreenToWorld(px,py);
        mapZoom=Math.min(45,Math.max(0.9,mapZoom*factor));
        var s=mapWorldToScreen(w.x,w.z);
        var off=zoomAnchorOff21(mapOff,px,py,s[0],s[1]);
        mapOff.x=off.x;mapOff.y=off.y;
        clampMap21();
        if(typeof drawMap==='function')drawMap();
        diag.mapZoom21=(diag.mapZoom21||0)+1;
      }catch(e){diag.zoomErr=String(e);}
    };
    zm21._stage21=true;zoomMapAt=zm21;window.zoomMapAt=zm21;
    diag.zoomMapAtWrapped=true;
  }
}catch(e){diag.zmErr=String(e);}
function recenterMap21(){
  try{
    var mc=$('mapCanvas');
    if(!mc||typeof player==='undefined'||!player||
       typeof mapWorldToScreen!=='function')return false;
    var tx=(typeof mapCx==='function')?mapCx():mc.width/2;
    var ty=mc.height/2;
    var s=mapWorldToScreen(player.position.x,player.position.z);
    mapOff.x+=(tx-s[0]);mapOff.y+=(ty-s[1]);
    clampMap21();
    if(typeof drawMap==='function')drawMap();
    diag.mapRecenter21=(diag.mapRecenter21||0)+1;
    return true;
  }catch(e){diag.recenterErr=String(e);return false;}
}
diag.recenterMap21=recenterMap21;
function fitMap21(){
  try{
    mapZoom=1;mapOff.x=0;mapOff.y=0;
    clampMap21();
    if(typeof drawMap==='function')drawMap();
    diag.mapFit21=(diag.mapFit21||0)+1;
  }catch(e){diag.fitErr=String(e);}
}
diag.fitMap21=fitMap21;
/* drag never marks: own tracker + click suppressor (stage20 owns
   the pan/tap handling; this only vetoes the trailing click) */
var mapDrag21={downX:0,downY:0,moved:false,suppressUntil:0};
setInterval(function(){
  try{
    if(mapOpen()&&clampMap21()&&typeof drawMap==='function')drawMap();
    var mc=$('mapCanvas');
    if(mc&&!mc._stage21){
      mc._stage21=true;
      mc.addEventListener('pointerdown',function(ev){
        mapDrag21.downX=ev.clientX;mapDrag21.downY=ev.clientY;
        mapDrag21.moved=false;
      },true);
      mc.addEventListener('pointermove',function(ev){
        if(Math.hypot(ev.clientX-mapDrag21.downX,
                      ev.clientY-mapDrag21.downY)>6)
          mapDrag21.moved=true;
      },true);
      mc.addEventListener('pointerup',function(){
        if(mapDrag21.moved)
          mapDrag21.suppressUntil=Date.now()+500;
      },true);
      mc.addEventListener('click',function(ev){
        if(Date.now()<mapDrag21.suppressUntil){
          ev.stopPropagation();ev.preventDefault();
          diag.mapDragNoMark21=(diag.mapDragNoMark21||0)+1;
        }
      },true);
      diag.mapDragGuard21=true;
    }
    /* replace Fit/zoom buttons once to drop stacked old handlers */
    [['mapFit',fitMap21,'Fit Pakistan'],
     ['mapZoomIn',function(){zoomMapAt(1.4);},null],
     ['mapZoomOut',function(){zoomMapAt(1/1.4);},null]
    ].forEach(function(row){
      var b=$(row[0]);
      if(b&&!b._stage21&&b.parentNode){
        var nb=b.cloneNode(true);
        nb._stage21=true;nb._stage20=true;nb._stage19=true;
        nb._stage18=true;nb._stage17=true;
        if(row[2])nb.textContent=row[2];
        b.parentNode.replaceChild(nb,b);
        nb.addEventListener('click',function(ev){
          ev.stopPropagation();ev.preventDefault();row[1]();
        },true);
        diag.mapBtn21=(diag.mapBtn21||0)+1;
      }
    });
    var header=$('mapHeader');
    if(header&&!$('mapRecenter21')){
      var rb=document.createElement('button');
      rb.className='btnSmall';rb.id='mapRecenter21';
      rb.textContent='◎ Player';
      rb.title='Recenter on player';
      rb.addEventListener('click',function(ev){
        ev.stopPropagation();ev.preventDefault();recenterMap21();
      },true);
      header.appendChild(rb);
      diag.mapRecenterBtn21=true;
    }
  }catch(e){diag.mapCtlErr=String(e);}
},400);

/* ---------- character ground / walk / CAM / camera -------------- */
function playerGround21(){
  try{
    if(typeof player==='undefined'||!player||driving()||
       window._burjRide||trip21||arrivalHold21)return;
    var w=null;
    try{if(typeof waterAt==='function')
      w=waterAt(player.position.x,player.position.z);}catch(e){}
    var vyv=0;try{vyv=(typeof vy!=='undefined')?vy:0;}catch(e){}
    if(w||vyv>0.1)return;
    var sy=surfY21(player.position.x,player.position.z);
    if(player.position.y<sy)player.position.y=sy;
    if(typeof THREE!=='undefined'){
      var bb=new THREE.Box3().setFromObject(player);
      if(isFinite(bb.min.y)&&bb.min.y<sy-0.02){
        player.position.y+=Math.min(1.2,sy-bb.min.y);
        diag.playerBBoxLift21=(diag.playerBBoxLift21||0)+1;
        bb=new THREE.Box3().setFromObject(player);
      }
      diag.playerBottom21=isFinite(bb.min.y)?
        Math.round(bb.min.y*100)/100:null;
      diag.playerSurf21=Math.round(sy*100)/100;
    }
    var fp=(typeof camMode!=='undefined'&&camMode===1);
    if(!fp)player.visible=true;
  }catch(e){diag.playerGroundErr=String(e);}
}
diag.playerGround21=playerGround21;
setInterval(playerGround21,140);
/* walking watchdog: input held but no translation = stuck */
var walk21={x:0,z:0,at:0};
setInterval(function(){
  try{
    if(typeof player==='undefined'||!player||driving()||trip21||
       arrivalHold21||window._travelling)return;
    var jx=0,jy=0;
    try{if(typeof joyVec!=='undefined'){jx=joyVec.x;jy=joyVec.y;}}catch(e){}
    var kf=0,ks=0;
    try{if(typeof keys!=='undefined'){
      if(keys.KeyW)kf+=1;if(keys.KeyS)kf-=1;
      if(keys.KeyA)ks+=1;if(keys.KeyD)ks-=1;
    }}catch(e){}
    var fwd=kf+(jy<-0.2?1:(jy>0.2?-1:0));
    var side=ks+(jx<-0.3?1:(jx>0.3?-1:0));
    if(!fwd&&!side){walk21.at=0;return;}
    var now=Date.now();
    if(!walk21.at){
      walk21.at=now;walk21.x=player.position.x;
      walk21.z=player.position.z;return;
    }
    if(now-walk21.at<650)return;
    var moved=Math.hypot(player.position.x-walk21.x,
                         player.position.z-walk21.z);
    walk21.at=now;walk21.x=player.position.x;walk21.z=player.position.z;
    if(moved>=0.35)return;
    var yawv=(typeof yaw!=='undefined')?yaw:player.rotation.y;
    var dir=Math.atan2(
      Math.sin(yawv)*fwd+Math.cos(yawv)*side,
      Math.cos(yawv)*fwd-Math.sin(yawv)*side);
    var offs=[0,0.7,-0.7,1.4,-1.4,2.2,-2.2];
    for(var i=0;i<offs.length;i++){
      var a=dir+offs[i];
      var nx=player.position.x+Math.sin(a)*1.8;
      var nz=player.position.z+Math.cos(a)*1.8;
      if(typeof waterAt==='function'&&waterAt(nx,nz))continue;
      if(typeof collides==='function'&&
         collides(nx,nz,player.position.x,player.position.z,
                  player,0.55))continue;
      player.position.x=nx;player.position.z=nz;
      player.position.y=Math.max(player.position.y,surfY21(nx,nz));
      playerGround21();
      diag.playerUnstuck21=(diag.playerUnstuck21||0)+1;
      return;
    }
    diag.playerStuck21=(diag.playerStuck21||0)+1;
  }catch(e){diag.walkErr=String(e);}
},160);
try{
  if(typeof exitVehicle==='function'&&!exitVehicle._stage21){
    var _ev21=exitVehicle;
    var ev21=function(){
      var r=_ev21.apply(this,arguments);
      playerGround21();
      setTimeout(playerGround21,120);
      return r;
    };
    ev21._stage21=true;exitVehicle=ev21;window.exitVehicle=ev21;
    diag.exitVehicleWrapped=true;
  }
  if(typeof toggleCamView==='function'&&!toggleCamView._stage21){
    var _tc21=toggleCamView;
    var tc21=function(){
      var r=_tc21.apply(this,arguments);
      try{
        var fp=(typeof camMode!=='undefined'&&camMode===1);
        diag.camMode21=fp?1:0;
        if(typeof player!=='undefined'&&player){
          playerGround21();
          if(!fp){
            player.visible=true;
            var yawv=(typeof yaw!=='undefined')?yaw:player.rotation.y;
            if(typeof camera!=='undefined'&&camera&&!driving()){
              var sy=surfY21(player.position.x,player.position.z);
              camera.position.set(
                player.position.x-Math.sin(yawv)*9,
                Math.max(sy+3.6,player.position.y+3.6),
                player.position.z-Math.cos(yawv)*9);
              camera.lookAt(player.position.x,
                player.position.y+1.05,player.position.z);
            }
          }
        }
      }catch(e){diag.camErr=String(e);}
      return r;
    };
    tc21._stage21=true;toggleCamView=tc21;window.toggleCamView=tc21;
    diag.toggleCamWrapped=true;
  }
}catch(e){diag.tcErr=String(e);}
/* camera never inside roof/canopy on foot */
setInterval(function(){
  try{
    if(typeof camera==='undefined'||!camera||
       typeof player==='undefined'||!player||driving()||trip21||
       arrivalHold21)return;
    if(typeof camMode!=='undefined'&&camMode===1)return;
    var px=player.position.x,pz=player.position.z;
    var sy=surfY21(px,pz);
    var dx=camera.position.x-px,dz=camera.position.z-pz;
    var dist=Math.hypot(dx,dz),blocked=false;
    if(typeof collides==='function'&&dist>3){
      for(var t=0.35;t<=1;t+=0.13){
        if(collides(px+dx*t,pz+dz*t,px,pz,player,0.35)){
          blocked=true;break;}
      }
    }
    if(camera.position.y<sy+1.8||dist<4.5||blocked){
      var yawv=(typeof yaw!=='undefined')?yaw:player.rotation.y;
      var back=blocked?5.5:8.5;
      camera.position.set(px-Math.sin(yawv)*back,
        Math.max(sy+3.4,player.position.y+3.4),
        pz-Math.cos(yawv)*back);
      camera.lookAt(px,player.position.y+1.05,pz);
      diag.cameraFixed21=(diag.cameraFixed21||0)+1;
    }
  }catch(e){diag.cameraErr=String(e);}
},250);
/* P92 stays: gun visible + pill clear of top bar */
setInterval(function(){
  try{
    var gp=$('gunPill');
    if(gp&&typeof S!=='undefined'&&S&&S.gun){
      gp.style.left='8px';gp.style.top='76px';
      gp.style.zIndex='100003';gp.style.whiteSpace='nowrap';
    }
    if(typeof gunMesh!=='undefined'&&gunMesh&&
       typeof player!=='undefined'&&player){
      if(gunMesh.parent!==player)player.add(gunMesh);
      gunMesh.visible=!!(typeof S!=='undefined'&&S&&S.gun)&&!driving();
      gunMesh.traverse(function(o){o.frustumCulled=false;});
      diag.p92_21=gunMesh.visible;
    }
  }catch(e){diag.gunErr=String(e);}
},500);

diag.ready=true;
})();
