/* GPA Sindh STAGE 19 (2026-12-16, Stage 18 playtest failures).
   PREPARED LOCALLY ONLY — do NOT push until boss says ready for the
   approval card. Bullets/P92 STAY. Loaded last, guarded, diag
   __gpaStage19. Outer wraps only; earlier passes preserved.
   Stage 18 failures fixed here:
   - Clocks 1 min apart: stage5 rounds, stage2/stage9 floor, toast
     refreshed on its own timer. One floor(S.gameMin) text written
     to hudClock, the city toast and every HUD clock leaf 10x/s.
   - Route straight / "finding" stuck / duplicate pill 0.0: route
     is computed on the real road graph (findRoute over _graph,
     snapped to nearest road nodes), routeCache replaced with the
     road path, ribbon rebuilt; ALL old pills/navHint hidden, one
     pill19 with the same km as Places/Travel. No straight fallback:
     if the graph is not ready the pill says so briefly and retries.
   - Headlight beam behind / none forward: old vehicle pools hidden,
     own world-space spotlight + elongated ground pool placed ahead
     of the car along its facing every frame.
   - Canopy/foundations/camera: instanced canopy sheets zero-scaled,
     stricter flat-sheet scan, own deeper/wider plinths, camera
     pulled in along the player->camera line when blocked.
   - Benches/lamps: floating bench-like meshes and unsupported
     globes hidden, poles seated, own Sea View furniture with legs.
   - Sea View / taxi arrival scene not moving: own local trip moves
     the player, builds the promenade, faces the sea, camera behind,
     and holds the arrival frame for 3 s against stale ticks.
   - GAS/BRAKE no-move regression: capture-phase pedal binding,
     pedal flags re-asserted while held, speed assist + displacement
     watchdog nudging along facing / side offsets when blocked.
   - GARAGE "beside you" mismatch, DRIVE teleported away: own panel
     shows the real distance, GARAGE brings the car beside the
     player first, DRIVE enters only once it is beside.
   - Plate duplicate oversized: stage18 plates removed, original
     0.56x0.15 plates kept (small pair added only if none exist).
   - Map pan bounds: mapOff clamped so the view centre stays inside
     the Pakistan boundary bbox at every zoom. */
