/* GPA Sindh STAGE 8 (2026-12-13, boss: "sara kaam karke phir mujhe
   batana, har cheez jo tum ne dekhi woh theek honi chahiye").
   Remaining tour deficiencies, root-cause guarded patches loaded last:
   road untangle (data filter before builders/graph), missing Sindh
   cities, one distance, Places dedupe, province border only on the
   national highway, fare/purchase integrity, health regen, trip
   vehicle upright, Sea View/Quetta scenery, minimap road prune.
   Everything guarded; diag at window.__gpaStage8. */
(function(){
'use strict';
var diag=window.__gpaStage8={version:1};
function $(id){return document.getElementById(id);}
function toastSafe(m){try{if(typeof toast==='function')toast(m);}catch(e){}}
function runLen(r){var L=0;for(var i=1;i<r.length;i++)L+=Math.hypot(r[i][0]-r[i-1][0],r[i][1]-r[i-1][1]);return L;}
function nearCity(x,z,rad){
  try{for(var n in CITY_POS){var c=CITY_POS[n];
    if(Math.hypot(x-c.x,z-c.z)<rad)return true;}}catch(e){}
  return false;
}

/* 1) Missing Sindh cities (real town coordinates). Registered at load,
   before world build, so Travel/Places/buildings/grid/labels include
   them automatically. Kashmore town 28.433,69.583 (near Guddu). */
try{
  var NEWC=[['Jamshoro',25.4244,68.2811],['Tando Adam',25.768,68.662],
            ['Matiari',25.59583,68.44583],['Kashmore',28.433,69.583]];
  diag.citiesAdded=[];
  NEWC.forEach(function(c){
    if(typeof CITIES==='undefined'||typeof CITY_POS==='undefined')return;
    if(CITY_POS[c[0]])return;
    CITIES.push({name:c[0],lat:c[1],lon:c[2]});
    CITY_POS[c[0]]={x:(c[2]-67.5)*900,z:(24.9-c[1])*900};
    diag.citiesAdded.push(c[0]);
  });
  /* home-city picker was rendered at parse time: add missing chips */
  var pick=$('cityPick');
  if(pick&&diag.citiesAdded.length){
    diag.citiesAdded.forEach(function(n){
      var b=document.createElement('button');
      b.textContent=n;b.className='chip';
      b.onclick=function(){try{window.__gpaHomeCity=n;
        pick.querySelectorAll('button').forEach(function(x){x.classList.remove('sel');});
        b.classList.add('sel');}catch(e){}};
      pick.appendChild(b);
    });
  }
}catch(e){diag.cityErr=String(e);}

/* 2) ROAD UNTANGLE at data level (before builders + routing graph):
   keep highways/bridges whole; majors = long city links or runs that
   touch a city; connectors = long or city-touching only. The tangled
   minor web then never renders, never strokes on maps, and the yellow
   route follows big roads only. */
function filterRuns(runs,minLen,cityRad){
  if(!runs||!runs.length)return runs;
  return runs.filter(function(r){
    if(!r||r.length<2)return false;
    if(runLen(r)>=minLen)return true;
    var a=r[0],b=r[r.length-1];
    return nearCity(a[0],a[1],cityRad)||nearCity(b[0],b[1],cityRad);
  });
}
try{
  var RN=window.ROADS_NEW;
  if(RN){
    diag.majorsBefore=(RN.majors||[]).length;
    RN.majors=filterRuns(RN.majors,70,70);
    diag.majorsAfter=RN.majors.length;
    diag.connBefore=(RN.connectors||[]).length;
    RN.connectors=filterRuns(RN.connectors,70,70);
    diag.connAfter=RN.connectors.length;
  }
  [['p5','_p5Connectors'],['_p6','_p6Connectors']].forEach(function(p){
    var arr=window[p[1]];
    if(arr&&arr.length){
      diag[p[0]+'ConnBefore']=arr.length;
      window[p[1]]=filterRuns(arr,60,80);
      diag[p[0]+'ConnAfter']=window[p[1]].length;
    }
  });
  diag.roadsFiltered=true;
}catch(e){diag.roadErr=String(e);}

/* Minimap tangle: base minimap strokes ALL roadLinks. Prune segments
   far from kept highway/major lines once the world is built. */
var mmPruned=false;
function pruneRoadLinks(){
  if(mmPruned)return;
  try{
    if(typeof roadLinks==='undefined'||!roadLinks.length)return;
    if(!window._provincesDone&&roadLinks.length<5000)return;
    var RN=window.ROADS_NEW;if(!RN)return;
    var grid={},CELL=50;
    function addRun(r){
      for(var i=1;i<r.length;i++){
        var x0=Math.floor(Math.min(r[i-1][0],r[i][0])/CELL),x1=Math.floor(Math.max(r[i-1][0],r[i][0])/CELL);
        var z0=Math.floor(Math.min(r[i-1][1],r[i][1])/CELL),z1=Math.floor(Math.max(r[i-1][1],r[i][1])/CELL);
        for(var gx=x0;gx<=x1;gx++)for(var gz=z0;gz<=z1;gz++)grid[gx+','+gz]=1;
      }
    }
    (RN.highways||[]).forEach(addRun);
    (RN.majors||[]).forEach(addRun);
    var before=roadLinks.length;
    for(var i=roadLinks.length-1;i>=0;i--){
      var s=roadLinks[i],mx=(s[0]+s[2])/2,mz=(s[1]+s[3])/2;
      var keep=false;
      for(var gx=-1;gx<=1&&!keep;gx++)for(var gz=-1;gz<=1;gz++)
        if(grid[(Math.floor(mx/CELL)+gx)+','+(Math.floor(mz/CELL)+gz)]){keep=true;break;}
      if(!keep&&!nearCity(mx,mz,90))roadLinks.splice(i,1);
    }
    diag.roadLinksBefore=before;diag.roadLinksAfter=roadLinks.length;
    mmPruned=true;
  }catch(e){diag.mmPruneErr=String(e);}
}

/* 3) PLACES DEDUPE: wrap mapPlaceList outermost. Same normalized name
   within 25u, or same spot within 6u, keeps first entry only. */
try{
  if(typeof mapPlaceList==='function'&&!mapPlaceList._stage8){
    var _mpl8=mapPlaceList,_dedupCache=null,_dedupKey='';
    var ALIAS={'mirpurkhas':'mirpur khas','umarkot':'umerkot','sehwan':'sehwan sharif',
               'tharparkar':'mithi','mazar e quaid karachi':'mazar-e-quaid'};
    function norm(n){
      n=String(n||'').replace(/^[^A-Za-z]+/,'').toLowerCase()
        .replace(/[^a-z0-9]+/g,' ').trim();
      return ALIAS[n]||n;
    }
    var wrapped=function(){
      var list=_mpl8();
      var key=list.length+'|'+((typeof S!=='undefined'&&S)?S.city:'')+'|'+
        ((window.P4_PLACES_BUILT||[]).length)+','+((window.P5_PLACES_BUILT||[]).length)+
        ','+((window.P6_PLACES_BUILT||[]).length);
      if(_dedupCache&&key===_dedupKey)return _dedupCache;
      var kept=[];
      list.forEach(function(p){
        var n=norm(p.n),dup=false;
        for(var i=0;i<kept.length;i++){
          var q=kept[i],d=Math.hypot(p.x-q.x,p.z-q.z);
          if(d<6||(d<25&&norm(q.n)===n)){dup=true;break;}
        }
        if(!dup)kept.push(p);
      });
      diag.placesBefore=list.length;diag.placesAfter=kept.length;
      _dedupKey=key;_dedupCache=kept;
      return kept;
    };
    wrapped._stage8=true;
    mapPlaceList=wrapped;
    diag.placesDeduped=true;
  }
}catch(e){diag.placesErr=String(e);}

/* 4) ONE DISTANCE: city-to-city ROAD route km (same graph/pill),
   cached; canon estimate only until the route cache lands. Fare,
   time and overlay all consume the same d in travelTo. */
var cityKmCache={};
function canonKm8(a,b){
  try{var A=CITY_POS[a],B=CITY_POS[b];if(!A||!B)return null;
    return Math.hypot(B.x-A.x,B.z-A.z)*0.05*1.18;}catch(e){return null;}
}
function routeKm8(a,b){
  var k=a+'|'+b;
  if(cityKmCache[k]!=null)return cityKmCache[k];
  try{
    if(window._graph&&typeof findRoute==='function'&&CITY_POS[a]&&CITY_POS[b]){
      var path=findRoute(window._graph,CITY_POS[a].x,CITY_POS[a].z,CITY_POS[b].x,CITY_POS[b].z);
      if(path&&path.length>1){
        var pts=[CITY_POS[a]].concat(path,[CITY_POS[b]]),u=0;
        for(var i=1;i<pts.length;i++){
          var p=Array.isArray(pts[i])?{x:pts[i][0],z:pts[i][1]}:pts[i];
          var q=Array.isArray(pts[i-1])?{x:pts[i-1][0],z:pts[i-1][1]}:pts[i-1];
          u+=Math.hypot(p.x-q.x,p.z-q.z);
        }
        cityKmCache[k]=Math.round(u*0.05*10)/10;
        return cityKmCache[k];
      }
    }
  }catch(e){}
  return null;
}
diag.routeKm8=routeKm8;diag.canonKm8=canonKm8;
/* background precompute from current city, small slices, no jank */
var preQueue=[];
setInterval(function(){
  try{
    if(typeof S==='undefined'||!S||typeof CITIES==='undefined')return;
    if(!preQueue.length&&window._graph){
      CITIES.forEach(function(c){
        if(c.name!==S.city&&cityKmCache[S.city+'|'+c.name]==null)
          preQueue.push([S.city,c.name]);
      });
    }
    var t0=performance.now();
    while(preQueue.length&&performance.now()-t0<6){
      var job=preQueue.shift();
      if(job[0]!==S.city){preQueue.length=0;break;}
      routeKm8(job[0],job[1]);
    }
    diag.cityKmCached=Object.keys(cityKmCache).length;
  }catch(e){}
},1200);

/* 5) FARE/PURCHASE INTEGRITY + travel panel with unified km.
   - fare deducted must equal listed d*rate (excess refunded)
   - money taken but no trip started -> full refund
   - trip overdue and arrival impossible -> refund + clear
   - garage/vehicle/money change -> immediate persist+sync */
try{
  if(typeof window.travelTo==='function'&&!window.travelTo._stage8){
    var _tt8=window.travelTo;
    var tt8=function(city,d,rate,mode){
      var from=(typeof S!=='undefined'&&S)?S.city:null;
      var rk=(from&&city)?routeKm8(from,city):null;
      var useD=(rk!=null&&rk>0)?rk:d;
      var before=(typeof S!=='undefined'&&S)?(S.cash+S.bank):null;
      var r=_tt8(city,useD,rate,mode);
      try{
        if(before!=null&&typeof S!=='undefined'&&S){
          var charged=before-(S.cash+S.bank);
          var listed=Math.round(useD*rate);
          if(!S.trip&&charged>0){
            S.cash+=charged;diag.fareRefunded=(diag.fareRefunded||0)+charged;
            toastSafe('Fare refunded — travel did not start');
            if(typeof updateHUD==='function')updateHUD();
            if(typeof persist==='function')persist();
          }else if(S.trip&&charged>listed){
            S.cash+=(charged-listed);
            diag.fareExcessRefunded=(diag.fareExcessRefunded||0)+(charged-listed);
            if(typeof updateHUD==='function')updateHUD();
            if(typeof persist==='function')persist();
          }
          if(S.trip){S.trip.farePaid=Math.min(charged,listed);S.trip.km8=useD;}
        }
      }catch(e){}
      return r;
    };
    tt8._stage8=true;window.travelTo=tt8;
    diag.fareGuard=true;
  }
  if(typeof openTravel==='function'&&!openTravel._stage8){
    var ot8=function(kind){
      var from=CITIES.find(function(c){return c.name===S.city;})||CITIES[0];
      openPanel(kind==='airport'?'Airport — Flights':'Travel — Bus / Train / Taxi',
        '<p>Fares: Bus Rs 5/km • Train Rs 3/km • Plane Rs 30/km • Taxi Rs 40/km. Distance is the same road km as the map.</p>'+
        CITIES.filter(function(c){return c.name!==S.city;})
          .sort(function(a,b){return (canonKm8(from.name,a.name)||0)-(canonKm8(from.name,b.name)||0);})
          .map(function(c){
          var d=routeKm8(from.name,c.name);
          if(d==null)d=canonKm8(from.name,c.name)||0;
          return '<div class="item"><b>'+c.name+'</b><p>'+d.toFixed(0)+' km — Bus '+fmtDur(tripMin(d,'Bus'))+
            ' • Train '+fmtDur(tripMin(d,'Train'))+' • Plane '+fmtDur(tripMin(d,'Plane'))+' • Taxi '+fmtDur(tripMin(d,'Taxi'))+'</p>'+
            (kind==='airport'
              ? '<button class="btnSmall" onclick="travelTo(\''+c.name+'\','+d+',30,\'Plane\')">Plane '+fmt(d*30)+'</button>'
              : '<button class="btnSmall" onclick="travelTo(\''+c.name+'\','+d+',5,\'Bus\')">Bus '+fmt(d*5)+'</button> '+
                '<button class="btnSmall" onclick="travelTo(\''+c.name+'\','+d+',3,\'Train\')">Train '+fmt(d*3)+'</button> '+
                '<button class="btnSmall" onclick="travelTo(\''+c.name+'\','+d+',40,\'Taxi\')">Taxi '+fmt(d*40)+'</button>')+'</div>';
        }).join(''));
    };
    ot8._stage8=true;openTravel=ot8;
    diag.travelPanel8=true;
  }
}catch(e){diag.fareErr=String(e);}

var lastSaveHash='';
setInterval(function(){
  try{
    if(typeof S==='undefined'||!S)return;
    /* overdue trip: arrive, else refund (never fare without travel) */
    if(S.trip&&S.trip.endTs&&Date.now()>S.trip.endTs+180000){
      if(typeof arriveTrip==='function')arriveTrip();
      if(S.trip){
        var refund=S.trip.farePaid||0;
        S.cash+=refund;S.trip=null;
        diag.tripRefunded=(diag.tripRefunded||0)+refund;
        toastSafe('Trip could not complete — fare refunded');
        if(typeof updateHUD==='function')updateHUD();
        if(typeof persist==='function')persist();
      }
    }
    /* purchase/money persistence: save immediately on change */
    var hash=JSON.stringify([S.cash,S.bank,S.vehicle,S.garage,S.city]);
    if(lastSaveHash&&hash!==lastSaveHash&&typeof persist==='function'){
      persist();diag.purchaseSaves=(diag.purchaseSaves||0)+1;
    }
    lastSaveHash=hash;
    /* health: clamp + slow regen on foot (no mystery drain to death) */
    if(typeof S.hp==='number'){
      S.hp=Math.max(1,Math.min(100,S.hp));
      if(!S.trip&&S.hp<100)S.hp=Math.min(100,S.hp+0.2);
    }
    /* hide player mesh inside trip vehicle (interior clipping) */
    try{
      if(typeof player!=='undefined'&&player)
        player.visible=!S.trip;
    }catch(e){}
    /* garage/vehicles schema merge (gifted cars visible in GARAGE) */
    try{
      if(!Array.isArray(S.vehicles))S.vehicles=[];
      if(!Array.isArray(S.garage))S.garage=[];
      S.garage.forEach(function(v){if(S.vehicles.indexOf(v)<0)S.vehicles.push(v);});
      S.vehicles.forEach(function(v){if(S.garage.indexOf(v)<0)S.garage.push(v);});
    }catch(e){}
    /* trip vehicle upright + grounded (train/bus clipped in buildings) */
    if(S.trip&&typeof inVehicle!=='undefined'&&inVehicle&&
       /^(Train|Bus|Taxi)$/.test(String(inVehicle.userData.type||''))){
      inVehicle.rotation.x=0;inVehicle.rotation.z=0;
      if(typeof groundH==='function')
        inVehicle.position.y=Math.max(inVehicle.position.y,groundH(inVehicle.position.x,inVehicle.position.z));
    }
  }catch(e){}
},1000);

/* 6) PROVINCE BORDER only on the national highway.
   provinceAt from PAK_BOUNDARIES rings; approved crossings sampled
   where highway-tier lines change province (+ the two built gates).
   collides() blocks only player/own-vehicle province transitions
   far from an approved crossing. Travel/teleport never call
   collides, so bus/train/taxi/plane stay exempt. Anti-trap: unknown
   province on either side = allow; moving toward a crossing = allow. */
var provRings=[],crossings=[],provCache={};
function ll2w(lon,lat){return [(lon-67.5)*900,(24.9-lat)*900];}
function buildProvinces(){
  try{
    var B=window.PAK_BOUNDARIES;if(!B||provRings.length)return;
    B.forEach(function(p){
      if(!/sindh|punjab|balochistan|khyber/i.test(p.name||''))return;
      (p.rings||[]).forEach(function(ring){
        var pts=ring.map(function(pt){return ll2w(pt[0],pt[1]);});
        var x0=1e18,x1=-1e18,z0=1e18,z1=-1e18;
        pts.forEach(function(pt){x0=Math.min(x0,pt[0]);x1=Math.max(x1,pt[0]);
          z0=Math.min(z0,pt[1]);z1=Math.max(z1,pt[1]);});
        provRings.push({name:p.name,pts:pts,x0:x0,x1:x1,z0:z0,z1:z1});
      });
    });
    diag.provRings=provRings.length;
  }catch(e){diag.provErr=String(e);}
}
function provinceAt(x,z){
  var key=Math.round(x/8)+','+Math.round(z/8);
  if(key in provCache)return provCache[key];
  var found=null;
  for(var i=0;i<provRings.length;i++){
    var r=provRings[i];
    if(x<r.x0||x>r.x1||z<r.z0||z>r.z1)continue;
    var inside=false,pts=r.pts;
    for(var j=0,k=pts.length-1;j<pts.length;k=j++){
      var xi=pts[j][0],zi=pts[j][1],xk=pts[k][0],zk=pts[k][1];
      if(((zi>z)!==(zk>z))&&(x<(xk-xi)*(z-zi)/(zk-zi)+xi))inside=!inside;
    }
    if(inside){found=r.name;break;}
  }
  if(Object.keys(provCache).length>4000)provCache={};
  provCache[key]=found;
  return found;
}
diag.provinceAt=provinceAt;
function addCrossing(x,z){
  for(var i=0;i<crossings.length;i++)
    if(Math.hypot(x-crossings[i][0],z-crossings[i][1])<40)return;
  crossings.push([x,z]);
}
function scanCrossings(){
  try{
    buildProvinces();if(!provRings.length)return;
    try{if(window._p5Wave6Gate&&window._p5Wave6Gate.site)
      addCrossing(window._p5Wave6Gate.site.x,window._p5Wave6Gate.site.z);}catch(e){}
    try{if(window._p6Wave6Gate&&window._p6Wave6Gate.site)
      addCrossing(window._p6Wave6Gate.site.x,window._p6Wave6Gate.site.z);}catch(e){}
    var lines=[];
    try{(window.ROADS_NEW.highways||[]).forEach(function(r){lines.push(r);});}catch(e){}
    ['_p5FmRoads','_p6FmRoads'].forEach(function(k){
      try{var fm=window[k];if(fm&&fm.major)
        Object.keys(fm.major).forEach(function(c){
          (fm.major[c]||[]).forEach(function(r){lines.push(r);});});}catch(e){}
    });
    var idx=0;
    (function chunk(){
      var t0=performance.now();
      while(idx<lines.length&&performance.now()-t0<6){
        var r=lines[idx++],prev=null,prevPt=null;
        for(var i=0;i<r.length;i++){
          var p=provinceAt(r[i][0],r[i][1]);
          if(prev&&p&&p!==prev&&prevPt)
            addCrossing((r[i][0]+prevPt[0])/2,(r[i][1]+prevPt[1])/2);
          if(p){prev=p;prevPt=r[i];}
        }
      }
      if(idx<lines.length)setTimeout(chunk,0);
      else{diag.crossings=crossings.length;diag.borderReady=crossings.length>=2;}
    })();
  }catch(e){diag.crossErr=String(e);}
}
buildProvinces();
setTimeout(scanCrossings,3000);
var lastBorderToast=0;
try{
  if(typeof collides==='function'&&!collides._stage8){
    var _coll8=collides;
    var coll8=function(x,z,fx,fz,self,radius){
      try{
        if(diag.borderReady&&self&&
           ((typeof player!=='undefined'&&self===player)||
            (typeof inVehicle!=='undefined'&&self===inVehicle))){
          var fromX=(fx!=null?fx:self.position.x),fromZ=(fz!=null?fz:self.position.z);
          var pFrom=provinceAt(fromX,fromZ),pTo=provinceAt(x,z);
          if(pFrom&&pTo&&pFrom!==pTo){
            var near=1e18,nearFrom=1e18;
            crossings.forEach(function(c){
              near=Math.min(near,Math.hypot(x-c[0],z-c[1]));
              nearFrom=Math.min(nearFrom,Math.hypot(fromX-c[0],fromZ-c[1]));
            });
            if(near>30&&!(near<nearFrom&&nearFrom<200)){ /* anti-trap only near a crossing */
              if(Date.now()-lastBorderToast>4000){
                lastBorderToast=Date.now();
                toastSafe('🛂 Province border — cross on the national highway checkpoint');
                if(typeof speakUrdu==='function')
                  try{speakUrdu('صوبے کی سرحد ہے، بڑی شاہراہ کے چیک پوسٹ سے جائیں');}catch(e){}
              }
              diag.borderBlocked=(diag.borderBlocked||0)+1;
              return true;
            }
          }
        }
      }catch(e){}
      return _coll8(x,z,fx,fz,self,radius);
    };
    coll8._stage8=true;collides=coll8;
    diag.borderGuard=true;
  }
}catch(e){diag.borderErr=String(e);}

/* 7) SCENERY: Sea View sign + palms/benches at Karachi coast spawn;
   Quetta mountain ring. Built once when player is near. */
var scenery={};
function box(w,h,d,color,x,y,z,ry){
  var m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),
    new THREE.MeshLambertMaterial({color:color}));
  m.position.set(x,y,z);if(ry)m.rotation.y=ry;scene.add(m);return m;
}
function sceneryTick(){
  try{
    if(typeof THREE==='undefined'||typeof scene==='undefined'||!scene||
       typeof player==='undefined'||!player)return;
    var px=player.position.x,pz=player.position.z;
    /* Sea View: Karachi CITY_POS + coast south */
    var k=CITY_POS&&CITY_POS.Karachi;
    if(k&&!scenery.seaView&&Math.hypot(px-k.x,pz-k.z)<900){
      scenery.seaView=true;
      var sx=k.x-40,sz=k.z+330;
      if(typeof makeNameSprite==='function'){
        var sign=makeNameSprite('Sea View','#ffffff');
        sign.position.set(sx,7,sz);sign.scale.set(16,3.4,1);scene.add(sign);
      }
      box(0.5,6,0.5,0x3a4149,sx-6,3,sz);box(0.5,6,0.5,0x3a4149,sx+6,3,sz);
      for(var i=0;i<8;i++){
        var tx=sx-70+i*20,tz=sz+14;
        var trunk=new THREE.Mesh(new THREE.CylinderGeometry(0.22,0.32,6.5,6),
          new THREE.MeshLambertMaterial({color:0x8a6b45}));
        trunk.position.set(tx,3.25,tz);trunk.rotation.z=0.12;scene.add(trunk);
        var crown=new THREE.Mesh(new THREE.ConeGeometry(3.2,2.2,8),
          new THREE.MeshLambertMaterial({color:0x2e8b57}));
        crown.position.set(tx+0.8,7.2,tz);scene.add(crown);
        box(3,0.35,1,0x9a7b4f,tx+5,0.8,tz+4);
      }
      diag.seaView=true;
    }
    var q=CITY_POS&&CITY_POS.Quetta;
    if(q&&!scenery.quetta&&Math.hypot(px-q.x,pz-q.z)<1200){
      scenery.quetta=true;
      for(var j=0;j<26;j++){
        var a=j/26*Math.PI*2,rad=620+(j%5)*70;
        var mx=q.x+Math.cos(a)*rad,mz=q.z+Math.sin(a)*rad;
        var h=90+(j%7)*28;
        var cone=new THREE.Mesh(new THREE.ConeGeometry(150+(j%4)*45,h,7),
          new THREE.MeshLambertMaterial({color:j%2?0x8d7d68:0x7a6a55}));
        cone.position.set(mx,h/2-4,mz);scene.add(cone);
      }
      diag.quettaMountains=true;
    }
  }catch(e){diag.sceneryErr=String(e);}
}

