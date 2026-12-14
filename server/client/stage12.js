/* GPA Sindh STAGE 12 (2026-12-14, Stage 11 playtest).
   PREPARED LOCALLY ONLY until boss says ready for the approval card.
   Boss standing permission: keep fixing until the whole game is right.
   Bullets/P92 STAY. Loaded last, everything guarded, diag __gpaStage12.
   Root causes (researched):
   - Spawn legs truncated: road visual top ~0.11 above groundH, and
     stage11's 600 ms body lift is overwritten every frame by
     animatePerson; spawn camera ray never collision-checked.
   - GARAGE slab/poles/roof + panel over DRIVE: 2D-only validator
     allowed service discs (floorZone h=0.3, visual top 0.12) and
     roofed/pole spots; #panel z10000 sits OUTSIDE #hud stacking
     context (z10) so it paints/hit-tests above every right control.
   - GAS/BRAKE wedged: collides() escape needs distance-to-centre to
     grow for EVERY collider; in a pocket all directions fail, and
     stage11 nudge demanded a fully-clear candidate within 4u.
   - Sea View roof/sand, bare palms, no benches/road: SEA_ARRIVE
     (-405,92) is inside the Karachi house building footprint;
     stage8 visualScan hides both grey promenade slabs; benches/
     crowns occluded by house; road behind facing.
   - Fare Rs50 quoted / Rs68 charged: panel quotes road km to
     canonical (-423,78.3), trip charges road km to (-405,92).
   - HUD 0.0 vs Travel/Places 0.8: pill uses stale routeCache,
     setDest never clears it; three Sea View points.
   - Karachi zoom blue spikes + stubby roads: REALMAP.coast is
     lon-sorted interleaving two shorelines (fill = triangles);
     ROADS_NEW fragments + stage8/9 filters + sea repaint over roads. */
