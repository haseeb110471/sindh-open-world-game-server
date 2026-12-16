/* GPA Sindh STAGE 20 (2026-12-16, Stage 19 playtest failures).
   PREPARED LOCALLY ONLY — do NOT push until boss says ready for the
   approval card. Bullets/P92 STAY. Loaded last, guarded, diag
   __gpaStage20. Outer wraps only; earlier passes preserved.
   Stage 19 failures fixed here:
   - Clocks intermittent: several writers (round vs floor, stale
     first-clock copy) fought at different timers. One floor text is
     re-asserted every animation frame + MutationObserver, covering
     hudClock, the city toast and every time-shaped leaf in the HUD.
   - Route yellow line / roads visible: stage19 rebuilt the ribbon
     on every pill tick (flicker) and stage18's map route could use
     a stale cache. Own cached road-graph route, rebuilt only when
     the path changes, drawn as a raised yellow ribbon with black
     casing + destination beam in 3D, and redrawn on top of the
     full map and minimap together with the highway network.
   - Headlight forward: stage19's single pool could sit sideways /
     behind. Own group aligned to the car's yaw with two elongated
     pools starting at the headlights and extending only forward,
     plus a forward spotlight whose target matrix is updated.
   - Canopy / foundations / collision: instanced sheets are rescanned
     (stage19 checked each instanced mesh once), thin rotated sheets
     are caught by local dimensions, foundations rebuild when the
     wall count changes, and a stuck watchdog nudges player/car out
     of invisible-collider traps instead of leaving them wedged.
   - Benches / lamps: bench slabs at seat height get legs instead
     of vanishing; unsupported globes get a pole to the ground;
     only truly floating pieces are hidden.
   - Taxi animation / arrival: local trip now drives a visible taxi
     along the road route with the camera following, a progress
     pill, then arrival beside the taxi facing the sea / Mazar.
     Fare charged is exactly the quoted fare.
   - White Fortuner visible whole + plate: own Fortuner forced
     visible (no frustum culling, no hidden children except beam
     remnants), tyres on the surface, exactly two whole GPA 786
     plates clear of the bumpers.
   - Map pan bounds / mark drag: one capture-phase drag handler
     (stage17+18 both panned, doubling movement), view centre
     clamped inside the Pakistan bbox on every move, a tap marks
     the destination once, a drag never marks.
   - Character sunk / CAM / P92 alignment: player lifted by its
     real bounding-box bottom, CAM toggle re-seats the camera and
     restores the body in third person, gun mesh aligned to the
     hand and the P92 pill pinned clear of the top bar. */
