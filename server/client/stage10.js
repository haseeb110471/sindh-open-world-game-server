/* GPA Sindh STAGE 10 (2026-12-13 night playtest, JagguTest Karachi).
   Boss standing permission: keep fixing until the whole game is right.
   Bullets/P92 STAY. Loaded last, everything guarded, diag window.__gpaStage10.
   Root causes addressed:
   - stage8 uiTick HID btnEnter whenever the toolbar showed; core hid it
     when no vehicle near; stage6 showed it — flicker + bottom-clipped
     under the toolbar, clicks landing on the toolbar instead.
   - Space in Places search hit the global jump handler (space eaten)
     and re-triggered the focused Use button (Hospital panel over Places).
   - Local taxi was an invisible wait + teleport: map stayed open, stale
     interact pill, speedometer counted the teleport at 50x scale,
     arrival spot ~10u short with setDest still pointing at Sea View,
     second minimum fare, camera inside whatever was behind.
   - Sea View scenery was built ~287u south in the sea (stage8 coords).
   - Night minimap: stage9 repaint only ran in daytime.
   - Save sync dropped while in flight; stale snapshots could win. */
(function(){
'use strict';
var diag=window.__gpaStage10={version:1};
function $(id){return document.getElementById(id);}
function toastSafe(m){try{if(typeof toast==='function')toast(m);}catch(e){}}
function fmtClock(mins){mins=((Math.round(mins)%1440)+1440)%1440;
  var h=Math.floor(mins/60),m=mins%60,ap=h>=12?'PM':'AM';
  return (h%12===0?12:h%12)+':'+String(m).padStart(2,'0')+' '+ap;}
function seaViewPos(){return {x:(67.03-67.5)*900,z:(24.9-24.813)*900};}
function mazarPos(){return {x:(67.0408-67.5)*900,z:(24.9-24.8754)*900};}
function hudUp(){var h=$('hud');return h&&getComputedStyle(h).display!=='none';}
function mapOpen(){var f=$('fullMap');return !!(f&&f.classList.contains('open'));}
function panelOpen(){var p=$('panel');return !!(p&&p.classList.contains('open'));}
function closeMap(){var f=$('fullMap');if(f)f.classList.remove('open');
  var mp=$('mapPlaces');if(mp)mp.style.display='none';}

/* ---------- 1) CSS: canonical controls pinned, never clipped ---------- */
try{
  var css=document.createElement('style');
  css.textContent=
   '#netPill{max-width:118px!important;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
   '#topbar{max-width:calc(100% - 285px)!important}'+
   '#btnEnter{position:fixed!important;right:14px!important;bottom:226px!important;'+
     'width:92px!important;height:56px!important;z-index:10003!important;'+
     'font-size:15px!important;font-weight:900!important;border-radius:14px!important;'+
     'background:rgba(22,101,52,.94)!important;color:#fff!important;pointer-events:auto!important}'+
   '#btnGas{bottom:150px!important}#btnBrake{bottom:78px!important}'+
   '#gpaToolbar{bottom:8px!important;z-index:9998!important}'+
   '#interact{z-index:10001!important}';
  document.head.appendChild(css);
  diag.css=true;
}catch(e){diag.cssErr=String(e);}

/* ---------- 2) ENTER/DRIVE/EXIT: one button, always visible, works ---------- */
function nearestCar(maxD,ownOnly){
  try{
    if(typeof vehicles3d==='undefined'||typeof player==='undefined'||!player)return null;
    var best=null,bd=maxD;
    vehicles3d.forEach(function(v){
      if(!v||!v.userData||v.userData.traffic||v.userData.remoteCar)return;
      if(ownOnly&&!v.userData.ownedByMe)return;
      var d=Math.hypot(player.position.x-v.position.x,player.position.z-v.position.z);
      if(d<bd){bd=d;best=v;}
    });
    if(best)best._s10d=bd;
    return best;
  }catch(e){return null;}
}
function enter10(){
  try{
    if(typeof inVehicle!=='undefined'&&inVehicle){
      if(typeof exitVehicle==='function')exitVehicle();
      diag.exited=(diag.exited||0)+1;return;
    }
    var v=nearestCar(16,true)||nearestCar(10,false);
    if(!v){toastSafe('No car near — tap GARAGE, your car comes in front of you');return;}
    inVehicle=v;v.userData.speed=0;
    try{if(typeof engineStart==='function')engineStart();}catch(e){}
    if(typeof updateHUD==='function')updateHUD();
    toastSafe('🚗 DRIVE — GAS pedal to drive, EXIT to get out. Friends press ENTER (4 seats)');
    diag.entered=(diag.entered||0)+1;
  }catch(e){diag.enterErr=String(e);}
}
window.__gpaEnter10=enter10;
function enterTick(){
  try{
    var b=$('btnEnter');if(!b)return;
    if(!b._s10){b._s10=true;
      b.addEventListener('click',function(ev){
        ev.preventDefault();ev.stopImmediatePropagation();enter10();
      },true);
    }
    if(!hudUp()){b.style.display='none';return;}
    b.style.display='block';b.style.visibility='visible';b.style.opacity='1';
    var driving=(typeof inVehicle!=='undefined'&&!!inVehicle);
    var label=driving?'EXIT':(nearestCar(16,true)?'DRIVE':
      (nearestCar(10,false)?'ENTER':'DRIVE'));
    if(b.textContent!==label)b.textContent=label;
    /* toolbar duplicate stays hidden (stage9), canonical is this one */
    var bar=$('gpaToolbar');
    if(bar)bar.querySelectorAll('button').forEach(function(x){
      var t=(x.textContent||'').trim().toUpperCase();
      if(t==='ENTER'||t==='EXIT'||t==='DRIVE')x.style.display='none';
    });
    /* GAS/BRAKE only while driving, always above panels */
    ['btnGas','btnBrake','btnLights'].forEach(function(id){
      var p=$(id);if(p)p.style.display=driving?'block':'none';
    });
  }catch(e){diag.enterTickErr=String(e);}
}

/* ---------- 3) Keyboard: typing wins, map keys never fire game actions ---------- */
try{
  window.addEventListener('keydown',function(ev){
    var t=ev.target;
    var typing=t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.tagName==='SELECT'||t.isContentEditable);
    if(typing){
      /* space must insert a space in Places search, never jump/Use */
      ev.stopImmediatePropagation();
      return;
    }
    if(mapOpen()&&/^(Space|KeyE|KeyF|KeyR|KeyQ|KeyT|KeyC|KeyL|KeyJ|KeyK|KeyW|KeyA|KeyS|KeyD)$/.test(ev.code)){
      ev.preventDefault();ev.stopImmediatePropagation();
      diag.mapKeyBlocked=(diag.mapKeyBlocked||0)+1;
    }
  },true);
  diag.keyGuard=true;
}catch(e){diag.keyErr=String(e);}

/* ---------- 4) Online pill short + stale interact pill cleared ---------- */
function pillTick(){
  try{
    var np=$('netPill');
    if(np){
      var on=/Online/.test(np.textContent||'');
      var want=on?'🟢 Online':'🔴 Offline';
      if(np.textContent!==want){np.title=np.textContent;np.textContent=want;}
    }
    var ib=$('interact');
    if(ib){ib.tabIndex=-1;
      if((mapOpen()||panelOpen())&&document.activeElement===ib)ib.blur();}
    if(ib&&ib.style.display!=='none'){
      var driving=(typeof inVehicle!=='undefined'&&!!inVehicle);
      var kind=null;
      try{if(typeof nearestKind==='function')kind=nearestKind();}catch(e){}
      var near=!!nearestCar(10,false);
      if(mapOpen()||panelOpen()||(!driving&&!kind&&!near)||
         (typeof S!=='undefined'&&S&&S.trip)){
        ib.style.display='none';diag.stalePillHidden=(diag.stalePillHidden||0)+1;
      }
    }
    /* map never stays open over a trip */
    if(mapOpen()&&typeof S!=='undefined'&&S&&(S.trip||window.__gpaLocalTripActive)){
      closeMap();diag.mapClosedForTrip=(diag.mapClosedForTrip||0)+1;
    }
  }catch(e){diag.pillErr=String(e);}
}

/* ---------- 5) Speedometer: 1 unit = 1 m, teleports never counted ---------- */
var speedEl=null,lastPos=null;
function speedTick(){
  try{
    /* hide the stage8 speedometer (50x scale, no id) */
    document.querySelectorAll('div').forEach(function(el){
      if(el.id!=='gpaSpeed10'&&el.children.length===0&&
         /^\d+\s*km\/h$/.test((el.textContent||'').trim())&&
         el.style.position==='fixed')el.style.display='none';
    });
    if(!speedEl){
      speedEl=document.createElement('div');speedEl.id='gpaSpeed10';
      speedEl.style.cssText='position:fixed;bottom:150px;left:50%;transform:translateX(-50%);'+
        'background:rgba(0,0,0,.55);color:#fff;padding:2px 12px;border-radius:12px;'+
        'font-size:14px;font-weight:800;z-index:10000;pointer-events:none';
      document.body.appendChild(speedEl);
    }
    if(!hudUp()||typeof player==='undefined'||!player||
       (typeof S!=='undefined'&&S&&S.trip)||window.__gpaLocalTripActive||
       !(typeof inVehicle!=='undefined'&&inVehicle)){
      speedEl.style.display='none';lastPos=null;return;
    }
    speedEl.style.display='block';
    var kmh=0;
    if(typeof inVehicle!=='undefined'&&inVehicle){
      kmh=Math.abs(inVehicle.userData.speed||0)*3.6;
      lastPos=null;
    }else{
      var now=Date.now();
      if(lastPos){
        var dt=(now-lastPos.t)/1000;
        var dist=Math.hypot(player.position.x-lastPos.x,player.position.z-lastPos.z);
        if(dt>0.15&&dt<2&&dist<25)kmh=Math.min(15,dist/dt*3.6);
        else kmh=0;
      }
      lastPos={x:player.position.x,z:player.position.z,t:now};
    }
    kmh=Math.max(0,Math.min(160,Math.round(kmh)));
    var txt=kmh+' km/h';
    if(speedEl.textContent!==txt)speedEl.textContent=txt;
  }catch(e){diag.speedErr=String(e);}
}

/* ---------- 6) Player: legs visible, never sunk, never invisible ---------- */
function playerTick(){
  try{
    if(typeof player==='undefined'||!player)return;
    var driving=(typeof inVehicle!=='undefined'&&!!inVehicle);
    var fp=(typeof camMode!=='undefined'&&camMode===1);
    /* seat-lock residue: trip ended but still pinned in hidden taxi */
    if(driving&&typeof S!=='undefined'&&S&&!S.trip&&inVehicle.userData&&
       inVehicle.userData.traffic&&window.__gpaWasTrip){
      inVehicle=null;driving=false;
      if(typeof groundH==='function')
        player.position.y=groundH(player.position.x,player.position.z);
      diag.seatLockCleared=(diag.seatLockCleared||0)+1;
    }
    window.__gpaWasTrip=!!(typeof S!=='undefined'&&S&&S.trip);
    if(typeof playerParts!=='undefined'&&playerParts&&playerParts.body&&!fp)
      playerParts.body.visible=true;
    if(!fp){
      player.visible=true;
      if(typeof playerParts!=='undefined'&&playerParts){
        var pp=playerParts;
        [pp.body,pp.legL,pp.legR,pp.shinL,pp.shinR,pp.armL,pp.armR,pp.head].forEach(function(o){
          if(o){o.visible=true;o.frustumCulled=false;
            if(o.traverse)o.traverse(function(m){m.visible=true;m.frustumCulled=false;});}
        });
        if(pp.waistBack)pp.waistBack.visible=false;
        if(pp.belt)pp.belt.visible=false;
        if(pp.badge)pp.badge.visible=false;
        if(typeof mat==='function'){
          [pp.legMeshL,pp.legMeshR].forEach(function(m){if(m)m.material=mat(0x2f3b52);});
          [pp.shinL,pp.shinR].forEach(function(sh){
            if(sh)sh.children.forEach(function(c){
              if(c.isMesh&&c.position.y>-0.3)c.material=mat(0x27334a);});
          });
        }
        if(pp.hemMesh){pp.hemMesh.scale.y=0.5;pp.hemMesh.position.y=-0.14;}
        if(pp.body&&pp.body.position.y<0)pp.body.position.y=0;
        if(Math.abs(player.rotation.x)>0.05)player.rotation.x=0;
        if(Math.abs(player.rotation.z)>0.05)player.rotation.z=0;
      }
    }
    if(!driving&&typeof groundH==='function'){
      var gh=groundH(player.position.x,player.position.z);
      var w=null;
      try{if(typeof waterAt==='function')w=waterAt(player.position.x,player.position.z);}catch(e){}
      var floor=gh-(w?(w.deep?0.95:0.35):0);
      if(player.position.y<floor)player.position.y=floor;
      /* visual slab/platform top above groundH: lift out of the pit */
      if(!w&&player.position.y<gh+0.02&&typeof colliders!=='undefined'){
        /* no-op guard: groundH already includes floorZones */
      }
    }
  }catch(e){diag.playerErr=String(e);}
}

/* ---------- 7) Minimap never black, day or night ---------- */
try{
  if(typeof drawMinimap==='function'&&!drawMinimap._stage10){
    var _dmm10=drawMinimap,lastPaint10=0;
    var dmm10=function(){
      var _yawBak=null;
      try{ if(typeof yaw!=='undefined'){_yawBak=yaw;yaw=yaw+0.02;} }catch(e){}
      var r=_dmm10();
      try{ if(_yawBak!=null)yaw=_yawBak; }catch(e){}
      try{
        var cv=$('minimap');
        if(!cv||typeof player==='undefined'||!player)return r;
        if(Date.now()-lastPaint10<700)return r;
        var c=cv.getContext('2d'),W=cv.width,H=cv.height;
        var img=c.getImageData(0,0,W,H).data,dark=0,n=0;
        for(var i=0;i<img.length;i+=16*4){n++;if(img[i]+img[i+1]+img[i+2]<110)dark++;}
        if(n&&dark/n>0.35){
          lastPaint10=Date.now();
          var px=player.position.x,pz=player.position.z,sc=0.30;
          c.fillStyle=px<-650?'#a98a56':'#2e6b34';c.fillRect(0,0,W,H);
          var sv=seaViewPos();
          if(Math.hypot(px-sv.x,pz-sv.z)<900){
            var seaY=H/2+(sv.z+40-pz)*sc;
            c.fillStyle='#0e5e8a';c.fillRect(0,Math.max(0,seaY),W,H);
          }
          c.strokeStyle='#14161a';c.lineCap='round';c.lineWidth=3;c.beginPath();
          if(typeof roadLinks!=='undefined')roadLinks.forEach(function(s){
            var x1=W/2+(s[0]-px)*sc,y1=H/2+(s[1]-pz)*sc;
            var x2=W/2+(s[2]-px)*sc,y2=H/2+(s[3]-pz)*sc;
            if((x1<-20&&x2<-20)||(x1>W+20&&x2>W+20)||(y1<-20&&y2<-20)||(y1>H+20&&y2>H+20))return;
            c.moveTo(x1,y1);c.lineTo(x2,y2);
          });
          c.stroke();
          if(typeof dest!=='undefined'&&dest&&typeof routeCache!=='undefined'&&routeCache.length>1){
            c.strokeStyle='#ffd21f';c.lineWidth=3.6;c.beginPath();
            routeCache.forEach(function(p,i){
              var x=W/2+(p.x-px)*sc,y=H/2+(p.z-pz)*sc;
              if(i)c.lineTo(x,y);else c.moveTo(x,y);
            });c.stroke();
          }
          c.save();c.translate(W/2,H/2);
          c.fillStyle='#2563eb';c.strokeStyle='#fff';c.lineWidth=2;
          c.beginPath();c.moveTo(0,-11);c.lineTo(7,8);c.lineTo(0,4);c.lineTo(-7,8);
          c.closePath();c.fill();c.stroke();c.restore();
          c.fillStyle='rgba(0,0,0,.6)';c.fillRect(4,4,24,20);
          c.fillStyle='#fff';c.font='bold 13px system-ui';c.fillText('N↑',7,19);
          diag.minimapRepainted10=(diag.minimapRepainted10||0)+1;
        }
      }catch(e){diag.mmErr=String(e);}
      return r;
    };
    dmm10._stage10=true;drawMinimap=dmm10;
    diag.minimapGuard10=true;
  }
}catch(e){diag.mmWrapErr=String(e);}

/* ---------- 8) Sea View scenery AT Sea View + promenade ---------- */
var scenery10=false;
function sceneryTick10(){
  try{
    if(scenery10||typeof THREE==='undefined'||typeof scene==='undefined'||!scene||
       typeof player==='undefined'||!player)return;
    var sv=seaViewPos();
    if(Math.hypot(player.position.x-sv.x,player.position.z-sv.z)>700)return;
    scenery10=true;
    function box10(w,h,d,color,x,y,z){
      var m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),
        new THREE.MeshLambertMaterial({color:color}));
      m.position.set(x,y,z);scene.add(m);return m;
    }
    /* promenade slab + road edge along the sea */
    box10(190,0.25,14,0x9aa0a3,sv.x,0.12,sv.z+2);
    box10(190,0.3,1.2,0xf5b301,sv.x,0.3,sv.z+9);
    if(typeof makeNameSprite==='function'){
      var sign=makeNameSprite('Sea View','#ffffff');
      sign.position.set(sv.x,7.5,sv.z-6);sign.scale.set(16,3.4,1);scene.add(sign);
    }
    box10(0.5,6.5,0.5,0x3a4149,sv.x-6,3.25,sv.z-6);
    box10(0.5,6.5,0.5,0x3a4149,sv.x+6,3.25,sv.z-6);
    for(var i=0;i<9;i++){
      var tx=sv.x-80+i*20,tz=sv.z+6;
      var trunk=new THREE.Mesh(new THREE.CylinderGeometry(0.22,0.32,6.5,6),
        new THREE.MeshLambertMaterial({color:0x8a6b45}));
      trunk.position.set(tx,3.25,tz);trunk.rotation.z=0.12;scene.add(trunk);
      var crown=new THREE.Mesh(new THREE.ConeGeometry(3.2,2.2,8),
        new THREE.MeshLambertMaterial({color:0x2e8b57}));
      crown.position.set(tx+0.8,7.2,tz);scene.add(crown);
      box10(3,0.35,1,0x9a7b4f,tx+5,0.8,tz-3);
      box10(0.18,4.6,0.18,0x3a4149,tx+10,2.3,sv.z-8);
      var lamp=new THREE.Mesh(new THREE.SphereGeometry(0.32,8,6),
        new THREE.MeshBasicMaterial({color:0xffe9a8}));
      lamp.position.set(tx+10,4.8,sv.z-8);scene.add(lamp);
    }
    diag.seaViewScenery10=true;
  }catch(e){diag.sceneryErr=String(e);}
}