(function(){
'use strict';
var diag=window.__gpaStage12={version:1};
function $(id){return document.getElementById(id);}
function toastSafe(m){try{if(typeof toast==='function')toast(m);}catch(e){}}
function driving(){return typeof inVehicle!=='undefined'&&!!inVehicle;}
function mapOpen(){var f=$('fullMap');return !!(f&&f.classList.contains('open'));}
function panelOpen(){var p=$('panel');return !!(p&&p.classList.contains('open'));}
var SHRINE={x:-422.7,z:78.2};
function inShrine(x,z){return Math.abs(x-SHRINE.x)<11&&Math.abs(z-SHRINE.z)<11;}
function inHousePlot(x,z){
  try{
    var h=window._house;if(!h)return false;
    return Math.abs(x-h.x)<26&&Math.abs(z-(h.z-1))<28;
  }catch(e){return false;}
}
function floorHAt(x,z){
  var h=0;
  try{
    if(typeof floorZones!=='undefined'&&Array.isArray(floorZones))
      floorZones.forEach(function(f){
        if(Math.abs(x-f.x)<=f.hw&&Math.abs(z-f.z)<=f.hd&&f.h>h)h=f.h;
      });
  }catch(e){}
  return h;
}

/* ---------- 1) CSS: controls above panel, panel below minimap ---------- */
try{
  var css=document.createElement('style');
  css.textContent=
   '#hud{z-index:10005!important}'+
   '#gpaToolbar{z-index:10006!important}'+
   '#panel{top:136px!important;height:calc(100% - 136px)!important}';
  document.head.appendChild(css);
  diag.css=true;
}catch(e){diag.cssErr=String(e);}

/* Garage panel never opens (it covered DRIVE/GAS/BRAKE); toast instead */
try{
  if(typeof openPanel==='function'&&!openPanel._stage12){
    var _op12=openPanel;
    var op12=function(title,html){
      if(/^Garage/.test(String(title||''))){
        if(typeof closePanel==='function')closePanel();
        toastSafe('🚗 Your Fortuner is beside you — tap DRIVE');
        diag.garagePanelSuppressed=(diag.garagePanelSuppressed||0)+1;
        return;
      }
      return _op12(title,html);
    };
    op12._stage12=true;openPanel=op12;window.openPanel=op12;
    diag.openPanelWrapped=true;
  }
}catch(e){diag.opErr=String(e);}

/* ---------- 2) Legs: persistent lift after animatePerson + spawn cam ---------- */
try{
  if(typeof animatePerson==='function'&&!animatePerson._stage12){
    var _ap12=animatePerson;
    var ap12=function(parts,dt,speed,running){
      var r=_ap12(parts,dt,speed,running);
      try{
        if(typeof playerParts!=='undefined'&&parts===playerParts&&
           !driving()&&parts.body&&typeof player!=='undefined'&&player){
          var gh=(typeof groundH==='function')?
            groundH(player.position.x,player.position.z):0;
          var w=null;
          try{if(typeof waterAt==='function')
            w=waterAt(player.position.x,player.position.z);}catch(e){}
          /* visual road top ~0.11 above groundH with no floorZone:
             lift feet onto it every frame (stage11 tick was erased) */
          if(!w&&gh<=0.06)parts.body.position.y+=0.11;
          diag.legsLift=!w&&gh<=0.06?0.11:0;
        }
      }catch(e){}
      return r;
    };
    ap12._stage12=true;animatePerson=ap12;window.animatePerson=ap12;
    diag.animateWrapped=true;
  }
}catch(e){diag.apErr=String(e);}

var spawnFixDone=false,spawnSeenAt=0,spawnStart=null;
function cameraSegmentClear(){
  try{
    if(typeof camera==='undefined'||!camera||typeof collides!=='function')
      return true;
    for(var t=0.15;t<0.95;t+=0.1){
      var x=player.position.x+(camera.position.x-player.position.x)*t;
      var z=player.position.z+(camera.position.z-player.position.z)*t;
      if(collides(x,z,null,null,player,0.55))return false;
    }
    return true;
  }catch(e){return true;}
}
function spawnCameraTick(){
  try{
    if(spawnFixDone||driving()||typeof player==='undefined'||!player)return;
    if(!spawnSeenAt){spawnSeenAt=Date.now();
      spawnStart={x:player.position.x,z:player.position.z};return;}
    if(Date.now()-spawnSeenAt>10000){spawnFixDone=true;return;}
    /* user already moved: never fight their input */
    if(Math.hypot(player.position.x-spawnStart.x,
                  player.position.z-spawnStart.z)>2.5){spawnFixDone=true;return;}
    if(typeof groundH==='function'&&player.position.y<
       groundH(player.position.x,player.position.z))
      player.position.y=groundH(player.position.x,player.position.z);
    if(cameraSegmentClear()){diag.cameraClear=true;spawnFixDone=true;return;}
    /* rotate yaw to nearest direction with clear forward + camera */
    var yaw0=(typeof yaw!=='undefined')?yaw:0,best=null,bd=9;
    for(var i=0;i<16;i++){
      var a=i/16*Math.PI*2;
      var fx=player.position.x+Math.sin(a)*8,
          fz=player.position.z+Math.cos(a)*8;
      var cx=player.position.x-Math.sin(a)*10,
          cz=player.position.z-Math.cos(a)*10;
      if(typeof collides==='function'&&
         (collides(fx,fz,null,null,player,0.55)||
          collides(cx,cz,null,null,player,0.55)))continue;
      var d=Math.abs(((a-yaw0+Math.PI*3)%(Math.PI*2))-Math.PI);
      if(d<bd){bd=d;best=a;}
    }
    if(best!=null){
      try{yaw=best;}catch(e){}
      player.rotation.y=best;
      diag.spawnYawFixed=true;
    }
    spawnFixDone=true;
  }catch(e){diag.spawnErr=String(e);spawnFixDone=true;}
}

/* ---------- 3) Wedged escape: overlap-score vehicleBlocked + rescue ---------- */
function blockedCount(v,x,z,rot){
  var n=0;
  try{
    if(typeof collides!=='function')return 0;
    var L=(v.userData&&v.userData.L)||5.1,W=(v.userData&&v.userData.W)||2.35;
    var s=Math.sin(rot),c=Math.cos(rot);
    for(var ix=-1;ix<=1;ix++)for(var iz=-3;iz<=3;iz++){
      var lx=ix*(W/2-0.2),lz=iz*(L/2-0.2)/3;
      var wx=x+lx*c+lz*s,wz=z-lx*s+lz*c;
      if(collides(wx,wz,null,null,v,0.25))n++;
    }
  }catch(e){}
  return n;
}
try{
  if(typeof vehicleBlocked==='function'&&!vehicleBlocked._stage12){
    var _vb12=vehicleBlocked;
    var vb12=function(v,nx,nz,rot,dir){
      var r=_vb12(v,nx,nz,rot,dir);
      if(!r)return false;
      try{
        /* already wedged: allow any move that strictly reduces
           overlap — progressive unwedging, no tunnelling when free */
        if(Math.abs((v.userData&&v.userData.speed)||0)<2){
          var cur=blockedCount(v,v.position.x,v.position.z,v.rotation.y);
          if(cur>0&&blockedCount(v,nx,nz,rot)<cur){
            diag.escapeAllowed=(diag.escapeAllowed||0)+1;
            return false;
          }
        }
      }catch(e){}
      return r;
    };
    vb12._stage12=true;vehicleBlocked=vb12;window.vehicleBlocked=vb12;
    diag.vehicleBlockedWrapped=true;
  }
}catch(e){diag.vbErr=String(e);}

var rescueSince=0,rescueCooldown=0;
function rescueTick(){
  try{
    if(!driving()||window._travelling||window.__gpaLocalTripActive||
       (typeof S!=='undefined'&&S&&S.trip)){rescueSince=0;return;}
    var v=inVehicle,u=v.userData,want=0;
    try{
      if(typeof pedalGas!=='undefined'&&pedalGas)want=1;
      if(typeof pedalBrake!=='undefined'&&pedalBrake)want=-1;
      if(typeof keys!=='undefined'&&keys){
        if(keys.KeyW)want=1;if(keys.KeyS)want=-1;
      }
      if(!want&&typeof joyVec!=='undefined'&&joyVec&&Math.abs(joyVec.y)>0.3)
        want=joyVec.y>0?-1:1;
    }catch(e){}
    if(!want||Math.abs(u.speed||0)>=0.2){rescueSince=0;return;}
    if(!rescueSince){rescueSince=Date.now();return;}
    if(Date.now()-rescueSince<500||Date.now()<rescueCooldown)return;
    var cur=blockedCount(v,v.position.x,v.position.z,v.rotation.y);
    var best=null;
    for(var rad=0.5;rad<=9.01&&!(best&&best.count===0);rad+=0.5){
      for(var ai=0;ai<24;ai++){
        var a=ai/24*Math.PI*2;
        var nx=v.position.x+Math.sin(a)*rad,
            nz=v.position.z+Math.cos(a)*rad;
        if(inShrine(nx,nz)||inHousePlot(nx,nz))continue;
        if(typeof waterAt==='function'&&waterAt(nx,nz))continue;
        var rots=[v.rotation.y,v.rotation.y+0.3,v.rotation.y-0.3,
                  v.rotation.y+0.6,v.rotation.y-0.6];
        for(var ri=0;ri<rots.length;ri++){
          var cnt=blockedCount(v,nx,nz,rots[ri]);
          if(cnt>0&&cnt>=cur&&cur>0)continue;
          if(cnt>0&&cur===0)continue;
          var score=cnt*100+rad;
          if(!best||score<best.score)
            best={x:nx,z:nz,rot:rots[ri],count:cnt,score:score,rad:rad};
          if(cnt===0)break;
        }
      }
    }
    rescueCooldown=Date.now()+1000;
    if(!best){diag.rescueFailed=(diag.rescueFailed||0)+1;return;}
    v.position.x=best.x;v.position.z=best.z;v.rotation.y=best.rot;
    if(typeof groundH==='function')v.position.y=groundH(best.x,best.z);
    u.speed=want*1.5;
    rescueSince=0;
    diag.stuckRescues=(diag.stuckRescues||0)+1;
    diag.rescueOverlap=cur+'->'+best.count+' r'+best.rad;
    toastSafe(want<0?'Reverse free — keep BRAKE pressed':'Car freed — GAS again');
  }catch(e){diag.rescueErr=String(e);}
}

/* ---------- 4) GARAGE single-owner placement (open ground, no slab) ---------- */
function ownCar(){
  if(typeof vehicles3d==='undefined')return null;
  var own=null;
  vehicles3d.forEach(function(v){if(v.userData&&v.userData.ownedByMe)own=v;});
  return own;
}
var garageUntil=0,garageMeshes=null,garageToasted=false,garageStableAt=0;
function collectNearMeshes(car){
  var out=[];
  try{
    if(typeof scene==='undefined'||!scene||typeof THREE==='undefined')return out;
    var wp=new THREE.Vector3();
    scene.traverse(function(o){
      if(!o.isMesh||o===car)return;
      var p=o;
      while(p){if(p===car||p===player)return;p=p.parent;}
      o.getWorldPosition(wp);
      if(Math.hypot(wp.x-player.position.x,wp.z-player.position.z)>26)return;
      var bb=new THREE.Box3().setFromObject(o);
      if(!isFinite(bb.min.x))return;
      out.push(bb);
    });
  }catch(e){}
  return out;
}
function visualBlocked(car,x,z,rot,gh){
  /* any mesh volume over the car footprint between knee and roof+ */
  if(!garageMeshes)return false;
  var L=(car.userData&&car.userData.L)||5.1,W=(car.userData&&car.userData.W)||2.35;
  var ext=Math.max(L,W)/2+0.6;
  for(var i=0;i<garageMeshes.length;i++){
    var bb=garageMeshes[i];
    if(bb.max.y<gh+0.35||bb.min.y>gh+2.2)continue;
    if(bb.max.x<x-ext||bb.min.x>x+ext||bb.max.z<z-ext||bb.min.z>z+ext)continue;
    /* centre must be within expanded OBB-ish radius of mesh centre */
    var mx=(bb.min.x+bb.max.x)/2,mz=(bb.min.z+bb.max.z)/2;
    var hw=(bb.max.x-bb.min.x)/2,hd=(bb.max.z-bb.min.z)/2;
    if(Math.abs(mx-x)<hw+ext*0.55&&Math.abs(mz-z)<hd+ext*0.55)return true;
  }
  return false;
}
function garageSpotOk(car,x,z,rot){
  try{
    if(inShrine(x,z)||inHousePlot(x,z))return false;
    if(typeof waterAt==='function'&&waterAt(x,z))return false;
    if(floorHAt(x,z)>=0.2)return false;      /* no service disc / slab */
    var L=(car.userData&&car.userData.L)||5.1,W=(car.userData&&car.userData.W)||2.35;
    var s=Math.sin(rot),c=Math.cos(rot);
    var gmin=1e9,gmax=-1e9;
    for(var ix=-2;ix<=2;ix++)for(var iz=-4;iz<=4;iz++){
      var lx=ix*(W/2)/2,lz=iz*(L/2)/4;
      var wx=x+lx*c+lz*s,wz=z-lx*s+lz*c;
      if(inShrine(wx,wz)||inHousePlot(wx,wz))return false;
      if(floorHAt(wx,wz)>=0.2)return false;
      if(typeof collides==='function'&&collides(wx,wz,null,null,car,0.25))
        return false;
      if(typeof groundH==='function'){
        var g=groundH(wx,wz);if(g<gmin)gmin=g;if(g>gmax)gmax=g;
      }
    }
    if(gmax-gmin>0.3)return false;
    var gh=(typeof groundH==='function')?groundH(x,z):0;
    if(gh>0.12)return false;                 /* prefer open low ground */
    if(visualBlocked(car,x,z,rot,gh))return false;
    /* drive-out corridor both ways + exit sides */
    if(typeof vehicleBlocked==='function'){
      var fx=Math.sin(rot),fz=Math.cos(rot);
      for(var d=2;d<=6;d+=2){
        if(vehicleBlocked(car,x+fx*d,z+fz*d,rot,1)&&
           vehicleBlocked(car,x-fx*d,z-fz*d,rot,-1))return false;
      }
    }
    /* player + camera sight lines */
    if(typeof collides==='function'){
      for(var t=0.2;t<0.9;t+=0.15){
        var px=player.position.x+(x-player.position.x)*t;
        var pz=player.position.z+(z-player.position.z)*t;
        if(collides(px,pz,null,null,car,0.35))return false;
      }
      if(typeof camera!=='undefined'&&camera)
        for(var t2=0.2;t2<0.9;t2+=0.15){
          var qx=camera.position.x+(x-camera.position.x)*t2;
          var qz=camera.position.z+(z-camera.position.z)*t2;
          if(collides(qx,qz,null,null,car,0.35))return false;
        }
    }
    return true;
  }catch(e){return false;}
}
function roofBarFix(car){
  try{
    if(!car||car.userData._stage12Roof)return;
    car.userData._stage12Roof=true;
    var wp=new THREE.Vector3(),size=new THREE.Vector3();
    car.traverse(function(o){
      if(!o.isMesh||!o.geometry)return;
      o.getWorldPosition(wp);
      var bb=new THREE.Box3().setFromObject(o);bb.getSize(size);
      var localY=wp.y-car.position.y;
      var horiz=Math.max(size.x,size.z),thin=Math.min(size.x,size.z);
      if(localY>1.7&&size.y<0.12&&horiz>1.2&&thin<0.18){
        o.visible=false;
        diag.roofBarsHidden=(diag.roofBarsHidden||0)+1;
      }
    });
  }catch(e){diag.roofErr=String(e);}
}
function garageTick12(){
  try{
    if(Date.now()>garageUntil||driving()||
       typeof player==='undefined'||!player)return;
    var car=ownCar();if(!car)return;
    if(panelOpen()&&typeof closePanel==='function')closePanel();
    var dx=0,dz=1;
    if(typeof camera!=='undefined'&&camera){
      dx=player.position.x-camera.position.x;
      dz=player.position.z-camera.position.z;
      var l=Math.hypot(dx,dz);if(l>0.1){dx/=l;dz/=l;}
    }
    var base=Math.atan2(dx,dz),placed=false;
    var dists=[8,9.5,7,11,12.5,14];
    for(var oi=0;oi<16&&!placed;oi++){
      var off=(oi%2?1:-1)*Math.ceil(oi/2)*0.39;
      for(var di=0;di<dists.length&&!placed;di++){
        var a=base+off;
        var x=player.position.x+Math.sin(a)*dists[di];
        var z=player.position.z+Math.cos(a)*dists[di];
        var rots=[Math.atan2(player.position.x-x,player.position.z-z),
                  (typeof yaw!=='undefined')?yaw:0,
                  ((typeof yaw!=='undefined')?yaw:0)+Math.PI];
        for(var ri=0;ri<rots.length;ri++){
          if(!garageSpotOk(car,x,z,rots[ri]))continue;
          if(Math.hypot(car.position.x-x,car.position.z-z)>0.05||
             Math.abs(car.rotation.y-rots[ri])>0.01){
            car.position.x=x;car.position.z=z;
            car.rotation.set(0,rots[ri],0);car.scale.set(1,1,1);
            car.position.y=(typeof groundH==='function')?groundH(x,z):0;
            car.visible=true;
            diag.garagePlaced12={x:Math.round(x),z:Math.round(z)};
          }
          placed=true;garageStableAt=Date.now();
          break;
        }
      }
    }
    if(!placed&&!garageToasted){
      garageToasted=true;
      toastSafe('🚗 No open ground here — walk to an open road, car will follow');
      diag.garageNoSpot12=(diag.garageNoSpot12||0)+1;
    }
    roofBarFix(car);
  }catch(e){diag.garageErr=String(e);}
}
document.addEventListener('click',function(ev){
  var t=(ev.target&&ev.target.textContent||'').toUpperCase();
  if(t.indexOf('GARAGE')>=0){
    garageUntil=Date.now()+6000;
    garageToasted=false;
    var car=ownCar();
    garageMeshes=car?collectNearMeshes(car):null;
    diag.garageWindow12=true;
    diag.garageMeshes=garageMeshes?garageMeshes.length:0;
  }
},true);

/* ---------- 5) ONE Sea View point, validated; scenery; quote=charge ---------- */
var SEA12=null,seaScenery12=false;
function seaCandidateOk(x,z){
  try{
    if(inShrine(x,z)||inHousePlot(x,z))return false;
    if(Math.hypot(x-SHRINE.x,z-SHRINE.z)<26)return false;
    if(typeof waterAt==='function'&&waterAt(x,z))return false;
    if(typeof collides==='function'&&collides(x,z,null,null,player,1.2))
      return false;
    var gh=(typeof groundH==='function')?groundH(x,z):0;
    if(gh<0||gh>0.35)return false;
    if(floorHAt(x,z)>0.35)return false;
    /* promenade footprint 64x14 sampled */
    for(var dx=-32;dx<=32;dx+=8)for(var dz=-7;dz<=7;dz+=7){
      var px=x+dx,pz=z+dz;
      if(inShrine(px,pz)||inHousePlot(px,pz))return false;
      if(typeof waterAt==='function'&&waterAt(px,pz))return false;
      if(typeof collides==='function'&&collides(px,pz,null,null,player,0.8))
        return false;
    }
    /* camera west of arrival (facing east along promenade) */
    if(typeof collides==='function'&&collides(x-10,z,null,null,player,0.4))
      return false;
    return true;
  }catch(e){return false;}
}
function seaPoint(){
  if(SEA12)return SEA12;
  try{
    if(typeof player==='undefined'||!player)return null;
    /* prefer east of house plot (east edge -384): centre x>=-350 */
    var cands=[];
    for(var x=-330;x>=-500;x-=4)
      for(var z=84;z<=116;z+=4)
        cands.push({x:x,z:z,d:Math.hypot(x+350,z-100)});
    cands.sort(function(a,b){return a.d-b.d;});
    var best=null;
    for(var ci=0;ci<cands.length;ci++){
      if(seaCandidateOk(cands[ci].x,cands[ci].z)){
        best={x:cands[ci].x,z:cands[ci].z};break;
      }
    }
    if(best){
      SEA12=best;window.__gpaSea12=best;
      diag.sea=best;
    }else diag.seaNone=true;
  }catch(e){diag.seaErr=String(e);}
  return SEA12;
}
function hideOldSeaScenery(){
  try{
    if(typeof scene==='undefined'||!scene)return;
    scene.traverse(function(o){
      if(!o.isMesh||!o.geometry||o.userData.gpaSea12)return;
      var p=o.position;
      if(p.x<-540||p.x>-290||p.z<40||p.z>140)return;
      var g=o.geometry,pr=g.parameters||{};
      var hide=false;
      if(g.type==='BoxGeometry'&&pr.height<=0.3&&
         (pr.width>=100||pr.depth>=100))hide=true;          /* slabs */
      if(g.type==='ConeGeometry'&&Math.abs((pr.radius||0)-3.2)<0.1&&
         Math.abs((pr.height||0)-2.2)<0.1)hide=true;       /* crowns */
      if(g.type==='CylinderGeometry'&&Math.abs((pr.height||0)-6.5)<0.1&&
         (pr.radiusTop||9)<0.4)hide=true;                   /* trunks */
      if(g.type==='BoxGeometry'&&Math.abs(pr.width-3)<0.05&&
         Math.abs(pr.height-0.35)<0.05&&Math.abs(pr.depth-1)<0.05)
        hide=true;                                          /* benches */
      if(hide){o.visible=false;diag.oldSeaHidden=(diag.oldSeaHidden||0)+1;}
    });
  }catch(e){diag.hideOldErr=String(e);}
}
function seaSceneryTick(){
  try{
    if(seaScenery12||typeof THREE==='undefined'||typeof scene==='undefined'||
       !scene||typeof player==='undefined'||!player)return;
    var sea=seaPoint();if(!sea)return;
    if(Math.hypot(player.position.x-sea.x,player.position.z-sea.z)>700)return;
    seaScenery12=true;
    hideOldSeaScenery();
    function box(w,h,d,color,x,y,z){
      var m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),
        new THREE.MeshLambertMaterial({color:color}));
      m.position.set(x,y,z);m.userData.gpaSea12=true;scene.add(m);return m;
    }
    var ax=sea.x,az=sea.z;
    /* segmented non-grey stone tiles: stage8 grey-slab scan cannot
       match (colour + depth), promenade survives */
    for(var i=0;i<5;i++){
      box(15,0.25,9,0xc9b18c,ax-30+i*15,0.12,az);
      box(15,0.14,7,0x2b2f36,ax-30+i*15,0.07,az-9);        /* road */
      box(15,0.16,0.35,0xffffff,ax-30+i*15,0.16,az-9);     /* lane */
    }
    box(76,0.3,1.2,0xf5b301,ax,0.3,az+5);                  /* yellow edge */
    if(typeof makeNameSprite==='function'){
      var sign=makeNameSprite('Sea View','#ffffff');
      sign.position.set(ax,7.5,az+7);sign.scale.set(16,3.4,1);
      sign.userData.gpaSea12=true;scene.add(sign);
    }
    box(0.5,6.5,0.5,0x3a4149,ax-6,3.25,az+7);
    box(0.5,6.5,0.5,0x3a4149,ax+6,3.25,az+7);
    for(var j=0;j<5;j++){
      var tx=ax-28+j*14,tz=az+3;
      var trunk=new THREE.Mesh(new THREE.CylinderGeometry(0.22,0.32,6,6),
        new THREE.MeshLambertMaterial({color:0x8a6b45}));
      trunk.position.set(tx,3,tz);trunk.rotation.z=0.1;
      trunk.userData.gpaSea12=true;scene.add(trunk);
      /* real fronds: 6 angled flattened cones */
      for(var f=0;f<6;f++){
        var frond=new THREE.Mesh(new THREE.ConeGeometry(0.55,3.6,5),
          new THREE.MeshLambertMaterial({color:0x2e8b57}));
        var fa=f/6*Math.PI*2;
        frond.position.set(tx+0.6+Math.sin(fa)*1.5,6.5,tz+Math.cos(fa)*1.5);
        frond.rotation.set(Math.cos(fa)*1.15,0,-Math.sin(fa)*1.15);
        frond.scale.set(1,1,0.35);
        frond.userData.gpaSea12=true;scene.add(frond);
      }
      /* bench with backrest + legs, facing sea (south) */
      box(3,0.18,1,0x9a7b4f,tx+6,0.75,tz-2);
      box(3,0.8,0.15,0x9a7b4f,tx+6,1.25,tz-2.45);
      box(0.18,0.75,0.9,0x6b543a,tx+4.7,0.37,tz-2);
      box(0.18,0.75,0.9,0x6b543a,tx+7.3,0.37,tz-2);
      box(0.18,4.6,0.18,0x3a4149,tx+10,2.3,az-5);
      var lamp=new THREE.Mesh(new THREE.SphereGeometry(0.32,8,6),
        new THREE.MeshBasicMaterial({color:0xffe9a8}));
      lamp.position.set(tx+10,4.8,az-5);
      lamp.userData.gpaSea12=true;scene.add(lamp);
    }
    try{
      if(typeof floorZones!=='undefined'&&Array.isArray(floorZones))
        floorZones.push({x:ax,z:az,hw:38,hd:4.5,h:0.25});
    }catch(e){}
    diag.seaScenery12=true;
  }catch(e){diag.sceneryErr=String(e);}
}
function roadKm12(x,z){
  try{
    if(window.__gpaStage9&&window.__gpaStage9.roadKmTo)
      return window.__gpaStage9.roadKmTo(x,z);
  }catch(e){}
  try{return Math.round(Math.hypot(x-player.position.x,
    z-player.position.z)*0.05*1.18*10)/10;}catch(e){return 1;}
}
function mazarPoint(){return {x:(67.0408-67.5)*900,z:(24.9-24.8754)*900};}
function quoteFor(place,rate){
  var pos=place==='Sea View'?seaPoint():mazarPoint();
  if(!pos)return null;
  var km=roadKm12(pos.x,pos.z)||0;
  return {pos:pos,km:km,fare:Math.max(50,Math.round(km*rate))};
}
/* Travel rows: quote passed verbatim to the trip (quote = charge) */
try{
  if(typeof openTravel==='function'&&!openTravel._stage12){
    var _ot12=openTravel;
    var ot12=function(kind){
      var r=_ot12(kind);
      try{
        var pb=$('panelBody');
        if(pb&&kind!=='airport'&&typeof S!=='undefined'&&S&&S.city==='Karachi'){
          var sea=seaPoint();
          ['Sea View','Mazar-e-Quaid'].forEach(function(place){
            var qT=quoteFor(place,40),qB=quoteFor(place,5);
            if(!qT)return;
            var items=pb.querySelectorAll('.item');
            items.forEach(function(it){
              if(it.textContent.indexOf(place+' (Karachi)')<0)return;
              var here=sea&&place==='Sea View'&&
                Math.hypot(player.position.x-sea.x,
                           player.position.z-sea.z)<8;
              it.innerHTML='<b>'+place+' (Karachi)</b><p>'+
                (here?'You are here ✓':qT.km.toFixed(1)+' km')+'</p>'+
                (here?'':'<button class="btnSmall" onclick="__gpaLocalTrip(\''+
                  place+'\',40,\'Taxi\',{km:'+qT.km+',fare:'+qT.fare+
                  '})">Taxi Rs '+qT.fare+'</button> '+
                  '<button class="btnSmall" onclick="__gpaLocalTrip(\''+
                  place+'\',5,\'Bus\',{km:'+qB.km+',fare:'+qB.fare+
                  '})">Bus Rs '+qB.fare+'</button>');
            });
          });
          diag.travelRows12=true;
        }
      }catch(e){diag.travelRowErr=String(e);}
      return r;
    };
    ot12._stage12=true;openTravel=ot12;window.openTravel=ot12;
  }
}catch(e){diag.otErr=String(e);}

