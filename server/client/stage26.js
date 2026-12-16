/* GPA Sindh STAGE 26 (2026-12-16, game opens; Stage 25 playtest).
   PREPARED LOCALLY ONLY — do NOT push until boss says ready for the
   approval card. Bullets/P92 STAY. Loaded last, diag __gpaStage26.

   Stage 25 entry fix is preserved (app.js early/late tags + loop
   gate). Stage 26 is the final, light authority for the failures
   seen once the world opened:
   - Fortuner / character sunk into the visual ground plane, the
     character to the waist: grounding now uses the measured solid
     bbox bottom against the ACTUAL surface (groundH + floorZones
     slab tops + Sea View promenade), corrected immediately before
     renderer.render so base animate() cannot undo it between an
     interval lift and the frame that is drawn.
   - ENTER prompt missing / movement dead: own nearest-vehicle
     prompt (btnEnter + interact pill), nearVehicle final wrap,
     capture-phase keys/joystick/pedals, and a stagnation watchdog
     that only assists when input is held but the base game did not
     move the player/car (never double movement).
   - Yellow route invisible: own raised depthTest-off ribbon from
     the road graph (never a straight cross-country line), one
     pill, route redrawn on map + minimap.
   - Garage owned spawn / duplicate buy: S.vehicles de-duplicated,
     exactly one owned spawned car (spawned beside the player if
     missing, duplicates removed), buyVeh final guard blocks an
     already-owned name and rapid repeat taps with no charge.
   - Labels duplicated/overlapping: map + minimap label collector
     de-duplicates and drops overlapping lower-priority labels.
   - Clocks fast/inconsistent: one wall-anchored authority,
     1 game minute per 5 real seconds, descriptor re-asserted,
     every visible clock-shaped leaf normalized to the same text.
   - Save toast repeated/wrong: toast de-duplicated, save toast
     canonical with the clock, persist coalesced + flushed. */
