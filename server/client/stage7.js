/* GPA Sindh STAGE 7 (2026-12-13, boss: "jo kamiyan hain woh theek karo").
   Runtime guards loaded last: spawn rescue, dead-Use removal, duplicate
   control dedupe, label fade, minimap no-darken, mid-road pole relocation,
   headlight beam cone. Everything guarded; diag at window.__gpaStage7. */
(function(){
'use strict';
var diag=window.__gpaStage7={version:1,rescues:0,labels:0,polesMoved:0,polesHidden:0,beam:false};
function $(id){return document.getElementById(id);}
function toastSafe(m){try{if(typeof toast==='function')toast(m);}catch(e){}}

/* 1) Dead "Use" from city buildings + duplicate controls */
var cleaned=false;
function cleanColliders(){
  if(cleaned)return;
  try{
    if(typeof colliders==='undefined'||!colliders.length)return;
    var n=0;
    colliders.forEach(function(c){if(c.kind==='citybuilding'){delete c.kind;n++;}});
    if(n&&typeof buildColliderHash==='function')buildColliderHash();
    diag.deadUseRemoved=n;cleaned=true;
  }catch(e){}
}
function dedupeControls(){
  try{
    ['btnMenu','btnEnter','interact'].forEach(function(id){
      var all=document.querySelectorAll('#'+id);
      for(var i=1;i<all.length;i++)all[i].style.display='none';
    });
    var ib=$('interact'),it=$('interactTxt'),be=$('btnEnter');
    if(ib&&it&&be&&be.style.display!=='none'&&
       /near vehicle|drive|exit/i.test(it.textContent||''))ib.style.display='none';
  }catch(e){}
}

/* 2) Spawn rescue: never stand inside a building/wall, never sunk */
var lastRescue=0;
function spawnRescue(){
  try{
    if(typeof player==='undefined'||!player||typeof collides!=='function')return;
    if(typeof inVehicle!=='undefined'&&inVehicle)return;
    if(typeof S!=='undefined'&&S&&S.trip)return;
    var px=player.position.x,pz=player.position.z;
    if(typeof groundH==='function'){
      var gh=groundH(px,pz);
      if(player.position.y<gh-0.02)player.position.y=gh;
    }
    if(Date.now()-lastRescue<3000)return;
    if(!collides(px,pz,null,null,player,0.55))return;
    for(var r=3;r<=42;r+=3){
      for(var a=0;a<16;a++){
        var t=a/16*Math.PI*2,x=px+Math.cos(t)*r,z=pz+Math.sin(t)*r;
        if(collides(x,z,null,null,player,0.8))continue;
        if(collides(x-Math.sin(t)*8,z-Math.cos(t)*8,null,null,player,0.8))continue;
        player.position.x=x;player.position.z=z;
        if(typeof groundH==='function')player.position.y=groundH(x,z);
        try{yaw=t;}catch(e){}
        lastRescue=Date.now();diag.rescues++;
        toastSafe('Moved to open ground');
        return;
      }
    }
  }catch(e){diag.rescueErr=String(e);}
}

/* 3) Labels: cap + fade when too close (screen-filling) or far */
var labelCache=null,labelT=0;
function labelsTick(){
  try{
    if(typeof scene==='undefined'||!scene||typeof player==='undefined'||!player)return;
    if(!labelCache||Date.now()-labelT>20000){
      labelCache=[];labelT=Date.now();
      scene.traverse(function(o){
        if(o.isSprite&&o.scale.x>4&&o.scale.x<=20&&o.scale.y>0.9&&o.scale.y<=3.4&&o.position.y<90){
          o.scale.set(Math.min(o.scale.x,7),Math.min(o.scale.y,1.55),1);
          if(o.material){o.material.transparent=true;}
          labelCache.push(o);
        }
      });
      diag.labels=labelCache.length;
    }
    labelCache.forEach(function(o){
      var d=Math.hypot(o.position.x-player.position.x,o.position.z-player.position.z);
      o.visible=d>16&&d<260;
    });
  }catch(e){}
}

/* 4) Minimap: force fresh base draw so stage3 tint cannot accumulate */
try{
  if(typeof drawMinimap==='function'){
    var _dmm7=drawMinimap;
    drawMinimap=function(){window._mmLast=null;return _dmm7();};
    diag.minimapGuard=true;
  }
}catch(e){}

/* 5) Mid-road poles: move instanced highway poles off centrelines.
   Segment grid from roadLinks + ROADS_NEW lines; chunked, one-time. */
var polesDone=false;
function fixPoles(){
  if(polesDone)return;
  try{
    if(typeof scene==='undefined'||!scene||typeof THREE==='undefined')return;
    var poles=scene.getObjectByName('rn-highway-poles');
    var heads=scene.getObjectByName('rn-highway-pole-heads');
    if(!poles||!poles.isInstancedMesh)return;
    var segs=[];
    try{if(typeof roadLinks!=='undefined')roadLinks.forEach(function(s){segs.push(s);});}catch(e){}
    try{
      var RN=window.ROADS_NEW;
      if(RN){['highways','majors'].forEach(function(k){
        var lines=(RN[k]&&RN[k].lines)||[];
        lines.forEach(function(line){
          for(var i=0;i+1<line.length;i++)
            segs.push({ax:line[i][0],az:line[i][1],bx:line[i+1][0],bz:line[i+1][1]});
        });
      });}
    }catch(e){}
    if(!segs.length)return;
    polesDone=true;
    var grid={},CELL=60;
    segs.forEach(function(s){
      var x0=Math.floor(Math.min(s.ax,s.bx)/CELL),x1=Math.floor(Math.max(s.ax,s.bx)/CELL);
      var z0=Math.floor(Math.min(s.az,s.bz)/CELL),z1=Math.floor(Math.max(s.az,s.bz)/CELL);
      for(var gx=x0;gx<=x1;gx++)for(var gz=z0;gz<=z1;gz++){
        var k=gx+','+gz;(grid[k]=grid[k]||[]).push(s);
      }
    });
    function nearest(x,z){
      var best=null,bd=1e18,second=1e18;
      for(var gx=-1;gx<=1;gx++)for(var gz=-1;gz<=1;gz++){
        var list=grid[(Math.floor(x/CELL)+gx)+','+(Math.floor(z/CELL)+gz)]||[];
        list.forEach(function(s){
          var dx=s.bx-s.ax,dz=s.bz-s.az,L2=dx*dx+dz*dz||1;
          var t=Math.max(0,Math.min(1,((x-s.ax)*dx+(z-s.az)*dz)/L2));
          var cx=s.ax+dx*t,cz=s.az+dz*t,d=Math.hypot(x-cx,z-cz);
          if(d<bd){second=bd;bd=d;best={d:d,cx:cx,cz:cz};}
          else if(d<second)second=d;
        });
      }
      return best?{d:bd,cx:best.cx,cz:best.cz,second:second}:null;
    }
    var m=new THREE.Matrix4(),p=new THREE.Vector3(),q=new THREE.Quaternion(),sc=new THREE.Vector3();
    var idx=0,count=poles.count;
    (function chunk(){
      var t0=performance.now();
      while(idx<count&&performance.now()-t0<4){
        poles.getMatrixAt(idx,m);m.decompose(p,q,sc);
        var nr=nearest(p.x,p.z);
        if(nr&&nr.d<5){
          if(nr.second<6){ /* intersection: hide */
            sc.set(0,0,0);diag.polesHidden++;
            m.compose(p,q,sc);poles.setMatrixAt(idx,m);
            if(heads&&idx<heads.count){heads.getMatrixAt(idx,m);m.decompose(p,q,sc);
              sc.set(0,0,0);m.compose(p,q,sc);heads.setMatrixAt(idx,m);}
          }else{
            var ux=(p.x-nr.cx)/(nr.d||1),uz=(p.z-nr.cz)/(nr.d||1);
            if(nr.d<0.1){ux=1;uz=0;}
            var nx=nr.cx+ux*6.4,nz=nr.cz+uz*6.4,dx=nx-p.x,dz=nz-p.z;
            p.x=nx;p.z=nz;
            try{if(typeof groundH==='function')p.y=groundH(nx,nz)-0.25; /* Stage8: pole base on ground, was floating +2.6 */}catch(e){}
            m.compose(p,q,sc);poles.setMatrixAt(idx,m);
            if(heads&&idx<heads.count){heads.getMatrixAt(idx,m);m.decompose(p,q,sc);
              p.x+=dx;p.z+=dz;m.compose(p,q,sc);heads.setMatrixAt(idx,m);}
            diag.polesMoved++;
          }
        }
        idx++;
      }
      poles.instanceMatrix.needsUpdate=true;
      if(heads)heads.instanceMatrix.needsUpdate=true;
      if(idx<count)setTimeout(chunk,0);
      else diag.polesDone=true;
    })();
  }catch(e){diag.poleErr=String(e);}
}

/* 6) Headlight beam: visible cone + spotlight on driven Fortuner at night */
var beam=null,beamCar=null;
function beamTick(){
  try{
    if(typeof THREE==='undefined'||typeof scene==='undefined'||!scene)return;
    var car=(typeof inVehicle!=='undefined'&&inVehicle&&inVehicle.userData.isFortunerGLB)?inVehicle:null;
    var night=false;
    try{var gm=(typeof S!=='undefined'&&S)?S.gameMin:720;night=gm<360||gm>1080;}catch(e){}
    var want=!!(car&&car.userData.lightsOn&&night);
    if(want&&beamCar!==car){
      if(beam&&beam.parent)beam.parent.remove(beam);
      beam=new THREE.Group();
      var coneGeo=new THREE.CylinderGeometry(0.18,3.2,22,14,1,true);
      coneGeo.rotateX(Math.PI/2);
      var cone=new THREE.Mesh(coneGeo,new THREE.MeshBasicMaterial({
        color:0xfff2c4,transparent:true,opacity:0.08,depthWrite:false,
        blending:THREE.AdditiveBlending,side:THREE.DoubleSide}));
      cone.position.set(0,0.85,13);
      beam.add(cone);
      var spot=new THREE.SpotLight(0xfff2c4,160,75,0.52,0.7,1);
      spot.position.set(0,1,2);
      spot.target.position.set(0,0.1,30);
      beam.add(spot);beam.add(spot.target);
      car.add(beam);beamCar=car;diag.beam=true;
    }
    if(beam)beam.visible=want;
  }catch(e){diag.beamErr=String(e);}
}

/* 7) Places lag: skip stage2 row work when map closed is handled by
   hiding rows cost — cap rendered rows to 40 via CSS-free trim. */
function placesTrim(){
  try{
    var mp=$('mapPlaces');if(!mp)return;
    var rows=mp.querySelectorAll('.placeBtn');
    for(var i=40;i<rows.length;i++)rows[i].style.display='none';
  }catch(e){}
}

setInterval(function(){
  cleanColliders();dedupeControls();spawnRescue();labelsTick();fixPoles();beamTick();placesTrim();
},500);
diag.ready=true;
})();