/* 8) UI leftovers: duplicate controls anywhere + joystick safe pin */
function uiTick(){
  try{
    ['btnMenu','btnEnter','interact','btnGas','btnBrake','gpaToolbar'].forEach(function(id){
      var all=document.querySelectorAll('#'+id);
      for(var i=1;i<all.length;i++)all[i].style.display='none';
    });
    var bar=$('gpaToolbar'),be=$('btnEnter');
    if(bar&&be&&bar.style.display!=='none'&&be.style.display!=='none')
      be.style.display='none';
    var joy=$('joy');
    if(joy){
      var r=joy.getBoundingClientRect();
      if(r.width&&(r.left<0||r.bottom>innerHeight||r.right>innerWidth)){
        joy.style.position='fixed';joy.style.left='16px';
        joy.style.bottom='78px';joy.style.top='auto';joy.style.right='auto';
        diag.joyRepinned=(diag.joyRepinned||0)+1;
      }
    }
  }catch(e){}
}

/* 9) CONTINUE TOKEN-ACCOUNT MATCH: gpa_token must belong to the
   gpa_last account, else Continue restores another account's server
   save over this one. Tag token owner on every set; drop mismatched
   token at load; ignore server saves whose name differs. */
try{
  var _setItem=Storage.prototype.setItem;
  Storage.prototype.setItem=function(k,v){
    _setItem.call(this,k,v);
    if(k==='gpa_token'){
      try{var owner=(typeof accountKey!=='undefined'&&accountKey)||
        localStorage.getItem('gpa_last');
        if(owner)_setItem.call(this,'gpa_token_key',owner);}catch(e){}
    }
  };
  var _last=localStorage.getItem('gpa_last');
  var _owner=localStorage.getItem('gpa_token_key');
  if(_last&&_owner&&_owner!==_last){
    localStorage.removeItem('gpa_token');
    diag.continueTokenDropped=true;
  }
  if(typeof loadServerSave==='function'&&!loadServerSave._stage8){
    var _lss=loadServerSave;
    var lss8=async function(){
      var sv=await _lss();
      try{
        if(sv&&typeof S!=='undefined'&&S&&S.name&&sv.name&&sv.name!==S.name){
          diag.serverSaveNameMismatch=(diag.serverSaveNameMismatch||0)+1;
          return null;
        }
      }catch(e){}
      return sv;
    };
    lss8._stage8=true;loadServerSave=lss8;
  }
  diag.continueGuard=true;
}catch(e){diag.continueErr=String(e);}

