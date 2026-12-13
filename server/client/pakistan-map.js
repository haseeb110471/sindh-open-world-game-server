/* PAKISTAN MAP + PERF — whole-Pakistan 2D map and far-geometry chunking.
   Boss order 2026-12-11: the full map must show the WHOLE Pakistan in its
   real shape — Sindh in its exact place, Punjab above it, Balochistan on
   its side, plus Khyber Pakhtunkhwa, Gilgit-Baltistan, Azad Kashmir and
   Islamabad boundaries. Boundaries are real HDX admin-1 data
   (pakistan-boundaries.js, same source as the province builds).
   Sindh keeps its full existing detail (base drawMap untouched); the other
   provinces are drawn over the empty background in their real positions.
   Unbuilt regions (KP/GB/AJK/Islamabad) show boundary + name + capital only.
   Perf: merged province-wide meshes (road ribbons etc., 40k+ tris spanning
   >700u) are split once into 700u grid cells after world build and far
   cells are hidden — the GPU no longer vertex-processes all of Punjab's
   roads while the player stands in Karachi. Nothing is removed; every
   triangle still exists and shows when the player comes near.
   Never throws: any failure leaves the base game as it was. */
(function(){
'use strict';
try{

/* ---------- world-space boundary rings (computed once) ---------- */
var PROVS = [];
var PAK_BB = null;
function llw(lon, lat){ return [(lon - 67.5) * 900, (24.9 - lat) * 900]; }
if (typeof window !== 'undefined' && window.PAK_BOUNDARIES){
  var x0=1e18,z0=1e18,x1=-1e18,z1=-1e18;
  window.PAK_BOUNDARIES.forEach(function(p){
    var rings = p.rings.map(function(r){ return r.map(function(q){ return llw(q[0], q[1]); }); });
    var bb=[1e18,1e18,-1e18,-1e18];
    rings.forEach(function(r){ r.forEach(function(q){
      if(q[0]<bb[0])bb[0]=q[0]; if(q[1]<bb[1])bb[1]=q[1];
      if(q[0]>bb[2])bb[2]=q[0]; if(q[1]>bb[3])bb[3]=q[1]; }); });
    if(bb[0]<x0)x0=bb[0]; if(bb[1]<z0)z0=bb[1]; if(bb[2]>x1)x1=bb[2]; if(bb[3]>z1)z1=bb[3];
    PROVS.push({ name:p.name, capital:p.capital, cap:llw(p.cap[0],p.cap[1]),
                 center:llw(p.center[0],p.center[1]), rings:rings, bb:bb });
  });
  PAK_BB = [x0,z0,x1,z1];
}
var PAK_CENTER = PAK_BB ? { x:(PAK_BB[0]+PAK_BB[2])/2, z:(PAK_BB[1]+PAK_BB[3])/2 } : null;
var FILL = { 'Sindh':null, /* Sindh fill/detail stays exactly as base game */
  'Punjab':'#3d7a3a', 'Balochistan':'#8a7a4a', 'Khyber Pakhtunkhwa':'#4a7a6b',
  'Gilgit Baltistan':'#6b7f8a', 'Azad Kashmir':'#5a8a5f', 'Islamabad':'#7a6ba8' };
var LABEL = { 'Khyber Pakhtunkhwa':'KHYBER PAKHTUNKHWA', 'Gilgit Baltistan':'GILGIT-BALTISTAN',
  'Azad Kashmir':'AZAD KASHMIR', 'Islamabad':'ISLAMABAD', 'Sindh':'SINDH',
  'Punjab':'PUNJAB', 'Balochistan':'BALOCHISTAN' };

/* ---------- map transform: fit = whole Pakistan ---------- */
if (PAK_BB && typeof mapScale === 'function'){
  var _origMapScale = mapScale;
  mapScale = function(){
    try{
      var mc = document.getElementById('mapCanvas');
      if (!mc || !mc.width || !mc.height) return _origMapScale();
      var availW = (typeof mapAvailW === 'function') ? mapAvailW() : mc.width;
      var fit = Math.min(availW / (PAK_BB[2]-PAK_BB[0]), mc.height / (PAK_BB[3]-PAK_BB[1])) * 0.99;
      return fit * mapZoom;
    }catch(e){ return _origMapScale(); }
  };
  mapWorldToScreen = function(x, z){
    var mc = document.getElementById('mapCanvas'), sc = mapScale();
    return [mapCx() + (x - PAK_CENTER.x) * sc + mapOff.x,
            mc.height/2 + (z - PAK_CENTER.z) * sc + mapOff.y];
  };
  mapScreenToWorld = function(px, py){
    var mc = document.getElementById('mapCanvas'), sc = mapScale();
    return { x: PAK_CENTER.x + (px - mapCx() - mapOff.x) / sc,
             z: PAK_CENTER.z + (py - mc.height/2 - mapOff.y) / sc };
  };
  window._pakCenter = PAK_CENTER; /* MAP-MARKER FIX 2026-12-12: publish the centre the
    overridden transform uses, so zoomMapAt / pinch / markPlace in index.html
    anchor on it instead of the old Sindh MAP_CENTER (every zoom used to jump
    the view ~3700u north, so a mark tapped on Punjab landed elsewhere). */
}

/* ---------- draw provinces over the base (Sindh) map ---------- */
function _ringPath(c, P, rings){
  c.beginPath();
  for (var i=0;i<rings.length;i++){
    var r=rings[i];
    for (var j=0;j<r.length;j++){ var b=P(r[j][0],r[j][1]); if(j===0)c.moveTo(b[0],b[1]); else c.lineTo(b[0],b[1]); }
    c.closePath();
  }
}
function _drawProvinces(){
  var mc=document.getElementById('mapCanvas'); if(!mc) return;
  var c=mc.getContext('2d'), W=mc.width, H=mc.height, sc=mapScale();
  var P=function(x,z){ return mapWorldToScreen(x,z); };
  var tl=mapScreenToWorld(0,0), br=mapScreenToWorld(W,H);
  var view=[Math.min(tl.x,br.x),Math.min(tl.z,br.z),Math.max(tl.x,br.x),Math.max(tl.z,br.z)];
  PROVS.forEach(function(p){
    if (p.bb[2]<view[0]||p.bb[0]>view[2]||p.bb[3]<view[1]||p.bb[1]>view[3]) return;
    _ringPath(c,P,p.rings);
    if (FILL[p.name]){ c.fillStyle=FILL[p.name]; c.fill('evenodd'); }
    c.strokeStyle='rgba(255,255,255,.75)'; c.lineWidth=Math.max(1.2,Math.min(2.6,900*sc)); c.stroke();
  });
  /* Indus back on top (Punjab fill covered its northern course) */
  try{
    c.strokeStyle='#1d6fb8'; c.lineCap='round'; c.lineJoin='round';
    c.lineWidth=Math.max(1.5,Math.min(4,30*sc)); /* thinner Indus: was a thick blue band over labels */ c.beginPath();
    REALMAP.indus.forEach(function(q,i){ var a=ll(q[0],q[1]),b=P(a[0],a[1]); i?c.lineTo(b[0],b[1]):c.moveTo(b[0],b[1]); });
    INDUS_NORTH_LL.forEach(function(q,i){ var a=ll(q[0],q[1]),b=P(a[0],a[1]); i?c.lineTo(b[0],b[1]):c.moveTo(b[0],b[1]); });
    c.stroke();
  }catch(e){}
  var _lbl=[]; function _lblFree(x,y,w){ for(var i=0;i<_lbl.length;i++){ if(Math.abs(_lbl[i][0]-x)<w&&Math.abs(_lbl[i][1]-y)<15) return false; } _lbl.push([x,y]); return true; }
  /* Punjab / Balochistan cities (real travel-city lists from P5/P6) */
  [['Punjab',window._p5Cities],['Balochistan',window._p6Cities]].forEach(function(pair){
    var list=pair[1]; if(!list) return;
    list.forEach(function(ci){
      var w=llw(ci.lon,ci.lat), b=P(w[0],w[1]);
      if(b[0]<-40||b[1]<-40||b[0]>W+40||b[1]>H+40) return;
      c.fillStyle='#facc15'; c.strokeStyle='#111827'; c.lineWidth=1.2;
      c.beginPath(); c.arc(b[0],b[1],3.6,0,7); c.fill(); c.stroke();
      if ((mapZoom>=1.6 || ci.name==='Lahore' || ci.name==='Quetta') && _lblFree(b[0]+6,b[1]+4,86)){
        c.font='bold 11px system-ui'; c.lineWidth=3; c.strokeStyle='rgba(0,0,0,.75)';
        c.strokeText(ci.name,b[0]+6,b[1]+4); c.fillStyle='#fff'; c.fillText(ci.name,b[0]+6,b[1]+4);
      }
    });
  });
  /* province names + capitals (always; Sindh label placed clear of cities) */
  PROVS.forEach(function(p){
    var b=P(p.center[0],p.center[1]);
    if(p.name==='Khyber Pakhtunkhwa') b=[b[0]-46,b[1]+6];
    if(p.name==='Azad Kashmir') b=[b[0]+52,b[1]-4];
    if(p.name==='Gilgit Baltistan') b=[b[0]-10,b[1]-8];
    if(p.name==='Islamabad') b=[b[0]-34,b[1]+16];
    if (b[0]>-80&&b[1]>-30&&b[0]<W+80&&b[1]<H+30){
      var fs = p.name==='Islamabad' ? 10 : Math.max(12,Math.min(22,2600*sc));
      c.font='bold '+fs+'px system-ui'; c.textAlign='center';
      c.lineWidth=4; c.strokeStyle='rgba(0,0,0,.65)';
      c.strokeText(LABEL[p.name]||p.name.toUpperCase(),b[0],b[1]);
      c.fillStyle='rgba(255,255,255,.95)';
      c.fillText(LABEL[p.name]||p.name.toUpperCase(),b[0],b[1]);
      c.textAlign='left';
    }
    var cb=P(p.cap[0],p.cap[1]);
    if (cb[0]>=-40&&cb[1]>=-40&&cb[0]<=W+40&&cb[1]<=H+40){
      c.fillStyle='#fff'; c.strokeStyle='#111827'; c.lineWidth=1.4;
      c.beginPath(); c.arc(cb[0],cb[1],4,0,7); c.fill(); c.stroke();
      if(_lblFree(cb[0]+7,cb[1]+4,86)){ c.font='bold 11px system-ui'; c.lineWidth=3; c.strokeStyle='rgba(0,0,0,.75)';
      c.strokeText(p.capital,cb[0]+7,cb[1]+4); c.fillStyle='#fef9c3'; c.fillText(p.capital,cb[0]+7,cb[1]+4); }
    }
  });
  window._pakMap = { provinces: PROVS.map(function(p){return p.name;}),
    bbox: PAK_BB.map(Math.round), center:[Math.round(PAK_CENTER.x),Math.round(PAK_CENTER.z)] };
}

/* drawMap wrapper with redraw cache: the animate loop redraws the open map
   every 1 s — on a phone that full redraw (roads, labels) is a visible
   hitch. Skip when nothing that affects the picture changed. */
if (typeof drawMap === 'function' && PAK_BB){
  var _origDrawMap = drawMap, _lastKey = '', _lastT = 0;
  drawMap = function(){
    try{
      var mc=document.getElementById('mapCanvas');
      var key=[mc?mc.width:0,mc?mc.height:0,mapZoom.toFixed(3),Math.round(mapOff.x),Math.round(mapOff.y),
        (typeof dest!=='undefined'&&dest)?dest.name+','+Math.round(dest.x)+','+Math.round(dest.z):'', (typeof routeCache!=='undefined')?routeCache.length:0,
        (typeof player!=='undefined'&&player)?Math.round(player.position.x/60)+','+Math.round(player.position.z/60):'',
        (document.getElementById('mapPlaces')||{}).style&&document.getElementById('mapPlaces').style.display].join('|');
      var now=performance.now();
      if (key===_lastKey && now-_lastT<950) return;
      _lastKey=key; _lastT=now;
    }catch(e){}
    var r=_origDrawMap();
    try{ _drawProvinces(); }catch(e){ console.warn('[pakmap] provinces failed',e); }
    return r;
  };
  /* header / fit button wording */
  try{
    var hdr=document.querySelector('#mapHeader b');
    if(hdr) hdr.textContent='🗺️ Pakistan Map — tap to mark • pinch to zoom';
    var fit=document.getElementById('mapFit');
    if(fit) fit.textContent='Fit Pakistan';
  }catch(e){}
}

/* minimap: province boundary near the player (cheap, bbox-culled) */
if (typeof drawMinimap === 'function' && PAK_BB){
  var _origMinimap = drawMinimap, _mmKey='';
  drawMinimap = function(){
    /* base minimap already skips unchanged frames, but the fullmap wrapper
       still strokes roads every call — skip the whole stack when the
       player/yaw/route picture is unchanged. */
    try{
      if(typeof player!=='undefined'&&player){
        var k=[player.position.x.toFixed(1),player.position.z.toFixed(1),
          (typeof yaw!=='undefined')?yaw.toFixed(2):'',
          (typeof dest!=='undefined'&&dest)?dest.name:'',
          (typeof routeCache!=='undefined')?routeCache.length:0].join('|');
        if(k===_mmKey) return;
        _mmKey=k;
      }
    }catch(e){}
    var r=_origMinimap();
    try{
      var cv=document.getElementById('minimap');
      if(!cv||typeof player==='undefined'||!player) return r;
      var c=cv.getContext('2d'), W=cv.width, H=cv.height, sc=.30;
      var px=player.position.x, pz=player.position.z;
      var view=[px-W/2/sc-60,pz-H/2/sc-60,px+W/2/sc+60,pz+H/2/sc+60];
      c.strokeStyle='rgba(255,255,255,.55)'; c.lineWidth=1.6;
      /* perf-graphics fix: clip + cull off-canvas segments. Province
         rings span thousands of pixels beyond the 248px minimap;
         stroking them whole every 260 ms stalled walking frames
         (~750 ms gaps headless; minimap off = smooth). The boundary
         near the player — the only visible part — is unchanged. */
      c.save(); c.beginPath(); c.rect(0,0,W,H); c.clip();
      PROVS.forEach(function(p){
        if(p.bb[2]<view[0]||p.bb[0]>view[2]||p.bb[3]<view[1]||p.bb[1]>view[3]) return;
        p.rings.forEach(function(ring){
          c.beginPath(); var pen=false, ox=0, oy=0, ex=0, ey=0;
          for(var i=0;i<=ring.length;i++){
            var pt=ring[i%ring.length];
            var x=W/2+(pt[0]-px)*sc, y=H/2+(pt[1]-pz)*sc;
            if(i>0){
              var out=(ox<-40&&x<-40)||(ox>W+40&&x>W+40)||(oy<-40&&y<-40)||(oy>H+40&&y>H+40);
              if(out){ pen=false; }
              else if(!pen){ c.moveTo(ox,oy); c.lineTo(x,y); pen=true; ex=x; ey=y; }
              else if((x-ex)*(x-ex)+(y-ey)*(y-ey)>=9){ c.lineTo(x,y); ex=x; ey=y; }
            }
            ox=x; oy=y;
          }
          c.stroke();
        });
      });
      c.restore();
    }catch(e){}
    return r;
  };
}

/* ---------- perf: places-list render cache ----------
   openFullMap re-renders the whole places DOM list on every open. */
try{
  if(typeof renderMapPlaces==='function'){
    var _origPlaces=renderMapPlaces, _placesKey='';
    renderMapPlaces=function(){
      try{
        var mp=document.getElementById('mapPlaces');
        var key=((typeof S!=='undefined'&&S&&S.businesses)?S.businesses.length:0)+'|'+
                ((typeof CITIES!=='undefined')?CITIES.length:0);
        if(mp&&mp.children.length&&key===_placesKey) return;
        _placesKey=key;
      }catch(e){}
      return _origPlaces();
    };
  }
}catch(e){}

/* ---------- perf: traffic/NPC update throttle on low tier ----------
   53 traffic + 36 NPCs update every frame even kilometres away. On the
   phone tier run them every 3rd frame with accumulated dt (same speeds,
   same routes); braking granularity 3 frames is invisible at city speed. */
try{
  if(typeof PERF_LOW!=='undefined'&&PERF_LOW){
    [['updateTraffic'],['updateNPCs']].forEach(function(pair){
      var name=pair[0];
      if(typeof window[name]==='function'||typeof eval(name)==='function'){
        var orig=eval(name), acc=0, n=0;
        var wrapped=function(dt){ acc+=dt; if(++n%3!==0) return; var d=acc; acc=0; return orig(d); };
        eval(name+'=wrapped');
      }
    });
    window._pakPerfThrottle=true;
  }
}catch(e){ console.warn('[pakperf] throttle failed',e); }

/* ---------- perf: keep the collider spatial hash fresh ----------
   collides() falls back to scanning ALL ~3,900 colliders per query when
   the hash is stale (any collider added after world build, e.g. a player
   business). Rebuild the hash whenever the count changes. */
try{
  setInterval(function(){
    try{
      if(typeof colliders!=='undefined'&&typeof buildColliderHash==='function'&&
         typeof _colHashN!=='undefined'&&colliders.length!==_colHashN){
        buildColliderHash(); window._pakHashRebuilds=(window._pakHashRebuilds||0)+1;
      }
    }catch(e){}
  },2000);
}catch(e){}

/* ---------- perf: chunk province-wide merged meshes, hide far cells ---------- */
var CHUNK_MIN_TRIS=15000, CHUNK_MIN_DIAG=500, CELL=350; /* perf-graphics fix: smaller cells + lower threshold so province-wide merged meshes (roads/rivers/ground) are distance-gated in finer pieces */
function _chunkMesh(mesh){
  var g=mesh.geometry; if(!g||!g.attributes||!g.attributes.position) return null;
  var pos=g.attributes.position, idx=g.index;
  var triCount=idx?idx.count/3:pos.count/3;
  if(triCount<CHUNK_MIN_TRIS) return null;
  mesh.updateWorldMatrix(true,false);
  var m=mesh.matrixWorld, e=m.elements;
  var identity = Math.abs(e[0]-1)<1e-6&&Math.abs(e[5]-1)<1e-6&&Math.abs(e[10]-1)<1e-6&&
                 Math.abs(e[12])<1e-6&&Math.abs(e[13])<1e-6&&Math.abs(e[14])<1e-6&&
                 Math.abs(e[1])<1e-6&&Math.abs(e[4])<1e-6&&Math.abs(e[8])<1e-6&&Math.abs(e[9])<1e-6;
  var v=new THREE.Vector3();
  function wp(i){ v.fromBufferAttribute(pos,i); if(!identity)v.applyMatrix4(m); return v; }
  /* bbox first */
  var bb=[1e18,1e18,-1e18,-1e18];
  for(var i=0;i<pos.count;i+=7){ var q=wp(i);
    if(q.x<bb[0])bb[0]=q.x; if(q.z<bb[1])bb[1]=q.z; if(q.x>bb[2])bb[2]=q.x; if(q.z>bb[3])bb[3]=q.z; }
  if(Math.hypot(bb[2]-bb[0],bb[3]-bb[1])<CHUNK_MIN_DIAG) return null;
  var attrs={};
  ['position','normal','uv','color'].forEach(function(n){ if(g.attributes[n]) attrs[n]=g.attributes[n]; });
  var cells=new Map();
  function triIdx(t){ return idx?[idx.getX(t*3),idx.getX(t*3+1),idx.getX(t*3+2)]:[t*3,t*3+1,t*3+2]; }
  for(var t=0;t<triCount;t++){
    var ids=triIdx(t), cx=0, cz=0;
    for(var k=0;k<3;k++){ var q2=wp(ids[k]); cx+=q2.x/3; cz+=q2.z/3; }
    var key=Math.floor(cx/CELL)+','+Math.floor(cz/CELL);
    if(!cells.has(key)) cells.set(key,{cx:Math.floor(cx/CELL)*CELL+CELL/2,cz:Math.floor(cz/CELL)*CELL+CELL/2,tris:[]});
    cells.get(key).tris.push(ids);
  }
  if(cells.size<4) return null;
  var parent=mesh.parent; if(!parent) return null;
  var made=[];
  cells.forEach(function(cell){
    var remap=new Map(), order=[];
    cell.tris.forEach(function(ids){ ids.forEach(function(i){ if(!remap.has(i)){ remap.set(i,order.length); order.push(i); } }); });
    var ng=new THREE.BufferGeometry();
    for(var name in attrs){
      var src=attrs[name], item=src.itemSize, arr=new Float32Array(order.length*item);
      for(var oi=0;oi<order.length;oi++){
        var si=order[oi];
        if(name==='position'&&!identity){ var q3=wp(si); arr[oi*3]=q3.x; arr[oi*3+1]=q3.y; arr[oi*3+2]=q3.z; }
        else for(var c2=0;c2<item;c2++) arr[oi*item+c2]=src.array[si*item+c2];
      }
      ng.setAttribute(name,new THREE.BufferAttribute(arr,item));
    }
    var ia=new Uint32Array(cell.tris.length*3);
    cell.tris.forEach(function(ids,ti){ for(var k2=0;k2<3;k2++) ia[ti*3+k2]=remap.get(ids[k2]); });
    ng.setIndex(new THREE.BufferAttribute(ia,1));
    ng.computeBoundingSphere();
    var nm=new THREE.Mesh(ng,mesh.material);
    nm.frustumCulled=true; nm.matrixAutoUpdate=false; nm.updateMatrix(); /* static cell: no per-frame matrix recompute */
    nm.userData._pakCell={cx:cell.cx,cz:cell.cz};
    parent.add(nm); made.push(nm);
  });
  parent.remove(mesh);
  try{ g.dispose(); }catch(e){}
  return { tris:Math.round(triCount), cells:made.length, meshes:made };
}
function _installChunking(){
  try{
    if(typeof scene==='undefined'||!scene) return;
    var targets=[];
    scene.traverse(function(o){ if(o.isMesh&&!o.isSprite) targets.push(o); });
    var report=[], allCells=[], ti=0;
    /* one mesh per tick: chunking copies vertex data, doing all at once
       spikes heap on a phone; stagger so GC keeps up between meshes */
    var step=function(){
      while(ti<targets.length){
        var mesh=targets[ti++];
        var g=mesh.geometry, n=g&&g.index?g.index.count/3:(g&&g.attributes.position?g.attributes.position.count/3:0);
        if(n<CHUNK_MIN_TRIS) continue;
        try{ var r=_chunkMesh(mesh); if(r){ report.push({tris:r.tris,cells:r.cells}); allCells=allCells.concat(r.meshes); } }
        catch(e){ console.warn('[pakperf] chunk failed',e); }
        setTimeout(step,500); return; /* gentler stagger: chunking copies geometry, do not spike play */
      }
      finish();
    };
    var finish=function(){
    window._pakPerf={ chunked:report, cells:allCells.length,
      trisChunked:report.reduce(function(a,r){return a+r.tris;},0) };
    if(allCells.length){
      var upd=function(){
        try{
          if(typeof player==='undefined'||!player) return;
          /* Gate radius follows the graphics tier (fog far + cell
             margin): cells beyond the fog are fully fogged out, so
             drawing them only burns phone GPU. Was a fixed 1150 on
             phone while fog ended at 300-380. */
          var R=(typeof PERF!=='undefined'&&PERF&&PERF.chunkR)?PERF.chunkR:((typeof PERF_LOW!=='undefined'&&PERF_LOW)?660:2700);
          var px=player.position.x, pz=player.position.z, vis=0, visTris=0;
          for(var i=0;i<allCells.length;i++){ var c=allCells[i], u=c.userData._pakCell;
            c.visible=Math.abs(u.cx-px)<R&&Math.abs(u.cz-pz)<R;
            if(c.visible){ vis++; visTris+=c.geometry.index.count/3; } }
          window._pakPerf.visibleCells=vis; window._pakPerf.visibleTris=Math.round(visTris);
        }catch(e){}
      };
      upd(); setInterval(upd,400);
    }
    console.log('[pakperf] chunked '+report.length+' meshes, '+allCells.length+' cells, '+
      window._pakPerf.trisChunked+' tris now distance-gated');
    };
    step();
  }catch(e){ console.warn('[pakperf] install failed',e); }
}
var _poll=setInterval(function(){
  /* Start chunking only after the provinces finish building behind
     play — chunking during that build stacked two heavy jobs and
     stuttered the first minutes. 180 s fallback if provinces stall. */
  if(window._provincesDone||(window._worldDone&&Date.now()-_pollT0>180000)){
    clearInterval(_poll); setTimeout(_installChunking,1500); }
},1000);
var _pollT0=Date.now();
setTimeout(function(){ clearInterval(_poll); },600000);

console.log('[pakmap] whole-Pakistan map module loaded, provinces='+PROVS.length);
}catch(e){ console.warn('[pakmap] module failed',e); }
})();