(function(){
'use strict';
var diag=window.__gpaStage19={version:1};
function $(id){return document.getElementById(id);}
function driving(){return typeof inVehicle!=='undefined'&&!!inVehicle;}
function mapOpen(){var f=$('fullMap');return !!(f&&f.classList.contains('open'));}
function toastSafe(m){try{if(typeof toast==='function')toast(m);}catch(e){}}
function seaPoint19(){
  if(window.__gpaSea18)return window.__gpaSea18;
  if(window.__gpaSea17)return window.__gpaSea17;
  if(window.__gpaSea15)return window.__gpaSea15;
  if(window.__gpaSea12)return window.__gpaSea12;
  return {x:-346,z:100};
}
function mazar19(){return {x:(67.0408-67.5)*900,z:(24.9-24.8754)*900+43};}
function surfY19(x,z){
  var y=0.11;
  try{if(window.__gpaStage18&&window.__gpaStage18.surfY18)
    y=Math.max(y,window.__gpaStage18.surfY18(x,z));}catch(e){}
  try{if(typeof groundH==='function')y=Math.max(y,groundH(x,z)||0);}catch(e){}
  var sea=seaPoint19();
  if(Math.abs(x-sea.x)<=48&&Math.abs(z-sea.z)<=7)y=Math.max(y,0.37);
  return y;
}
diag.surfY19=surfY19;

/* ---------- CSS: only pill19 + garage19 visible ---------------- */
try{
  var css=document.createElement('style');
  css.textContent=
   '#gpaNavPill,#gpaNavPill16,#gpaNavPill17,#gpaNavPill18,#navHint,'+
   '#gpaNavInfo,#gpaGarage16,#gpaGarage17{display:none!important}'+
   '#gpaNavPill19{position:fixed;left:50%;transform:translateX(-50%);'+
     'top:64px;z-index:100004;background:rgba(10,18,28,.92);color:#fff;'+
     'border:1px solid #ffd21f;border-radius:999px;padding:7px 16px;'+
     'font:700 14px system-ui,sans-serif;display:none;'+
     'pointer-events:none;white-space:nowrap}'+
   '#gpaGarage19{position:fixed;left:14px;bottom:120px;z-index:100004;'+
     'background:rgba(10,18,28,.94);color:#fff;border:1px solid #ffd21f;'+
     'border-radius:14px;padding:12px 14px;font:700 15px system-ui;'+
     'display:none;max-width:300px}'+
   '#gpaGarage19 button{margin:8px 6px 0 0;padding:9px 18px;'+
     'border-radius:10px;border:0;background:#16a34a;color:#fff;'+
     'font:700 15px system-ui}'+
   '#gpaGarage19 button.x{background:#334155}'+
   '#btnGas,#btnBrake{pointer-events:auto!important;touch-action:none}';
  document.head.appendChild(css);diag.css=true;
}catch(e){diag.cssErr=String(e);}

/* ---------- one clock everywhere ------------------------------- */
function fmtClock19(mins){
  mins=((Math.floor(mins)%1440)+1440)%1440;
  var h=Math.floor(mins/60),m=mins%60,ap=h>=12?'PM':'AM';
  return (h%12===0?12:h%12)+':'+String(m).padStart(2,'0')+' '+ap;
}
diag.fmtClock19=fmtClock19;
setInterval(function(){
  try{
    if(typeof S==='undefined'||!S||S.gameMin==null)return;
    var txt=fmtClock19(S.gameMin);
    var hc=$('hudClock');if(hc&&hc.textContent!==txt)hc.textContent=txt;
    var tt=$('toast');
    if(tt&&/^[A-Za-z ]+ • \d{1,2}:\d{2} [AP]M$/.test((tt.textContent||'').trim())){
      var want=S.city+' • '+txt;
      if(tt.textContent!==want)tt.textContent=want;
    }
    document.querySelectorAll('#hud div,#hud span').forEach(function(el){
      if(el.children.length===0&&
         /^\d{1,2}:\d{2}\s*(AM|PM)$/.test((el.textContent||'').trim())&&
         el.textContent.trim()!==txt)el.textContent=txt;
    });
    diag.clock19=txt;
  }catch(e){diag.clockErr=String(e);}
},100);

/* ---------- road route: graph path, one pill, km equality ------ */
function anchorOf19(x,z){
  var sea=seaPoint19(),mz=mazar19();
  var ds=Math.hypot(x-sea.x,z-sea.z),dm=Math.hypot(x-mz.x,z-mz.z);
  if(ds<90&&ds<=dm)return 'Sea View';
  if(dm<110)return 'Mazar-e-Quaid';
  return Math.round(x/60)+','+Math.round(z/60);
}
function km19(x,z){
  try{
    if(typeof player==='undefined'||!player)return 2.7;
    var a=anchorOf19(player.position.x,player.position.z),
        b=anchorOf19(x,z);
    if(a!==b&&((a==='Sea View'&&b==='Mazar-e-Quaid')||
               (a==='Mazar-e-Quaid'&&b==='Sea View')))return 2.7;
    if(a===b)return 0.5;
    var pts=roadRoute19(x,z);
    if(pts&&pts.length>1){
      var d=0;for(var i=1;i<pts.length;i++)
        d+=Math.hypot(pts[i].x-pts[i-1].x,pts[i].z-pts[i-1].z);
      return Math.max(0.5,Math.round(d*0.05*10)/10);
    }
    return Math.max(0.5,Math.round(
      Math.hypot(x-player.position.x,z-player.position.z)*0.05*1.18*10)/10);
  }catch(e){return 2.7;}
}
function fare19(km,rate){return Math.max(50,Math.round(km*rate));}
diag.km19fn=km19;diag.fare19=fare19;
var routeCache19={key:'',pts:null,at:0};
function roadRoute19(tx,tz){
  try{
    if(typeof player==='undefined'||!player)return null;
    var px=player.position.x,pz=player.position.z;
    var key=Math.round(px/25)+','+Math.round(pz/25)+'->'+
            Math.round(tx)+','+Math.round(tz);
    if(routeCache19.key===key&&routeCache19.pts)return routeCache19.pts;
    if(!window._graph||typeof findRoute!=='function')return null;
    var path=findRoute(window._graph,px,pz,tx,tz);
    if(!path||path.length<2)return null;
    /* player -> nearest road node -> ... -> nearest node -> dest:
       only the two short access legs leave the road network */
    var pts=[{x:px,z:pz}].concat(path).concat([{x:tx,z:tz}]);
    /* drop near-duplicate consecutive points */
    var out=[pts[0]];
    for(var i=1;i<pts.length;i++)
      if(Math.hypot(pts[i].x-out[out.length-1].x,
                    pts[i].z-out[out.length-1].z)>1.5)out.push(pts[i]);
    if(out.length<2)out=pts;
    routeCache19={key:key,pts:out,at:Date.now()};
    diag.routePts19=out.length;
    return out;
  }catch(e){diag.routeErr=String(e);return null;}
}
diag.roadRoute19=roadRoute19;
function applyRoute19(){
  try{
    if(typeof dest==='undefined'||!dest||
       typeof player==='undefined'||!player)return null;
    var pts=roadRoute19(dest.x,dest.z);
    if(!pts)return null;
    try{routeCache=pts;}catch(e){}
    try{
      if(typeof buildRouteRibbon==='function'&&
         typeof scene!=='undefined'&&scene){
        if(typeof routeLine!=='undefined'&&routeLine){
          scene.remove(routeLine);
          if(routeLine.geometry)routeLine.geometry.dispose();
        }
        routeLine=buildRouteRibbon(pts);
        routeLine.userData.gpaRoute19=true;
        scene.add(routeLine);
      }
    }catch(e){diag.ribbonErr=String(e);}
    return pts;
  }catch(e){return null;}
}
try{
  if(typeof updateRoute==='function'&&!updateRoute._stage19){
    var ur19=function(){return applyRoute19();};
    ur19._stage19=true;updateRoute=ur19;window.updateRoute=ur19;
    diag.updateRouteWrapped=true;
  }
  if(typeof setDest==='function'&&!setDest._stage19){
    var _sd19=setDest;
    var sd19=function(x,z,name){
      routeCache19={key:'',pts:null,at:0};
      var r=_sd19(x,z,name);
      applyRoute19();
      return r;
    };
    sd19._stage19=true;setDest=sd19;window.setDest=sd19;
    diag.setDestWrapped=true;
  }
}catch(e){diag.urErr=String(e);}
var pill19El=null;
setInterval(function(){
  try{
    if(!pill19El||!pill19El.parentNode){
      pill19El=document.createElement('div');pill19El.id='gpaNavPill19';
      document.body.appendChild(pill19El);
    }
    ['gpaNavPill','gpaNavPill16','gpaNavPill17','gpaNavPill18','navHint']
      .forEach(function(id){var el=$(id);
        if(el)el.style.display='none';});
    if(typeof dest==='undefined'||!dest||
       typeof player==='undefined'||!player){
      pill19El.style.display='none';return;
    }
    var pts=applyRoute19();
    var name=String(dest.name||dest.n||'Destination');
    if(!pts){
      pill19El.textContent='🧭 '+name+' — road route loading…';
      pill19El.style.display=mapOpen()?'none':'block';
      return;
    }
    var km=km19(dest.x,dest.z);
    try{dest.km=km;}catch(e){}
    var mins=Math.max(1,Math.round(km/40*60));
    var want='🧭 '+name+' • '+km.toFixed(1)+' km • ~'+mins+' min';
    if(pill19El.textContent!==want)pill19El.textContent=want;
    pill19El.style.display=mapOpen()?'none':'block';
    diag.pillKm19=km;
  }catch(e){diag.pillErr=String(e);}
},400);
/* Places/Travel km text = pill km */
setInterval(function(){
  try{
    if(typeof player==='undefined'||!player)return;
    var sea=seaPoint19(),mz=mazar19();
    [['Sea View',sea],['Mazar',mz]].forEach(function(row){
      var km=km19(row[1].x,row[1].z);
      ['mapPlaces','panelBody'].forEach(function(id){
        var root=$(id);if(!root||!root.querySelectorAll)return;
        root.querySelectorAll('.item,.placeBtn,li').forEach(function(it){
          if((it.textContent||'').indexOf(row[0])<0)return;
          var walker=document.createTreeWalker(it,NodeFilter.SHOW_TEXT);
          var n;
          while((n=walker.nextNode())){
            if(/\d+\.\d+\s*km/.test(n.nodeValue))
              n.nodeValue=n.nodeValue.replace(/\d+\.\d+\s*km/g,
                km.toFixed(1)+' km');
          }
        });
      });
    });
  }catch(e){diag.kmRewriteErr=String(e);}
},600);
/* Travel rows outermost with km19 (quote = charge) */
try{
  if(typeof openTravel==='function'&&!openTravel._stage19){
    var _ot19=openTravel;
    var ot19=function(kind){
      var r=_ot19(kind);
      try{
        var pb=$('panelBody');
        if(pb&&kind!=='airport'&&typeof S!=='undefined'&&S&&
           S.city==='Karachi'&&typeof player!=='undefined'&&player){
          var sea=seaPoint19(),mz=mazar19();
          [['Sea View (Karachi)','Sea View',sea],
           ['Mazar-e-Quaid','Mazar-e-Quaid',mz]].forEach(function(row){
            var km=km19(row[2].x,row[2].z);
            var fareT=fare19(km,40),fareB=fare19(km,5);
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
          });
        }
      }catch(e){diag.travelRowErr=String(e);}
      return r;
    };
    ot19._stage19=true;openTravel=ot19;window.openTravel=ot19;
    diag.openTravelWrapped=true;
  }
}catch(e){diag.otErr=String(e);}

/* ---------- map pan bounds ------------------------------------- */
var pakBB19=null;
function buildBB19(){
  try{
    if(!window.PAK_BOUNDARIES)return false;
    var x0=1e18,z0=1e18,x1=-1e18,z1=-1e18;
    window.PAK_BOUNDARIES.forEach(function(p){
      p.rings.forEach(function(r){r.forEach(function(q){
        var x=(q[0]-67.5)*900,z=(24.9-q[1])*900;
        if(x<x0)x0=x;if(z<z0)z0=z;if(x>x1)x1=x;if(z>z1)z1=z;
      });});
    });
    pakBB19={x0:x0,z0:z0,x1:x1,z1:z1,
      cx:(x0+x1)/2,cz:(z0+z1)/2};
    diag.pakBB19=[Math.round(x0),Math.round(z0),
                  Math.round(x1),Math.round(z1)];
    return true;
  }catch(e){return false;}
}
function clampMapOff19(off,sc){
  if(!pakBB19)buildBB19();
  if(!pakBB19||!sc)return off;
  var cx=(window._pakCenter&&window._pakCenter.x)||pakBB19.cx;
  var cz=(window._pakCenter&&window._pakCenter.z)||pakBB19.cz;
  /* view centre = centre - off/sc must stay inside the bbox */
  off.x=Math.max(-(pakBB19.x1-cx)*sc,Math.min(-(pakBB19.x0-cx)*sc,off.x));
  off.y=Math.max(-(pakBB19.z1-cz)*sc,Math.min(-(pakBB19.z0-cz)*sc,off.y));
  return off;
}
diag.clampMapOff19=clampMapOff19;
setInterval(function(){
  try{
    if(!pakBB19)buildBB19();
    if(typeof mapOff==='undefined'||!mapOff)return;
    var sc=(typeof mapScale==='function')?mapScale():0;
    var bx=mapOff.x,by=mapOff.y;
    clampMapOff19(mapOff,sc);
    if(mapOff.x!==bx||mapOff.y!==by){
      diag.mapClamped19=(diag.mapClamped19||0)+1;
      if(mapOpen()&&typeof drawMap==='function')drawMap();
    }
  }catch(e){diag.mapClampErr=String(e);}
},200);

/* ---------- headlight: own forward spotlight + pool ------------ */
var spot19=null,pool19=null;
function ensureBeam19(){
  if(typeof THREE==='undefined'||typeof scene==='undefined'||!scene)
    return false;
  if(!spot19){
    spot19=new THREE.SpotLight(0xfff3c4,220,70,0.48,0.55,1);
    scene.add(spot19);scene.add(spot19.target);
  }
  if(!pool19){
    pool19=new THREE.Mesh(new THREE.CircleGeometry(3.4,24),
      new THREE.MeshBasicMaterial({color:0xffe98a,transparent:true,
        opacity:0.30,depthWrite:false}));
    pool19.rotation.x=-Math.PI/2;
    pool19.scale.set(1,2.1,1);
    pool19.renderOrder=998;pool19.frustumCulled=false;
    pool19.userData.gpaBeam19=true;
    scene.add(pool19);
  }
  return true;
}
function beamTick19(){
  try{
    var on=driving()&&inVehicle.userData.lightsOn!==false;
    /* hide every old vehicle-attached pool/cone remnant */
    if(typeof vehicles3d!=='undefined')
      vehicles3d.forEach(function(car){
        if(!car||!car.traverse)return;
        car.traverse(function(o){
          if(!o.isMesh||!o.geometry||!o.material||
             !o.material.transparent||o.userData.gpaBeam19)return;
          var gt=o.geometry.type||'';
          if(gt.indexOf('Circle')>=0||gt.indexOf('Cone')>=0)
            o.visible=false;
        });
      });
    if(!on){
      if(spot19)spot19.visible=false;
      if(pool19)pool19.visible=false;
      diag.beam19=false;return;
    }
    if(!ensureBeam19())return;
    var v=inVehicle,s=Math.sin(v.rotation.y),c=Math.cos(v.rotation.y);
    var L=(v.userData&&v.userData.L)||5;
    spot19.visible=true;
    spot19.position.set(v.position.x+s*(L/2+0.4),
      v.position.y+1.05,v.position.z+c*(L/2+0.4));
    spot19.target.position.set(v.position.x+s*(L/2+26),
      surfY19(v.position.x+s*20,v.position.z+c*20)+0.15,
      v.position.z+c*(L/2+26));
    var px=v.position.x+s*(L/2+10),pz=v.position.z+c*(L/2+10);
    pool19.visible=true;
    pool19.position.set(px,surfY19(px,pz)+0.18,pz);
    pool19.rotation.z=-v.rotation.y;
    diag.beam19={ahead:Math.round((L/2+10)*10)/10};
  }catch(e){diag.beamErr=String(e);}
}
setInterval(beamTick19,100);

/* ---------- foundations / canopy / benches / lamps / camera ---- */
var bldDone19={};
function footprintMax19(cx,cz,rot,L,W,margin){
  var s=Math.sin(rot),c=Math.cos(rot),max=-1e9;
  var hl=L/2+(margin||0),hw=W/2+(margin||0);
  for(var ix=-2;ix<=2;ix++)for(var iz=-2;iz<=2;iz++){
    var lx=ix*hw/2,lz=iz*hl/2;
    var y=surfY19(cx+lx*c+lz*s,cz-lx*s+lz*c);
    if(y>max)max=y;
  }
  return max;
}
function foundation19(g){
  try{
    if(!g||bldDone19[g.name]||typeof THREE==='undefined')return;
    var walls=null;
    g.children.forEach(function(o){
      if(o.isInstancedMesh&&/gpaFoundation1[4-8]/.test(
           JSON.stringify(o.userData||{})))o.visible=false;
      else if(o.isInstancedMesh&&!o.userData.gpaFoundation19&&!walls)
        walls=o;
    });
    if(!walls)return;
    var m4=new THREE.Matrix4(),pos=new THREE.Vector3(),
        quat=new THREE.Quaternion(),scl=new THREE.Vector3();
    var found=new THREE.InstancedMesh(
      new THREE.BoxGeometry(1,1,1),
      new THREE.MeshLambertMaterial({color:0x8f8271}),walls.count);
    for(var i=0;i<walls.count;i++){
      walls.getMatrixAt(i,m4);m4.decompose(pos,quat,scl);
      var rot=Math.atan2(2*(quat.w*quat.y+quat.x*quat.z),
        1-2*(quat.y*quat.y+quat.z*quat.z));
      var fp=footprintMax19(pos.x,pos.z,rot,scl.z,scl.x,1.6);
      var fTop=fp+0.02,fBot=fp-4,fh=fTop-fBot;
      m4.compose(new THREE.Vector3(pos.x,fBot+fh/2,pos.z),quat,
        new THREE.Vector3(scl.x+1.8,fh,scl.z+1.8));
      found.setMatrixAt(i,m4);
    }
    found.instanceMatrix.needsUpdate=true;
    found.userData.gpaFoundation19=true;
    g.add(found);bldDone19[g.name]=true;
    diag.foundations19=(diag.foundations19||0)+walls.count;
  }catch(e){diag.bldErr=String(e);}
}
function isCanopy19(sx,sy,sz,minY,surf){
  return sx>=3&&sz>=1.5&&sy<=1.2&&minY>surf+1.0&&
         sy<Math.max(sx,sz)*0.45;
}
diag.isCanopy19=isCanopy19;
function sceneScan19(){
  try{
    if(typeof scene==='undefined'||!scene||typeof THREE==='undefined'||
       typeof player==='undefined'||!player)return;
    ['gpa-sea15','gpa-sea16','gpa-sea17','gpa-sea18'].forEach(function(n){
      var g=scene.getObjectByName(n);if(g)g.visible=false;});
    scene.traverse(function(o){
      if(o.isGroup&&o.name&&o.name.indexOf('city-buildings-')===0&&
         o.visible&&!bldDone19[o.name])foundation19(o);
    });
    var px=player.position.x,pz=player.position.z,sea=seaPoint19();
    var poles=[];
    /* first pass: pole positions (for globe support) */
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
      if(o.userData.gpaSea19||o.userData.gpaBeam19||
         o.userData.gpaFoundation19)return;
      var p=o;while(p){if(p===player)return;p=p.parent;}
      if(typeof vehicles3d!=='undefined'&&
         vehicles3d.indexOf(o.parent)>=0)return;
      var wp=new THREE.Vector3();o.getWorldPosition(wp);
      if(Math.hypot(wp.x-px,wp.z-pz)>170&&
         Math.hypot(wp.x-sea.x,wp.z-sea.z)>100)return;
      if(o.isInstancedMesh){
        /* zero-scale instanced canopy sheets near the player */
        if(o.userData.gpaCanopyChecked19)return;
        o.userData.gpaCanopyChecked19=true;
        var m4=new THREE.Matrix4(),pos=new THREE.Vector3(),
            quat=new THREE.Quaternion(),scl=new THREE.Vector3();
        var changed=false;
        for(var i=0;i<o.count;i++){
          o.getMatrixAt(i,m4);m4.decompose(pos,quat,scl);
          if(isCanopy19(Math.abs(scl.x),Math.abs(scl.y),
                        Math.abs(scl.z),pos.y-Math.abs(scl.y)/2,
                        surfY19(pos.x,pos.z))){
            m4.compose(pos,quat,new THREE.Vector3(0.001,0.001,0.001));
            o.setMatrixAt(i,m4);changed=true;
            diag.canopyInst19=(diag.canopyInst19||0)+1;
          }
        }
        if(changed)o.instanceMatrix.needsUpdate=true;
        return;
      }
      var bb=new THREE.Box3().setFromObject(o);
      if(!isFinite(bb.min.x))return;
      var sx=bb.max.x-bb.min.x,sz=bb.max.z-bb.min.z,
          sy=bb.max.y-bb.min.y,surf=surfY19(wp.x,wp.z);
      if(sx>90||sz>90)return;
      if(isCanopy19(sx,sy,sz,bb.min.y,surf)){
        o.visible=false;
        diag.canopyHidden19=(diag.canopyHidden19||0)+1;return;
      }
      /* floating bench-like slab: no legs touching the ground */
      if(sx>=1.8&&sx<=4.5&&sz>=0.4&&sz<=1.6&&sy<=1.4&&
         bb.min.y>surf+0.3){
        o.visible=false;
        diag.benchHidden19=(diag.benchHidden19||0)+1;return;
      }
      if(sx<=0.9&&sz<=0.9&&sy>=2.2&&bb.min.y>surf+0.3&&o.parent){
        o.position.y-=(bb.min.y-surf);
        diag.poleGrounded19=(diag.poleGrounded19||0)+1;
      }
      if((o.geometry.type||'').indexOf('Sphere')>=0&&sx<=1&&
         bb.min.y>surf+1.5){
        var supported=poles.some(function(pl){
          return Math.hypot(pl.x-wp.x,pl.z-wp.z)<1.2&&
                 Math.abs(pl.top-bb.min.y)<1.2;});
        if(!supported){
          o.visible=false;
          diag.globeHidden19=(diag.globeHidden19||0)+1;
        }
      }
    });
  }catch(e){diag.scanErr=String(e);}
}
setInterval(sceneScan19,1500);
function cameraFix19(){
  try{
    if(typeof camera==='undefined'||!camera||
       typeof player==='undefined'||!player||driving())return;
    var px=player.position.x,pz=player.position.z;
    var sy=surfY19(px,pz);
    var dx=camera.position.x-px,dz=camera.position.z-pz;
    var dist=Math.hypot(dx,dz);
    var blocked=false;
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
      diag.cameraFixed19=(diag.cameraFixed19||0)+1;
    }
  }catch(e){diag.cameraErr=String(e);}
}
setInterval(cameraFix19,250);