/* ---------- 9) Local trip done right ---------- */
function roadKm10(x,z){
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
    var pos=place==='Sea View'?seaViewPos():mazarPos();
    var d=roadKm10(pos.x,pos.z)||0;
    if(d<0.3){toastSafe('You are already at '+place);return;}
    var fare=Math.max(50,Math.round(d*rate));
    if(typeof S==='undefined'||!S)return;
    if(S.cash+S.bank<fare){toastSafe('Not enough money — fare '+fare);return;}
    var pay=Math.min(S.cash,fare);S.cash-=pay;S.bank-=(fare-pay);
    window.__gpaLocalTripActive={place:place,fare:fare,km:d,mode:mode};
    closeMap();
    if(typeof closePanel==='function')closePanel();
    var ib=$('interact');if(ib)ib.style.display='none';
    if(typeof inVehicle!=='undefined'&&inVehicle&&typeof exitVehicle==='function')
      exitVehicle();
    var gameMins=Math.max(2,Math.round(d/(mode==='Taxi'?70:60)*60));
    var waitMs=Math.min(15000,Math.max(3000,gameMins*400));
    toastSafe(mode+' to '+place+' — '+d.toFixed(1)+' km, fare Rs '+fare);
    if(typeof updateHUD==='function')updateHUD();
    if(typeof persist==='function')persist();
    setTimeout(function(){
      try{
        /* arrival ON the promenade, validated for player + camera */
        var ax=pos.x,az=place==='Sea View'?pos.z-4:pos.z+18;
        var spots=[[0,0],[6,0],[-6,0],[12,0],[-12,0],[0,-6],[0,6]];
        var spot=null;
        for(var i=0;i<spots.length;i++){
          var x=ax+spots[i][0],z=az+spots[i][1];
          if(typeof collides!=='function'||!collides(x,z,null,null,player,1.2)){spot=[x,z];break;}
        }
        if(!spot)spot=[ax,az];
        player.position.x=spot[0];player.position.z=spot[1];
        if(typeof groundH==='function')player.position.y=groundH(spot[0],spot[1]);
        player.visible=true;
        /* face the sea (south) at Sea View so camera sits on open road */
        try{yaw=place==='Sea View'?0:Math.PI;}catch(e){}
        player.rotation.y=(typeof yaw!=='undefined'?yaw:0);
        S.city='Karachi';
        if(typeof clearDest==='function')clearDest(true);
        else try{dest=null;}catch(e){}
        var nh=$('navHint');if(nh)nh.style.display='none';
        /* clock advances by exactly the displayed trip minutes */
        try{window.__gpaClockJump=true;S.gameMin=(S.gameMin+gameMins)%1440;}catch(e){}
        window.__gpaLocalTripActive=null;
        lastPos=null;
        toastSafe('Arrived: '+place);
        if(typeof updateHUD==='function')updateHUD();
        if(typeof persist==='function')persist();
        diag.localArrived10=place;
      }catch(e){window.__gpaLocalTripActive=null;diag.localErr=String(e);}
    },waitMs);
  }catch(e){window.__gpaLocalTripActive=null;diag.localErr=String(e);}
};
/* travel panel: no second fare when already there */
function travelPanelTick(){
  try{
    var pb=$('panelBody');if(!pb||!panelOpen())return;
    if(!/Sea View \(Karachi\)/.test(pb.innerHTML))return;
    var sv=seaViewPos();
    if(typeof player!=='undefined'&&player&&
       Math.hypot(player.position.x-sv.x,player.position.z-sv.z)<8){
      pb.querySelectorAll('.item').forEach(function(it){
        if(/Sea View \(Karachi\)/.test(it.textContent)){
          it.innerHTML='<b>Sea View (Karachi)</b><p>You are here ✓</p>';
        }
      });
    }
  }catch(e){}
}
/* city travel also closes the map */
try{
  if(typeof window.travelTo==='function'&&!window.travelTo._stage10){
    var _tt10=window.travelTo;
    var tt10=function(){closeMap();return _tt10.apply(this,arguments);};
    tt10._stage10=true;window.travelTo=tt10;
  }
}catch(e){}