/* 10) VISUAL SCAN (once, chunked): straighten leaning buildings,
   ground floating ones, hide grey slabs lying across roads, hide
   wrong mountains near Larkana/Nawabshah (flat Indus plain), hide
   floating white balls high in the sky at night. */
var visualDone=false;
function visualScan(){
  if(visualDone)return;
  try{
    if(typeof THREE==='undefined'||typeof scene==='undefined'||!scene)return;
    if(!window._provincesDone)return;
    visualDone=true;
    var meshes=[];
    scene.traverse(function(o){if(o.isMesh&&o.geometry)meshes.push(o);});
    var idx=0;
    (function chunk(){
      var t0=performance.now();
      while(idx<meshes.length&&performance.now()-t0<6){
        var o=meshes[idx++];
        try{
          var p=o.geometry.parameters||{};
          var w=(p.width||0)*(o.scale.x||1),h=(p.height||0)*(o.scale.y||1),
              d=(p.depth||0)*(o.scale.z||1);
          var wp=new THREE.Vector3();o.getWorldPosition(wp);
          if(o.material&&o.material.emissiveMap&&o.material.emissiveIntensity>0.5)
            o.material.emissiveIntensity=0.5;
          /* leaning building-like box: straighten */
          if(w>3&&h>4&&d>3&&(Math.abs(o.rotation.x)>0.03||Math.abs(o.rotation.z)>0.03)){
            o.rotation.x=0;o.rotation.z=0;
            diag.straightened=(diag.straightened||0)+1;
          }
          /* floating building: bottom well above ground -> lower */
          if(w>4&&h>5&&d>4&&typeof groundH==='function'){
            var gh=groundH(wp.x,wp.z),bottom=wp.y-h/2;
            if(bottom>gh+2.5&&bottom<gh+40){
              o.position.y-=(bottom-gh);
              diag.grounded=(diag.grounded||0)+1;
            }
          }
          /* grey slab across road: very flat, wide, at ground, grey */
          if(h>0&&h<0.8&&w>18&&d>10&&o.material&&o.material.color){
            var c=o.material.color;
            if(Math.abs(c.r-c.g)<0.05&&Math.abs(c.g-c.b)<0.05&&c.r>0.35&&c.r<0.75){
              o.visible=false;diag.slabsHidden=(diag.slabsHidden||0)+1;
            }
          }
          /* wrong mountains: big cones near Larkana/Nawabshah */
          if(o.geometry.type==='ConeGeometry'&&(p.height||0)>30){
            ['Larkana','Nawabshah'].forEach(function(n){
              var cp=CITY_POS&&CITY_POS[n];
              if(cp&&Math.hypot(wp.x-cp.x,wp.z-cp.z)<850){
                o.visible=false;diag.wrongMountainsHidden=(diag.wrongMountainsHidden||0)+1;
              }
            });
          }
          /* floating white balls: small bright spheres high up */
          if(o.geometry.type==='SphereGeometry'&&(p.radius||9)<1.2&&wp.y>45){
            o.visible=false;diag.skyBallsHidden=(diag.skyBallsHidden||0)+1;
          }
        }catch(e){}
      }
      if(idx<meshes.length)setTimeout(chunk,0);
      else diag.visualScanDone=true;
    })();
  }catch(e){diag.visualErr=String(e);}
}