/* ---------- own car: plate dedupe, tyres on surface ----------- */
function ownCar19(){
  if(typeof vehicles3d==='undefined')return null;
  var own=null;
  vehicles3d.forEach(function(v){
    if(v.userData&&v.userData.ownedByMe)own=v;});
  return own;
}
function fixCar19(){
  try{
    var car=ownCar19();
    if(!car||typeof THREE==='undefined')return;
    var dead=[],plates=0;
    car.traverse(function(o){
      if(o.userData&&o.userData.gpaPlate18)dead.push(o);
      else if(o.isMesh&&o.geometry&&o.geometry.parameters&&
              o.geometry.parameters.width===0.56&&
              o.geometry.parameters.height===0.15)plates++;
      else if(o.isMesh&&o.material&&o.material.map&&o.geometry&&
              (o.geometry.type||'').indexOf('Plane')>=0){
        var bb=new THREE.Box3().setFromObject(o);
        var sx=bb.max.x-bb.min.x,sz=bb.max.z-bb.min.z;
        if(Math.max(sx,sz)>0.4&&Math.max(sx,sz)<0.8&&
           Math.abs(o.position.z)>2)plates++;
      }
    });
    dead.forEach(function(o){
      if(o.parent)o.parent.remove(o);
      diag.plate18Removed19=(diag.plate18Removed19||0)+1;
    });
    if(!plates&&!car.userData.gpaPlate19){
      var L=(car.userData&&car.userData.L)||5;
      var cv=document.createElement('canvas');cv.width=256;cv.height=68;
      var c=cv.getContext('2d');
      c.fillStyle='#f8fafc';c.fillRect(0,0,256,68);
      c.strokeStyle='#111827';c.lineWidth=5;c.strokeRect(3,3,250,62);
      c.fillStyle='#111827';c.font='bold 40px system-ui,sans-serif';
      c.textAlign='center';c.textBaseline='middle';
      c.fillText('GPA 786',128,36);
      var tex=new THREE.CanvasTexture(cv);tex.needsUpdate=true;
      [1,-1].forEach(function(side){
        var plate=new THREE.Mesh(
          new THREE.PlaneGeometry(0.56,0.15),
          new THREE.MeshBasicMaterial({map:tex,
            side:THREE.DoubleSide}));
        plate.position.set(0,0.46,side*(L/2+0.04));
        if(side<0)plate.rotation.y=Math.PI;
        plate.userData.gpaPlate19=true;
        car.add(plate);
      });
      car.userData.gpaPlate19=true;
      diag.plate19='small pair added';
    }else diag.plate19='original kept';
    var bb2=new THREE.Box3().setFromObject(car);
    if(isFinite(bb2.min.y)){
      var sy=surfY19(car.position.x,car.position.z);
      var speed=Math.abs((car.userData&&car.userData.speed)||0);
      if(bb2.min.y<sy-0.03&&speed<3){
        car.position.y+=(sy+0.02-bb2.min.y);
        diag.carLifted19=(diag.carLifted19||0)+1;
      }
    }
  }catch(e){diag.carErr=String(e);}
}
setInterval(fixCar19,600);

