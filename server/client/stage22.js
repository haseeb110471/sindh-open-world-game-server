/* GPA Sindh STAGE 22 (2026-12-16, Stage 21 playtest failures).
   PREPARED LOCALLY ONLY — do NOT push until boss says ready for the
   approval card. Bullets/P92 STAY. Loaded last, guarded, diag
   __gpaStage22. Outer wraps/guards only; earlier passes preserved.

   Root causes fixed here (not cosmetics):
   - Fortuner invisible / preview invisible: stages 14-20 scene scans
     only exempt DIRECT children of a vehicle
     (vehicles3d.indexOf(o.parent)>=0). The Fortuner GLB body is a
     nested group, so its meshes were treated as canopy/bench junk
     and hidden; stage21 only restored the OWNED car, never the
     showroom preview or a driven non-owned car. Stage22 puts a
     visible-setter guard on the own car, the preview car, the
     driven car and every Fortuner GLB (all descendants), so no
     scan/culling pass can hide them again, and gives the preview
     its own GPA 786 plates + grounding.
   - Fortuner/character sunk + camera under terrain: base animate()
     lerps player/vehicle y to groundH() every frame, but the Sea
     View promenade slab top (0.37) and other visual surfaces sit
     ABOVE groundH, so feet/tyres sink into the slab and interval
     lifts are fought back down before render. Stage22 moves the
     visual model into an offset child group (animate never touches
     it) whose y = surface - origin - measured bbox bottom, for
     both player and protected cars. Camera y gets a setter clamp
     at surface(camera x,z)+1.7, so the camera can never be set
     under terrain in the first place.
   - Clock speed/sync: stage2 fmtClock uses Math.round while
     stages 5/9/20/21 use Math.floor, so displays disagreed by one
     minute half the time, and stage21's guard writes were ignored
     by stage2's gameMin setter. Stage22 re-hooks S.gameMin as the
     single authority (1 game minute / 5 real seconds, +1 tickClock
     ticks ignored, explicit travel jumps accepted) and normalizes
     every time-shaped HUD/toast write to the one floor text.
   - Route yellow line / taxi route finding: stage21 recomputed a
     full-graph findRoute every 400 ms (key = player cell /10) and
     rejected routes with one long segment, so the pill/taxi sat in
     "finding road route". Stage22 routes with its own grid-indexed
     nearest-node + early-exit Dijkstra, caches by destination +
     coarse start cell + graph size, and falls back to following
     the real highway polyline (never a straight cross-country
     line) if the graph is not ready/disconnected. Taxi charges
     only after a route exists, drives it visibly, fare = quote.
   - Character sunk after EXIT: exit seats the player on the
     visual surface with the offset group corrected and the camera
     re-seated behind/above terrain, re-checked after the base
     animate lerp. */