(function(){
'use strict';
var diag=window.__gpaStage20={version:1};
function $(id){return document.getElementById(id);}
function driving(){return typeof inVehicle!=='undefined'&&!!inVehicle;}
function mapOpen(){var f=$('fullMap');return !!(f&&f.classList.contains('open'));}
function toastSafe(m){try{if(typeof toast==='function')toast(m);}catch(e){}}
function seaPoint20(){
  if(window.__gpaSea19)return window.__gpaSea19;
  if(window.__gpaSea18)return window.__gpaSea18;
  if(window.__gpaSea17)return window.__gpaSea17;
  if(window.__gpaSea15)return window.__gpaSea15;
  return {x:-346,z:100};
}
function mazar20(){return {x:(67.0408-67.5)*900,z:(24.9-24.8754)*900+43};}
function surfY20(x,z){
  var y=0.11;
  try{if(window.__gpaStage19&&window.__gpaStage19.surfY19)
    y=Math.max(y,window.__gpaStage19.surfY19(x,z));}catch(e){}
  try{if(typeof groundH==='function')y=Math.max(y,groundH(x,z)||0);}catch(e){}
  var sea=seaPoint20();
  if(Math.abs(x-sea.x)<=48&&Math.abs(z-sea.z)<=7)y=Math.max(y,0.37);
  return y;
}
diag.surfY20=surfY20;
function km20(x,z){
  try{if(window.__gpaStage19&&window.__gpaStage19.km19fn)
    return window.__gpaStage19.km19fn(x,z);}catch(e){}
  return 2.7;
}
function fare20(km,rate){return Math.max(50,Math.round(km*rate));}
diag.km20fn=km20;diag.fare20=fare20;

/* ---------- CSS: one pill, P92/CAM alignment ------------------- */
try{
  var css=document.createElement('style');
  css.textContent=
   '#gpaNavPill19,#gpaGarage19{display:none!important}'+
   '#gpaNavPill20{position:fixed;left:50%;transform:translateX(-50%);'+
     'top:64px;z-index:100005;background:rgba(10,18,28,.92);color:#fff;'+
     'border:1px solid #ffd21f;border-radius:999px;padding:7px 16px;'+
     'font:700 14px system-ui,sans-serif;display:none;'+
     'pointer-events:none;white-space:nowrap}'+
   '#gpaTrip20{position:fixed;left:50%;transform:translateX(-50%);'+
     'bottom:96px;z-index:100005;background:rgba(10,18,28,.94);'+
     'color:#fff;border:1px solid #ffd21f;border-radius:999px;'+
     'padding:8px 18px;font:700 14px system-ui,sans-serif;'+
     'display:none;pointer-events:none;white-space:nowrap}'+
   '#gunPill{left:8px!important;top:76px!important;z-index:100003!important;'+
     'white-space:nowrap!important}'+
   '#btnCam{display:block!important;visibility:visible!important}'+
   '#actions{z-index:100002!important}'+
   '#btnGas,#btnBrake{pointer-events:auto!important;touch-action:none}';
  document.head.appendChild(css);diag.css=true;
}catch(e){diag.cssErr=String(e);}

/* ---------- one clock, every frame + observer ------------------ */
function fmtClock20(mins){
  mins=((Math.floor(mins)%1440)+1440)%1440;
  var h=Math.floor(mins/60),m=mins%60,ap=h>=12?'PM':'AM';
  return (h%12===0?12:h%12)+':'+String(m).padStart(2,'0')+' '+ap;
}
diag.fmtClock20=fmtClock20;
var clockWriting20=false;
function clockTick20(){
  try{
    if(clockWriting20||typeof S==='undefined'||!S||S.gameMin==null)return;
    var txt=fmtClock20(S.gameMin);
    clockWriting20=true;
    var hc=$('hudClock');
    if(hc&&hc.textContent!==txt)hc.textContent=txt;
    var tt=$('toast');
    if(tt&&/^[A-Za-z ]+ • \d{1,2}:\d{2} [AP]M$/.test((tt.textContent||'').trim())){
      var want=S.city+' • '+txt;
      if(tt.textContent!==want)tt.textContent=want;
    }
    var roots=[$('topbar'),$('hud')];
    roots.forEach(function(root){
      if(!root||!root.querySelectorAll)return;
      root.querySelectorAll('div,span,b').forEach(function(el){
        if(el.children.length!==0)return;
        var t=(el.textContent||'').trim();
        if(/^\d{1,2}:\d{2}\s*(AM|PM)$/.test(t)&&t!==txt)
          el.textContent=txt;
        else if(/^[A-Za-z ]+ • \d{1,2}:\d{2} [AP]M$/.test(t)&&
                el.id!=='toast'){
          var city=t.split(' • ')[0],w2=city+' • '+txt;
          if(t!==w2)el.textContent=w2;
        }
      });
    });
    clockWriting20=false;
    diag.clock20=txt;
  }catch(e){clockWriting20=false;diag.clockErr=String(e);}
}
(function clockLoop20(){requestAnimationFrame(clockLoop20);clockTick20();})();
try{
  var clockObs20=new MutationObserver(function(){clockTick20();});
  [$('hudClock'),$('toast')].forEach(function(el){
    if(el)clockObs20.observe(el,
      {childList:true,characterData:true,subtree:true});});
  diag.clockObserver20=true;
}catch(e){diag.clockObsErr=String(e);}

/* ---------- road route: cached, raised ribbon, map on top ------ */
var route20={key:'',pts:null};
function roadRoute20(tx,tz){
  try{
    if(typeof player==='undefined'||!player)return null;
    var px=player.position.x,pz=player.position.z;
    var key=Math.round(px/20)+','+Math.round(pz/20)+'->'+
            Math.round(tx)+','+Math.round(tz);
    if(route20.key===key&&route20.pts)return route20.pts;
    var pts=null;
    try{if(window.__gpaStage19&&window.__gpaStage19.roadRoute19)
      pts=window.__gpaStage19.roadRoute19(tx,tz);}catch(e){}
    if((!pts||pts.length<2)&&window._graph&&
       typeof findRoute==='function'){
      var path=findRoute(window._graph,px,pz,tx,tz);
      if(path&&path.length>=2)
        pts=[{x:px,z:pz}].concat(path).concat([{x:tx,z:tz}]);
    }
    if(!pts||pts.length<2)return null;
    var out=[pts[0]];
    for(var i=1;i<pts.length;i++)
      if(Math.hypot(pts[i].x-out[out.length-1].x,
                    pts[i].z-out[out.length-1].z)>1.5)out.push(pts[i]);
    if(out.length<2)out=pts;
    route20={key:key,pts:out};
    diag.routePts20=out.length;
    return out;
  }catch(e){diag.routeErr=String(e);return null;}
}
diag.roadRoute20=roadRoute20;
function ribbonGeo20(pts,width,lift){
  var pos=[],idx=[];
  for(var i=0;i<pts.length;i++){
    var a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)];
    var dx=b.x-a.x,dz=b.z-a.z,L=Math.hypot(dx,dz)||1;
    dx/=L;dz/=L;
    var nx=-dz*width,nz=dx*width;
    var y=surfY20(pts[i].x,pts[i].z)+lift;
    pos.push(pts[i].x+nx,y,pts[i].z+nz,pts[i].x-nx,y,pts[i].z-nz);
    if(i>0){var k=(i-1)*2;idx.push(k,k+1,k+2,k+1,k+3,k+2);}
  }
  var g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setIndex(idx);
  return g;
}
var routeGroup20=null,routeBuiltKey20='';
function applyRoute20(){
  try{
    if(typeof dest==='undefined'||!dest||
       typeof player==='undefined'||!player){
      if(routeGroup20)routeGroup20.visible=false;
      return null;
    }
    var pts=roadRoute20(dest.x,dest.z);
    if(!pts)return null;
    try{routeCache=pts;}catch(e){}
    if(typeof THREE==='undefined'||typeof scene==='undefined'||!scene)
      return pts;
    var key=route20.key+'|'+pts.length;
    if(routeGroup20&&routeBuiltKey20===key){
      routeGroup20.visible=true;
      return pts;
    }
    if(routeGroup20){
      scene.remove(routeGroup20);
      routeGroup20.traverse(function(o){
        if(o.geometry)o.geometry.dispose();
        if(o.material)o.material.dispose();
      });
    }
    routeGroup20=new THREE.Group();
    routeGroup20.name='gpa-route20';
    var casing=new THREE.Mesh(ribbonGeo20(pts,1.05,0.30),
      new THREE.MeshBasicMaterial({color:0x111827,side:THREE.DoubleSide,
        depthTest:false,transparent:true,opacity:0.85}));
    casing.renderOrder=997;casing.frustumCulled=false;
    var line=new THREE.Mesh(ribbonGeo20(pts,0.72,0.36),
      new THREE.MeshBasicMaterial({color:0xffd21f,side:THREE.DoubleSide,
        depthTest:false}));
    line.renderOrder=998;line.frustumCulled=false;
    routeGroup20.add(casing);routeGroup20.add(line);
    var beam=new THREE.Mesh(
      new THREE.CylinderGeometry(0.55,0.55,26,10,1,true),
      new THREE.MeshBasicMaterial({color:0xdc2626,transparent:true,
        opacity:0.55,side:THREE.DoubleSide,depthTest:false}));
    beam.position.set(dest.x,surfY20(dest.x,dest.z)+13,dest.z);
    beam.renderOrder=999;beam.frustumCulled=false;
    routeGroup20.add(beam);
    var pin=new THREE.Mesh(new THREE.SphereGeometry(1.15,12,10),
      new THREE.MeshBasicMaterial({color:0xdc2626,depthTest:false}));
    pin.position.set(dest.x,surfY20(dest.x,dest.z)+2.2,dest.z);
    pin.renderOrder=999;pin.frustumCulled=false;
    routeGroup20.add(pin);
    scene.add(routeGroup20);
    routeBuiltKey20=key;
    diag.routeBuilt20=(diag.routeBuilt20||0)+1;
    return pts;
  }catch(e){diag.ribbonErr=String(e);return null;}
}
diag.applyRoute20=applyRoute20;
try{
  if(typeof updateRoute==='function'&&!updateRoute._stage20){
    var ur20=function(){return applyRoute20();};
    ur20._stage20=true;updateRoute=ur20;window.updateRoute=ur20;
    diag.updateRouteWrapped=true;
  }
  if(typeof setDest==='function'&&!setDest._stage20){
    var _sd20=setDest;
    var sd20=function(x,z,name){
      route20={key:'',pts:null};routeBuiltKey20='';
      var r=_sd20(x,z,name);
      applyRoute20();
      if(mapOpen()&&typeof drawMap==='function')drawMap();
      return r;
    };
    sd20._stage20=true;setDest=sd20;window.setDest=sd20;
    diag.setDestWrapped=true;
  }
  if(typeof clearDest==='function'&&!clearDest._stage20){
    var _cd20=clearDest;
    var cd20=function(){
      var r=_cd20.apply(this,arguments);
      if(routeGroup20)routeGroup20.visible=false;
      route20={key:'',pts:null};routeBuiltKey20='';
      return r;
    };
    cd20._stage20=true;clearDest=cd20;window.clearDest=cd20;
    diag.clearDestWrapped=true;
  }
}catch(e){diag.urErr=String(e);}
var pill20El=null;
setInterval(function(){
  try{
    if(!pill20El||!pill20El.parentNode){
      pill20El=document.createElement('div');pill20El.id='gpaNavPill20';
      document.body.appendChild(pill20El);
    }
    ['gpaNavPill','gpaNavPill16','gpaNavPill17','gpaNavPill18',
     'gpaNavPill19','navHint'].forEach(function(id){
      var el=$(id);if(el)el.style.display='none';});
    if(typeof dest==='undefined'||!dest||
       typeof player==='undefined'||!player){
      pill20El.style.display='none';
      if(routeGroup20)routeGroup20.visible=false;
      return;
    }
    var pts=applyRoute20();
    var name=String(dest.name||dest.n||'Destination');
    if(!pts){
      pill20El.textContent='🧭 '+name+' — road route loading…';
      pill20El.style.display=mapOpen()?'none':'block';
      return;
    }
    var km=km20(dest.x,dest.z);
    try{dest.km=km;}catch(e){}
    var mins=Math.max(1,Math.round(km/40*60));
    var want='🧭 '+name+' • '+km.toFixed(1)+' km • ~'+mins+' min';
    if(pill20El.textContent!==want)pill20El.textContent=want;
    pill20El.style.display=mapOpen()?'none':'block';
    diag.pillKm20=km;
  }catch(e){diag.pillErr=String(e);}
},400);
/* map + minimap: highways and yellow route redrawn on top */
function drawRouteOnCanvas20(c,W,H,project){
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
    var pts=roadRoute20(dest.x,dest.z);
    if(!pts)return;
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
    diag.mapRoute20=(diag.mapRoute20||0)+1;
  }catch(e){diag.mapRouteErr=String(e);}
}
try{
  if(typeof drawMap==='function'&&!drawMap._stage20){
    var _dm20=drawMap;
    var dm20=function(){
      var r=_dm20.apply(this,arguments);
      try{
        var mc=$('mapCanvas');
        if(mc&&typeof mapWorldToScreen==='function'){
          var c=mc.getContext('2d');
          c.save();c.beginPath();c.rect(0,0,mc.width,mc.height);c.clip();
          drawRouteOnCanvas20(c,mc.width,mc.height,function(x,z){
            return mapWorldToScreen(x,z);});
          c.restore();
        }
      }catch(e){diag.dm20Err=String(e);}
      return r;
    };
    dm20._stage20=true;drawMap=dm20;window.drawMap=dm20;
    diag.drawMapWrapped=true;
  }
  if(typeof drawMinimap==='function'&&!drawMinimap._stage20){
    var _dmm20=drawMinimap;
    var dmm20=function(){
      var r=_dmm20.apply(this,arguments);
      try{
        var cv=$('minimap');
        if(cv&&typeof player!=='undefined'&&player){
          var c=cv.getContext('2d'),W=cv.width,H=cv.height,sc=0.30;
          var px=player.position.x,pz=player.position.z;
          c.save();c.beginPath();c.rect(0,0,W,H);c.clip();
          drawRouteOnCanvas20(c,W,H,function(x,z){
            return [W/2+(x-px)*sc,H/2+(z-pz)*sc];});
          c.restore();
        }
      }catch(e){diag.dmm20Err=String(e);}
      return r;
    };
    dmm20._stage20=true;drawMinimap=dmm20;window.drawMinimap=dmm20;
    diag.drawMinimapWrapped=true;
  }
}catch(e){diag.dmErr=String(e);}