/* ---------- 10) GARAGE: car in front, facing player, panel opens ---------- */
function garageFix10(){
  try{
    if(typeof vehicles3d==='undefined'||typeof player==='undefined'||!player)return;
    var own=null;
    vehicles3d.forEach(function(v){if(v.userData&&v.userData.ownedByMe)own=v;});
    if(!own)return;
    /* direction the camera is looking (player - camera), horizontal */
    var dx=0,dz=1;
    if(typeof camera!=='undefined'&&camera){
      dx=player.position.x-camera.position.x;
      dz=player.position.z-camera.position.z;
      var l=Math.hypot(dx,dz);if(l>0.1){dx/=l;dz/=l;}else{dx=0;dz=1;}
    }
    var placed=false;
    [7,8.5,6,10].forEach(function(dist){
      if(placed)return;
      var x=player.position.x+dx*dist,z=player.position.z+dz*dist;
      if(typeof collides==='function'&&collides(x,z,null,null,null,2.6))return;
      own.position.x=x;own.position.z=z;placed=true;
    });
    if(!placed){
      own.position.x=player.position.x+dx*7;
      own.position.z=player.position.z+dz*7;
    }
    own.rotation.set(0,Math.atan2(player.position.x-own.position.x,
                                  player.position.z-own.position.z),0);
    own.scale.set(1,1,1);
    if(typeof groundH==='function')
      own.position.y=groundH(own.position.x,own.position.z);
    own.visible=true;
    fortunerFix10(own);
    diag.garageInFront10=true;
    if(typeof openPanel==='function'){
      var name=own.userData.type||'Your car';
      openPanel('Garage — your car',
        '<div class="item"><b>'+name+'</b><p>Delivered in front of you, facing you. '+
        'Press DRIVE (green button) to drive. Friends press ENTER to sit — 4 seats.</p>'+
        '<button class="btnSmall" onclick="__gpaEnter10()">DRIVE</button></div>');
    }
  }catch(e){diag.garageErr=String(e);}
}
document.addEventListener('click',function(ev){
  var t=(ev.target&&ev.target.textContent||'').trim().toUpperCase();
  if(t.indexOf('GARAGE')>=0)setTimeout(garageFix10,550);
},true);