(function(){
'use strict';
var diag=window.__gpaStage22={version:1};
function $(id){try{return document.getElementById(id);}catch(e){return null;}}
function driving(){return typeof inVehicle!=='undefined'&&!!inVehicle;}
function mapOpen(){var f=$('fullMap');return !!(f&&f.classList.contains('open'));}
function toastSafe(m){try{if(typeof toast==='function')toast(m);}catch(e){}}
function seaPoint22(){
  if(window.__gpaSea19)return window.__gpaSea19;
  if(window.__gpaSea18)return window.__gpaSea18;
  if(window.__gpaSea17)return window.__gpaSea17;
  if(window.__gpaSea15)return window.__gpaSea15;
  return {x:-346,z:100};
}
function mazar22(){return {x:(67.0408-67.5)*900,z:(24.9-24.8754)*900+43};}
function ground22(x,z){
  var y=0;
  try{if(typeof groundH==='function')y=groundH(x,z)||0;}catch(e){}
  return y;
}
function surf22(x,z){
  var y=Math.max(0.11,ground22(x,z));
  try{if(window.__gpaStage21&&window.__gpaStage21.surfY21)
    y=Math.max(y,window.__gpaStage21.surfY21(x,z));}catch(e){}
  var sea=seaPoint22();
  if(Math.abs(x-sea.x)<=48&&Math.abs(z-sea.z)<=7)y=Math.max(y,0.37);
  return y;
}
diag.surf22=surf22;diag.ground22=ground22;

/* ---------- pure helpers (unit-tested in harness) --------------- */
function fmtClock22(mins){
  mins=((Math.floor(mins)%1440)+1440)%1440;
  var h=Math.floor(mins/60),m=mins%60,ap=h>=12?'PM':'AM';
  return (h%12===0?12:h%12)+':'+String(m).padStart(2,'0')+' '+ap;
}
function clockAdvance22(value,elapsedMs){
  var step=Math.min(Math.max(elapsedMs,0),1500)/5000;
  var v=value+step,day=0;
  while(v>=1440){v-=1440;day++;}
  return {value:v,day:day};
}
function signedDiff22(a,b){
  var d=((a-b)%1440+1440)%1440;
  return d>720?d-1440:d;
}
/* accept a gameMin write only for explicit jumps / travel */
function clockWriteAccepted22(cur,v,explicit){
  if(typeof v!=='number'||!isFinite(v))return false;
  if(explicit)return true;
  return Math.abs(signedDiff22(v,cur))>10;
}
function etaMins22(km){return Math.max(1,Math.round(km/40*60));}
function fare22(km,rate){return Math.max(50,Math.round(km*rate));}
function routeLength22(pts){
  var d=0;
  for(var i=1;i<pts.length;i++)
    d+=Math.hypot(pts[i].x-pts[i-1].x,pts[i].z-pts[i-1].z);
  return d;
}
function maxSegment22(pts){
  var m=0;
  for(var i=1;i<pts.length;i++)
    m=Math.max(m,Math.hypot(pts[i].x-pts[i-1].x,pts[i].z-pts[i-1].z));
  return m;
}
function pointAlong22(pts,dist){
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
function remainingLength22(pts,px,pz){
  var best=1e18,bestRem=routeLength22(pts),acc=0,total=routeLength22(pts);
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
function smoothKm22(shown,target){
  if(shown==null)return target;
  var d=target-shown;
  if(Math.abs(d)<=0.1)return target;
  return Math.round((shown+(d>0?0.1:-0.1))*10)/10;
}
/* early-exit Dijkstra over {N:[{x,z}],E:[[[to,w],...],...]} */
function dijkstra22(g,s,t){
  var n=g.N.length;
  if(s<0||t<0||s>=n||t>=n)return null;
  if(s===t)return [{x:g.N[s].x,z:g.N[s].z}];
  var dist=new Float64Array(n).fill(Infinity);
  var prev=new Int32Array(n).fill(-1);
  var heapD=[0],heapV=[s];dist[s]=0;
  function push(d,v){
    heapD.push(d);heapV.push(v);
    var i=heapD.length-1;
    while(i>0){var p=(i-1)>>1;
      if(heapD[p]<=heapD[i])break;
      var td=heapD[p];heapD[p]=heapD[i];heapD[i]=td;
      var tv=heapV[p];heapV[p]=heapV[i];heapV[i]=tv;i=p;}
  }
  function pop(){
    var topD=heapD[0],topV=heapV[0];
    var ld=heapD.pop(),lv=heapV.pop();
    if(heapD.length){
      heapD[0]=ld;heapV[0]=lv;
      var i=0;
      for(;;){
        var l=i*2+1,r=l+1,m=i;
        if(l<heapD.length&&heapD[l]<heapD[m])m=l;
        if(r<heapD.length&&heapD[r]<heapD[m])m=r;
        if(m===i)break;
        var td=heapD[m];heapD[m]=heapD[i];heapD[i]=td;
        var tv=heapV[m];heapV[m]=heapV[i];heapV[i]=tv;i=m;
      }
    }
    return [topD,topV];
  }
  while(heapD.length){
    var cur=pop(),d=cur[0],u=cur[1];
    if(d>dist[u])continue;
    if(u===t)break;
    var eu=g.E[u]||[];
    for(var j=0;j<eu.length;j++){
      var v=eu[j][0],nd=d+eu[j][1];
      if(nd<dist[v]){dist[v]=nd;prev[v]=u;push(nd,v);}
    }
  }
  if(prev[t]<0)return null;
  var path=[],c=t;
  while(c>=0){path.unshift({x:g.N[c].x,z:g.N[c].z});if(c===s)break;c=prev[c];}
  return path;
}
/* follow a highway polyline run between nearest points */
function highwayRoute22(runs,px,pz,tx,tz){
  var best=null;
  (runs||[]).forEach(function(run){
    if(!run||run.length<2)return;
    var bi=0,bj=0,bdI=1e18,bdJ=1e18;
    run.forEach(function(p,i){
      var di=Math.hypot(p[0]-px,p[1]-pz);
      if(di<bdI){bdI=di;bi=i;}
      var dj=Math.hypot(p[0]-tx,p[1]-tz);
      if(dj<bdJ){bdJ=dj;bj=i;}
    });
    var along=0,lo=Math.min(bi,bj),hi=Math.max(bi,bj);
    for(var i=lo+1;i<=hi;i++)
      along+=Math.hypot(run[i][0]-run[i-1][0],run[i][1]-run[i-1][1]);
    var cost=bdI+bdJ+along;
    if(!best||cost<best.cost)
      best={cost:cost,run:run,bi:bi,bj:bj};
  });
  if(!best)return null;
  var pts=[{x:px,z:pz}];
  var step=best.bj>=best.bi?1:-1;
  for(var i=best.bi;;i+=step){
    pts.push({x:best.run[i][0],z:best.run[i][1]});
    if(i===best.bj)break;
  }
  pts.push({x:tx,z:tz});
  return pts;
}
diag.pure={fmtClock22:fmtClock22,clockAdvance22:clockAdvance22,
  signedDiff22:signedDiff22,clockWriteAccepted22:clockWriteAccepted22,
  etaMins22:etaMins22,fare22:fare22,routeLength22:routeLength22,
  maxSegment22:maxSegment22,pointAlong22:pointAlong22,
  remainingLength22:remainingLength22,smoothKm22:smoothKm22,
  dijkstra22:dijkstra22,highwayRoute22:highwayRoute22};

/* ---------- CSS: own pill/trip, hide stage21 pill --------------- */
try{
  var css=document.createElement('style');
  css.textContent=
   '#gpaNavPill21,#gpaTrip21{display:none!important}'+
   '#gpaNavPill22{position:fixed;left:50%;transform:translateX(-50%);'+
     'top:64px;z-index:100008;background:rgba(10,18,28,.92);color:#fff;'+
     'border:1px solid #ffd21f;border-radius:999px;padding:7px 16px;'+
     'font:700 14px system-ui,sans-serif;display:none;'+
     'pointer-events:none;white-space:nowrap}'+
   '#gpaTrip22{position:fixed;left:50%;transform:translateX(-50%);'+
     'bottom:96px;z-index:100008;background:rgba(10,18,28,.94);'+
     'color:#fff;border:1px solid #ffd21f;border-radius:999px;'+
     'padding:8px 18px;font:700 14px system-ui,sans-serif;'+
     'display:none;pointer-events:none;white-space:nowrap}';
  document.head.appendChild(css);diag.css=true;
}catch(e){diag.cssErr=String(e);}

/* ---------- clock: single authority + text normalization -------- */
var clock22={obj:null,value:null,last:0};
function canonicalClock22(){
  if(clock22.value==null){
    try{if(typeof S!=='undefined'&&S&&S.gameMin!=null)
      return fmtClock22(S.gameMin);}catch(e){}
    return null;
  }
  return fmtClock22(clock22.value);
}
function normalizeClockText22(v){
  try{
    if(typeof v!=='string')return v;
    var txt=canonicalClock22();if(!txt)return v;
    var t=v.trim();
    if(/^\d{1,2}:\d{2}\s*(AM|PM)$/.test(t))return txt;
    var m=t.match(/^([A-Za-z ]+) • \d{1,2}:\d{2} [AP]M$/);
    if(m)return m[1]+' • '+txt;
  }catch(e){}
  return v;
}
function guardClockEl22(el){
  try{
    if(!el||el._gpaClock22)return;
    var desc=Object.getOwnPropertyDescriptor(Node.prototype,'textContent');
    if(!desc||!desc.get||!desc.set)return;
    el._gpaClock22=true;
    Object.defineProperty(el,'textContent',{
      configurable:true,
      get:function(){return desc.get.call(el);},
      set:function(v){desc.set.call(el,normalizeClockText22(v));}
    });
    diag.clockElGuarded22=(diag.clockElGuarded22||0)+1;
  }catch(e){diag.clockElErr=String(e);}
}
function hookClock22(){
  try{
    if(typeof S==='undefined'||!S||S.gameMin==null)return;
    if(clock22.obj===S)return;
    var incoming=S.gameMin;
    if(clock22.value==null||
       Math.abs(signedDiff22(incoming,Math.floor(clock22.value)))>10)
      clock22.value=((incoming%1440)+1440)%1440;
    clock22.obj=S;clock22.last=Date.now();
    Object.defineProperty(S,'gameMin',{
      configurable:true,enumerable:true,
      get:function(){return Math.floor(clock22.value)%1440;},
      set:function(v){
        var cur=Math.floor(clock22.value)%1440;
        var explicit=!!window.__gpaClockJump;
        if(clockWriteAccepted22(cur,v,explicit)){
          window.__gpaClockJump=false;
          clock22.value=((v%1440)+1440)%1440;
          clock22.last=Date.now();
          diag.clockJump22=(diag.clockJump22||0)+1;
        }
      }
    });
    diag.clockHooked22=true;
  }catch(e){diag.clockHookErr=String(e);}
}
setInterval(function(){
  try{
    hookClock22();
    guardClockEl22($('hudClock'));guardClockEl22($('toast'));
    if(clock22.value==null)return;
    var now=Date.now();
    var adv=clockAdvance22(clock22.value,now-clock22.last);
    clock22.value=adv.value;clock22.last=now;
    if(adv.day)try{if(S)S.gameDay=(S.gameDay||0)+adv.day;}catch(e){}
    var txt=fmtClock22(clock22.value);
    if(diag.clock22!==txt){
      diag.clock22=txt;
      var hc=$('hudClock');if(hc)hc.textContent=txt;
      try{if(typeof updateSky==='function')updateSky();}catch(e){}
    }
    /* normalize any other clock leaf (profile HUD etc.) */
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
},200);

/* ---------- route: grid nearest + early-exit Dijkstra ----------- */
var graphIdx22={g:null,n:0,grid:null,cell:60};
function buildGraphIdx22(g){
  if(graphIdx22.g===g&&graphIdx22.n===g.N.length&&graphIdx22.grid)
    return graphIdx22;
  var grid=new Map(),cell=graphIdx22.cell;
  for(var i=0;i<g.N.length;i++){
    var k=Math.floor(g.N[i].x/cell)+','+Math.floor(g.N[i].z/cell);
    var a=grid.get(k);if(!a){a=[];grid.set(k,a);}
    a.push(i);
  }
  graphIdx22={g:g,n:g.N.length,grid:grid,cell:cell};
  diag.graphNodes22=g.N.length;
  return graphIdx22;
}
function nearestNode22(g,x,z){
  var idx=buildGraphIdx22(g),cell=idx.cell;
  var cx=Math.floor(x/cell),cz=Math.floor(z/cell);
  var best=-1,bd=1e18;
  for(var r=0;r<=40;r++){
    for(var gx=cx-r;gx<=cx+r;gx++)
      for(var gz=cz-r;gz<=cz+r;gz++){
        if(Math.max(Math.abs(gx-cx),Math.abs(gz-cz))!==r)continue;
        var a=idx.grid.get(gx+','+gz);if(!a)continue;
        for(var j=0;j<a.length;j++){
          var dx=g.N[a[j]].x-x,dz=g.N[a[j]].z-z,d=dx*dx+dz*dz;
          if(d<bd){bd=d;best=a[j];}
        }
      }
    if(best>=0&&r*cell>Math.sqrt(bd))break;
  }
  if(best<0){ /* far outside grid coverage: linear fallback */
    for(var i=0;i<g.N.length;i++){
      var dx2=g.N[i].x-x,dz2=g.N[i].z-z,d2=dx2*dx2+dz2*dz2;
      if(d2<bd){bd=d2;best=i;}
    }
  }
  return best;
}
var route22={key:'',pts:null,source:null};
function cleanPts22(pts){
  var out=[pts[0]];
  for(var i=1;i<pts.length;i++)
    if(Math.hypot(pts[i].x-out[out.length-1].x,
                  pts[i].z-out[out.length-1].z)>1.5)out.push(pts[i]);
  return out.length>=2?out:pts;
}
function roadRoute22(tx,tz){
  try{
    if(typeof player==='undefined'||!player)return null;
    var px=player.position.x,pz=player.position.z;
    var gn=(window._graph&&window._graph.N)?window._graph.N.length:0;
    var key=Math.round(px/80)+','+Math.round(pz/80)+'->'+
            Math.round(tx)+','+Math.round(tz)+'|'+gn;
    if(route22.key===key&&route22.pts)return route22.pts;
    var pts=null,source=null;
    if(window._graph&&window._graph.N&&window._graph.N.length>100){
      var g=window._graph;
      var s=nearestNode22(g,px,pz),t=nearestNode22(g,tx,tz);
      var path=dijkstra22(g,s,t);
      if(path&&path.length>=1){
        pts=cleanPts22([{x:px,z:pz}].concat(path,[{x:tx,z:tz}]));
        /* one huge segment + almost no nodes = disconnected
           fallback, not a road route: use the highway instead */
        if(maxSegment22(pts)>420&&pts.length<8)pts=null;
        else source='graph';
      }
    }
    if(!pts&&window.ROADS_NEW&&window.ROADS_NEW.highways){
      var hw=highwayRoute22(window.ROADS_NEW.highways,px,pz,tx,tz);
      if(hw&&hw.length>=2){pts=cleanPts22(hw);source='highway';}
    }
    if(!pts){diag.routeWaiting22='no-route';return null;}
    route22={key:key,pts:pts,source:source};
    diag.routePts22=pts.length;diag.routeSource22=source;
    diag.routeWaiting22=null;
    return pts;
  }catch(e){diag.routeErr=String(e);return null;}
}
diag.roadRoute22=roadRoute22;
function anchorOf22(x,z){
  var sea=seaPoint22(),mz=mazar22();
  var ds=Math.hypot(x-sea.x,z-sea.z),dm=Math.hypot(x-mz.x,z-mz.z);
  if(ds<90&&ds<=dm)return 'Sea View';
  if(dm<110)return 'Mazar-e-Quaid';
  return null;
}
function canonicalKm22(x,z){
  try{
    if(typeof player==='undefined'||!player)return 2.7;
    var a=anchorOf22(player.position.x,player.position.z),
        b=anchorOf22(x,z);
    if(a&&b&&a!==b)return 2.7;
    if(a&&b&&a===b)return 0.5;
    var pts=roadRoute22(x,z);
    if(pts&&pts.length>1)
      return Math.max(0.5,Math.round(routeLength22(pts)*0.05*10)/10);
    return Math.max(0.5,Math.round(
      Math.hypot(x-player.position.x,z-player.position.z)*0.05*1.18*10)/10);
  }catch(e){return 2.7;}
}
diag.km22fn=canonicalKm22;
var destFreeze22={key:'',totalKm:null,totalLen:0,shownKm:null,px:0,pz:0};
function destKm22(){
  if(typeof dest==='undefined'||!dest||
     typeof player==='undefined'||!player)return null;
  var pts=roadRoute22(dest.x,dest.z);
  if(!pts)return null;
  var key=Math.round(dest.x)+','+Math.round(dest.z);
  var teleported=Math.hypot(player.position.x-destFreeze22.px,
                            player.position.z-destFreeze22.pz)>320;
  if(destFreeze22.key!==key||destFreeze22.totalKm==null||teleported){
    destFreeze22={key:key,totalKm:canonicalKm22(dest.x,dest.z),
      totalLen:Math.max(1,routeLength22(pts)),shownKm:null,
      px:player.position.x,pz:player.position.z};
  }
  destFreeze22.px=player.position.x;destFreeze22.pz=player.position.z;
  var rem=remainingLength22(pts,player.position.x,player.position.z);
  var target=Math.max(0.1,Math.min(destFreeze22.totalKm,
    Math.round(destFreeze22.totalKm*
      Math.max(0,Math.min(1,rem/destFreeze22.totalLen))*10)/10));
  destFreeze22.shownKm=smoothKm22(destFreeze22.shownKm,target);
  return {km:destFreeze22.shownKm,totalKm:destFreeze22.totalKm,pts:pts};
}
diag.destKm22=destKm22;

/* ribbon + pin in 3D */
function ribbonGeo22(pts,width,lift){
  var pos=[],idx=[];
  for(var i=0;i<pts.length;i++){
    var a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)];
    var dx=b.x-a.x,dz=b.z-a.z,L=Math.hypot(dx,dz)||1;
    dx/=L;dz/=L;
    var nx=-dz*width,nz=dx*width;
    var y=surf22(pts[i].x,pts[i].z)+lift;
    pos.push(pts[i].x+nx,y,pts[i].z+nz,pts[i].x-nx,y,pts[i].z-nz);
    if(i>0){var k=(i-1)*2;idx.push(k,k+1,k+2,k+1,k+3,k+2);}
  }
  var g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setIndex(idx);
  return g;
}
var routeGroup22=null,routeBuiltKey22='';
function hideOldRoute22(){
  try{
    if(typeof scene==='undefined'||!scene)return;
    ['gpa-route21','gpa-route20','gpa-route19'].forEach(function(n){
      var g=scene.getObjectByName(n);if(g)g.visible=false;});
  }catch(e){}
}
function applyRoute22(){
  try{
    hideOldRoute22();
    if(typeof dest==='undefined'||!dest||
       typeof player==='undefined'||!player){
      if(routeGroup22)routeGroup22.visible=false;
      return null;
    }
    var info=destKm22();
    if(!info){
      if(routeGroup22)routeGroup22.visible=false;
      return null;
    }
    var pts=info.pts;
    try{routeCache=pts;}catch(e){}
    if(typeof THREE==='undefined'||typeof scene==='undefined'||!scene)
      return pts;
    var key=route22.key+'|'+pts.length;
    if(routeGroup22&&routeBuiltKey22===key){
      routeGroup22.visible=true;return pts;
    }
    if(routeGroup22){
      scene.remove(routeGroup22);
      routeGroup22.traverse(function(o){
        if(o.geometry)o.geometry.dispose();
        if(o.material)o.material.dispose();
      });
    }
    routeGroup22=new THREE.Group();
    routeGroup22.name='gpa-route22';
    var casing=new THREE.Mesh(ribbonGeo22(pts,1.05,0.34),
      new THREE.MeshBasicMaterial({color:0x111827,side:THREE.DoubleSide,
        depthTest:false,transparent:true,opacity:0.85}));
    casing.renderOrder=997;casing.frustumCulled=false;
    var line=new THREE.Mesh(ribbonGeo22(pts,0.72,0.41),
      new THREE.MeshBasicMaterial({color:0xffd21f,side:THREE.DoubleSide,
        depthTest:false}));
    line.renderOrder=998;line.frustumCulled=false;
    routeGroup22.add(casing);routeGroup22.add(line);
    var beam=new THREE.Mesh(
      new THREE.CylinderGeometry(0.55,0.55,26,10,1,true),
      new THREE.MeshBasicMaterial({color:0xdc2626,transparent:true,
        opacity:0.55,side:THREE.DoubleSide,depthTest:false}));
    beam.position.set(dest.x,surf22(dest.x,dest.z)+13,dest.z);
    beam.renderOrder=999;beam.frustumCulled=false;
    routeGroup22.add(beam);
    var pin=new THREE.Mesh(new THREE.SphereGeometry(1.15,12,10),
      new THREE.MeshBasicMaterial({color:0xdc2626,depthTest:false}));
    pin.position.set(dest.x,surf22(dest.x,dest.z)+2.2,dest.z);
    pin.renderOrder=999;pin.frustumCulled=false;
    routeGroup22.add(pin);
    scene.add(routeGroup22);
    routeBuiltKey22=key;
    diag.routeBuilt22=(diag.routeBuilt22||0)+1;
    return pts;
  }catch(e){diag.ribbonErr=String(e);return null;}
}
diag.applyRoute22=applyRoute22;
try{
  if(typeof updateRoute==='function'&&!updateRoute._stage22){
    var ur22=function(){return applyRoute22();};
    ur22._stage22=true;updateRoute=ur22;window.updateRoute=ur22;
    diag.updateRouteWrapped=true;
  }
  if(typeof setDest==='function'&&!setDest._stage22){
    var _sd22=setDest;
    var sd22=function(x,z,name){
      route22={key:'',pts:null,source:null};routeBuiltKey22='';
      destFreeze22={key:'',totalKm:null,totalLen:0,shownKm:null,px:0,pz:0};
      var r=_sd22(x,z,name);
      applyRoute22();
      if(mapOpen()&&typeof drawMap==='function')drawMap();
      return r;
    };
    sd22._stage22=true;setDest=sd22;window.setDest=sd22;
    diag.setDestWrapped=true;
  }
  if(typeof clearDest==='function'&&!clearDest._stage22){
    var _cd22=clearDest;
    var cd22=function(){
      var r=_cd22.apply(this,arguments);
      if(routeGroup22)routeGroup22.visible=false;
      route22={key:'',pts:null,source:null};routeBuiltKey22='';
      destFreeze22={key:'',totalKm:null,totalLen:0,shownKm:null,px:0,pz:0};
      return r;
    };
    cd22._stage22=true;clearDest=cd22;window.clearDest=cd22;
    diag.clearDestWrapped=true;
  }
}catch(e){diag.urErr=String(e);}

/* one pill22 */
var pill22El=null;
setInterval(function(){
  try{
    if(!pill22El||!pill22El.parentNode){
      pill22El=document.createElement('div');pill22El.id='gpaNavPill22';
      document.body.appendChild(pill22El);
    }
    ['gpaNavPill21','gpaNavPill20','navHint'].forEach(function(id){
      var el=$(id);if(el)el.style.display='none';});
    if(typeof dest==='undefined'||!dest||
       typeof player==='undefined'||!player){
      pill22El.style.display='none';
      if(routeGroup22)routeGroup22.visible=false;
      return;
    }
    var pts=applyRoute22();
    var name=String(dest.name||dest.n||'Destination');
    if(!pts){
      pill22El.textContent='🧭 '+name+' — road route loading…';
      pill22El.style.display=mapOpen()?'none':'block';
      return;
    }
    var info=destKm22();
    var km=info?info.km:canonicalKm22(dest.x,dest.z);
    try{dest.km=km;}catch(e){}
    var want='🧭 '+name+' • '+km.toFixed(1)+' km • ~'+
             etaMins22(km)+' min';
    if(pill22El.textContent!==want)pill22El.textContent=want;
    pill22El.style.display=mapOpen()?'none':'block';
    diag.pillKm22=km;
  }catch(e){diag.pillErr=String(e);}
},350);

/* map + minimap: route22 on top of stage21 drawing */
function drawRouteCanvas22(c,W,H,project){
  try{
    if(typeof dest==='undefined'||!dest||
       typeof player==='undefined'||!player)return;
    var pts=roadRoute22(dest.x,dest.z);
    if(!pts)return;
    /* cover any stale stage21 "loading" banner */
    c.fillStyle='rgba(10,18,28,.92)';
    c.fillRect(W/2-110,10,220,26);
    c.fillStyle='#ffd21f';c.font='700 13px system-ui';
    c.textAlign='center';
    var info=destKm22();
    c.fillText('🧭 '+(info?info.km.toFixed(1):'')+' km • ~'+
      etaMins22(info?info.km:0)+' min',W/2,27);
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
    diag.mapRoute22=(diag.mapRoute22||0)+1;
  }catch(e){diag.mapRouteErr=String(e);}
}
try{
  if(typeof drawMap==='function'&&!drawMap._stage22){
    var _dm22=drawMap;
    var dm22=function(){
      var r=_dm22.apply(this,arguments);
      try{
        var mc=$('mapCanvas');
        if(mc&&typeof mapWorldToScreen==='function'){
          var c=mc.getContext('2d');
          c.save();c.beginPath();c.rect(0,0,mc.width,mc.height);c.clip();
          drawRouteCanvas22(c,mc.width,mc.height,function(x,z){
            return mapWorldToScreen(x,z);});
          c.restore();
        }
      }catch(e){diag.dm22Err=String(e);}
      return r;
    };
    dm22._stage22=true;drawMap=dm22;window.drawMap=dm22;
    diag.drawMapWrapped=true;
  }
  if(typeof drawMinimap==='function'&&!drawMinimap._stage22){
    var _dmm22=drawMinimap;
    var dmm22=function(){
      var r=_dmm22.apply(this,arguments);
      try{
        var cv=$('minimap');
        if(cv&&typeof player!=='undefined'&&player){
          var c=cv.getContext('2d'),W=cv.width,H=cv.height,sc=0.30;
          var px=player.position.x,pz=player.position.z;
          c.save();c.beginPath();c.rect(0,0,W,H);c.clip();
          drawRouteCanvas22(c,W,H,function(x,z){
            return [W/2+(x-px)*sc,H/2+(z-pz)*sc];});
          c.restore();
        }
      }catch(e){diag.dmm22Err=String(e);}
      return r;
    };
    dmm22._stage22=true;drawMinimap=dmm22;window.drawMinimap=dmm22;
    diag.drawMinimapWrapped=true;
  }
}catch(e){diag.dmErr=String(e);}

/* ---------- protected cars: visible guard + offset + plates ----- */
function ownCar22(){
  try{
    if(window.__gpaStage21&&window.__gpaStage21.ownCar21)
      return window.__gpaStage21.ownCar21();
  }catch(e){}
  if(typeof vehicles3d==='undefined')return null;
  var own=null;
  vehicles3d.forEach(function(v){
    if(v.userData&&v.userData.ownedByMe&&!own)own=v;});
  return own;
}
diag.ownCar22=ownCar22;
function protectedCars22(){
  var out=[],seen=[];
  function add(v){if(v&&seen.indexOf(v)<0){seen.push(v);out.push(v);}}
  add(ownCar22());
  try{if(window._fortunerPreview)add(window._fortunerPreview.car);}catch(e){}
  if(driving())add(inVehicle);
  if(typeof vehicles3d!=='undefined')
    vehicles3d.forEach(function(v){
      if(v.userData&&v.userData.isFortunerGLB)add(v);});
  return out;
}
function guardVisible22(o){
  try{
    if(!o||o._gpaVis22)return;
    if(o.userData&&o.userData.gpaBeam21)return;
    var val=true;
    o._gpaVis22=true;
    Object.defineProperty(o,'visible',{
      configurable:true,enumerable:true,
      get:function(){return val;},
      set:function(v){val=true;if(!v)
        diag.visGuardBlocked22=(diag.visGuardBlocked22||0)+1;}
    });
    o.frustumCulled=false;
  }catch(e){diag.visGuardErr=String(e);}
}
function plateTexture22(){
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
function ensureOffset22(car){
  var off=null;
  car.children.forEach(function(o){
    if(o.userData&&o.userData.gpaCarOffset22)off=o;});
  if(!off){
    off=new THREE.Group();
    off.name='gpa-car-offset22';
    off.userData.gpaCarOffset22=true;
    car.add(off);
  }
  car.children.slice().forEach(function(o){
    if(o===off)return;
    if(o.userData&&(o.userData.gpaBeam21||o.name==='gpa-beam21'))
      return; /* stage21 beam must stay a direct child of the car */
    off.add(o);
  });
  return off;
}
function fixCar22(car,isPreview){
  try{
    if(!car||typeof THREE==='undefined')return null;
    if(typeof scene!=='undefined'&&scene&&!car.parent){
      scene.add(car);diag.carReadded22=(diag.carReadded22||0)+1;
    }
    if(Math.abs(car.scale.x)<0.5||Math.abs(car.scale.x)>2)
      car.scale.set(1,1,1);
    var speed=Math.abs((car.userData&&car.userData.speed)||0);
    if(speed<3){car.rotation.x=0;car.rotation.z=0;}
    var off=ensureOffset22(car);
    /* plates: preview gets plate22 pair; owned car keeps the
       stage21 pair (remove plate22 then, never four plates) */
    var plates21=0,plates22=[];
    car.traverse(function(o){
      if(o.userData&&o.userData.gpaPlate21)plates21++;
      if(o.userData&&o.userData.gpaPlate22)plates22.push(o);
    });
    if(isPreview&&plates22.length!==2){
      plates22.forEach(function(o){if(o.parent)o.parent.remove(o);});
      var L=(car.userData&&car.userData.L)||5.09;
      var tex=plateTexture22();
      [1,-1].forEach(function(side){
        var plate=new THREE.Mesh(
          new THREE.PlaneGeometry(1.0,0.27),
          new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide}));
        plate.position.set(0,0.55,side*(L/2+0.13));
        if(side<0)plate.rotation.y=Math.PI;
        plate.renderOrder=999;plate.frustumCulled=false;
        plate.userData.gpaPlate22=true;
        off.add(plate);
      });
      diag.previewPlates22='two GPA 786 plates on preview';
    }else if(!isPreview&&plates21>=2&&plates22.length){
      plates22.forEach(function(o){if(o.parent)o.parent.remove(o);});
      diag.dupPlatesRemoved22=(diag.dupPlatesRemoved22||0)+plates22.length;
    }
    /* visible guard on car + every descendant except beam subtree */
    guardVisible22(car);
    car.traverse(function(o){
      var p=o,inBeam=false;
      while(p){if(p.userData&&p.userData.gpaBeam21){inBeam=true;break;}
        p=p.parent;}
      if(!inBeam)guardVisible22(o);
      o.frustumCulled=false;
    });
    /* grounding via offset group: tyres on visual surface even
       while base animate lerps car y to groundH */
    var bb=new THREE.Box3(),tmp=new THREE.Box3(),any=false;
    off.traverse(function(o){
      if(!o.isMesh||!o.geometry)return;
      if(o.userData&&(o.userData.gpaPlate21||o.userData.gpaPlate22))
        return;
      if(o.material&&o.material.transparent)return;
      tmp.setFromObject(o);
      if(isFinite(tmp.min.y)){bb.union(tmp);any=true;}
    });
    if(any&&isFinite(bb.min.y)){
      var localBottom=bb.min.y-car.position.y-off.position.y;
      var sy=surf22(car.position.x,car.position.z);
      var want=sy+0.01-car.position.y-localBottom;
      want=Math.max(-0.6,Math.min(1.6,want));
      if(Math.abs(off.position.y-want)>0.02){
        off.position.y=want;
        diag.carOffset22=(diag.carOffset22||0)+1;
      }
      car.children.forEach(function(o){
        if(o.userData&&o.userData.gpaBeam21)o.position.y=off.position.y;});
      diag.fortuner22={
        type:car.userData&&car.userData.type,
        preview:!!isPreview,inScene:!!car.parent,
        bottom:Math.round((car.position.y+off.position.y+localBottom)*100)/100,
        surf:Math.round(sy*100)/100,
        height:Math.round((bb.max.y-bb.min.y)*100)/100};
    }
    return car;
  }catch(e){diag.carErr=String(e);return null;}
}
diag.fixCar22=fixCar22;
function fixProtected22(){
  try{
    var preview=null;
    try{if(window._fortunerPreview)preview=window._fortunerPreview.car;}
    catch(e){}
    protectedCars22().forEach(function(car){
      fixCar22(car,car===preview);});
  }catch(e){diag.protectErr=String(e);}
}
setInterval(fixProtected22,400);
try{
  if(typeof window.previewFortuner==='function'&&
     !window.previewFortuner._stage22){
    var _pf22=window.previewFortuner;
    var pf22=function(){
      var r=_pf22.apply(this,arguments);
      fixProtected22();
      setTimeout(fixProtected22,250);
      return r;
    };
    pf22._stage22=true;window.previewFortuner=pf22;
    diag.previewWrapped=true;
  }
  if(typeof window.buyFortunerFromPreview==='function'&&
     !window.buyFortunerFromPreview._stage22){
    var _bf22=window.buyFortunerFromPreview;
    var bf22=function(){
      var r=_bf22.apply(this,arguments);
      fixProtected22();
      setTimeout(fixProtected22,300);
      return r;
    };
    bf22._stage22=true;window.buyFortunerFromPreview=bf22;
    diag.buyPreviewWrapped=true;
  }
}catch(e){diag.previewWrapErr=String(e);}

/* ---------- player offset + exit seating + camera clamp --------- */
var playerOff22=null;
function ensurePlayerOffset22(){
  try{
    if(typeof player==='undefined'||!player||
       typeof THREE==='undefined')return null;
    if(!playerOff22||playerOff22.parent!==player){
      playerOff22=null;
      player.children.forEach(function(o){
        if(o.userData&&o.userData.gpaPlayerOffset22)playerOff22=o;});
      if(!playerOff22){
        playerOff22=new THREE.Group();
        playerOff22.name='gpa-player-offset22';
        playerOff22.userData.gpaPlayerOffset22=true;
        player.add(playerOff22);
      }
    }
    var shadow=(typeof playerParts!=='undefined'&&playerParts)?
      playerParts.shadow:null;
    var sprite=(typeof playerParts!=='undefined'&&playerParts)?
      playerParts.nameSprite:null;
    player.children.slice().forEach(function(o){
      if(o===playerOff22||o===shadow||o===sprite)return;
      if(typeof gunMesh!=='undefined'&&o===gunMesh)return;
      playerOff22.add(o);
    });
    return playerOff22;
  }catch(e){diag.playerOffErr=String(e);return null;}
}
function playerGround22(){
  try{
    if(typeof player==='undefined'||!player||driving()||
       window._burjRide||trip22||arrivalHold22)return;
    var off=ensurePlayerOffset22();if(!off)return;
    var w=null;
    try{if(typeof waterAt==='function')
      w=waterAt(player.position.x,player.position.z);}catch(e){}
    var vyv=0;try{vyv=(typeof vy!=='undefined')?vy:0;}catch(e){}
    if(typeof THREE!=='undefined'){
      var bb=new THREE.Box3().setFromObject(off);
      if(isFinite(bb.min.y)){
        var localBottom=bb.min.y-player.position.y-off.position.y;
        var base=-localBottom; /* feet exactly at player origin */
        var gh=ground22(player.position.x,player.position.z);
        var sy=surf22(player.position.x,player.position.z);
        var onGround=!w&&vyv<=0.1&&player.position.y<=gh+0.2;
        var want=base+(onGround?Math.max(0,sy-gh):0);
        want=Math.max(-0.2,Math.min(1.4,want));
        if(Math.abs(off.position.y-want)>0.02){
          off.position.y=want;
          diag.playerOffset22=(diag.playerOffset22||0)+1;
        }
        diag.playerBottom22=Math.round(
          (player.position.y+off.position.y+localBottom)*100)/100;
        diag.playerSurf22=Math.round(sy*100)/100;
      }
    }
    var fp=(typeof camMode!=='undefined'&&camMode===1);
    if(!fp)player.visible=true;
  }catch(e){diag.playerGroundErr=String(e);}
}
diag.playerGround22=playerGround22;
setInterval(playerGround22,160);
function seatCamera22(){
  try{
    if(typeof camera==='undefined'||!camera||
       typeof player==='undefined'||!player||driving())return;
    if(typeof camMode!=='undefined'&&camMode===1)return;
    var yawv=(typeof yaw!=='undefined')?yaw:player.rotation.y;
    var sy=surf22(player.position.x,player.position.z);
    camera.position.set(
      player.position.x-Math.sin(yawv)*9,
      Math.max(sy+3.6,player.position.y+3.6),
      player.position.z-Math.cos(yawv)*9);
    camera.lookAt(player.position.x,player.position.y+1.05,
                  player.position.z);
    diag.cameraSeated22=(diag.cameraSeated22||0)+1;
  }catch(e){diag.cameraSeatErr=String(e);}
}
function guardCamera22(){
  try{
    if(typeof camera==='undefined'||!camera||camera._gpaCam22)return;
    camera._gpaCam22=true;
    if(camera.near>0.1){camera.near=0.1;camera.updateProjectionMatrix();}
    var pos=camera.position,val=pos.y;
    Object.defineProperty(pos,'y',{
      configurable:true,enumerable:true,
      get:function(){return val;},
      set:function(v){
        val=v;
        try{
          if(!window._burjRide&&isFinite(pos.x)&&isFinite(pos.z)){
            var minY=surf22(pos.x,pos.z)+1.7;
            if(val<minY){
              val=minY;
              diag.cameraClamped22=(diag.cameraClamped22||0)+1;
            }
          }
        }catch(e){}
      }
    });
    diag.cameraGuarded22=true;
  }catch(e){diag.cameraGuardErr=String(e);}
}
setInterval(guardCamera22,500);
try{
  if(typeof exitVehicle==='function'&&!exitVehicle._stage22){
    var _ev22=exitVehicle;
    var ev22=function(){
      var r=_ev22.apply(this,arguments);
      try{
        if(typeof player!=='undefined'&&player&&!driving()){
          player.visible=true;
          player.position.y=surf22(player.position.x,player.position.z);
          playerGround22();seatCamera22();
          setTimeout(function(){playerGround22();seatCamera22();},90);
          setTimeout(playerGround22,280);
          diag.exitSeated22=(diag.exitSeated22||0)+1;
        }
      }catch(e){diag.exitSeatErr=String(e);}
      return r;
    };
    ev22._stage22=true;exitVehicle=ev22;window.exitVehicle=ev22;
    diag.exitVehicleWrapped=true;
  }
  if(typeof enterVehicle==='function'&&!enterVehicle._stage22){
    var _en22=enterVehicle;
    var en22=function(){
      var r=_en22.apply(this,arguments);
      if(driving())fixCar22(inVehicle,false);
      return r;
    };
    en22._stage22=true;enterVehicle=en22;window.enterVehicle=en22;
    diag.enterVehicleWrapped=true;
  }
  if(typeof toggleCamView==='function'&&!toggleCamView._stage22){
    var _tc22=toggleCamView;
    var tc22=function(){
      var r=_tc22.apply(this,arguments);
      playerGround22();
      if(!(typeof camMode!=='undefined'&&camMode===1)&&!driving()){
        if(typeof player!=='undefined'&&player)player.visible=true;
        seatCamera22();
      }
      return r;
    };
    tc22._stage22=true;toggleCamView=tc22;window.toggleCamView=tc22;
    diag.toggleCamWrapped=true;
  }
}catch(e){diag.tcErr=String(e);}

/* ---------- taxi: route first, charge quote, visible drive ------ */
var trip22=null,arrivalHold22=null;
function tripPill22(txt){
  var el=$('gpaTrip22');
  if(!el){
    el=document.createElement('div');el.id='gpaTrip22';
    document.body.appendChild(el);
  }
  if(txt){el.textContent=txt;el.style.display='block';}
  else el.style.display='none';
}
function buildTaxi22(){
  var g=new THREE.Group();g.name='gpa-taxi22';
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
  g.userData={type:'Taxi',L:4.5,W:1.85,speed:0,gpaTaxi22:true};
  return g;
}
window.__gpaLocalTrip=function(place,rate,mode,quote){
  try{
    if(window.__gpaLocalTripActive||trip22||
       (typeof S!=='undefined'&&S&&S.trip)){
      toastSafe('Already travelling — wait for arrival');return;
    }
    if(typeof player==='undefined'||!player||
       typeof S==='undefined'||!S)return;
    var isSea=(place==='Sea View');
    var pos=isSea?seaPoint22():mazar22();
    var km=(quote&&quote.km!=null)?quote.km:canonicalKm22(pos.x,pos.z);
    var fare=(quote&&quote.fare!=null)?quote.fare:fare22(km,rate);
    if(Math.hypot(player.position.x-pos.x,player.position.z-pos.z)<8){
      toastSafe('You are already at '+place+' ('+km.toFixed(1)+' km)');
      return;
    }
    if(S.cash+S.bank<fare){
      toastSafe('Not enough money — fare Rs '+fare);return;
    }
    var destX=pos.x,destZ=isSea?pos.z-2:pos.z;
    /* route BEFORE charging: never charge for a teleport */
    route22={key:'',pts:null,source:null};
    var pts=roadRoute22(destX,destZ);
    if(!pts){
      tripPill22('🚕 Finding road route to '+place+'…');
      var tries=0;
      var wait=setInterval(function(){
        tries++;
        route22={key:'',pts:null,source:null};
        var p2=roadRoute22(destX,destZ);
        if(p2){
          clearInterval(wait);tripPill22(null);
          window.__gpaLocalTrip(place,rate,mode,{km:km,fare:fare});
        }else if(tries>40){
          clearInterval(wait);tripPill22(null);
          toastSafe('Road route not ready — no fare charged, try again');
          diag.taxiNoRoute22=place;
        }
      },500);
      return;
    }
    var pay=Math.min(S.cash,fare);S.cash-=pay;S.bank-=(fare-pay);
    window.__gpaLocalTripActive={place:place,fare:fare,km:km,mode:mode};
    diag.quoteCharged22=fare;diag.quoteKm22=km;
    diag.taxiRouteSource22=route22.source;
    var ib=$('interact');if(ib)ib.style.display='none';
    var f=$('fullMap');if(f)f.classList.remove('open');
    var mp=$('mapPlaces');if(mp)mp.style.display='none';
    if(typeof closePanel==='function')closePanel();
    if(driving()&&typeof exitVehicle==='function')exitVehicle();
    var total=Math.max(1,routeLength22(pts));
    var durMs=Math.min(16000,Math.max(6000,total/28*1000));
    var taxi=null;
    if(typeof THREE!=='undefined'&&typeof scene!=='undefined'&&scene){
      taxi=buildTaxi22();
      var start=pointAlong22(pts,0);
      taxi.position.set(start.x,surf22(start.x,start.z),start.z);
      taxi.rotation.y=start.yaw;
      taxi.visible=true;
      scene.add(taxi);
    }
    trip22={place:place,mode:mode,km:km,fare:fare,pts:pts,total:total,
      start:Date.now(),dur:durMs,taxi:taxi,destX:destX,destZ:destZ,
      isSea:isSea,gameMins:etaMins22(km)};
    player.visible=false;
    toastSafe(mode+' to '+place+' — '+km.toFixed(1)+
      ' km, fare Rs '+fare);
    tripPill22('🚕 '+mode+' → '+place+' • 0%');
    if(typeof updateHUD==='function')updateHUD();
    if(typeof persist==='function')persist();
    diag.tripStarted22={place:place,pts:pts.length,
      total:Math.round(total),fare:fare,km:km,source:route22.source};
  }catch(e){
    window.__gpaLocalTripActive=null;trip22=null;
    tripPill22(null);diag.localErr=String(e);
  }
};
diag.localTrip22=true;
setInterval(function(){
  try{
    if(arrivalHold22){
      var moving=false;
      try{moving=(typeof joyVec!=='undefined'&&
        Math.hypot(joyVec.x,joyVec.y)>0.25)||
        (typeof keys!=='undefined'&&
         (keys.KeyW||keys.KeyA||keys.KeyS||keys.KeyD));}catch(e){}
      if(moving||Date.now()>arrivalHold22.until){
        arrivalHold22=null;
      }else if(typeof player!=='undefined'&&player&&!driving()){
        var a=arrivalHold22;
        if(Math.hypot(player.position.x-a.x,player.position.z-a.z)>1.5){
          player.position.x=a.x;player.position.z=a.z;
          diag.arrivalReheld22=(diag.arrivalReheld22||0)+1;
        }
        player.position.y=Math.max(player.position.y,a.y);
        player.visible=true;
        try{yaw=a.yaw;}catch(e){}
        player.rotation.y=a.yaw;
        playerGround22();
        if(typeof camera!=='undefined'&&camera){
          camera.position.set(a.x-Math.sin(a.yaw)*13,
            Math.max(a.y+5.2,surf22(a.x,a.z)+5.2),
            a.z-Math.cos(a.yaw)*13);
          camera.lookAt(a.x+Math.sin(a.yaw)*30,a.y+0.8,
            a.z+Math.cos(a.yaw)*30);
        }
      }
    }
    if(!trip22)return;
    var t=trip22,now=Date.now();
    var p=Math.min(1,(now-t.start)/t.dur);
    var eased=p<0.5?2*p*p:1-Math.pow(-2*p+2,2)/2;
    var at=pointAlong22(t.pts,eased*t.total);
    if(t.taxi){
      t.taxi.position.set(at.x,surf22(at.x,at.z),at.z);
      t.taxi.rotation.y=at.yaw;
      t.taxi.visible=true;
    }
    if(typeof player!=='undefined'&&player){
      player.position.x=at.x;player.position.z=at.z;
      player.position.y=surf22(at.x,at.z)+0.6;
      player.visible=false;
    }
    if(typeof camera!=='undefined'&&camera){
      camera.position.set(at.x-Math.sin(at.yaw)*15,
        surf22(at.x,at.z)+6.5,at.z-Math.cos(at.yaw)*15);
      camera.lookAt(at.x+Math.sin(at.yaw)*18,
        surf22(at.x,at.z)+1.2,at.z+Math.cos(at.yaw)*18);
    }
    tripPill22('🚕 '+t.mode+' → '+t.place+' • '+
      Math.round(p*100)+'% • '+t.km.toFixed(1)+' km');
    diag.tripProgress22=Math.round(p*100);
    if(p<1)return;
    var faceYaw=t.isSea?0:Math.PI;
    var sideX=t.destX+3.2,sideZ=t.destZ,sideChosen=false;
    [[3.2,0],[-3.2,0],[0,3.4],[0,-3.4]].forEach(function(off){
      if(sideChosen)return;
      if(typeof collides==='function'&&
         collides(t.destX+off[0],t.destZ+off[1],null,null,player,0.55))
        return;
      sideX=t.destX+off[0];sideZ=t.destZ+off[1];sideChosen=true;
    });
    var y=Math.max(0.37,surf22(sideX,sideZ));
    if(t.taxi){
      t.taxi.position.set(t.destX,surf22(t.destX,t.destZ),t.destZ);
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
    route22={key:'',pts:null,source:null};routeBuiltKey22='';
    try{window.__gpaClockJump=true;
      S.gameMin=(S.gameMin+t.gameMins)%1440;}catch(e){}
    if(typeof updateSky==='function')updateSky();
    window.__gpaLocalTripActive=null;
    window.__gpaArrivedAt=Date.now();
    arrivalHold22={place:t.place,x:sideX,z:sideZ,y:y,yaw:faceYaw,
      until:Date.now()+3000};
    tripPill22(null);
    toastSafe('Arrived: '+t.place+' — fare Rs '+t.fare);
    if(typeof updateHUD==='function')updateHUD();
    if(typeof persist==='function')persist();
    playerGround22();
    diag.arrived22={place:t.place,x:Math.round(sideX),
      z:Math.round(sideZ),fare:t.fare};
    trip22=null;
  }catch(e){
    diag.tripErr=String(e);
    if(trip22&&Date.now()-trip22.start>trip22.dur+8000){
      window.__gpaLocalTripActive=null;trip22=null;tripPill22(null);
      if(typeof player!=='undefined'&&player)player.visible=true;
    }
  }
},50);
/* travel rows: same canonical km / fare / eta as pill + taxi */
try{
  if(typeof openTravel==='function'&&!openTravel._stage22){
    var _ot22=openTravel;
    var ot22=function(kind){
      var r=_ot22(kind);
      try{
        var pb=$('panelBody');
        if(pb&&kind!=='airport'&&typeof S!=='undefined'&&S&&
           S.city==='Karachi'&&typeof player!=='undefined'&&player){
          var sea=seaPoint22(),mz=mazar22();
          [['Sea View (Karachi)','Sea View',sea],
           ['Mazar-e-Quaid','Mazar-e-Quaid',mz]].forEach(function(row){
            var km=canonicalKm22(row[2].x,row[2].z);
            var fareT=fare22(km,40),fareB=fare22(km,5);
            var here=Math.hypot(player.position.x-row[2].x,
              player.position.z-row[2].z)<8;
            pb.querySelectorAll('.item').forEach(function(it){
              if(it.textContent.indexOf(row[0])<0)return;
              it.innerHTML='<b>'+row[0]+'</b><p>'+km.toFixed(1)+
                ' km • ~'+etaMins22(km)+' min'+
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
    ot22._stage22=true;openTravel=ot22;window.openTravel=ot22;
    diag.openTravelWrapped=true;
  }
}catch(e){diag.otErr=String(e);}

diag.ready=true;
})();