/* ---------- headlight: two forward pools + spotlight ----------- */
var beamGroup20=null,spot20=null;
function ensureBeam20(){
  if(typeof THREE==='undefined'||typeof scene==='undefined'||!scene)
    return false;
  if(!beamGroup20){
    beamGroup20=new THREE.Group();
    beamGroup20.name='gpa-beam20';
    [-0.62,0.62].forEach(function(off){
      var pool=new THREE.Mesh(new THREE.PlaneGeometry(2.3,15),
        new THREE.MeshBasicMaterial({color:0xffe98a,transparent:true,
          opacity:0.30,depthWrite:false,side:THREE.DoubleSide}));
      pool.rotation.x=-Math.PI/2;
      /* local +z is the car's forward: pool spans z 0..15 ahead */
      pool.position.set(off,0,7.5);
      pool.renderOrder=996;pool.frustumCulled=false;
      pool.userData.gpaBeam20=true;
      beamGroup20.add(pool);
      var core=new THREE.Mesh(new THREE.PlaneGeometry(1.15,10),
        new THREE.MeshBasicMaterial({color:0xfff6c9,transparent:true,
          opacity:0.34,depthWrite:false,side:THREE.DoubleSide}));
      core.rotation.x=-Math.PI/2;
      core.position.set(off,0.02,5);
      core.renderOrder=997;core.frustumCulled=false;
      core.userData.gpaBeam20=true;
      beamGroup20.add(core);
    });
    scene.add(beamGroup20);
  }
  if(!spot20){
    spot20=new THREE.SpotLight(0xfff3c4,260,80,0.46,0.55,1);
    scene.add(spot20);scene.add(spot20.target);
  }
  return true;
}
function hideOldBeams20(){
  try{
    if(typeof scene==='undefined'||!scene)return;
    ['gpa-beam19'].forEach(function(n){
      var g=scene.getObjectByName(n);if(g)g.visible=false;});
    scene.traverse(function(o){
      if(o.userData&&(o.userData.gpaBeam19||o.userData.gpaBeam18||
         o.userData.gpaBeam17))o.visible=false;
    });
    if(typeof vehicles3d!=='undefined')
      vehicles3d.forEach(function(car){
        if(!car||!car.traverse)return;
        car.traverse(function(o){
          if(!o.isMesh||!o.geometry||!o.material||
             !o.material.transparent||o.userData.gpaBeam20)return;
          var gt=o.geometry.type||'';
          if(gt.indexOf('Circle')>=0||gt.indexOf('Cone')>=0)
            o.visible=false;
        });
      });
  }catch(e){}
}
function beamTick20(){
  try{
    hideOldBeams20();
    var on=driving()&&inVehicle.userData.lightsOn!==false;
    if(!on){
      if(beamGroup20)beamGroup20.visible=false;
      if(spot20)spot20.visible=false;
      diag.beam20=false;return;
    }
    if(!ensureBeam20())return;
    var v=inVehicle,s=Math.sin(v.rotation.y),c=Math.cos(v.rotation.y);
    var L=(v.userData&&v.userData.L)||5;
    var fx=v.position.x+s*(L/2+0.25),fz=v.position.z+c*(L/2+0.25);
    beamGroup20.visible=true;
    beamGroup20.position.set(fx,surfY20(fx,fz)+0.22,fz);
    beamGroup20.rotation.set(0,v.rotation.y,0);
    spot20.visible=true;
    spot20.position.set(fx,v.position.y+1.05,fz);
    var tx=v.position.x+s*(L/2+30),tz=v.position.z+c*(L/2+30);
    spot20.target.position.set(tx,surfY20(tx,tz)+0.15,tz);
    spot20.target.updateMatrixWorld();
    diag.beam20={forwardFrom:Math.round((L/2+0.25)*10)/10,
      forwardTo:Math.round((L/2+15.25)*10)/10};
  }catch(e){diag.beamErr=String(e);}
}
setInterval(beamTick20,80);