window.__gpaLocalTrip=function(place,rate,mode,quote){
  try{
    if(window.__gpaLocalTripActive||(typeof S!=='undefined'&&S&&S.trip)){
      toastSafe('Already travelling — wait for arrival');return;
    }
    var isSea=(place==='Sea View');
    var pos=isSea?seaPoint():mazarPoint();
    if(!pos){toastSafe('Sea View point not ready — try again');return;}
    var q=quote&&quote.fare?quote:quoteFor(place,rate);
    if(!q)return;
    if(Math.hypot(player.position.x-pos.x,player.position.z-pos.z)<8||
       q.km<0.3){toastSafe('You are already at '+place);return;}
    /* reserve a validated arrival spot BEFORE deducting */
    var spot=null;
    var offs=[[0,0],[6,0],[-6,0],[12,0],[-12,0],[18,0],[-18,0],[0,3],[0,-3]];
    for(var i=0;i<offs.length;i++){
      var x=pos.x+offs[i][0],z=pos.z+offs[i][1];
      if(inShrine(x,z)||inHousePlot(x,z))continue;
      if(typeof waterAt==='function'&&waterAt(x,z))continue;
      if(typeof collides==='function'&&collides(x,z,null,null,player,1.2))
        continue;
      var gh=(typeof groundH==='function')?groundH(x,z):0;
      if(gh<0||gh>0.4)continue;
      if(floorHAt(x,z)>0.4)continue;
      if(isSea&&typeof collides==='function'&&
         collides(x-10,z,null,null,player,0.4))continue;
      spot=[x,z];break;
    }
    if(!spot){toastSafe('No clear arrival spot at '+place+' — no fare charged');
      diag.arrivalNoSpot12=place;return;}
    if(typeof S==='undefined'||!S)return;
    if(S.cash+S.bank<q.fare){toastSafe('Not enough money — fare '+q.fare);return;}
    var pay=Math.min(S.cash,q.fare);S.cash-=pay;S.bank-=(q.fare-pay);
    window.__gpaLocalTripActive={place:place,fare:q.fare,km:q.km,mode:mode};
    diag.quoteCharged=q.fare;
    var ib=$('interact');if(ib)ib.style.display='none';
    var f=$('fullMap');if(f)f.classList.remove('open');
    var mp=$('mapPlaces');if(mp)mp.style.display='none';
    if(typeof closePanel==='function')closePanel();
    if(driving()&&typeof exitVehicle==='function')exitVehicle();
    var gameMins=Math.max(2,Math.round(q.km/(mode==='Taxi'?70:60)*60));
    var waitMs=Math.min(15000,Math.max(3000,gameMins*400));
    toastSafe(mode+' to '+place+' — '+q.km.toFixed(1)+' km, fare Rs '+q.fare);
    if(typeof updateHUD==='function')updateHUD();
    if(typeof persist==='function')persist();
    setTimeout(function(){
      try{
        player.position.x=spot[0];player.position.z=spot[1];
        if(typeof groundH==='function')
          player.position.y=groundH(spot[0],spot[1]);
        player.visible=true;
        /* face EAST along promenade: tiles, palms, benches, road
           (left) and sea (right) in one frame */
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
        seaSceneryTick();
        toastSafe('Arrived: '+place);
        if(typeof updateHUD==='function')updateHUD();
        if(typeof persist==='function')persist();
        diag.arrivedSpot12=spot;
      }catch(e){window.__gpaLocalTripActive=null;diag.localErr=String(e);}
    },waitMs);
  }catch(e){window.__gpaLocalTripActive=null;diag.localErr=String(e);}
};