/* ---------- 11) Fortuner finish: plain colour, plate flush, no posts ---------- */
function fortunerFix10(car){
  try{
    if(!car||!car.userData||!car.userData.isFortunerGLB)return;
    if(car.userData._stage10Fixed)return;
    car.userData._stage10Fixed=true;
    var isWhite=/White/.test(car.userData.type||'');
    car.traverse(function(o){
      if(o.isMesh&&o.material&&o.material.map&&!o.userData._vehOverlay&&
         !(o.geometry&&o.geometry.type==='CylinderGeometry')){
        try{
          o.material=o.material.clone();
          o.material.map=null;
          if(o.material.specularMap)o.material.specularMap=null;
          o.material.needsUpdate=true;
          diag.paintAtlasRemoved=(diag.paintAtlasRemoved||0)+1;
        }catch(e){}
      }
      if(!o.isMesh||!o.geometry)return;
      var p=o.geometry.parameters||{};
      /* black roof posts / snorkel uprights above the body */
      var wp=new THREE.Vector3();o.getWorldPosition(wp);
      var localY=wp.y-car.position.y;
      if(localY>1.95&&((p.height||0)>0.5)&&((p.width||9)<0.35||(p.radiusTop||9)<0.2)){
        o.visible=false;diag.postsHidden=(diag.postsHidden||0)+1;return;
      }
      /* merged number plates: lift flush onto the bumper */
      try{
        o.geometry.computeBoundingBox();
        var bb=o.geometry.boundingBox;
        if(bb){
          var w=bb.max.x-bb.min.x,h=bb.max.y-bb.min.y,d=bb.max.z-bb.min.z;
          if(w<0.75&&h<0.3&&d>3.5&&bb.min.y<0.55){
            o.position.y+=0.32;diag.plateLifted=(diag.plateLifted||0)+1;
          }
        }
      }catch(e){}
      /* plain white paint: blue-grey paint vertices -> white (glass/trim kept) */
      if(isWhite&&o.geometry.attributes&&o.geometry.attributes.color){
        var col=o.geometry.attributes.color;
        var changed=0;
        for(var i=0;i<col.count;i++){
          var r=col.getX(i),g=col.getY(i),b=col.getZ(i);
          var mx=Math.max(r,g,b),mn=Math.min(r,g,b);
          if(mx>0.38&&mx<0.97&&(mx-mn)<0.35&&b>=r){
            col.setXYZ(i,0.96,0.96,0.95);changed++;
          }
        }
        if(changed){col.needsUpdate=true;diag.paintWhitened=changed;}
      }
    });
  }catch(e){diag.fortErr=String(e);}
}
function vehiclesTick10(){
  try{
    if(typeof vehicles3d==='undefined')return;
    vehicles3d.forEach(function(v){fortunerFix10(v);});
  }catch(e){}
}