/* ---------- foundations / canopy / benches / lamps ------------- */
var bldKey20={};
function footprintMax20(cx,cz,rot,L,W,margin){
  var s=Math.sin(rot),c=Math.cos(rot),max=-1e9;
  var hl=L/2+(margin||0),hw=W/2+(margin||0);
  for(var ix=-2;ix<=2;ix++)for(var iz=-2;iz<=2;iz++){
    var lx=ix*hw/2,lz=iz*hl/2;
    var y=surfY20(cx+lx*c+lz*s,cz-lx*s+lz*c);
    if(y>max)max=y;
  }
  return max;
}
function foundation20(g){
  try{
    if(!g||typeof THREE==='undefined')return;
    var walls=null;
    g.children.forEach(function(o){
      if(o.isInstancedMesh&&/gpaFoundation1[4-9]/.test(
           JSON.stringify(o.userData||{})))o.visible=false;
      else if(o.isInstancedMesh&&!o.userData.gpaFoundation20&&!walls)
        walls=o;
    });
    if(!walls)return;
    var key=g.name+'|'+walls.count;
    if(bldKey20[g.name]===key)return;
    g.children.forEach(function(o){
      if(o.userData&&o.userData.gpaFoundation20)o.visible=false;});
    var m4=new THREE.Matrix4(),pos=new THREE.Vector3(),
        quat=new THREE.Quaternion(),scl=new THREE.Vector3();
    var found=new THREE.InstancedMesh(
      new THREE.BoxGeometry(1,1,1),
      new THREE.MeshLambertMaterial({color:0x8f8271}),walls.count);
    for(var i=0;i<walls.count;i++){
      walls.getMatrixAt(i,m4);m4.decompose(pos,quat,scl);
      var rot=Math.atan2(2*(quat.w*quat.y+quat.x*quat.z),
        1-2*(quat.y*quat.y+quat.z*quat.z));
      var fp=footprintMax20(pos.x,pos.z,rot,scl.z,scl.x,1.6);
      var fTop=fp+0.02,fBot=fp-4.5,fh=fTop-fBot;
      m4.compose(new THREE.Vector3(pos.x,fBot+fh/2,pos.z),quat,
        new THREE.Vector3(scl.x+2.0,fh,scl.z+2.0));
      found.setMatrixAt(i,m4);
    }
    found.instanceMatrix.needsUpdate=true;
    found.userData.gpaFoundation20=true;
    found.frustumCulled=false;
    g.add(found);bldKey20[g.name]=key;
    diag.foundations20=(diag.foundations20||0)+walls.count;
  }catch(e){diag.bldErr=String(e);}
}
function isCanopy20(sx,sy,sz,minY,surf){
  if(minY<=surf+1.0)return false;
  var dims=[sx,sy,sz].sort(function(a,b){return a-b;});
  /* thin sheet: smallest dimension tiny, other two broad */
  return dims[0]<=1.2&&dims[1]>=1.5&&dims[2]>=3&&
         dims[0]<dims[2]*0.45;
}
diag.isCanopy20=isCanopy20;
function localDims20(o){
  try{
    var p=o.geometry&&o.geometry.parameters;
    if(p){
      var w=p.width!=null?p.width:(p.radiusTop!=null?p.radiusTop*2:null);
      var h=p.height!=null?p.height:null;
      var d=p.depth!=null?p.depth:(p.radiusTop!=null?p.radiusTop*2:null);
      if(w!=null&&h!=null&&d!=null)
        return [Math.abs(w*o.scale.x),Math.abs(h*o.scale.y),
                Math.abs(d*o.scale.z)];
    }
  }catch(e){}
  return null;
}
var furnitureFixed20={};
function addLegs20(o,bb,surf){
  try{
    if(furnitureFixed20[o.uuid])return;
    furnitureFixed20[o.uuid]=true;
    var parent=o.parent||scene;
    var cx=(bb.min.x+bb.max.x)/2,cz=(bb.min.z+bb.max.z)/2;
    var sx=bb.max.x-bb.min.x,sz=bb.max.z-bb.min.z;
    var legH=Math.max(0.1,bb.min.y-surf);
    [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(function(q){
      var leg=new THREE.Mesh(new THREE.BoxGeometry(0.14,legH,0.14),
        new THREE.MeshLambertMaterial({color:0x6b543a}));
      leg.position.set(cx+q[0]*(sx/2-0.18),surf+legH/2,
        cz+q[1]*(Math.max(sz,0.5)/2-0.12));
      leg.userData.gpaFurniture20=true;
      if(parent===scene)scene.add(leg);
      else{
        var wp=leg.position.clone();
        parent.worldToLocal(wp);leg.position.copy(wp);
        parent.add(leg);
      }
    });
    diag.benchLegs20=(diag.benchLegs20||0)+1;
  }catch(e){diag.legErr=String(e);}
}
function addPole20(o,bb,surf){
  try{
    if(furnitureFixed20[o.uuid])return;
    furnitureFixed20[o.uuid]=true;
    var cx=(bb.min.x+bb.max.x)/2,cz=(bb.min.z+bb.max.z)/2;
    var h=Math.max(0.2,bb.min.y-surf);
    var pole=new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.11,h,6),
      new THREE.MeshLambertMaterial({color:0x3a4149}));
    pole.position.set(cx,surf+h/2,cz);
    pole.userData.gpaFurniture20=true;
    scene.add(pole);
    diag.lampPoles20=(diag.lampPoles20||0)+1;
  }catch(e){diag.poleErr=String(e);}
}
function sceneScan20(){
  try{
    if(typeof scene==='undefined'||!scene||typeof THREE==='undefined'||
       typeof player==='undefined'||!player)return;
    ['gpa-sea15','gpa-sea16','gpa-sea17','gpa-sea18'].forEach(function(n){
      var g=scene.getObjectByName(n);if(g)g.visible=false;});
    scene.traverse(function(o){
      if(o.isGroup&&o.name&&o.name.indexOf('city-buildings-')===0&&
         o.visible)foundation20(o);
    });
    var px=player.position.x,pz=player.position.z,sea=seaPoint20();
    var poles=[];
    scene.traverse(function(o){
      if(!o.isMesh||o.isInstancedMesh||!o.visible||!o.geometry)return;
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
      if(!o.isMesh||o.visible===false||!o.geometry)return;
      if(o.userData.gpaSea19||o.userData.gpaBeam20||
         o.userData.gpaFoundation20||o.userData.gpaFurniture20||
         o.userData.gpaRoute20)return;
      var p=o;while(p){if(p===player)return;p=p.parent;}
      if(typeof vehicles3d!=='undefined'&&
         vehicles3d.indexOf(o.parent)>=0)return;
      var wp=new THREE.Vector3();o.getWorldPosition(wp);
      if(Math.hypot(wp.x-px,wp.z-pz)>170&&
         Math.hypot(wp.x-sea.x,wp.z-sea.z)>100)return;
      if(o.isInstancedMesh){
        /* rescan every pass: instances can be rebuilt after the
           first check (stage19 checked once and missed new sheets) */
        var m4=new THREE.Matrix4(),pos=new THREE.Vector3(),
            quat=new THREE.Quaternion(),scl=new THREE.Vector3();
        var changed=false;
        for(var i=0;i<o.count;i++){
          o.getMatrixAt(i,m4);m4.decompose(pos,quat,scl);
          if(Math.abs(scl.x)<0.01)continue;
          if(Math.hypot(pos.x-px,pos.z-pz)>190)continue;
          if(isCanopy20(Math.abs(scl.x),Math.abs(scl.y),
                        Math.abs(scl.z),pos.y-Math.abs(scl.y)/2,
                        surfY20(pos.x,pos.z))){
            m4.compose(pos,quat,new THREE.Vector3(0.001,0.001,0.001));
            o.setMatrixAt(i,m4);changed=true;
            diag.canopyInst20=(diag.canopyInst20||0)+1;
          }
        }
        if(changed)o.instanceMatrix.needsUpdate=true;
        return;
      }
      var bb=new THREE.Box3().setFromObject(o);
      if(!isFinite(bb.min.x))return;
      var sx=bb.max.x-bb.min.x,sz=bb.max.z-bb.min.z,
          sy=bb.max.y-bb.min.y,surf=surfY20(wp.x,wp.z);
      if(sx>90||sz>90)return;
      var ld=localDims20(o);
      if(isCanopy20(sx,sy,sz,bb.min.y,surf)||
         (ld&&bb.min.y>surf+1.2&&isCanopy20(ld[0],ld[1],ld[2],
            bb.min.y,surf))){
        o.visible=false;
        diag.canopyHidden20=(diag.canopyHidden20||0)+1;return;
      }
      /* bench-like slab: legs at seat height, hide if truly floating */
      if(sx>=1.8&&sx<=4.5&&sz>=0.4&&sz<=1.6&&sy<=1.4&&
         bb.min.y>surf+0.3){
        if(bb.min.y<=surf+0.95)addLegs20(o,bb,surf);
        else{
          o.visible=false;
          diag.benchHidden20=(diag.benchHidden20||0)+1;
        }
        return;
      }
      if(sx<=0.9&&sz<=0.9&&sy>=2.2&&bb.min.y>surf+0.3&&o.parent){
        o.position.y-=(bb.min.y-surf);
        diag.poleGrounded20=(diag.poleGrounded20||0)+1;
      }
      if((o.geometry.type||'').indexOf('Sphere')>=0&&sx<=1&&
         bb.min.y>surf+1.5){
        var supported=poles.some(function(pl){
          return Math.hypot(pl.x-wp.x,pl.z-wp.z)<1.2&&
                 Math.abs(pl.top-bb.min.y)<1.2;});
        if(!supported)addPole20(o,bb,surf);
      }
    });
  }catch(e){diag.scanErr=String(e);}
}
setInterval(sceneScan20,1200);
/* stuck watchdog: invisible collider traps (canopy/foundation) */
var stuck20={x:0,z:0,at:0,cx:0,cz:0,cat:0};
setInterval(function(){
  try{
    if(typeof player==='undefined'||!player||window.__gpaLocalTripActive)
      return;
    var now=Date.now();
    if(driving()){
      var v=inVehicle;
      var want=0;
      try{want=pedalGas?1:(pedalBrake?-1:0);}catch(e){}
      if(!want){stuck20.cat=0;return;}
      if(!stuck20.cat){
        stuck20.cat=now;stuck20.cx=v.position.x;stuck20.cz=v.position.z;
        return;
      }
      if(now-stuck20.cat<900)return;
      var moved=Math.hypot(v.position.x-stuck20.cx,
                           v.position.z-stuck20.cz);
      stuck20.cat=now;stuck20.cx=v.position.x;stuck20.cz=v.position.z;
      if(moved>=0.5)return;
      var rot=v.rotation.y,offs=[0,0.6,-0.6,1.2,-1.2];
      for(var i=0;i<offs.length;i++){
        var a=rot+offs[i];
        var nx=v.position.x+Math.sin(a)*want*2.0;
        var nz=v.position.z+Math.cos(a)*want*2.0;
        if(typeof waterAt==='function'&&waterAt(nx,nz))continue;
        if(typeof vehicleBlocked==='function'&&
           vehicleBlocked(v,nx,nz,rot,want))continue;
        v.position.x=nx;v.position.z=nz;
        v.position.y=surfY20(nx,nz);
        if(v.userData)v.userData.speed=want*2.8;
        diag.carUnstuck20=(diag.carUnstuck20||0)+1;
        return;
      }
      return;
    }
    var moving=false;
    try{moving=(typeof joyVec!=='undefined'&&
      Math.hypot(joyVec.x,joyVec.y)>0.25)||
      (typeof keys!=='undefined'&&
       (keys.KeyW||keys.KeyA||keys.KeyS||keys.KeyD));}catch(e){}
    if(!moving){stuck20.at=0;return;}
    if(!stuck20.at){
      stuck20.at=now;stuck20.x=player.position.x;
      stuck20.z=player.position.z;return;
    }
    if(now-stuck20.at<900)return;
    var pm=Math.hypot(player.position.x-stuck20.x,
                      player.position.z-stuck20.z);
    stuck20.at=now;stuck20.x=player.position.x;
    stuck20.z=player.position.z;
    if(pm>=0.4)return;
    var yawv=(typeof yaw!=='undefined')?yaw:player.rotation.y;
    var offs2=[0,0.7,-0.7,1.4,-1.4,2.2,-2.2];
    for(var j=0;j<offs2.length;j++){
      var a2=yawv+offs2[j];
      var nx2=player.position.x+Math.sin(a2)*1.8;
      var nz2=player.position.z+Math.cos(a2)*1.8;
      if(typeof waterAt==='function'&&waterAt(nx2,nz2))continue;
      if(typeof collides==='function'&&
         collides(nx2,nz2,player.position.x,player.position.z,
                  player,0.55))continue;
      player.position.x=nx2;player.position.z=nz2;
      player.position.y=Math.max(player.position.y,surfY20(nx2,nz2));
      diag.playerUnstuck20=(diag.playerUnstuck20||0)+1;
      return;
    }
  }catch(e){diag.stuckErr=String(e);}
},150);