(function(){
'use strict';
var diag=window.__gpaStage26={version:1};
function $(id){try{return document.getElementById(id);}catch(e){return null;}}
function driving(){return typeof inVehicle!=='undefined'&&!!inVehicle;}
function mapOpen(){var f=$('fullMap');return !!(f&&f.classList.contains('open'));}
function nowMs(){return Date.now();}

/* ---------- pure helpers (unit-tested in harness) ---------------- */
function fmtClock26(mins){
  mins=((Math.floor(mins)%1440)+1440)%1440;
  var h=Math.floor(mins/60),m=mins%60,ap=h>=12?'PM':'AM';
  return (h%12===0?12:h%12)+':'+String(m).padStart(2,'0')+' '+ap;
}
function signedDiff26(a,b){
  var d=((a-b)%1440+1440)%1440;
  return d>720?d-1440:d;
}
function clockFromAnchor26(anchorMin,anchorWall,now){
  var elapsed=Math.max(0,Math.min(now-anchorWall,60000));
  var v=anchorMin+elapsed/5000,day=0;
  while(v>=1440){v-=1440;day++;}
  return {value:v,day:day};
}
function clockWrite26(cur,v,explicit,msSinceJump){
  if(typeof v!=='number'||!isFinite(v))return false;
  if(!explicit)return false;
  if(msSinceJump<4000)return false;
  return Math.abs(signedDiff26(v,cur))<=240;
}
function dedupeList26(list){
  var out=[],seen={};
  (list||[]).forEach(function(v){
    var k=String(v);
    if(!seen[k]){seen[k]=true;out.push(v);}
  });
  return out;
}
/* correction that puts a measured bbox bottom on the surface;
   tiny errors are ignored, real sink/float is corrected, and a
   wild measurement can never teleport the object. */
function groundCorrection26(bottom,surf){
  if(!isFinite(bottom)||!isFinite(surf))return 0;
  var d=(surf+0.02)-bottom;
  if(d>0.03||d<-0.35)return Math.max(-2.5,Math.min(2.5,d));
  return 0;
}
function routeLength26(pts){
  var d=0;
  for(var i=1;i<pts.length;i++)
    d+=Math.hypot(pts[i].x-pts[i-1].x,pts[i].z-pts[i-1].z);
  return d;
}
function etaMins26(km){return Math.max(1,Math.round(km/40*60));}
function labelPriority26(t){
  t=String(t||'');
  if(/^You$/i.test(t))return 0;
  if(/km|🧭/.test(t))return 1;
  if(/KARACHI|LAHORE|ISLAMABAD|SUKKUR|HYDERABAD|MULTAN|PESHAWAR|QUETTA/i.test(t))return 2;
  if(/SINDH|PUNJAB|BALOCHISTAN|KHYBER|GILGIT|AZAD|ISLAMABAD CAPITAL/i.test(t))return 4;
  return 3;
}
/* labels: [{t,x,y,w}] -> kept, de-duplicated + non-overlapping,
   highest priority first. Pure so the harness can prove it. */
function keepLabels26(labels){
  var sorted=(labels||[]).slice().sort(function(a,b){
    return labelPriority26(a.t)-labelPriority26(b.t);});
  var kept=[];
  sorted.forEach(function(L){
    var t=String(L.t||'').trim();
    if(!t)return;
    var w=L.w||Math.max(24,t.length*7),h=15;
    for(var i=0;i<kept.length;i++){
      var K=kept[i],kw=K.w||Math.max(24,String(K.t).length*7);
      var same=String(K.t).trim().toLowerCase()===t.toLowerCase();
      var overlap=Math.abs(K.x-L.x)<(kw+w)/2+4&&Math.abs(K.y-L.y)<h;
      if(overlap||(same&&Math.hypot(K.x-L.x,K.y-L.y)<110))return;
    }
    kept.push(L);
  });
  return kept;
}
function inputForward26(keysObj,joy,pedalGas,pedalBrake){
  var f=0;
  if(pedalGas||(keysObj&&keysObj.KeyW)||(joy&&joy.y<-0.2))f=1;
  if(pedalBrake||(keysObj&&keysObj.KeyS)||(joy&&joy.y>0.2))f=-1;
  if(!f&&joy&&Math.abs(joy.y)>0.1)f=-joy.y;
  return f;
}
function shouldAssist26(inputHeld,movedDist,heldMs){
  return !!inputHeld&&heldMs>=350&&movedDist<0.08;
}
diag.pure={fmtClock26:fmtClock26,signedDiff26:signedDiff26,
  clockFromAnchor26:clockFromAnchor26,clockWrite26:clockWrite26,
  dedupeList26:dedupeList26,groundCorrection26:groundCorrection26,
  routeLength26:routeLength26,etaMins26:etaMins26,
  labelPriority26:labelPriority26,keepLabels26:keepLabels26,
  inputForward26:inputForward26,shouldAssist26:shouldAssist26};

/* ---------- CSS: one pill/panel, old duplicates hidden ----------- */
try{
  var css=document.createElement('style');
  css.textContent=
   '#gpaNavPill19,#gpaNavPill20,#gpaNavPill21,#gpaNavPill22,'+
   '#gpaNavPill23,#gpaGarage13,#gpaGarage14,#gpaGarage16,'+
   '#gpaGarage17,#gpaGarage19,#gpaGarage21,#navHint'+
     '{display:none!important}'+
   '#gpaNavPill26{position:fixed;left:50%;transform:translateX(-50%);'+
     'top:64px;z-index:100020;background:rgba(10,18,28,.94);color:#fff;'+
     'border:1px solid #ffd21f;border-radius:999px;padding:7px 16px;'+
     'font:700 14px system-ui,sans-serif;display:none;'+
     'pointer-events:none;white-space:nowrap;max-width:96vw}'+
   '#gpaGarage26{position:fixed;left:14px;bottom:120px;z-index:100020;'+
     'background:rgba(10,18,28,.95);color:#fff;border:1px solid #ffd21f;'+
     'border-radius:14px;padding:12px 14px;font:700 15px system-ui,sans-serif;'+
     'display:none;max-width:min(340px,92vw)}'+
   '#gpaGarage26 button{margin:8px 6px 0 0;padding:10px 20px;border:0;'+
     'border-radius:10px;background:#16a34a;color:#fff;font-weight:800}'+
   '#gpaGarage26 button.x{background:#334155}'+
   '#toast{z-index:100030!important}';
  document.head.appendChild(css);diag.css=true;
}catch(e){diag.cssErr=String(e);}

/* ---------- clock: final wall-anchored authority ----------------- */
var clock26={obj:null,anchorMin:null,anchorWall:0,lastJump:0,getter:null};
function clockValue26(){
  if(clock26.anchorMin==null)return null;
  return clockFromAnchor26(clock26.anchorMin,clock26.anchorWall,nowMs()).value;
}
function canonicalClock26(){
  var v=clockValue26();
  if(v!=null)return fmtClock26(v);
  try{if(typeof S!=='undefined'&&S&&S.gameMin!=null)
    return fmtClock26(S.gameMin);}catch(e){}
  return null;
}
diag.clockValue26=clockValue26;diag.canonicalClock26=canonicalClock26;
function normalizeClockText26(v){
  try{
    if(typeof v!=='string')return v;
    var txt=canonicalClock26();if(!txt)return v;
    var t=v.trim();
    if(/^\d{1,2}:\d{2}\s*(AM|PM)$/.test(t))return txt;
    var m=t.match(/^([A-Za-z ]+) • \d{1,2}:\d{2} [AP]M$/);
    if(m)return m[1]+' • '+txt;
  }catch(e){}
  return v;
}
function hookClock26(){
  try{
    if(typeof S==='undefined'||!S)return;
    var desc=Object.getOwnPropertyDescriptor(S,'gameMin');
    if(clock26.obj===S&&desc&&desc.get===clock26.getter)return;
    if(clock26.anchorMin==null){
      var incoming=480;
      try{incoming=Number(S.gameMin);if(!isFinite(incoming))incoming=480;}
      catch(e){}
      clock26.anchorMin=((incoming%1440)+1440)%1440;
      clock26.anchorWall=nowMs();
      diag.clockAdopted26=fmtClock26(clock26.anchorMin);
    }
    clock26.obj=S;
    clock26.getter=function(){return clockValue26();};
    Object.defineProperty(S,'gameMin',{
      configurable:true,enumerable:true,
      get:clock26.getter,
      set:function(v){
        var cur=clockValue26();
        var explicit=!!window.__gpaClockJump26;
        if(clockWrite26(cur,v,explicit,nowMs()-clock26.lastJump)){
          clock26.anchorMin=((v%1440)+1440)%1440;
          clock26.anchorWall=nowMs();
          clock26.lastJump=nowMs();
          window.__gpaClockJump26=false;
          diag.clockJump26=fmtClock26(v);
        }else{
          diag.clockWriteBlocked26=(diag.clockWriteBlocked26||0)+1;
        }
      }
    });
    diag.clockHooked26=true;
  }catch(e){diag.clockHookErr=String(e);}
}
function paintClocks26(){
  try{
    hookClock26();
    var txt=canonicalClock26();if(!txt)return;
    var hud=$('hudClock');
    if(hud&&hud.textContent.trim()!==txt)hud.textContent=txt;
    /* every visible clock-shaped leaf says the same time */
    var els=document.querySelectorAll('div,span,button');
    for(var i=0;i<els.length;i++){
      var el=els[i];
      if(el.children&&el.children.length)continue;
      var t=(el.textContent||'').trim();
      if(/^\d{1,2}:\d{2}\s*(AM|PM)$/.test(t)&&t!==txt)
        el.textContent=txt;
      else if(/^[A-Za-z ]+ • \d{1,2}:\d{2} [AP]M$/.test(t)&&el.id!=='toast'){
        var w=t.split(' • ')[0]+' • '+txt;
        if(t!==w)el.textContent=w;
      }
    }
    diag.clockText26=txt;
  }catch(e){diag.clockPaintErr=String(e);}
}
setInterval(paintClocks26,400);

/* ---------- toast + persist: no repeats, canonical save ---------- */
var lastToast26={msg:'',at:0};
function toast26(msg){
  try{
    msg=normalizeClockText26(String(msg==null?'':msg));
    var t=nowMs();
    if(msg===lastToast26.msg&&t-lastToast26.at<1500){
      diag.toastDupBlocked26=(diag.toastDupBlocked26||0)+1;
      return;
    }
    lastToast26={msg:msg,at:t};
    var el=$('toast');
    if(!el)return;
    el.textContent=msg;
    el.style.display='block';
    clearTimeout(window._tt);
    window._tt=setTimeout(function(){
      try{
        if(typeof S!=='undefined'&&S)
          el.textContent=S.city+' • '+canonicalClock26();
      }catch(e){}
    },3500);
    diag.toast26=msg;
  }catch(e){diag.toastErr=String(e);}
}
diag.toast26fn=toast26;
try{
  if(typeof toast==='function'&&!toast._stage26){
    toast26._stage26=true;
    toast=toast26;window.toast=toast26;
    diag.toastWrapped=true;
  }
}catch(e){diag.toastWrapErr=String(e);}
var persist26={orig:null,pending:null,lastRun:0,force:false};
function flushPersist26(){
  try{
    if(persist26.pending){clearTimeout(persist26.pending);persist26.pending=null;}
    if(persist26.orig){
      persist26.lastRun=nowMs();
      persist26.orig();
      diag.persistFlushed26=(diag.persistFlushed26||0)+1;
    }
  }catch(e){diag.persistErr=String(e);}
}
diag.flushPersist26=flushPersist26;
try{
  if(typeof persist==='function'&&!persist._stage26){
    persist26.orig=persist;
    var p26=function(){
      var t=nowMs();
      if(persist26.force||t-persist26.lastRun>=600){flushPersist26();return;}
      if(!persist26.pending)
        persist26.pending=setTimeout(flushPersist26,600);
      diag.persistCoalesced26=(diag.persistCoalesced26||0)+1;
    };
    p26._stage26=true;
    persist=p26;window.persist=p26;
    diag.persistWrapped=true;
  }
  if(typeof window.saveNow==='function'&&!window.saveNow._stage26){
    var sn26=function(){
      persist26.force=true;
      try{flushPersist26();}finally{persist26.force=false;}
      toast26('💾 Saved • '+canonicalClock26()+
        ' — Continue is available on login');
      diag.saveToast26=true;
    };
    sn26._stage26=true;window.saveNow=sn26;
    diag.saveNowWrapped=true;
  }
  window.addEventListener('beforeunload',flushPersist26);
  document.addEventListener('visibilitychange',function(){
    if(document.hidden)flushPersist26();});
}catch(e){diag.persistWrapErr=String(e);}

/* ---------- actual surface + bbox grounding ---------------------- */
function ground26(x,z){
  var y=0;
  try{if(typeof groundH==='function')y=groundH(x,z)||0;}catch(e){}
  return y;
}
function seaPoint26(){
  return window.__gpaSea18||window.__gpaSea17||window.__gpaSea15||
    window.__gpaSea12||{x:-346,z:100};
}
function surf26(x,z){
  var gh=ground26(x,z),y=Math.max(0.11,gh);
  try{
    if(window.__gpaStage23&&window.__gpaStage23.surf23)
      y=Math.max(y,window.__gpaStage23.surf23(x,z));
  }catch(e){}
  /* floorZones are the solid slabs/platforms the player stands on:
     their tops are the visual ground plane that was cutting the
     Fortuner and the character at the waist. Roofs far above the
     terrain are ignored. */
  try{
    if(typeof floorZones!=='undefined'&&floorZones&&floorZones.length){
      for(var i=0;i<floorZones.length;i++){
        var f=floorZones[i];
        if(Math.abs(x-f.x)<=f.hw&&Math.abs(z-f.z)<=f.hd&&
           f.h>y&&f.h<=gh+3)y=f.h;
      }
    }
  }catch(e){}
  var sea=seaPoint26();
  if(Math.abs(x-sea.x)<=48&&Math.abs(z-sea.z)<=16)y=Math.max(y,0.42);
  return y;
}
diag.surf26=surf26;
var relBottom26={};
function measureRelBottom26(obj){
  try{
    if(!obj||typeof THREE==='undefined')return null;
    var key=obj.uuid||'obj';
    var hit=relBottom26[key];
    if(hit&&nowMs()-hit.at<20000)return hit.rel;
    var bb=new THREE.Box3(),tmp=new THREE.Box3(),any=false;
    obj.traverse(function(o){
      if(!o.isMesh||!o.geometry||o.isSprite)return;
      if(o.userData&&(o.userData.gpaPlate21||o.userData.gpaPlate22||
         o.userData.gpaPlate23||o.userData.gpaBeam21))return;
      var mats=o.material?(Array.isArray(o.material)?o.material:[o.material]):[];
      if(mats.length&&mats.every(function(m){return m&&m.transparent;}))return;
      tmp.setFromObject(o);
      if(isFinite(tmp.min.y)&&tmp.max.y-tmp.min.y<4.5){
        bb.union(tmp);any=true;
      }
    });
    if(!any||!isFinite(bb.min.y))return hit?hit.rel:null;
    var rel=bb.min.y-obj.position.y;
    relBottom26[key]={rel:rel,at:nowMs()};
    return rel;
  }catch(e){diag.measureErr=String(e);return null;}
}
function groundObject26(obj,label){
  try{
    if(!obj||!isFinite(obj.position.x)||!isFinite(obj.position.z))return 0;
    if(obj.rotation&&(obj.rotation.x!==0||obj.rotation.z!==0)){
      obj.rotation.x=0;obj.rotation.z=0;
    }
    var rel=measureRelBottom26(obj);
    if(rel==null)return 0;
    var sy=surf26(obj.position.x,obj.position.z);
    var bottom=obj.position.y+rel;
    var d=groundCorrection26(bottom,sy);
    if(d)obj.position.y+=d;
    diag[label+'26']={bottom:Math.round((bottom+d)*100)/100,
      surf:Math.round(sy*100)/100,rel:Math.round(rel*100)/100};
    return d;
  }catch(e){diag.groundErr=String(e);return 0;}
}
function ownCar26(){
  try{
    if(typeof vehicles3d==='undefined')return null;
    var own=null;
    vehicles3d.forEach(function(v){
      if(v.userData&&v.userData.ownedByMe&&!own)own=v;});
    if(own)return own;
    if(typeof S!=='undefined'&&S&&S.vehicles&&S.vehicles.length){
      var want=S.vehicles[S.vehicles.length-1],cand=null;
      vehicles3d.forEach(function(v){
        if(!v.userData||v.userData.traffic)return;
        if(window._fortunerPreview&&window._fortunerPreview.car===v)return;
        if(v.userData.type===want)cand=v;
      });
      if(cand){cand.userData.ownedByMe=true;return cand;}
    }
  }catch(e){}
  return null;
}
diag.ownCar26=ownCar26;
function groundWorld26(){
  try{
    if(typeof player==='undefined'||!player)return;
    var car=driving()?inVehicle:ownCar26();
    if(car){
      if(car.visible===false)car.visible=true;
      groundObject26(car,'fortunerGround');
    }
    if(!driving()&&!window._burjRide){
      var vyv=0;try{vyv=(typeof vy!=='undefined')?vy:0;}catch(e){}
      var gh=ground26(player.position.x,player.position.z);
      var airborne=vyv>0.5||player.position.y>gh+1.2;
      var inWater=false;
      try{if(typeof waterAt==='function')
        inWater=!!waterAt(player.position.x,player.position.z);}catch(e){}
      if(!airborne&&!inWater)groundObject26(player,'playerGround');
      if(typeof camMode!=='undefined'&&camMode!==1&&!player.visible)
        player.visible=true;
    }
    if(typeof camera!=='undefined'&&camera&&!window._burjRide){
      if(camera.up)camera.up.set(0,1,0);
      var minY=surf26(camera.position.x,camera.position.z)+1.8;
      if(camera.position.y<minY)camera.position.y=minY;
      if(Math.abs(camera.rotation.z)>0.02)camera.rotation.z=0;
    }
  }catch(e){diag.groundWorldErr=String(e);}
}
diag.groundWorld26=groundWorld26;

/* ---------- input + movement watchdog ---------------------------- */
var input26={keys:{},joy:{x:0,y:0},gas:false,brake:false,
  since:0,lastX:null,lastZ:null,assist:false,lastFrame:0};
function syncInput26(){
  try{
    if(typeof keys!=='undefined'&&keys)
      Object.keys(input26.keys).forEach(function(k){keys[k]=input26.keys[k];});
    if(typeof joyVec!=='undefined'&&joyVec){
      joyVec.x=input26.joy.x;joyVec.y=input26.joy.y;
    }
    try{pedalGas=input26.gas;}catch(e){}
    try{pedalBrake=input26.brake;}catch(e){}
  }catch(e){}
}
try{
  var keyMap26={KeyW:'KeyW',KeyA:'KeyA',KeyS:'KeyS',KeyD:'KeyD',
    ArrowUp:'KeyW',ArrowLeft:'KeyA',ArrowDown:'KeyS',ArrowRight:'KeyD'};
  document.addEventListener('keydown',function(ev){
    var k=keyMap26[ev.code];
    if(k){input26.keys[k]=true;syncInput26();}
  },true);
  document.addEventListener('keyup',function(ev){
    var k=keyMap26[ev.code];
    if(k){input26.keys[k]=false;syncInput26();}
  },true);
  window.addEventListener('blur',function(){
    input26.keys={};input26.joy={x:0,y:0};
    input26.gas=false;input26.brake=false;syncInput26();
  });
  function bindPedal26(id,prop){
    var el=$(id);if(!el||el._gpa26)return;el._gpa26=true;
    var on=function(ev){ev.preventDefault();input26[prop]=true;syncInput26();};
    var off=function(){input26[prop]=false;syncInput26();};
    el.addEventListener('pointerdown',on,true);
    el.addEventListener('pointerup',off,true);
    el.addEventListener('pointercancel',off,true);
    el.addEventListener('pointerleave',off,true);
  }
  setInterval(function(){bindPedal26('btnGas','gas');
    bindPedal26('btnBrake','brake');},800);
  var joyEl26=null;
  setInterval(function(){
    var joy=$('joy');
    if(!joy||joy===joyEl26)return;
    joyEl26=joy;
    var active=false;
    function setJoy(ev){
      var r=joy.getBoundingClientRect();
      var dx=(ev.clientX-(r.left+r.width/2))/(r.width/2);
      var dy=(ev.clientY-(r.top+r.height/2))/(r.height/2);
      var len=Math.hypot(dx,dy);
      if(len>1){dx/=len;dy/=len;}
      input26.joy={x:dx,y:dy};syncInput26();
      var knob=$('joyKnob');
      if(knob)knob.style.transform='translate('+(dx*34)+'px,'+(dy*34)+'px)';
    }
    joy.addEventListener('pointerdown',function(ev){
      active=true;try{joy.setPointerCapture(ev.pointerId);}catch(e){}
      setJoy(ev);
    },true);
    joy.addEventListener('pointermove',function(ev){
      if(active)setJoy(ev);},true);
    function endJoy(){
      active=false;input26.joy={x:0,y:0};syncInput26();
      var knob=$('joyKnob');
      if(knob)knob.style.transform='';
    }
    joy.addEventListener('pointerup',endJoy,true);
    joy.addEventListener('pointercancel',endJoy,true);
  },800);
}catch(e){diag.inputErr=String(e);}
function movementAssist26(){
  try{
    if(typeof player==='undefined'||!player||window._travelling)return;
    var t=nowMs();
    var dt=input26.lastFrame?Math.min(0.05,(t-input26.lastFrame)/1000):0.016;
    input26.lastFrame=t;
    var f=inputForward26(input26.keys,input26.joy,input26.gas,input26.brake);
    var steer=0;
    if(input26.keys.KeyA||input26.joy.x<-0.3)steer=1;
    if(input26.keys.KeyD||input26.joy.x>0.3)steer=-1;
    var held=!!f||!!steer;
    var target=driving()?inVehicle:player;
    if(!held){
      input26.since=0;input26.assist=false;
      input26.lastX=target.position.x;input26.lastZ=target.position.z;
      return;
    }
    if(!input26.since){
      input26.since=t;
      input26.lastX=target.position.x;input26.lastZ=target.position.z;
      return;
    }
    var moved=Math.hypot(target.position.x-input26.lastX,
                         target.position.z-input26.lastZ);
    if(moved>=0.08&&!input26.assist){
      input26.since=t;
      input26.lastX=target.position.x;input26.lastZ=target.position.z;
      return;
    }
    if(!input26.assist&&shouldAssist26(true,moved,t-input26.since)){
      input26.assist=true;
      diag.movementAssist26=(diag.movementAssist26||0)+1;
    }
    if(!input26.assist)return;
    if(driving()){
      var v=inVehicle,u=v.userData||(v.userData={});
      var top=f>0?20:f<0?-4:0;
      var rate=f?6:10,cur=u.speed||0;
      u.speed=cur+Math.max(-rate*dt,Math.min(rate*dt,top-cur));
      if(steer&&Math.abs(u.speed)>0.15)
        v.rotation.y+=steer*1.15*dt*(u.speed<0?-1:1);
      var nx=v.position.x+Math.sin(v.rotation.y)*u.speed*dt;
      var nz=v.position.z+Math.cos(v.rotation.y)*u.speed*dt;
      var blocked=false;
      try{if(typeof vehicleBlocked==='function')
        blocked=vehicleBlocked(v,nx,nz,v.rotation.y,u.speed>=0?1:-1);}
      catch(e){}
      if(!blocked){v.position.x=nx;v.position.z=nz;}
      else u.speed=0;
      player.position.x=v.position.x;player.position.z=v.position.z;
    }else{
      var yawv=0;
      try{yawv=(typeof yaw!=='undefined')?yaw:player.rotation.y;}catch(e){}
      if(steer){
        yawv+=steer*0.85*dt;
        try{yaw=yawv;}catch(e){}
      }
      if(f){
        var mag=Math.max(0.4,Math.min(1,Math.abs(f)))*(f<0?-1:1);
        var step=((typeof runMode!=='undefined'&&runMode)?13:6.5)*dt;
        var px=player.position.x,pz=player.position.z;
        var tx=px+Math.sin(yawv)*mag*step;
        var tz=pz+Math.cos(yawv)*mag*step;
        var ox=px,oz=pz;
        function free26(x,z){
          try{return typeof collides!=='function'||
            !collides(x,z,px,pz,player,0.55);}catch(e){return true;}
        }
        if(free26(tx,tz)){ox=tx;oz=tz;}
        else if(free26(tx,pz)){ox=tx;}
        else if(free26(px,tz)){oz=tz;}
        player.position.x=ox;player.position.z=oz;
        player.rotation.y=yawv;
      }
    }
  }catch(e){diag.moveErr=String(e);}
}

/* renderer wrap: assist + ground immediately before the draw */
var renderWrapped26=false;
setInterval(function(){
  try{
    if(renderWrapped26)return;
    if(typeof renderer==='undefined'||!renderer||!renderer.render)return;
    var origRender=renderer.render.bind(renderer);
    renderer.render=function(sceneArg,cameraArg){
      movementAssist26();
      groundWorld26();
      return origRender(sceneArg,cameraArg);
    };
    renderWrapped26=true;diag.renderWrapped26=true;
  }catch(e){diag.renderWrapErr=String(e);}
},250);
setInterval(groundWorld26,500);

/* ---------- ENTER prompt: nearest vehicle, honest distance ------- */
var candidate26=null;
function nearestVehicle26(){
  try{
    if(typeof player==='undefined'||!player||
       typeof vehicles3d==='undefined')return null;
    var best=null,bd=1e18;
    vehicles3d.forEach(function(v){
      if(!v||!v.position)return;
      if(window._fortunerPreview&&window._fortunerPreview.car===v)return;
      var d=Math.hypot(player.position.x-v.position.x,
                       player.position.z-v.position.z);
      var limit=(v.userData&&v.userData.ownedByMe)?10:
        (v.userData&&v.userData.traffic)?6:8;
      if(d<=limit&&d<bd){bd=d;best=v;}
    });
    candidate26=best;
    diag.enterCandidate26=best?{
      type:best.userData&&best.userData.type,
      dist:Math.round(bd*10)/10}:null;
    return best;
  }catch(e){diag.nearErr=String(e);return null;}
}
diag.nearestVehicle26=nearestVehicle26;
try{
  if(typeof nearVehicle==='function'&&!nearVehicle._stage26){
    var nv26=function(){return nearestVehicle26();};
    nv26._stage26=true;
    nearVehicle=nv26;window.nearVehicle=nv26;
    diag.nearVehicleWrapped=true;
  }
}catch(e){diag.nearWrapErr=String(e);}
function paintEnterPrompt26(){
  try{
    if(typeof player==='undefined'||!player)return;
    var btn=$('btnEnter'),ib=$('interact');
    if(driving()){
      if(btn){btn.style.display='';btn.innerHTML='EXIT';}
      return;
    }
    var v=nearestVehicle26();
    if(v){
      var d=Math.hypot(player.position.x-v.position.x,
                       player.position.z-v.position.z);
      var name=(v.userData&&v.userData.type)||'Vehicle';
      if(btn){btn.style.display='';btn.innerHTML='ENTER /<br>DRIVE';}
      var poiNear=false;
      try{poiNear=(typeof nearestKind==='function')&&!!nearestKind();}
      catch(e){}
      if(ib&&(!poiNear||d<=4)){
        ib.style.display='flex';
        var txt=$('interactTxt'),act=$('interactBtn');
        if(txt)txt.textContent=name+' • '+Math.round(d)+' m';
        if(act){
          act.textContent='Drive';
          act.onclick=function(){
            if(typeof enterVehicle==='function')enterVehicle();};
        }
      }
      diag.enterPrompt26=name+' '+Math.round(d)+'m';
    }else{
      if(btn)btn.style.display='none';
      diag.enterPrompt26=null;
    }
  }catch(e){diag.enterPromptErr=String(e);}
}
setInterval(paintEnterPrompt26,180);

/* ---------- garage owned spawn + duplicate buy guard ------------- */
function dedupeOwned26(){
  try{
    if(typeof S!=='undefined'&&S&&Array.isArray(S.vehicles)){
      var before=S.vehicles.length;
      S.vehicles=dedupeList26(S.vehicles);
      if(S.vehicles.length!==before){
        diag.vehiclesDeduped26=before-S.vehicles.length;
        flushPersist26();
      }
    }
    if(typeof vehicles3d!=='undefined'&&typeof S!=='undefined'&&S&&
       S.vehicles&&S.vehicles.length){
      var want=S.vehicles[S.vehicles.length-1];
      var matches=vehicles3d.filter(function(v){
        return v.userData&&v.userData.type===want&&!v.userData.traffic&&
          !(window._fortunerPreview&&window._fortunerPreview.car===v);
      });
      if(matches.length>1&&typeof player!=='undefined'&&player){
        matches.sort(function(a,b){
          var da=(a===inVehicle)?-1e9:Math.hypot(
            a.position.x-player.position.x,a.position.z-player.position.z);
          var db=(b===inVehicle)?-1e9:Math.hypot(
            b.position.x-player.position.x,b.position.z-player.position.z);
          return da-db;
        });
        var keep=matches[0];
        matches.slice(1).forEach(function(v){
          if(v===inVehicle)return;
          try{if(v.parent)v.parent.remove(v);}catch(e){}
          var ix=vehicles3d.indexOf(v);
          if(ix>=0)vehicles3d.splice(ix,1);
          diag.duplicateCarsRemoved26=
            (diag.duplicateCarsRemoved26||0)+1;
        });
        vehicles3d.forEach(function(v){
          if(v.userData)v.userData.ownedByMe=(v===keep);});
      }
    }
  }catch(e){diag.dedupeErr=String(e);}
}
function spawnOwned26(){
  try{
    dedupeOwned26();
    var car=ownCar26();
    if(car)return car;
    if(typeof S==='undefined'||!S||!S.vehicles||!S.vehicles.length)
      return null;
    if(typeof player==='undefined'||!player||driving()||
       typeof spawnVehicle!=='function')return null;
    var name=S.vehicles[S.vehicles.length-1];
    var yawv=0;
    try{yawv=(typeof yaw!=='undefined')?yaw:player.rotation.y;}catch(e){}
    var spots=[[7,0],[9,0],[7,3],[7,-3],[-7,0],[0,8],[0,-8]];
    for(var i=0;i<spots.length;i++){
      var x=player.position.x+Math.sin(yawv)*spots[i][0]+
            Math.cos(yawv)*spots[i][1];
      var z=player.position.z+Math.cos(yawv)*spots[i][0]-
            Math.sin(yawv)*spots[i][1];
      var blocked=false;
      try{blocked=(typeof waterAt==='function'&&waterAt(x,z))||
        (typeof collides==='function'&&collides(x,z,null,null,null,2.2));}
      catch(e){}
      if(blocked)continue;
      car=spawnVehicle(name,x,z,false,null,yawv);
      if(car){
        car.userData=car.userData||{};
        car.userData.ownedByMe=true;
        car.userData.ownerName=S.name||'Player';
        car.visible=true;
        groundObject26(car,'fortunerGround');
        diag.garageSpawned26=name;
        return car;
      }
    }
    diag.garageSpawnFailed26=name;
    return null;
  }catch(e){diag.spawnOwnedErr=String(e);return null;}
}
diag.spawnOwned26=spawnOwned26;
function bringOwnedBeside26(){
  try{
    var car=spawnOwned26();
    if(!car||typeof player==='undefined'||!player||driving())return car;
    var d=Math.hypot(car.position.x-player.position.x,
                     car.position.z-player.position.z);
    if(d>10){
      var yawv=0;
      try{yawv=(typeof yaw!=='undefined')?yaw:player.rotation.y;}catch(e){}
      car.position.x=player.position.x+Math.sin(yawv)*7;
      car.position.z=player.position.z+Math.cos(yawv)*7;
      car.rotation.set(0,Math.atan2(player.position.x-car.position.x,
        player.position.z-car.position.z),0);
      if(car.userData)car.userData.speed=0;
      diag.garageBrought26=Math.round(d);
    }
    car.visible=true;
    groundObject26(car,'fortunerGround');
    return car;
  }catch(e){diag.bringErr=String(e);return null;}
}
var garage26Open=false,garage26El=null;
function ensureGarage26(){
  if(garage26El&&garage26El.parentNode)return garage26El;
  var d=document.createElement('div');d.id='gpaGarage26';
  d.innerHTML='<div>🚗 Garage — your car</div>'+
    '<div id="gpaGarageTxt26" style="font-weight:500;font-size:13px;'+
    'opacity:.92"></div>'+
    '<button id="gpaGarageDrive26">DRIVE</button>'+
    '<button class="x" id="gpaGarageClose26">Close</button>';
  document.body.appendChild(d);garage26El=d;
  d.querySelector('#gpaGarageClose26').addEventListener('click',function(){
    garage26Open=false;d.style.display='none';});
  d.querySelector('#gpaGarageDrive26').addEventListener('click',function(){
    var car=bringOwnedBeside26();
    if(!car||typeof player==='undefined'||!player){
      toast26('Garage: no car yet — buy one in Showroom');
      return;
    }
    var rot=car.rotation.y;
    player.position.x=car.position.x+Math.cos(rot)*2.6;
    player.position.z=car.position.z-Math.sin(rot)*2.6;
    groundObject26(player,'playerGround');
    candidate26=car;
    if(typeof enterVehicle==='function')enterVehicle();
    if(driving()&&inVehicle===car){
      garage26Open=false;d.style.display='none';
      diag.garageDrive26=true;
    }else toast26('Your car is beside you — tap DRIVE again');
  });
  return d;
}
function updateGarage26(){
  try{
    var d=ensureGarage26();
    if(!garage26Open||driving()||mapOpen()){d.style.display='none';return;}
    d.style.display='block';
    var t=$('gpaGarageTxt26');if(!t)return;
    var car=bringOwnedBeside26();
    if(!car){
      t.textContent=(typeof S!=='undefined'&&S&&S.vehicles&&S.vehicles.length)?
        'Bringing your '+S.vehicles[S.vehicles.length-1]+' to you…':
        'No car yet — buy one in Showroom (MENU).';
      return;
    }
    var dist=Math.hypot(car.position.x-player.position.x,
                        car.position.z-player.position.z);
    var name=(car.userData&&car.userData.type)||'Your car';
    t.textContent=name+' beside you ('+Math.round(dist)+
      ' m), plate GPA 786. Tap DRIVE.';
    diag.garageDist26=Math.round(dist);
  }catch(e){diag.garageUiErr=String(e);}
}
function showGarage26(){
  garage26Open=true;
  bringOwnedBeside26();
  updateGarage26();
}
diag.showGarage26=showGarage26;
try{
  document.addEventListener('pointerdown',function(ev){
    try{
      var t=(ev.target&&ev.target.textContent||'').toUpperCase();
      if(t.indexOf('GARAGE')>=0&&t.indexOf('DRIVE')<0&&
         ev.target.id!=='gpaGarageDrive26'){
        showGarage26();
        setTimeout(showGarage26,500);
      }
    }catch(e){}
  },true);
}catch(e){}
setInterval(function(){
  dedupeOwned26();
  if(garage26Open)updateGarage26();
},900);
var lastBuy26={name:'',at:0};
try{
  if(typeof window.buyVeh==='function'&&!window.buyVeh._stage26){
    var _bv26=window.buyVeh;
    var bv26=function(name,price){
      dedupeOwned26();
      var t=nowMs();
      if(lastBuy26.name===name&&t-lastBuy26.at<3000){
        toast26('⏳ Purchase already processing — no second charge');
        diag.buyDupBlocked26=(diag.buyDupBlocked26||0)+1;
        return;
      }
      if(typeof S!=='undefined'&&S&&S.vehicles&&
         S.vehicles.indexOf(name)>=0){
        bringOwnedBeside26();
        toast26('✅ Already owned: '+name+' — use GARAGE / DRIVE');
        diag.buyAlreadyOwned26=name;
        showGarage26();
        return;
      }
      lastBuy26={name:name,at:t};
      var before=(typeof S!=='undefined'&&S&&S.vehicles)?
        S.vehicles.length:0;
      var r=_bv26(name,price);
      dedupeOwned26();
      var after=(typeof S!=='undefined'&&S&&S.vehicles)?
        S.vehicles.length:0;
      if(after>before){
        bringOwnedBeside26();
        toast26('✅ Bought: '+name+' — delivered beside you. GARAGE → DRIVE');
        diag.buySuccess26=name;
        showGarage26();
      }else{
        lastBuy26={name:'',at:0};
        diag.buyFailed26=name;
      }
      return r;
    };
    bv26._stage26=true;window.buyVeh=bv26;
    diag.buyVehWrapped=true;
  }
}catch(e){diag.buyWrapErr=String(e);}

/* ---------- yellow route: road graph, raised, one pill ----------- */
function roadRoute26(tx,tz){
  try{
    if(window.__gpaStage23&&window.__gpaStage23.roadRoute23){
      var p23=window.__gpaStage23.roadRoute23(tx,tz);
      if(p23&&p23.length>=2)return p23;
    }
  }catch(e){}
  try{
    if(window.__gpaStage22&&window.__gpaStage22.roadRoute22){
      var p22=window.__gpaStage22.roadRoute22(tx,tz);
      if(p22&&p22.length>=2)return p22;
    }
  }catch(e){}
  try{
    if(typeof player!=='undefined'&&player&&window._graph&&
       typeof findRoute==='function'){
      var path=findRoute(window._graph,player.position.x,
        player.position.z,tx,tz);
      if(path&&path.length>=2)
        return [{x:player.position.x,z:player.position.z}]
          .concat(path,[{x:tx,z:tz}]);
    }
  }catch(e){diag.routeBaseErr=String(e);}
  return null; /* never a straight cross-country line */
}
diag.roadRoute26=roadRoute26;
function ribbonGeo26(pts,width,lift){
  var pos=[],idx=[];
  for(var i=0;i<pts.length;i++){
    var a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)];
    var dx=b.x-a.x,dz=b.z-a.z,L=Math.hypot(dx,dz)||1;
    dx/=L;dz/=L;
    var nx=-dz*width,nz=dx*width;
    var y=surf26(pts[i].x,pts[i].z)+lift;
    pos.push(pts[i].x+nx,y,pts[i].z+nz,pts[i].x-nx,y,pts[i].z-nz);
    if(i>0){var k=(i-1)*2;idx.push(k,k+1,k+2,k+1,k+3,k+2);}
  }
  var g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setIndex(idx);
  return g;
}
var routeGroup26=null,routeKey26='',pill26El=null;
function applyRoute26(){
  try{
    if(typeof scene!=='undefined'&&scene)
      ['gpa-route19','gpa-route20','gpa-route21','gpa-route22','gpa-route23']
      .forEach(function(n){
        var g=scene.getObjectByName(n);if(g)g.visible=false;});
    if(typeof dest==='undefined'||!dest||
       typeof player==='undefined'||!player){
      if(routeGroup26)routeGroup26.visible=false;
      if(pill26El)pill26El.style.display='none';
      return null;
    }
    var pts=roadRoute26(dest.x,dest.z);
    if(!pill26El||!pill26El.parentNode){
      pill26El=document.createElement('div');pill26El.id='gpaNavPill26';
      document.body.appendChild(pill26El);
    }
    var name=String(dest.name||dest.n||'Destination');
    if(!pts){
      pill26El.textContent='🧭 '+name+' — road route loading…';
      pill26El.style.display=mapOpen()?'none':'block';
      diag.routeWaiting26='no-route';
      return null;
    }
    diag.routeWaiting26=null;
    try{routeCache=pts;}catch(e){}
    var km=Math.max(0.1,Math.round(routeLength26(pts)*0.05*10)/10);
    try{dest.km=km;}catch(e){}
    var clockNow=clockValue26();
    if(clockNow==null){
      try{clockNow=(typeof S!=='undefined'&&S)?S.gameMin:480;}
      catch(e){clockNow=480;}
    }
    var arrive=fmtClock26(clockNow+etaMins26(km));
    pill26El.textContent='🧭 '+name+' • '+km.toFixed(1)+' km • ~'+
      etaMins26(km)+' min • arrive '+arrive;
    pill26El.style.display=mapOpen()?'none':'block';
    diag.routeKm26=km;diag.routePts26=pts.length;
    if(typeof THREE==='undefined'||typeof scene==='undefined'||!scene)
      return pts;
    var key=Math.round(dest.x)+','+Math.round(dest.z)+'|'+pts.length+
      '|'+Math.round(player.position.x/60)+','+
      Math.round(player.position.z/60);
    if(routeGroup26&&routeKey26===key){
      routeGroup26.visible=true;
      routeGroup26.traverse(function(o){o.visible=true;});
      return pts;
    }
    if(routeGroup26){
      scene.remove(routeGroup26);
      routeGroup26.traverse(function(o){
        if(o.geometry)o.geometry.dispose();
        if(o.material)o.material.dispose();
      });
    }
    routeGroup26=new THREE.Group();
    routeGroup26.name='gpa-route26';
    var casing=new THREE.Mesh(ribbonGeo26(pts,1.15,1.15),
      new THREE.MeshBasicMaterial({color:0x111827,side:THREE.DoubleSide,
        depthTest:false,transparent:true,opacity:0.85}));
    casing.renderOrder=997;casing.frustumCulled=false;
    var line=new THREE.Mesh(ribbonGeo26(pts,0.8,1.28),
      new THREE.MeshBasicMaterial({color:0xffd21f,side:THREE.DoubleSide,
        depthTest:false}));
    line.renderOrder=998;line.frustumCulled=false;
    routeGroup26.add(casing);routeGroup26.add(line);
    var dy=surf26(dest.x,dest.z);
    var beam=new THREE.Mesh(
      new THREE.CylinderGeometry(0.6,0.6,34,10,1,true),
      new THREE.MeshBasicMaterial({color:0xdc2626,transparent:true,
        opacity:0.55,side:THREE.DoubleSide,depthTest:false}));
    beam.position.set(dest.x,dy+17,dest.z);
    beam.renderOrder=999;beam.frustumCulled=false;
    routeGroup26.add(beam);
    var pin=new THREE.Mesh(new THREE.SphereGeometry(1.4,12,10),
      new THREE.MeshBasicMaterial({color:0xdc2626,depthTest:false}));
    pin.position.set(dest.x,dy+3.2,dest.z);
    pin.renderOrder=999;pin.frustumCulled=false;
    routeGroup26.add(pin);
    scene.add(routeGroup26);
    routeKey26=key;
    diag.routeBuilt26=(diag.routeBuilt26||0)+1;
    return pts;
  }catch(e){diag.routeErr=String(e);return null;}
}
diag.applyRoute26=applyRoute26;
setInterval(applyRoute26,400);
try{
  if(typeof updateRoute==='function'&&!updateRoute._stage26){
    var ur26=function(){return applyRoute26();};
    ur26._stage26=true;updateRoute=ur26;window.updateRoute=ur26;
  }
  if(typeof setDest==='function'&&!setDest._stage26){
    var _sd26=setDest;
    var sd26=function(x,z,name){
      routeKey26='';
      var r=_sd26(x,z,name);
      applyRoute26();
      if(mapOpen()&&typeof drawMap==='function')drawMap();
      return r;
    };
    sd26._stage26=true;setDest=sd26;window.setDest=sd26;
  }
  if(typeof clearDest==='function'&&!clearDest._stage26){
    var _cd26=clearDest;
    var cd26=function(){
      var r=_cd26.apply(this,arguments);
      if(routeGroup26)routeGroup26.visible=false;
      if(pill26El)pill26El.style.display='none';
      routeKey26='';
      return r;
    };
    cd26._stage26=true;clearDest=cd26;window.clearDest=cd26;
  }
}catch(e){diag.routeWrapErr=String(e);}