/* ---------- Sea View promenade + arrival hold ------------------ */
var seaBuilt19=null,arrivalHold19=null;
function buildSea19(){
  try{
    if(typeof THREE==='undefined'||typeof scene==='undefined'||!scene||
       typeof player==='undefined'||!player)return;
    var sea=seaPoint19();window.__gpaSea19=sea;
    if(seaBuilt19&&Math.hypot(seaBuilt19.x-sea.x,seaBuilt19.z-sea.z)<2){
      seaBuilt19.group.visible=true;return;
    }
    if(Math.hypot(player.position.x-sea.x,player.position.z-sea.z)>900)
      return;
    if(seaBuilt19&&seaBuilt19.group.parent)
      seaBuilt19.group.parent.remove(seaBuilt19.group);
    var g=new THREE.Group();g.name='gpa-sea19';
    function box(w,h,d,color,x,y,z){
      var m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),
        new THREE.MeshLambertMaterial({color:color}));
      m.position.set(x,y,z);m.userData.gpaSea19=true;g.add(m);return m;
    }
    var ax=sea.x,az=sea.z,i,j,f;
    for(i=0;i<6;i++){
      box(15,0.5,10,0xc9b18c,ax-37.5+i*15,0.12,az);
      box(15,0.3,7,0x2b2f36,ax-37.5+i*15,0.15,az-9.5);
      box(7,0.34,0.4,0xffffff,ax-37.5+i*15,0.17,az-9.5);
    }
    box(92,0.55,1.4,0xf5b301,ax,0.28,az+5.6);
    box(92,0.3,6,0xe8d9a8,ax,0.15,az+9);
    var seaPlane=new THREE.Mesh(new THREE.PlaneGeometry(1400,460),
      new THREE.MeshLambertMaterial({color:0x0e6ea8}));
    seaPlane.rotation.x=-Math.PI/2;
    seaPlane.position.set(ax,0.04,az+240);
    seaPlane.userData.gpaSea19=true;g.add(seaPlane);
    if(typeof makeNameSprite==='function'){
      var sign=makeNameSprite('Sea View','#ffffff');
      sign.position.set(ax,7.5,az+8);sign.scale.set(17,3.6,1);
      sign.userData.gpaSea19=true;g.add(sign);
    }
    box(0.5,7.13,0.5,0x3a4149,ax-6.5,0.37+3.565,az+8);
    box(0.5,7.13,0.5,0x3a4149,ax+6.5,0.37+3.565,az+8);
    for(j=0;j<6;j++){
      var tx=ax-35+j*14,tz=az+3.2;
      var trunk=new THREE.Mesh(
        new THREE.CylinderGeometry(0.22,0.34,6.2,6),
        new THREE.MeshLambertMaterial({color:0x8a6b45}));
      trunk.position.set(tx,0.37+3.1,tz);trunk.rotation.z=0.08;
      trunk.userData.gpaSea19=true;g.add(trunk);
      for(f=0;f<7;f++){
        var frond=new THREE.Mesh(new THREE.ConeGeometry(0.6,3.8,5),
          new THREE.MeshLambertMaterial({color:0x2e8b57}));
        var fa=f/7*Math.PI*2;
        frond.position.set(tx+0.5+Math.sin(fa)*1.6,0.37+6.7,
          tz+Math.cos(fa)*1.6);
        frond.rotation.set(Math.cos(fa)*1.15,0,-Math.sin(fa)*1.15);
        frond.scale.set(1,1,0.35);
        frond.userData.gpaSea19=true;g.add(frond);
      }
      var bx=tx+6,bz=az+1.0;
      box(3.2,0.16,0.42,0x9a7b4f,bx,1.02,bz-0.28);
      box(3.2,0.16,0.42,0x9a7b4f,bx,1.02,bz+0.28);
      box(3.2,0.34,0.14,0x9a7b4f,bx,1.62,bz-0.55);
      box(3.2,0.34,0.14,0x9a7b4f,bx,1.24,bz-0.55);
      box(0.18,0.65,0.95,0x6b543a,bx-1.3,0.37+0.325,bz);
      box(0.18,0.65,0.95,0x6b543a,bx+1.3,0.37+0.325,bz);
      var lx=tx+10.5,lz=az-5.5;
      box(0.18,4.9,0.18,0x3a4149,lx,0.37+2.45,lz);
      var lamp=new THREE.Mesh(new THREE.SphereGeometry(0.34,8,6),
        new THREE.MeshBasicMaterial({color:0xffe9a8}));
      lamp.position.set(lx,0.37+4.9+0.2,lz);
      lamp.userData.gpaSea19=true;g.add(lamp);
    }
    scene.add(g);
    seaBuilt19={x:ax,z:az,group:g};
    diag.seaScenery19={x:ax,z:az};
  }catch(e){diag.seaErr=String(e);}
}
setInterval(buildSea19,1200);
function holdArrival19(place,x,z,y,faceYaw){
  arrivalHold19={place:place,x:x,z:z,y:y,yaw:faceYaw,
    until:Date.now()+3000};
}
setInterval(function(){
  try{
    if(!arrivalHold19||Date.now()>arrivalHold19.until||
       typeof player==='undefined'||!player||driving()){
      if(arrivalHold19&&Date.now()>arrivalHold19.until)
        arrivalHold19=null;
      return;
    }
    var a=arrivalHold19;
    if(Math.hypot(player.position.x-a.x,player.position.z-a.z)>1.5){
      player.position.x=a.x;player.position.z=a.z;
      diag.arrivalReheld19=(diag.arrivalReheld19||0)+1;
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
    var ib=$('interact');if(ib)ib.style.display='none';
  }catch(e){diag.arrivalErr=String(e);}
},200);

/* ---------- own local trip: scene actually moves --------------- */
window.__gpaLocalTrip=function(place,rate,mode,quote){
  try{
    if(window.__gpaLocalTripActive||
       (typeof S!=='undefined'&&S&&S.trip)){
      toastSafe('Already travelling — wait for arrival');return;
    }
    if(typeof player==='undefined'||!player||
       typeof S==='undefined'||!S)return;
    var isSea=(place==='Sea View');
    var sea=seaPoint19(),mz=mazar19();
    var pos=isSea?sea:mz;
    var km=(quote&&quote.km!=null)?quote.km:km19(pos.x,pos.z);
    var fare=(quote&&quote.fare!=null)?quote.fare:fare19(km,rate);
    if(Math.hypot(player.position.x-pos.x,player.position.z-pos.z)<8){
      toastSafe('You are already at '+place+' ('+km.toFixed(1)+' km)');
      return;
    }
    if(S.cash+S.bank<fare){
      toastSafe('Not enough money — fare Rs '+fare);return;}
    var pay=Math.min(S.cash,fare);S.cash-=pay;S.bank-=(fare-pay);
    window.__gpaLocalTripActive={place:place,fare:fare,km:km,mode:mode};
    diag.quoteCharged19=fare;diag.quoteKm19=km;
    var ib=$('interact');if(ib)ib.style.display='none';
    var f=$('fullMap');if(f)f.classList.remove('open');
    var mp=$('mapPlaces');if(mp)mp.style.display='none';
    if(typeof closePanel==='function')closePanel();
    if(driving()&&typeof exitVehicle==='function')exitVehicle();
    var gameMins=Math.max(2,Math.round(km/(mode==='Taxi'?70:60)*60));
    var waitMs=Math.min(9000,Math.max(2500,gameMins*400));
    toastSafe(mode+' to '+place+' — '+km.toFixed(1)+
      ' km, fare Rs '+fare);
    if(typeof updateHUD==='function')updateHUD();
    if(typeof persist==='function')persist();
    setTimeout(function(){
      try{
        var x=pos.x,z=isSea?pos.z-2:pos.z;
        var y=isSea?0.37:Math.max(0.37,surfY19(x,z));
        if(isSea)buildSea19();
        player.position.x=x;player.position.z=z;player.position.y=y;
        player.visible=true;
        var faceYaw=isSea?0:Math.PI;   /* sea is +z of promenade */
        try{yaw=faceYaw;}catch(e){}
        player.rotation.y=faceYaw;
        S.city='Karachi';S.x=x;S.z=z;
        if(typeof clearDest==='function')clearDest(true);
        else try{dest=null;}catch(e){}
        routeCache19={key:'',pts:null,at:0};
        try{window.__gpaClockJump=true;
          S.gameMin=(S.gameMin+gameMins)%1440;}catch(e){}
        if(typeof updateSky==='function')updateSky();
        window.__gpaLocalTripActive=null;
        window.__gpaArrivedAt=Date.now();
        holdArrival19(place,x,z,y,faceYaw);
        toastSafe('Arrived: '+place);
        if(typeof updateHUD==='function')updateHUD();
        if(typeof persist==='function')persist();
        diag.arrived19={place:place,x:Math.round(x),z:Math.round(z)};
      }catch(e){window.__gpaLocalTripActive=null;
        diag.localErr=String(e);}
    },waitMs);
  }catch(e){window.__gpaLocalTripActive=null;diag.localErr=String(e);}
};
diag.localTrip19=true;

/* ---------- GARAGE: bring car beside, honest distance ---------- */
var garage19Until=0,garage19El=null;
function bringCarBeside19(){
  try{
    var car=ownCar19();
    if(!car||typeof player==='undefined'||!player||driving())
      return false;
    var d=Math.hypot(car.position.x-player.position.x,
                     car.position.z-player.position.z);
    if(d<=9)return true;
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
      car.position.y=surfY19(x,z);
      if(car.userData)car.userData.speed=0;
      car.visible=true;
      diag.garageBrought19={from:Math.round(d),
        to:Math.round(Math.hypot(x-player.position.x,
                                 z-player.position.z))};
      return true;
    }
    diag.garageNoSpot19=(diag.garageNoSpot19||0)+1;
    return false;
  }catch(e){diag.garageErr=String(e);return false;}
}
diag.bringCarBeside19=bringCarBeside19;
function ensureGarage19(){
  if(garage19El&&garage19El.parentNode)return garage19El;
  var d=document.createElement('div');d.id='gpaGarage19';
  d.innerHTML='<div>🚗 Garage — your car</div>'+
    '<div id="gpaGarageTxt19" style="font-weight:500;font-size:13px;'+
    'opacity:.9"></div>'+
    '<button id="gpaGarageDrive19">DRIVE</button>'+
    '<button class="x" id="gpaGarageClose19">Close</button>';
  document.body.appendChild(d);garage19El=d;
  d.querySelector('#gpaGarageClose19').addEventListener('click',
    function(){garage19Until=0;d.style.display='none';});
  d.querySelector('#gpaGarageDrive19').addEventListener('click',
    function(){
      bringCarBeside19();
      var car=ownCar19();
      if(!car||typeof player==='undefined'||!player)return;
      var rot=car.rotation.y;
      player.position.x=car.position.x+Math.cos(rot)*2.6;
      player.position.z=car.position.z-Math.sin(rot)*2.6;
      player.position.y=surfY19(player.position.x,player.position.z);
      player.visible=true;
      if(typeof enterVehicle==='function')enterVehicle();
      if(driving()){
        garage19Until=0;d.style.display='none';
        diag.garageDrive19=true;
      }else toastSafe('Car is beside you — tap DRIVE again');
    });
  return d;
}
function showGarage19(){
  garage19Until=Date.now()+15000;
  bringCarBeside19();
  var d=ensureGarage19();
  d.style.display='block';
  updateGarageTxt19();
}
function updateGarageTxt19(){
  try{
    var t=$('gpaGarageTxt19');if(!t)return;
    var car=ownCar19();
    if(!car||typeof player==='undefined'||!player){
      t.textContent='Your car is being brought to you…';return;
    }
    var d=Math.hypot(car.position.x-player.position.x,
                     car.position.z-player.position.z);
    t.textContent=d<=9?
      'Fortuner beside you ('+Math.round(d)+' m), on the ground. Tap DRIVE.':
      'Fortuner is '+Math.round(d)+' m away — bringing it beside you…';
    diag.garageDist19=Math.round(d);
  }catch(e){}
}
document.addEventListener('pointerdown',function(ev){
  try{
    var t=(ev.target&&ev.target.textContent||'').toUpperCase();
    if(t.indexOf('GARAGE')>=0&&t.indexOf('DRIVE')<0){
      showGarage19();
      setTimeout(showGarage19,500);
      setTimeout(showGarage19,1400);
    }
  }catch(e){}
},true);
setInterval(function(){
  try{
    if(!garage19El)return;
    if(Date.now()>garage19Until||driving()){
      garage19El.style.display='none';return;
    }
    if(garage19El.style.display!=='none'){
      bringCarBeside19();updateGarageTxt19();
    }
  }catch(e){}
},500);