/* ---------- white Fortuner whole + plate ----------------------- */
function ownCar20(){
  if(typeof vehicles3d==='undefined')return null;
  var own=null,white=null;
  vehicles3d.forEach(function(v){
    if(v.userData&&v.userData.ownedByMe)own=v;
    if(v.userData&&/Fortuner \(White\)/.test(v.userData.type||''))
      white=v;
  });
  return own||white;
}
diag.ownCar20=ownCar20;
function plateTexture20(){
  var cv=document.createElement('canvas');cv.width=320;cv.height=86;
  var c=cv.getContext('2d');
  c.fillStyle='#f8fafc';c.fillRect(0,0,320,86);
  c.strokeStyle='#111827';c.lineWidth=6;c.strokeRect(4,4,312,78);
  c.fillStyle='#111827';c.font='bold 52px system-ui,sans-serif';
  c.textAlign='center';c.textBaseline='middle';
  c.fillText('GPA 786',160,46);
  var tex=new THREE.CanvasTexture(cv);tex.needsUpdate=true;
  return tex;
}
function fixFortuner20(){
  try{
    var car=ownCar20();
    if(!car||typeof THREE==='undefined')return;
    car.visible=true;
    car.rotation.x=0;car.rotation.z=0;
    var dead=[];
    car.traverse(function(o){
      o.frustumCulled=false;
      if(o!==car&&o.visible===false){
        var gt=(o.geometry&&o.geometry.type)||'';
        var beamRemnant=o.material&&o.material.transparent&&
          (gt.indexOf('Circle')>=0||gt.indexOf('Cone')>=0);
        if(!beamRemnant)o.visible=true;
      }
      if(o.userData&&(o.userData.gpaPlate18||o.userData.gpaPlate19))
        dead.push(o);
      else if(o.isMesh&&o.material&&o.material.map&&o.geometry&&
              (o.geometry.type||'').indexOf('Plane')>=0&&
              !o.userData.gpaPlate20){
        var bb=new THREE.Box3().setFromObject(o);
        var sx=bb.max.x-bb.min.x,sz=bb.max.z-bb.min.z;
        if(Math.max(sx,sz)>0.35&&Math.max(sx,sz)<0.95&&
           Math.abs(o.position.z)>1.8)dead.push(o);
      }
    });
    dead.forEach(function(o){if(o.parent)o.parent.remove(o);});
    if(dead.length)diag.oldPlatesRemoved20=
      (diag.oldPlatesRemoved20||0)+dead.length;
    var plates=0;
    car.traverse(function(o){
      if(o.userData&&o.userData.gpaPlate20)plates++;});
    if(plates!==2){
      var old=[];
      car.traverse(function(o){
        if(o.userData&&o.userData.gpaPlate20)old.push(o);});
      old.forEach(function(o){if(o.parent)o.parent.remove(o);});
      var bb2=new THREE.Box3().setFromObject(car);
      var L=(car.userData&&car.userData.L)||
        (isFinite(bb2.max.z-bb2.min.z)?bb2.max.z-bb2.min.z:5);
      var tex=plateTexture20();
      [1,-1].forEach(function(side){
        var plate=new THREE.Mesh(
          new THREE.PlaneGeometry(0.72,0.195),
          new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide}));
        plate.position.set(0,0.52,side*(L/2+0.10));
        if(side<0)plate.rotation.y=Math.PI;
        plate.renderOrder=995;plate.frustumCulled=false;
        plate.userData.gpaPlate20=true;
        car.add(plate);
      });
      diag.plate20='two whole plates';
    }
    var bb3=new THREE.Box3().setFromObject(car);
    if(isFinite(bb3.min.y)){
      var sy=surfY20(car.position.x,car.position.z);
      var speed=Math.abs((car.userData&&car.userData.speed)||0);
      if(bb3.min.y<sy-0.03&&speed<3){
        car.position.y+=(sy+0.02-bb3.min.y);
        diag.carLifted20=(diag.carLifted20||0)+1;
      }
      diag.fortunerBBox20={
        h:Math.round((bb3.max.y-bb3.min.y)*100)/100,
        bottom:Math.round(bb3.min.y*100)/100,
        surf:Math.round(sy*100)/100};
    }
  }catch(e){diag.carErr=String(e);}
}
setInterval(fixFortuner20,500);