/* 11) BUY/BANK integrity: buyAir must deduct; buyVeh no double-tap
   duplicate charge; bank panel must not promise removed gift. */
try{
  if(typeof buyAir==='function'&&!buyAir._stage8){
    var _buyAir=buyAir;
    var ba8=function(name,p){
      var before=(typeof S!=='undefined'&&S)?(S.cash+S.bank):null;
      var r=_buyAir(name,p);
      try{
        if(before!=null&&S&&(S.cash+S.bank)===before&&
           Array.isArray(S.aircraft)&&S.aircraft.indexOf(name)>=0){
          var pay=Math.min(S.cash,p);S.cash-=pay;S.bank-=(p-pay);
          diag.buyAirCharged=(diag.buyAirCharged||0)+p;
          if(typeof updateHUD==='function')updateHUD();
          if(typeof persist==='function')persist();
        }
      }catch(e){}
      return r;
    };
    ba8._stage8=true;buyAir=ba8;
  }
  if(typeof buyVeh==='function'&&!buyVeh._stage8){
    var _buyVeh=buyVeh,lastBuy={};
    var bv8=function(name,price){
      try{
        if(typeof S!=='undefined'&&S){
          if(!Array.isArray(S.vehicles))S.vehicles=[];
          if(S.vehicles.indexOf(name)>=0){
            toastSafe('You already own '+name);return;
          }
          var now=Date.now();
          if(lastBuy[name]&&now-lastBuy[name]<1500)return;
          lastBuy[name]=now;
        }
      }catch(e){}
      var r;
      try{r=_buyVeh(name,price);}
      finally{try{if(typeof persist==='function')persist();}catch(e){}}
      return r;
    };
    bv8._stage8=true;buyVeh=bv8;
  }
  if(typeof openBank==='function'&&!openBank._stage8){
    var _openBank=openBank;
    var ob8=function(){
      var r=_openBank.apply(this,arguments);
      try{
        document.querySelectorAll('#panelBody p,#panelBody div').forEach(function(el){
          if(/First ATM withdrawal gift/i.test(el.textContent||''))
            el.textContent=el.textContent.replace(/First ATM withdrawal gift[^.]*\.?/i,'');
        });
      }catch(e){}
      return r;
    };
    ob8._stage8=true;openBank=ob8;
  }
  diag.buyGuard=true;
}catch(e){diag.buyErr=String(e);}