/* Places + dest use the SAME Sea View point; stale route cleared */
try{
  if(typeof mapPlaceList==='function'&&!mapPlaceList._stage12){
    var _mpl12=mapPlaceList;
    var mpl12=function(){
      var list=_mpl12();
      try{
        var sea=seaPoint();
        if(sea&&Array.isArray(list))
          list=list.map(function(p){
            if(p&&p.name==='Sea View'){
              var c={};for(var k in p)c[k]=p[k];
              c.x=sea.x;c.z=sea.z;return c;
            }
            return p;
          });
      }catch(e){}
      return list;
    };
    mpl12._stage12=true;mapPlaceList=mpl12;window.mapPlaceList=mpl12;
  }
}catch(e){diag.mplErr=String(e);}
try{
  if(typeof setDest==='function'&&!setDest._stage12){
    var _sd12=setDest;
    var sd12=function(wx,wz,name){
      try{
        if(name==='Sea View'){
          var sea=seaPoint();
          if(sea){wx=sea.x;wz=sea.z;}
        }
        routeCache=[];               /* never show stale 0.0 */
      }catch(e){}
      return _sd12(wx,wz,name);
    };
    sd12._stage12=true;setDest=sd12;window.setDest=sd12;
    diag.setDestWrapped=true;
  }
}catch(e){diag.sdErr=String(e);}
/* pill km = same road km as Travel/Places for Sea View */
function pillKmTick(){
  try{
    var pill=$('gpaNavPill');
    if(!pill||typeof dest==='undefined'||!dest||dest.name!=='Sea View')return;
    var sea=seaPoint();if(!sea)return;
    var km=roadKm12(sea.x,sea.z);
    if(km==null)return;
    pill.textContent=pill.textContent.replace(/[\d.]+\s*km/,
      km.toFixed(1)+' km');
    diag.pillKm12=km;
  }catch(e){}
}