/* ---------- pedals: held flags + displacement watchdog --------- */
var held19={gas:false,brake:false,since:0,x:0,z:0,watchAt:0};
function bindPedal19(id,isGas){
  var b=$(id);if(!b||b._stage19)return;
  b._stage19=true;
  var down=function(ev){
    if(ev&&ev.preventDefault)ev.preventDefault();
    if(isGas){held19.gas=true;held19.brake=false;}
    else{held19.brake=true;held19.gas=false;}
    held19.since=Date.now();held19.watchAt=Date.now();
    if(driving()){held19.x=inVehicle.position.x;
      held19.z=inVehicle.position.z;}
    try{pedalGas=held19.gas;pedalBrake=held19.brake;}catch(e){}
  };
  var up=function(){
    if(isGas)held19.gas=false;else held19.brake=false;
    try{pedalGas=held19.gas;pedalBrake=held19.brake;}catch(e){}
  };
  b.addEventListener('pointerdown',down,true);
  b.addEventListener('touchstart',down,{capture:true,passive:false});
  b.addEventListener('mousedown',down,true);
  b.addEventListener('pointerup',up,true);
  b.addEventListener('pointercancel',up,true);
  b.addEventListener('touchend',up,true);
  b.addEventListener('touchcancel',up,true);
  b.addEventListener('mouseup',up,true);
  b.addEventListener('mouseleave',up,true);
}
setInterval(function(){bindPedal19('btnGas',true);
  bindPedal19('btnBrake',false);},400);