/* 12) Stage7 playtest findings */
var spawnChecked=false,lastPos=null,speedEl=null;
function playtestTick(){
  try{
    /* spawn rescue: saved offshore far from stated city */
    if(!spawnChecked&&typeof player!=='undefined'&&player&&typeof S!=='undefined'&&S&&!S.trip){
      var cp=CITY_POS[S.city];
      if(cp){
        spawnChecked=true;
        var dd=Math.hypot(player.position.x-cp.x,player.position.z-cp.z);
        if(dd>400){
          player.position.x=cp.x+14;player.position.z=cp.z+14;
          if(typeof groundH==='function')player.position.y=groundH(cp.x+14,cp.z+14);
          diag.spawnRescued=Math.round(dd);
        }
      }
    }
    /* player visible when on foot */
    if(typeof player!=='undefined'&&player&&typeof S!=='undefined'&&S&&!S.trip&&!S.driving)
      player.visible=true;
    /* boss correction 2026-12-13: bullets will exist — keep P92/ammo HUD visible */
    document.querySelectorAll('div,span').forEach(function(el){
      if(el.children.length===0&&/P92|rounds|ammo/i.test(el.textContent||''))
        el.style.display='';
    });
    /* duplicate controls outside panels: keep first of Drive/EXIT/Use/MAP-TAP */
    var seen={};
    document.querySelectorAll('button').forEach(function(b){
      if(b.closest&&b.closest('#panel,#panelBody'))return;
      var t=(b.textContent||'').trim().toUpperCase();
      if(['DRIVE','EXIT','USE','MAP-TAP','ENTER'].indexOf(t)>=0){
        if(seen[t])b.style.display='none';else seen[t]=b;
      }
      if(t==='BRAKE'||t==='GAS'){b.style.bottom='96px';}
    });
    /* clock pills agree: copy first HH:MM AM/PM text to others */
    var clocks=[];
    document.querySelectorAll('div,span').forEach(function(el){
      if(el.children.length===0&&/^\d{1,2}:\d{2}\s*(AM|PM)$/.test((el.textContent||'').trim()))
        clocks.push(el);
    });
    if(clocks.length>1){
      var t0=clocks[0].textContent;
      clocks.forEach(function(el){if(el.textContent!==t0)el.textContent=t0;});
    }
    /* speedometer */
    if(typeof player!=='undefined'&&player){
      if(!speedEl){
        speedEl=document.createElement('div');
        speedEl.style.cssText='position:fixed;bottom:150px;left:50%;transform:translateX(-50%);background:rgba(0,0,0,.55);color:#fff;padding:2px 10px;border-radius:12px;font-size:13px;z-index:60;pointer-events:none';
        document.body.appendChild(speedEl);
      }
      var now=Date.now();
      if(lastPos){
        var dt=(now-lastPos.t)/1000;
        if(dt>0.2){
          var v=Math.hypot(player.position.x-lastPos.x,player.position.z-lastPos.z)/dt*0.05*3600;
          speedEl.textContent=Math.round(v)+' km/h';
          lastPos={x:player.position.x,z:player.position.z,t:now};
        }
      }else lastPos={x:player.position.x,z:player.position.z,t:now};
    }
    /* remote nameplates visible + readable */
    if(typeof scene!=='undefined'&&scene&&scene.traverse){
      scene.traverse(function(o){
        if(o.isSprite&&o.name&&/player|remote|name/i.test(o.name)){
          o.visible=true;
          if(o.scale.x<5)o.scale.set(6,1.5,1);
        }
      });
    }
  }catch(e){diag.playtestErr=String(e);}
}
try{
  /* boss correction 2026-12-13: bullets will exist — firing functions left untouched */
  if(typeof arriveTrip==='function'&&!arriveTrip._stage8){
    var _arr=arriveTrip;
    var ar8=function(){
      var r=_arr.apply(this,arguments);
      try{
        ['navHint','routePill','destPill'].forEach(function(id){
          var el=$(id);if(el)el.style.display='none';
        });
        window._navTarget=null;
      }catch(e){}
      return r;
    };
    ar8._stage8=true;arriveTrip=ar8;
  }
  document.addEventListener('click',function(ev){
    var t=(ev.target&&ev.target.textContent||'').trim().toUpperCase();
    if(t==='GARAGE'){
      setTimeout(function(){
        try{
          if(typeof vehicles3d!=='undefined'&&typeof player!=='undefined'&&player){
            var best=null,bd=1e9;
            vehicles3d.forEach(function(v){
              var m=v.mesh||v;if(!m||!m.position)return;
              var d=Math.hypot(m.position.x-player.position.x,m.position.z-player.position.z);
              if(d<bd){bd=d;best=m;}
            });
            if(best&&bd<80){
              best.rotation.y=Math.atan2(player.position.x-best.position.x,
                                         player.position.z-best.position.z);
              if(typeof groundH==='function')
                best.position.y=Math.max(best.position.y,groundH(best.position.x,best.position.z)+0.15);
              diag.garageFaced=true;
            }
          }
        }catch(e){}
      },350);
    }
  },true);
}catch(e){}
setInterval(playtestTick,1000);
setInterval(function(){pruneRoadLinks();sceneryTick();uiTick();visualScan();},900);
diag.ready=true;
})();