/* ---------- map/minimap labels + yellow route on top ------------- */
function drawRouteCanvas26(c,W,H,project){
  try{
    if(typeof dest==='undefined'||!dest||
       typeof player==='undefined'||!player)return;
    var pts=roadRoute26(dest.x,dest.z);
    if(!pts)return;
    [['rgba(0,0,0,.75)',7],['#ffd21f',4.4]].forEach(function(style){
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
    diag.mapRoute26=(diag.mapRoute26||0)+1;
  }catch(e){diag.mapRouteErr=String(e);}
}
function withCleanLabels26(canvas,fn){
  if(!canvas)return fn();
  var c=canvas.getContext('2d');
  if(!c)return fn();
  var origFill=c.fillText,origStroke=c.strokeText;
  var labels=[];
  c.fillText=function(t,x,y){
    labels.push({t:String(t),x:x,y:y,font:c.font,fill:c.fillStyle,
      align:c.textAlign,stroke:false,
      w:(c.measureText?c.measureText(String(t)).width:String(t).length*7)});
  };
  c.strokeText=function(t,x,y){
    labels.push({t:String(t),x:x,y:y,font:c.font,fill:c.strokeStyle,
      align:c.textAlign,stroke:true,
      w:(c.measureText?c.measureText(String(t)).width:String(t).length*7)});
  };
  var r;
  try{r=fn();}
  finally{c.fillText=origFill;c.strokeText=origStroke;}
  var kept=keepLabels26(labels);
  kept.forEach(function(L){
    try{
      c.save();
      c.font=L.font;c.textAlign=L.align||'left';
      if(L.stroke){c.strokeStyle=L.fill;origStroke.call(c,L.t,L.x,L.y);}
      else{c.fillStyle=L.fill;origFill.call(c,L.t,L.x,L.y);}
      c.restore();
    }catch(e){}
  });
  diag.labelsSeen26=labels.length;
  diag.labelsKept26=kept.length;
  return r;
}
try{
  if(typeof drawMap==='function'&&!drawMap._stage26){
    var _dm26=drawMap;
    var dm26=function(){
      var self=this,args=arguments;
      var r=withCleanLabels26($('mapCanvas'),function(){
        return _dm26.apply(self,args);});
      try{
        var mc=$('mapCanvas');
        if(mc&&typeof mapWorldToScreen==='function'){
          var c=mc.getContext('2d');
          c.save();c.beginPath();c.rect(0,0,mc.width,mc.height);c.clip();
          drawRouteCanvas26(c,mc.width,mc.height,function(x,z){
            return mapWorldToScreen(x,z);});
          c.restore();
        }
      }catch(e){diag.dm26Err=String(e);}
      return r;
    };
    dm26._stage26=true;drawMap=dm26;window.drawMap=dm26;
    diag.drawMapWrapped=true;
  }
  if(typeof drawMinimap==='function'&&!drawMinimap._stage26){
    var _dmm26=drawMinimap;
    var dmm26=function(){
      var self=this,args=arguments;
      return withCleanLabels26($('minimap'),function(){
        return _dmm26.apply(self,args);});
    };
    dmm26._stage26=true;drawMinimap=dmm26;window.drawMinimap=dmm26;
    diag.drawMinimapWrapped=true;
  }
}catch(e){diag.labelWrapErr=String(e);}

/* world label sprites: hide exact duplicates at the same spot */
setInterval(function(){
  try{
    if(typeof scene==='undefined'||!scene||!window._worldDone)return;
    var seen={},hidden=0;
    scene.traverse(function(o){
      if(!o.isSprite||!o.visible)return;
      var wp=(typeof THREE!=='undefined'&&THREE.Vector3)?
        new THREE.Vector3():{x:0,y:0,z:0};
      try{o.getWorldPosition(wp);}catch(e){return;}
      var mapId=(o.material&&o.material.map&&o.material.map.uuid)||'';
      var key=mapId+'|'+Math.round(wp.x/3)+','+Math.round(wp.y/3)+
        ','+Math.round(wp.z/3);
      if(seen[key]){o.visible=false;hidden++;}
      else seen[key]=true;
    });
    if(hidden)diag.duplicateLabelsHidden26=
      (diag.duplicateLabelsHidden26||0)+hidden;
  }catch(e){diag.spriteLabelErr=String(e);}
},4000);

diag.ready=true;
})();