/* ---------- taxi: visible drive along the road route ----------- */
var trip20=null;
function tripPill20(txt){
  var el=$('gpaTrip20');
  if(!el){
    el=document.createElement('div');el.id='gpaTrip20';
    document.body.appendChild(el);
  }
  if(txt){el.textContent=txt;el.style.display='block';}
  else el.style.display='none';
}
function buildTaxi20(){
  var g=new THREE.Group();g.name='gpa-taxi20';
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
  g.userData={type:'Taxi',L:4.5,W:1.85,speed:0};
  return g;
}
function routeLength20(pts){
  var d=0;
  for(var i=1;i<pts.length;i++)
    d+=Math.hypot(pts[i].x-pts[i-1].x,pts[i].z-pts[i-1].z);
  return d;
}
function pointAlong20(pts,dist){
  var left=dist;
  for(var i=1;i<pts.length;i++){
    var seg=Math.hypot(pts[i].x-pts[i-1].x,pts[i].z-pts[i-1].z);
    if(left<=seg){
      var t=seg?left/seg:0;
      return {x:pts[i-1].x+(pts[i].x-pts[i-1].x)*t,
              z:pts[i-1].z+(pts[i].z-pts[i-1].z)*t,
              yaw:Math.atan2(pts[i].x-pts[i-1].x,
                             pts[i].z-pts[i-1].z)};
    }
    left-=seg;
  }
  var last=pts[pts.length-1],prev=pts[pts.length-2]||last;
  return {x:last.x,z:last.z,
    yaw:Math.atan2(last.x-prev.x,last.z-prev.z)};
}
diag.pointAlong20=pointAlong20;diag.routeLength20=routeLength20;
window.__gpaLocalTrip=function(place,rate,mode,quote){
  try{
    if(window.__gpaLocalTripActive||trip20||
       (typeof S!=='undefined'&&S&&S.trip)){
      toastSafe('Already travelling — wait for arrival');return;
    }
    if(typeof player==='undefined'||!player||
       typeof S==='undefined'||!S)return;
    var isSea=(place==='Sea View');
    var pos=isSea?seaPoint20():mazar20();
    var km=(quote&&quote.km!=null)?quote.km:km20(pos.x,pos.z);
    var fare=(quote&&quote.fare!=null)?quote.fare:fare20(km,rate);
    if(Math.hypot(player.position.x-pos.x,player.position.z-pos.z)<8){
      toastSafe('You are already at '+place+' ('+km.toFixed(1)+' km)');
      return;
    }
    if(S.cash+S.bank<fare){
      toastSafe('Not enough money — fare Rs '+fare);return;}
    var pay=Math.min(S.cash,fare);S.cash-=pay;S.bank-=(fare-pay);
    window.__gpaLocalTripActive={place:place,fare:fare,km:km,mode:mode};
    diag.quoteCharged20=fare;diag.quoteKm20=km;
    var ib=$('interact');if(ib)ib.style.display='none';
    var f=$('fullMap');if(f)f.classList.remove('open');
    var mp=$('mapPlaces');if(mp)mp.style.display='none';
    if(typeof closePanel==='function')closePanel();
    if(driving()&&typeof exitVehicle==='function')exitVehicle();
    var destX=pos.x,destZ=isSea?pos.z-2:pos.z;
    var pts=roadRoute20(destX,destZ)||
      [{x:player.position.x,z:player.position.z},{x:destX,z:destZ}];
    var total=Math.max(1,routeLength20(pts));
    var gameMins=Math.max(2,Math.round(km/(mode==='Taxi'?70:60)*60));
    var durMs=Math.min(14000,Math.max(5000,total*90));
    var taxi=null;
    if(typeof THREE!=='undefined'&&typeof scene!=='undefined'&&scene){
      taxi=buildTaxi20();
      var start=pointAlong20(pts,0);
      taxi.position.set(start.x,surfY20(start.x,start.z),start.z);
      taxi.rotation.y=start.yaw;
      scene.add(taxi);
    }
    trip20={place:place,mode:mode,km:km,fare:fare,pts:pts,total:total,
      start:Date.now(),dur:durMs,taxi:taxi,destX:destX,destZ:destZ,
      isSea:isSea,gameMins:gameMins};
    player.visible=false;
    toastSafe(mode+' to '+place+' — '+km.toFixed(1)+
      ' km, fare Rs '+fare);
    tripPill20('🚕 '+mode+' → '+place+' • 0%');
    if(typeof updateHUD==='function')updateHUD();
    if(typeof persist==='function')persist();
    diag.tripStarted20={place:place,pts:pts.length,
      total:Math.round(total)};
  }catch(e){
    window.__gpaLocalTripActive=null;trip20=null;
    tripPill20(null);diag.localErr=String(e);
  }
};
diag.localTrip20=true;
var arrivalHold20=null;
setInterval(function(){
  try{
    if(arrivalHold20&&Date.now()<=arrivalHold20.until&&
       typeof player!=='undefined'&&player&&!driving()){
      var a=arrivalHold20;
      if(Math.hypot(player.position.x-a.x,player.position.z-a.z)>1.5){
        player.position.x=a.x;player.position.z=a.z;
        diag.arrivalReheld20=(diag.arrivalReheld20||0)+1;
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
    }else if(arrivalHold20&&Date.now()>arrivalHold20.until)
      arrivalHold20=null;
    if(!trip20)return;
    var t=trip20,now=Date.now();
    var p=Math.min(1,(now-t.start)/t.dur);
    var eased=p<0.5?2*p*p:1-Math.pow(-2*p+2,2)/2;
    var at=pointAlong20(t.pts,eased*t.total);
    if(t.taxi){
      t.taxi.position.set(at.x,surfY20(at.x,at.z),at.z);
      t.taxi.rotation.y=at.yaw;
      t.taxi.visible=true;
    }
    if(typeof player!=='undefined'&&player){
      player.position.x=at.x;player.position.z=at.z;
      player.position.y=surfY20(at.x,at.z)+0.6;
      player.visible=false;
    }
    if(typeof camera!=='undefined'&&camera){
      var back=15;
      camera.position.set(at.x-Math.sin(at.yaw)*back,
        surfY20(at.x,at.z)+6.5,at.z-Math.cos(at.yaw)*back);
      camera.lookAt(at.x+Math.sin(at.yaw)*18,
        surfY20(at.x,at.z)+1.2,at.z+Math.cos(at.yaw)*18);
    }
    tripPill20('🚕 '+t.mode+' → '+t.place+' • '+
      Math.round(p*100)+'% • '+t.km.toFixed(1)+' km');
    diag.tripProgress20=Math.round(p*100);
    if(p<1)return;
    /* arrival: step out beside the taxi, face the place */
    var faceYaw=t.isSea?0:Math.PI;
    var sideX=t.destX+3.2,sideZ=t.destZ;
    var y=t.isSea?0.37:Math.max(0.37,surfY20(sideX,sideZ));
    if(t.taxi){
      t.taxi.position.set(t.destX,surfY20(t.destX,t.destZ),t.destZ);
      t.taxi.rotation.y=faceYaw;
      setTimeout(function(){
        try{if(t.taxi&&t.taxi.parent)t.taxi.parent.remove(t.taxi);}
        catch(e){}
      },20000);
    }
    player.position.x=sideX;player.position.z=sideZ;
    player.position.y=y;player.visible=true;
    try{yaw=faceYaw;}catch(e){}
    player.rotation.y=faceYaw;
    S.city='Karachi';S.x=sideX;S.z=sideZ;
    if(typeof clearDest==='function')clearDest(true);
    else try{dest=null;}catch(e){}
    route20={key:'',pts:null};routeBuiltKey20='';
    try{window.__gpaClockJump=true;
      S.gameMin=(S.gameMin+t.gameMins)%1440;}catch(e){}
    if(typeof updateSky==='function')updateSky();
    window.__gpaLocalTripActive=null;
    window.__gpaArrivedAt=Date.now();
    arrivalHold20={place:t.place,x:sideX,z:sideZ,y:y,yaw:faceYaw,
      until:Date.now()+3000};
    tripPill20(null);
    toastSafe('Arrived: '+t.place);
    if(typeof updateHUD==='function')updateHUD();
    if(typeof persist==='function')persist();
    diag.arrived20={place:t.place,x:Math.round(sideX),
      z:Math.round(sideZ)};
    trip20=null;
  }catch(e){
    diag.tripErr=String(e);
    if(trip20&&Date.now()-trip20.start>trip20.dur+8000){
      window.__gpaLocalTripActive=null;trip20=null;tripPill20(null);
      if(typeof player!=='undefined'&&player)player.visible=true;
    }
  }
},60);

/* ---------- map: one drag handler, bounds, tap marks once ------ */
var pakBB20=null;
function buildBB20(){
  try{
    if(!window.PAK_BOUNDARIES)return false;
    var x0=1e18,z0=1e18,x1=-1e18,z1=-1e18;
    window.PAK_BOUNDARIES.forEach(function(p){
      p.rings.forEach(function(r){r.forEach(function(q){
        var x=(q[0]-67.5)*900,z=(24.9-q[1])*900;
        if(x<x0)x0=x;if(z<z0)z0=z;if(x>x1)x1=x;if(z>z1)z1=z;
      });});
    });
    pakBB20={x0:x0,z0:z0,x1:x1,z1:z1};
    diag.pakBB20=[Math.round(x0),Math.round(z0),
                  Math.round(x1),Math.round(z1)];
    return true;
  }catch(e){return false;}
}
function clampMap20(){
  try{
    if(!pakBB20)buildBB20();
    var mc=$('mapCanvas');
    if(!pakBB20||!mc||typeof mapScreenToWorld!=='function'||
       typeof mapScale!=='function'||typeof mapOff==='undefined')
      return false;
    var centre=mapScreenToWorld(mc.width/2,mc.height/2);
    var margin=120;
    var cx=Math.max(pakBB20.x0-margin,
             Math.min(pakBB20.x1+margin,centre.x));
    var cz=Math.max(pakBB20.z0-margin,
             Math.min(pakBB20.z1+margin,centre.z));
    if(cx===centre.x&&cz===centre.z)return false;
    var sc=mapScale();
    mapOff.x+=(centre.x-cx)*sc;
    mapOff.y+=(centre.z-cz)*sc;
    diag.mapClamped20=(diag.mapClamped20||0)+1;
    return true;
  }catch(e){diag.mapClampErr=String(e);return false;}
}
diag.clampMap20=clampMap20;
setInterval(function(){
  try{
    if(mapOpen()&&clampMap20()&&typeof drawMap==='function')drawMap();
    var mc=$('mapCanvas');
    if(mc&&!mc._stage20){
      mc._stage20=true;
      var drag=null,suppressClickUntil=0,pointers20={},pinch20=null;
      var host=$('fullMap')||document;
      host.addEventListener('pointerdown',function(ev){
        if(ev.target!==mc)return;
        pointers20[ev.pointerId]={x:ev.clientX,y:ev.clientY};
        var ids=Object.keys(pointers20);
        if(ids.length===2){
          var a=pointers20[ids[0]],b=pointers20[ids[1]];
          pinch20={d:Math.hypot(a.x-b.x,a.y-b.y),
            x:(a.x+b.x)/2,y:(a.y+b.y)/2};
          drag=null;
        }else if(ids.length===1){
          drag={x:ev.clientX,y:ev.clientY,sx:ev.clientX,sy:ev.clientY,
            moved:false,id:ev.pointerId};
        }
        ev.stopPropagation();
      },true);
      host.addEventListener('pointermove',function(ev){
        if(ev.target!==mc)return;
        if(pointers20[ev.pointerId])
          pointers20[ev.pointerId]={x:ev.clientX,y:ev.clientY};
        if(pinch20&&Object.keys(pointers20).length>=2){
          ev.stopPropagation();ev.preventDefault();
          var ids=Object.keys(pointers20);
          var a=pointers20[ids[0]],b=pointers20[ids[1]];
          var d=Math.hypot(a.x-b.x,a.y-b.y);
          if(pinch20.d>0&&d>0&&typeof zoomMapAt==='function'){
            var r=mc.getBoundingClientRect();
            zoomMapAt(d/pinch20.d,
              ((a.x+b.x)/2-r.left)*mc.width/Math.max(1,r.width),
              ((a.y+b.y)/2-r.top)*mc.height/Math.max(1,r.height));
            clampMap20();
            if(typeof drawMap==='function')drawMap();
            diag.mapPinch20=(diag.mapPinch20||0)+1;
          }
          pinch20.d=d;
          return;
        }
        if(!drag||ev.pointerId!==drag.id)return;
        ev.stopPropagation();ev.preventDefault();
        var dx=ev.clientX-drag.x,dy=ev.clientY-drag.y;
        if(!drag.moved&&
           Math.hypot(ev.clientX-drag.sx,ev.clientY-drag.sy)<6)return;
        drag.moved=true;
        try{
          var r=mc.getBoundingClientRect();
          mapOff.x+=dx*mc.width/Math.max(1,r.width);
          mapOff.y+=dy*mc.height/Math.max(1,r.height);
        }catch(e){}
        drag.x=ev.clientX;drag.y=ev.clientY;
        clampMap20();
        if(typeof drawMap==='function')drawMap();
        diag.mapPan20=(diag.mapPan20||0)+1;
      },true);
      host.addEventListener('pointerup',function(ev){
        if(ev.target!==mc)return;
        delete pointers20[ev.pointerId];
        if(pinch20){
          if(Object.keys(pointers20).length<2)pinch20=null;
          suppressClickUntil=Date.now()+350;
          ev.stopPropagation();ev.preventDefault();return;
        }
        if(!drag||ev.pointerId!==drag.id)return;
        ev.stopPropagation();ev.preventDefault();
        suppressClickUntil=Date.now()+350;
        if(drag.moved){
          diag.mapDragNoMark20=(diag.mapDragNoMark20||0)+1;
        }else{
          /* tap: mark exactly once, here */
          try{
            var r=mc.getBoundingClientRect();
            var px=(ev.clientX-r.left)*mc.width/Math.max(1,r.width);
            var py=(ev.clientY-r.top)*mc.height/Math.max(1,r.height);
            if(typeof mapScreenToWorld==='function'){
              var w=mapScreenToWorld(px,py);
              if(typeof setDest==='function')
                setDest(w.x,w.z,'Marked place');
              var info=$('mapInfo');
              if(info)info.textContent=
                'Marked — YELLOW line = route on the roads.';
              diag.mapTapMark20=(diag.mapTapMark20||0)+1;
            }
          }catch(e){diag.mapTapErr=String(e);}
          if(typeof drawMap==='function')drawMap();
        }
        drag=null;
      },true);
      host.addEventListener('pointercancel',function(ev){
        if(ev.target!==mc)return;
        delete pointers20[ev.pointerId];
        if(Object.keys(pointers20).length<2)pinch20=null;
        if(drag&&ev.pointerId===drag.id)drag=null;
        ev.stopPropagation();
      },true);
      host.addEventListener('click',function(ev){
        if(ev.target!==mc)return;
        if(Date.now()<suppressClickUntil){
          ev.stopPropagation();ev.preventDefault();}
      },true);
      diag.mapDragBound20=true;
    }
    var fit=$('mapFit');
    if(fit&&!fit._stage20){
      fit._stage20=true;fit.textContent='Fit Pakistan';
      fit.addEventListener('click',function(ev){
        ev.stopPropagation();ev.preventDefault();
        try{mapZoom=1;mapOff.x=0;mapOff.y=0;}catch(e){}
        clampMap20();
        if(typeof drawMap==='function')drawMap();
        diag.mapFit20=(diag.mapFit20||0)+1;
      },true);
    }
    [['mapZoomIn',1.4],['mapZoomOut',1/1.4]].forEach(function(z){
      var b=$(z[0]);
      if(b&&!b._stage20){
        b._stage20=true;
        b.addEventListener('click',function(ev){
          ev.stopPropagation();ev.preventDefault();
          try{
            var mc2=$('mapCanvas');
            if(typeof zoomMapAt==='function'&&mc2)
              zoomMapAt(z[1],mc2.width/2,mc2.height/2);
            else mapZoom=Math.min(45,Math.max(0.9,mapZoom*z[1]));
          }catch(e){}
          clampMap20();
          if(typeof drawMap==='function')drawMap();
          diag.mapZoom20=(diag.mapZoom20||0)+1;
        },true);
      }
    });
  }catch(e){diag.mapCtlErr=String(e);}
},400);

/* ---------- character ground / CAM / P92 alignment ------------- */
function playerGround20(){
  try{
    if(typeof player==='undefined'||!player||driving()||
       window._burjRide||trip20||arrivalHold20)return;
    var w=null;
    try{if(typeof waterAt==='function')
      w=waterAt(player.position.x,player.position.z);}catch(e){}
    var vyv=0;try{vyv=(typeof vy!=='undefined')?vy:0;}catch(e){}
    if(w||vyv>0.1)return;
    var sy=surfY20(player.position.x,player.position.z);
    if(player.position.y<sy)player.position.y=sy;
    if(typeof THREE!=='undefined'){
      var bb=new THREE.Box3().setFromObject(player);
      if(isFinite(bb.min.y)&&bb.min.y<sy-0.02){
        var lift=Math.min(1.2,sy-bb.min.y);
        player.position.y+=lift;
        diag.playerBBoxLift20=(diag.playerBBoxLift20||0)+1;
      }
      diag.playerBottom20=isFinite(bb.min.y)?
        Math.round(bb.min.y*100)/100:null;
    }
    var fp=(typeof camMode!=='undefined'&&camMode===1);
    if(!fp)player.visible=true;
  }catch(e){diag.playerGroundErr=String(e);}
}
setInterval(playerGround20,160);
function alignGun20(){
  try{
    if(typeof S==='undefined'||!S)return;
    var gp=$('gunPill');
    if(gp&&S.gun){
      gp.style.left='8px';gp.style.top='76px';
      gp.style.zIndex='100003';gp.style.whiteSpace='nowrap';
    }
    if(typeof gunMesh!=='undefined'&&gunMesh&&
       typeof player!=='undefined'&&player){
      if(gunMesh.parent!==player)player.add(gunMesh);
      gunMesh.position.x=0.48;
      gunMesh.position.z=0.28;
      if(Math.abs(gunMesh.rotation.y)>0.01)gunMesh.rotation.y=0;
      if(Math.abs(gunMesh.rotation.z)>0.01)gunMesh.rotation.z=0;
      gunMesh.visible=!!S.gun&&!driving();
      gunMesh.traverse(function(o){o.frustumCulled=false;});
      diag.gunAligned20={x:gunMesh.position.x,
        y:Math.round(gunMesh.position.y*100)/100,
        z:gunMesh.position.z};
    }
    var bc=$('btnCam');
    if(bc){bc.style.display='block';bc.style.visibility='visible';}
  }catch(e){diag.gunErr=String(e);}
}
setInterval(alignGun20,400);
try{
  if(typeof toggleCamView==='function'&&!toggleCamView._stage20){
    var _tc20=toggleCamView;
    var tc20=function(){
      var r=_tc20.apply(this,arguments);
      try{
        var fp=(typeof camMode!=='undefined'&&camMode===1);
        diag.camMode20=fp?1:0;
        if(typeof player!=='undefined'&&player){
          playerGround20();
          if(!fp){
            player.visible=true;
            var yawv=(typeof yaw!=='undefined')?yaw:player.rotation.y;
            if(typeof camera!=='undefined'&&camera&&!driving()){
              var sy=surfY20(player.position.x,player.position.z);
              camera.position.set(
                player.position.x-Math.sin(yawv)*9,
                Math.max(sy+3.6,player.position.y+3.6),
                player.position.z-Math.cos(yawv)*9);
              camera.lookAt(player.position.x,
                player.position.y+1.05,player.position.z);
            }
          }
        }
        alignGun20();
      }catch(e){diag.camErr=String(e);}
      return r;
    };
    tc20._stage20=true;toggleCamView=tc20;window.toggleCamView=tc20;
    diag.toggleCamWrapped=true;
  }
}catch(e){diag.tcErr=String(e);}
/* camera never under the canopy / inside a roof on foot */
setInterval(function(){
  try{
    if(typeof camera==='undefined'||!camera||
       typeof player==='undefined'||!player||driving()||trip20||
       arrivalHold20)return;
    if(typeof camMode!=='undefined'&&camMode===1)return;
    var px=player.position.x,pz=player.position.z;
    var sy=surfY20(px,pz);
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
      diag.cameraFixed20=(diag.cameraFixed20||0)+1;
    }
  }catch(e){diag.cameraErr=String(e);}
},250);

diag.ready=true;
})();