/* ---------- 12) Floating junk near player, rescanned after teleports ---------- */
var junkCell10='';
function junkTick10(){
  try{
    if(typeof scene==='undefined'||!scene||typeof player==='undefined'||!player||
       typeof THREE==='undefined')return;
    var cell=Math.round(player.position.x/120)+','+Math.round(player.position.z/120);
    if(cell===junkCell10)return;
    junkCell10=cell;
    var px=player.position.x,pz=player.position.z,meshes=[];
    scene.traverse(function(o){if(o.isMesh&&o.geometry&&o.visible)meshes.push(o);});
    var idx=0;
    (function chunk(){
      var t0=performance.now();
      while(idx<meshes.length&&performance.now()-t0<5){
        var o=meshes[idx++];
        try{
          var wp=new THREE.Vector3();o.getWorldPosition(wp);
          if(Math.hypot(wp.x-px,wp.z-pz)>260)continue;
          var p=o.geometry.parameters||{};
          var w=(p.width||0)*Math.abs(o.scale.x||1),
              h=(p.height||0)*Math.abs(o.scale.y||1),
              d=(p.depth||0)*Math.abs(o.scale.z||1);
          var gh=(typeof groundH==='function')?groundH(wp.x,wp.z):0;
          if(o.geometry.type==='PlaneGeometry'&&w>18&&d>7&&wp.y>gh+2.2){
            o.visible=false;diag.planesHidden10=(diag.planesHidden10||0)+1;continue;
          }
          if(w>10&&h>2.2&&d<1.4&&wp.y-h/2>gh+2.6){
            o.visible=false;diag.slabWallsHidden10=(diag.slabWallsHidden10||0)+1;continue;
          }
          if(h>0&&h<1.0&&w>12&&d>8&&wp.y>gh+2.2){
            o.visible=false;diag.platformsHidden10=(diag.platformsHidden10||0)+1;continue;
          }
          /* floating black slab in the sky */
          if(w>6&&d>4&&h>0&&h<2.5&&wp.y>gh+7&&o.parent===scene){
            o.visible=false;diag.skySlabsHidden=(diag.skySlabsHidden||0)+1;continue;
          }
          if(o.geometry.type==='CylinderGeometry'&&(p.height||0)>3.5&&
             (p.radiusTop||1)<0.35&&!o.isInstancedMesh){
            var bottom=wp.y-(p.height||0)/2;
            if(bottom>gh+0.6||Math.abs(o.rotation.x)>0.06||Math.abs(o.rotation.z)>0.06){
              o.rotation.x=0;o.rotation.z=0;o.position.y-=(bottom-gh);
              diag.polesGrounded10=(diag.polesGrounded10||0)+1;
            }
          }
        }catch(e){}
      }
      if(idx<meshes.length)setTimeout(chunk,0);
    })();
  }catch(e){diag.junkErr=String(e);}
}

/* ---------- 13) Save sync: queue, never drop, flush on leave ---------- */
try{
  if(typeof syncSaveToServer==='function'&&!syncSaveToServer._stage10){
    var _sync10=syncSaveToServer,dirty10=false,running10=false;
    var sync10=function(){
      if(running10){dirty10=true;return Promise.resolve();}
      running10=true;
      var done=function(){
        running10=false;
        if(dirty10){dirty10=false;setTimeout(sync10,300);}
      };
      try{
        var r=_sync10();
        if(r&&r.then)r.then(done,done);else setTimeout(done,800);
        return r;
      }catch(e){done();}
    };
    sync10._stage10=true;syncSaveToServer=sync10;
    diag.syncQueue10=true;
  }
  window.addEventListener('beforeunload',function(){
    try{if(typeof persist==='function')persist();}catch(e){}
  });
  document.addEventListener('visibilitychange',function(){
    if(document.hidden)try{if(typeof persist==='function')persist();}catch(e){}
  });
}catch(e){diag.saveErr=String(e);}

setInterval(function(){enterTick();pillTick();speedTick();travelPanelTick();},200);
setInterval(function(){playerTick();sceneryTick10();vehiclesTick10();junkTick10();},700);
diag.ready=true;
})();