/* ---------- 6) Map Karachi zoom: ordered coast swap + cleaned roads ---------- */
var orderedCoast=null,cleanRoads=null;
function buildOrderedCoast(){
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
function buildCleanRoads(){
  try{
    var RN=window.ROADS_NEW;if(!RN)return null;
    var runs=[];
    ['highways','majors','connectors'].forEach(function(k){
      (RN[k]||[]).forEach(function(r){if(r&&r.length>1)runs.push(r);});
    });
    var parent=runs.map(function(_,i){return i;});
    function find(a){while(parent[a]!==a){parent[a]=parent[parent[a]];a=parent[a];}return a;}
    function union(a,b){a=find(a);b=find(b);if(a!==b)parent[a]=b;}
    /* grid hash of vertices; join endpoints to vertices within 25u */
    var cell=25,grid={};
    runs.forEach(function(r,ri){
      r.forEach(function(p){
        var key=Math.floor(p[0]/cell)+','+Math.floor(p[1]/cell);
        (grid[key]=grid[key]||[]).push([ri,p[0],p[1]]);
      });
    });
    var bridges=[];
    runs.forEach(function(r,ri){
      [r[0],r[r.length-1]].forEach(function(ep){
        var gx=Math.floor(ep[0]/cell),gz=Math.floor(ep[1]/cell);
        var best=null,bd=25;
        for(var ix=gx-1;ix<=gx+1;ix++)for(var iz=gz-1;iz<=gz+1;iz++){
          var arr=grid[ix+','+iz]||[];
          for(var k=0;k<arr.length;k++){
            if(arr[k][0]===ri)continue;
            var d=Math.hypot(ep[0]-arr[k][1],ep[1]-arr[k][2]);
            if(d<bd){bd=d;best=arr[k];}
          }
        }
        if(best){
          union(ri,best[0]);
          if(bd>1.5)bridges.push({a:ep,b:[best[1],best[2]],ri:ri});
        }
      });
    });
    var compLen={},compCity={};
    runs.forEach(function(r,ri){
      var root=find(ri),L=0;
      for(var i=1;i<r.length;i++)
        L+=Math.hypot(r[i][0]-r[i-1][0],r[i][1]-r[i-1][1]);
      compLen[root]=(compLen[root]||0)+L;
      if(typeof CITY_POS!=='undefined')
        for(var n in CITY_POS){
          var c=CITY_POS[n];
          if(Math.hypot(r[0][0]-c.x,r[0][1]-c.z)<70||
             Math.hypot(r[r.length-1][0]-c.x,r[r.length-1][1]-c.z)<70)
            compCity[root]=true;
        }
    });
    var kept=[],keptSet={};
    runs.forEach(function(r,ri){
      var root=find(ri);
      if(compLen[root]>=180||(compLen[root]>=90&&compCity[root])){
        kept.push(r);keptSet[ri]=true;
      }
    });
    bridges=bridges.filter(function(br){return keptSet[br.ri];});
    diag.cleanRoads={runs:runs.length,kept:kept.length,bridges:bridges.length};
    return {runs:kept,bridges:bridges};
  }catch(e){diag.cleanRoadsErr=String(e);return null;}
}
try{
  if(typeof drawMap==='function'&&!drawMap._stage12){
    var _dm12=drawMap;
    var dm12=function(){
      var zoom=(typeof mapZoom!=='undefined')?mapZoom:1;
      var savedCoast=null,savedRN=null,savedBBH,savedBBM;
      try{
        if(zoom>=2.0){
          if(!orderedCoast)orderedCoast=buildOrderedCoast();
          if(orderedCoast&&typeof REALMAP!=='undefined'){
            savedCoast=REALMAP.coast;REALMAP.coast=orderedCoast;
          }
        }
        if(zoom>=2.6){
          if(!cleanRoads)cleanRoads=buildCleanRoads();
          if(cleanRoads){
            savedRN=window.ROADS_NEW;
            window.ROADS_NEW={highways:[],majors:[],connectors:[]};
            savedBBH=window._rnBBH;savedBBM=window._rnBBM;
            window._rnBBH=[];window._rnBBM=[];
          }
        }
      }catch(e){diag.mapSwapErr=String(e);}
      var r;
      try{r=_dm12.apply(this,arguments);}
      finally{
        try{
          if(savedCoast)REALMAP.coast=savedCoast;
          if(savedRN){window.ROADS_NEW=savedRN;
            window._rnBBH=savedBBH;window._rnBBM=savedBBM;}
        }catch(e){}
      }
      /* post-draw cleaned roads above sea/Indus/waterways */
      try{
        if(zoom>=2.6&&cleanRoads&&typeof mapWorldToScreen==='function'){
          var mc=$('mapCanvas');
          if(mc){
            var c=mc.getContext('2d'),W=mc.width,H=mc.height;
            var pA=mapWorldToScreen(0,0),pB=mapWorldToScreen(100,0);
            var sc=Math.abs(pB[0]-pA[0])/100;
            c.save();
            c.lineCap='round';c.lineJoin='round';
            function strokeRun(r,width,style){
              c.strokeStyle=style;c.lineWidth=width;c.beginPath();
              var pen=false,lastX=0,lastY=0;
              for(var i=0;i<r.length;i++){
                var s=mapWorldToScreen(r[i][0],r[i][1]);
                if(s[0]<-60||s[0]>W+60||s[1]<-60||s[1]>H+60){pen=false;continue;}
                if(!pen){c.moveTo(s[0],s[1]);pen=true;lastX=s[0];lastY=s[1];}
                else if(Math.hypot(s[0]-lastX,s[1]-lastY)>=1.5){
                  c.lineTo(s[0],s[1]);lastX=s[0];lastY=s[1];
                }
              }
              c.stroke();
            }
            var wMain=Math.min(6,Math.max(1.4,18*sc));
            cleanRoads.runs.forEach(function(r){
              strokeRun(r,wMain+1.6,'rgba(255,255,255,.85)');
            });
            cleanRoads.runs.forEach(function(r){
              strokeRun(r,wMain,'rgba(17,24,39,.95)');
            });
            cleanRoads.bridges.forEach(function(br){
              strokeRun([br.a,br.b],wMain,'rgba(17,24,39,.95)');
            });
            /* route + player dot back on top */
            if(typeof dest!=='undefined'&&dest&&
               typeof routeCache!=='undefined'&&routeCache.length>1){
              c.strokeStyle='#ffd21f';c.lineWidth=3.6;c.beginPath();
              routeCache.forEach(function(p,i){
                var s=mapWorldToScreen(p.x,p.z);
                if(i)c.lineTo(s[0],s[1]);else c.moveTo(s[0],s[1]);
              });c.stroke();
            }
            if(typeof player!=='undefined'&&player){
              var ps=mapWorldToScreen(player.position.x,player.position.z);
              c.fillStyle='#2563eb';
              c.beginPath();c.arc(ps[0],ps[1],5,0,Math.PI*2);c.fill();
              c.strokeStyle='#fff';c.lineWidth=2;c.stroke();
            }
            c.restore();
            diag.mapRoads12=(diag.mapRoads12||0)+1;
          }
        }
      }catch(e){diag.mapDrawErr=String(e);}
      return r;
    };
    dm12._stage12=true;drawMap=dm12;window.drawMap=dm12;
    diag.drawMapWrapped=true;
  }
}catch(e){diag.dmErr=String(e);}

setInterval(function(){spawnCameraTick();rescueTick();garageTick12();},100);
setInterval(function(){seaSceneryTick();pillKmTick();},600);
diag.ready=true;
})();