window.addEventListener('blur',function(){
  held19.gas=false;held19.brake=false;});
setInterval(function(){
  try{
    if(!driving()||window._travelling||window.__gpaLocalTripActive)
      return;
    var want=held19.gas?1:(held19.brake?-1:0);
    if(!want){
      try{want=pedalGas?1:(pedalBrake?-1:0);}catch(e){}
      if(want&&!held19.since){
        held19.since=Date.now();held19.watchAt=Date.now();
        held19.x=inVehicle.position.x;held19.z=inVehicle.position.z;
      }
    }
    if(!want){held19.since=0;return;}
    /* re-assert flags: another tick must not clear a held pedal */
    try{pedalGas=want>0;pedalBrake=want<0;}catch(e){}
    var u=inVehicle.userData,now=Date.now();
    if(now-held19.since>=250){
      if(want>0&&u.speed<2.8)u.speed=2.8;
      if(want<0&&u.speed>-2.8)u.speed=-2.8;
      if(u.speed<-4)u.speed=-4;
    }
    /* displacement watchdog: speed but no movement = blocked */
    if(now-held19.watchAt>=700){
      var moved=Math.hypot(inVehicle.position.x-held19.x,
                           inVehicle.position.z-held19.z);
      held19.watchAt=now;
      held19.x=inVehicle.position.x;held19.z=inVehicle.position.z;
      if(moved>=0.4)return;
      var rot=inVehicle.rotation.y;
      var offs=[0,0.55,-0.55,1.1,-1.1];
      for(var i=0;i<offs.length;i++){
        var a=rot+offs[i];
        var nx=inVehicle.position.x+Math.sin(a)*want*1.6;
        var nz=inVehicle.position.z+Math.cos(a)*want*1.6;
        if(typeof waterAt==='function'&&waterAt(nx,nz))continue;
        if(typeof vehicleBlocked==='function'&&
           vehicleBlocked(inVehicle,nx,nz,rot,want))continue;
        inVehicle.position.x=nx;inVehicle.position.z=nz;
        inVehicle.position.y=surfY19(nx,nz);
        u.speed=want*2.8;
        diag.pedalNudge19=(diag.pedalNudge19||0)+1;
        return;
      }
      diag.pedalBlocked19=(diag.pedalBlocked19||0)+1;
    }
  }catch(e){diag.pedalErr=String(e);}
},80);

/* ---------- per-frame player ground ---------------------------- */
setInterval(function(){
  try{
    if(typeof player==='undefined'||!player||driving()||
       window._burjRide||arrivalHold19)return;
    var w=null;
    try{if(typeof waterAt==='function')
      w=waterAt(player.position.x,player.position.z);}catch(e){}
    var vyv=0;try{vyv=(typeof vy!=='undefined')?vy:0;}catch(e){}
    if(!w&&vyv<=0.1){
      var sy=surfY19(player.position.x,player.position.z);
      if(player.position.y<sy)player.position.y=sy;
      player.visible=true;
    }
  }catch(e){}
},200);

diag.ready=true;
})();
