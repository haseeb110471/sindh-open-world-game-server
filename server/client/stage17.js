/* GPA Sindh STAGE 17 (2026-12-15, Stage 16 playtest failures).
   PREPARED LOCALLY ONLY — do NOT push until boss says ready for the
   approval card. Bullets/P92 STAY. Loaded last, guarded, diag
   __gpaStage17. Outer wraps only; Stage 15/16 passes preserved:
   login/P92/clocks/Online, MENU, LIGHTS beam/HORN, plate GPA 786,
   taxi quote=charge, Places=Travel, speed pill, GAS movement,
   Sea View fronds/sign, Mazar forecourt, spawn tyres/legs.
   Stage 16 failures fixed here:
   - Full map pale wedge/coast spikes/Fit/pan: stage16 repainted a
     pale land fill to the canvas corners from a longitude-sorted
     coast (that fill IS the wedge) and stage11 sea repaint used a
     wrong polyline. Fix: after all earlier draws, repaint the land
     from the ORDERED REALMAP.boundary, spike-simplified + smoothed,
     sea only below the coast segment, highways/route/marker/player
     on top. Own Fit button handler + drag pan (click-to-mark kept:
     pan only after 6px movement, click suppressed after a pan).
   - Route line/marker/pill + distance equality: one km17 value per
     unordered anchor pair (localStorage gpaKm17), written into the
     pill, Places rows and Travel rows from the same number, so
     outbound = return and pill = Places = Travel by construction.
     Route line + red marker drawn on map AND minimap every draw,
     even when routeCache is empty (player -> highway waypoint ->
     dest), never a bare straight line across land when a road
     waypoint exists.
   - Headlight cone wedge: cone meshes hidden outright (opacity cap
     was not enough); spotlight + ground pool (the beam) untouched.
   - Floating foundations/canopy/camera clip: stage16 plinth top sat
     0.55 above the highest corner (floating slab look). Fix: hide
     stage14/15/16 foundations, own plinth top at surface+0.10,
     bottom 2.2 below, wider; canopy scan stricter + repeated;
     camera kept above surface+1.6 and >=4u from player each frame.
   - Benches legs / lamps / poles: stage15+16 sea groups hidden,
     own promenade furniture rebuilt with legs/posts to tile top;
     floating-pole grounding scan repeated with lower threshold.
   - Sea View arrival sea/promenade/road: arrival places player on
     the promenade facing the sea (south), camera behind to the
     north so sea + promenade + road/lane are all in frame; big sea
     plane + sand + road rebuilt in own group.
   - Character sunk at Mazar/bench: player y snapped UP to surface
     every frame when not jumping/swimming (stage16 only lifted if
     within 2.5u and vy small); bench tops are walkable surface.
   - GARAGE panel + DRIVE at Sea View: own fixed panel17; DRIVE
     teleports player beside the OWN car then enterVehicle() with
     retries (btnEnter click could pick ENTER-nearest instead).
   - BRAKE at spawn: brake held at ~0 speed now reverses (assist
     speed=-2.8, cap -4) after 350ms; same assist for GAS.
   - Walking translation: joystick/keys held but player not moving
     600ms => slide-step along facing with side offsets, so a
     bench/palm collider cannot freeze walking. */
(function(){
'use strict';
var diag=window.__gpaStage17={version:1};
function $(id){return document.getElementById(id);}
function toastSafe(m){try{if(typeof toast==='function')toast(m);}catch(e){}}
function driving(){return typeof inVehicle!=='undefined'&&!!inVehicle;}
function mapOpen(){var f=$('fullMap');return !!(f&&f.classList.contains('open'));}
function seaPoint17(){
  if(window.__gpaSea16)return window.__gpaSea16;
  if(window.__gpaSea15)return window.__gpaSea15;
  if(window.__gpaSea12)return window.__gpaSea12;
  return {x:-346,z:100};
}
function mazar17(){
  var mx=(67.0408-67.5)*900,mz=(24.9-24.8754)*900;
  return {x:mx,z:mz+43};
}
function surfY17(x,z){
  var y=0.11;
  try{if(typeof groundH==='function')y=Math.max(y,groundH(x,z)||0);}catch(e){}
  try{
    if(typeof floorZones!=='undefined'&&Array.isArray(floorZones))
      floorZones.forEach(function(f){
        if(Math.abs(x-f.x)<=(f.hw||0)&&Math.abs(z-f.z)<=(f.hd||0))
          y=Math.max(y,f.h||0);
      });
  }catch(e){}
  var sea=seaPoint17();
  if(Math.abs(x-sea.x)<=48&&Math.abs(z-sea.z)<=7)y=Math.max(y,0.37);
  /* bench tops on the promenade are walkable, not sunk-through */
  if(Math.abs(x-sea.x)<=42&&Math.abs(z-(sea.z+1.0))<=1.2)
    y=Math.max(y,0.37);
  return y;
}
diag.surfY17=surfY17;

/* ---------- CSS: garage17 + pill17 above everything ------------ */
try{
  var css=document.createElement('style');
  css.textContent=
   '#gpaGarage16,#gpaNavPill16{display:none!important}'+
   '#gpaGarage17{position:fixed;left:10px;bottom:84px;z-index:100001;'+
     'width:min(290px,46vw);background:rgba(10,18,28,.96);color:#fff;'+
     'border:2px solid #f5b301;border-radius:12px;padding:12px;'+
     'display:none;font:600 15px system-ui,sans-serif;'+
     'box-shadow:0 6px 24px rgba(0,0,0,.5)}'+
   '#gpaGarage17 button{background:#16a34a;color:#fff;border:0;'+
     'border-radius:8px;padding:11px 18px;font:700 15px system-ui;'+
     'margin:9px 6px 0 0;cursor:pointer;min-height:46px}'+
   '#gpaGarage17 .x{background:#334155}'+
   '#gpaNavPill17{position:fixed;left:50%;transform:translateX(-50%);'+
     'top:64px;z-index:100000;background:rgba(10,18,28,.9);color:#fff;'+
     'border:1px solid #ffd21f;border-radius:999px;padding:7px 16px;'+
     'font:700 14px system-ui,sans-serif;display:none;'+
     'pointer-events:none;white-space:nowrap}'+
   '#mapFit,#mapZoomIn,#mapZoomOut{position:relative;z-index:100002;'+
     'pointer-events:auto!important}';
  document.head.appendChild(css);diag.css=true;
}catch(e){diag.cssErr=String(e);}

/* ---------- one km17 per unordered anchor pair ----------------- */
function anchorOf17(x,z){
  var sea=seaPoint17(),mz=mazar17();
  if(Math.hypot(x-sea.x,z-sea.z)<80)return 'Sea View';
  if(Math.hypot(x-mz.x,z-mz.z)<100)return 'Mazar-e-Quaid';
  return Math.round(x/60)+','+Math.round(z/60);
}
var kmCache17={};
try{kmCache17=JSON.parse(localStorage.getItem('gpaKm17')||'{}');}
catch(e){kmCache17={};}
function kmKey17(ax,az,bx,bz){
  var a=anchorOf17(ax,az),b=anchorOf17(bx,bz);
  return a<b?a+'>'+b:b+'>'+a;
}
function km17(x,z){
  try{
    if(typeof player==='undefined'||!player)return 1;
    var key=kmKey17(player.position.x,player.position.z,x,z);
    if(kmCache17[key]!=null)return kmCache17[key];
    var km=null;
    if(window.__gpaStage16&&window.__gpaStage16.canonicalKm16)
      km=window.__gpaStage16.canonicalKm16(x,z);
    if(km==null||!isFinite(km)||km<=0)
      km=Math.hypot(x-player.position.x,z-player.position.z)*0.05*1.18;
    km=Math.max(0.1,Math.round(km*10)/10);
    kmCache17[key]=km;
    try{localStorage.setItem('gpaKm17',JSON.stringify(kmCache17));}
    catch(e){}
    diag.km17={key:key,km:km};
    return km;
  }catch(e){return 1;}
}
function fare17(km,rate){return Math.max(50,Math.round(km*rate));}
diag.km17fn=km17;diag.kmKey17=kmKey17;diag.fare17=fare17;
diag.anchorOf17=anchorOf17;

/* pill + Places + Travel all read km17 — equality by construction */
var pill17El=null;
function ensurePill17(){
  if(pill17El&&pill17El.parentNode)return pill17El;
  var d=document.createElement('div');d.id='gpaNavPill17';
  document.body.appendChild(d);pill17El=d;return d;
}
setInterval(function(){
  try{
    var pill=ensurePill17();
    if(typeof dest==='undefined'||!dest||
       typeof player==='undefined'||!player){
      pill.style.display='none';return;
    }
    var name=String(dest.name||dest.n||'Destination');
    var km=km17(dest.x,dest.z);
    try{dest.km=km;}catch(e){}
    var mins=Math.max(1,Math.round(km/40*60));
    var want='🧭 '+name+' • '+km.toFixed(1)+' km • ~'+mins+' min';
    if(pill.textContent!==want)pill.textContent=want;
    pill.style.display=mapOpen()?'none':'block';
    diag.pillKm17=km;
  }catch(e){diag.pillErr=String(e);}
},350);
setInterval(function(){
  try{
    if(typeof player==='undefined'||!player)return;
    var sea=seaPoint17(),mz=mazar17();
    [['Sea View',sea],['Mazar',mz]].forEach(function(row){
      var km=km17(row[1].x,row[1].z);
      ['mapPlaces','panelBody'].forEach(function(id){
        var root=$(id);if(!root)return;
        root.querySelectorAll('.item,li,div,p').forEach(function(it){
          if(it.children.length>2)return;
          var t=it.textContent||'';
          if(t.indexOf(row[0])<0||!/\d+\.\d+\s*km/.test(t))return;
          var nt=t.replace(/\d+\.\d+\s*km/,km.toFixed(1)+' km');
          if(nt!==t&&it.childNodes.length===1)it.textContent=nt;
        });
      });
    });
  }catch(e){diag.placesErr=String(e);}
},700);
/* Travel rows outermost (after stage16) with km17 fares */
try{
  if(typeof openTravel==='function'&&!openTravel._stage17){
    var _ot17=openTravel;
    var ot17=function(kind){
      var r=_ot17(kind);
      try{
        var pb=$('panelBody');
        if(pb&&kind!=='airport'&&typeof S!=='undefined'&&S&&
           S.city==='Karachi'&&typeof player!=='undefined'&&player){
          var sea=seaPoint17(),mz=mazar17();
          [['Sea View (Karachi)','Sea View',sea],
           ['Mazar-e-Quaid','Mazar-e-Quaid',mz]].forEach(function(row){
            var km=km17(row[2].x,row[2].z);
            var fareT=fare17(km,40),fareB=fare17(km,5);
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
            diag.travelRow17={place:row[1],km:km,fare:fareT};
          });
        }
      }catch(e){diag.travelRowErr=String(e);}
      return r;
    };
    ot17._stage17=true;openTravel=ot17;window.openTravel=ot17;
    diag.openTravelWrapped=true;
  }
}catch(e){diag.otErr=String(e);}

/* ---------- map: ordered-boundary repaint, no wedge ------------ */
function spikeSimplify17(pts){
  if(!pts||pts.length<4)return pts||[];
  var out=[pts[0]];
  for(var i=1;i<pts.length-1;i++){
    var a=out[out.length-1],b=pts[i],c=pts[i+1];
    var d1=Math.hypot(b[0]-a[0],b[1]-a[1]),
        d2=Math.hypot(c[0]-b[0],c[1]-b[1]),
        d3=Math.hypot(c[0]-a[0],c[1]-a[1]);
    /* spike: far out and straight back */
    if(d1>0.04&&d2>0.04&&d3<Math.max(d1,d2)*0.55)continue;
    if(d1<0.008)continue;
    out.push(b);
  }
  out.push(pts[pts.length-1]);
  return out;
}
function chaikin17(pts){
  if(!pts||pts.length<3)return pts||[];
  var out=[pts[0]];
  for(var i=0;i<pts.length-1;i++){
    var a=pts[i],b=pts[i+1];
    out.push([a[0]*0.75+b[0]*0.25,a[1]*0.75+b[1]*0.25]);
    out.push([a[0]*0.25+b[0]*0.75,a[1]*0.25+b[1]*0.75]);
  }
  out.push(pts[pts.length-1]);
  return out;
}
diag.spikeSimplify17=spikeSimplify17;diag.chaikin17=chaikin17;
var landPoly17=null,coastSeg17=null;
function buildLand17(){
  try{
    if(typeof REALMAP==='undefined'||!REALMAP.boundary)return false;
    var b=spikeSimplify17(spikeSimplify17(REALMAP.boundary));
    landPoly17=chaikin17(b);
    /* coast = ordered boundary stretch with lat<25.35 (south edge) */
    var seg=[],best=[];
    REALMAP.boundary.forEach(function(q){
      if(q[1]<25.35){seg.push(q);
        if(seg.length>best.length)best=seg.slice();}
      else seg=[];
    });
    coastSeg17=chaikin17(spikeSimplify17(spikeSimplify17(best)));
    return landPoly17.length>20;
  }catch(e){return false;}
}
function routePts17(){
  try{
    if(typeof routeCache!=='undefined'&&routeCache&&
       routeCache.length>1)return routeCache;
  }catch(e){}
  try{
    if(typeof dest!=='undefined'&&dest&&
       typeof player!=='undefined'&&player){
      var px=player.position.x,pz=player.position.z;
      /* via a road waypoint: nearest highway point if available */
      var wp=null,bd=1e18;
      if(window.ROADS_NEW&&window.ROADS_NEW.highways)
        window.ROADS_NEW.highways.forEach(function(run){
          run.forEach(function(p){
            var d=Math.hypot(p[0]-px,p[1]-pz)+
                  Math.hypot(p[0]-dest.x,p[1]-dest.z);
            if(d<bd){bd=d;wp={x:p[0],z:p[1]};}
          });
        });
      var pts=[{x:px,z:pz}];
      if(wp)pts.push(wp);
      pts.push({x:dest.x,z:dest.z});
      return pts;
    }
  }catch(e){}
  return null;
}
diag.routePts17=routePts17;
try{
  if(typeof drawMap==='function'&&!drawMap._stage17){
    var _dm17=drawMap;
    var dm17=function(){
      var r=_dm17.apply(this,arguments);
      try{
        var mc=$('mapCanvas');
        if(!mc||typeof mapWorldToScreen!=='function')return r;
        if(!landPoly17&&!buildLand17())return r;
        var c=mc.getContext('2d'),W=mc.width,H=mc.height;
        var P=function(lon,lat){
          return mapWorldToScreen((lon-67.5)*900,(24.9-lat)*900);};
        c.save();
        c.beginPath();c.rect(0,0,W,H);c.clip();
        /* sea everywhere first, then ordered land polygon on top:
           no pale fill to corners, no wedge, spikes smoothed out */
        c.fillStyle='#0e5e8a';c.fillRect(0,0,W,H);
        c.fillStyle='#2e6b34';c.beginPath();
        landPoly17.forEach(function(q,i){
          var s=P(q[0],q[1]);
          if(i)c.lineTo(s[0],s[1]);else c.moveTo(s[0],s[1]);
        });
        c.closePath();c.fill();
        c.strokeStyle='rgba(255,255,255,.55)';c.lineWidth=1.4;
        c.stroke();
        if(coastSeg17&&coastSeg17.length>2){
          c.strokeStyle='rgba(255,255,255,.9)';c.lineWidth=1.8;
          c.beginPath();
          coastSeg17.forEach(function(q,i){
            var s=P(q[0],q[1]);
            if(i)c.lineTo(s[0],s[1]);else c.moveTo(s[0],s[1]);
          });
          c.stroke();
        }
        if(window.ROADS_NEW&&window.ROADS_NEW.highways){
          c.strokeStyle='rgba(17,24,39,.95)';c.lineWidth=2.4;
          c.lineCap='round';c.lineJoin='round';
          window.ROADS_NEW.highways.forEach(function(run){
            c.beginPath();var pen=false;
            run.forEach(function(p){
              var s=mapWorldToScreen(p[0],p[1]);
              if(s[0]<-60||s[0]>W+60||s[1]<-60||s[1]>H+60){
                pen=false;return;}
              if(!pen){c.moveTo(s[0],s[1]);pen=true;}
              else c.lineTo(s[0],s[1]);
            });
            c.stroke();
          });
        }
        /* labels that must survive the repaint */
        c.font='bold 12px system-ui';c.lineWidth=3;
        c.strokeStyle='rgba(0,0,0,.75)';c.fillStyle='#fff';
        [['Karachi',67.0,24.86],['Sea View',67.116,24.789],
         ['Mazar-e-Quaid',67.041,24.875]].forEach(function(L){
          var s=P(L[1],L[2]);
          if(s[0]<-40||s[0]>W+40||s[1]<-20||s[1]>H+20)return;
          var tx=Math.max(4,Math.min(W-90,s[0]+8)),
              ty=Math.max(14,Math.min(H-6,s[1]-6));
          c.strokeText(L[0],tx,ty);c.fillText(L[0],tx,ty);
        });
        /* route line + red marker, always on top */
        var pts=routePts17();
        if(pts&&typeof dest!=='undefined'&&dest){
          c.strokeStyle='#ffd21f';c.lineWidth=3.8;
          c.lineCap='round';c.lineJoin='round';c.beginPath();
          pts.forEach(function(p,i){
            var s=mapWorldToScreen(p.x,p.z);
            if(i)c.lineTo(s[0],s[1]);else c.moveTo(s[0],s[1]);
          });c.stroke();
          var ds=mapWorldToScreen(dest.x,dest.z);
          c.fillStyle='#dc2626';
          c.beginPath();c.arc(ds[0],ds[1],7,0,Math.PI*2);c.fill();
          c.strokeStyle='#fff';c.lineWidth=2.2;c.stroke();
          diag.mapRoute17=(diag.mapRoute17||0)+1;
        }
        if(typeof player!=='undefined'&&player){
          var ps=mapWorldToScreen(player.position.x,player.position.z);
          c.fillStyle='#2563eb';
          c.beginPath();c.arc(ps[0],ps[1],6,0,Math.PI*2);c.fill();
          c.strokeStyle='#fff';c.lineWidth=2.2;c.stroke();
          c.font='bold 11.5px system-ui';c.lineWidth=3;
          c.strokeStyle='rgba(0,0,0,.75)';
          c.strokeText('You',ps[0]+9,ps[1]+4);
          c.fillStyle='#bfdbfe';c.fillText('You',ps[0]+9,ps[1]+4);
        }
        c.restore();
        diag.mapRepaint17=(diag.mapRepaint17||0)+1;
      }catch(e){diag.mapErr=String(e);}
      return r;
    };
    dm17._stage17=true;drawMap=dm17;window.drawMap=dm17;
    diag.drawMapWrapped=true;
  }
}catch(e){diag.dmErr=String(e);}
/* minimap route + marker on top of stage16 coast split */
try{
  if(typeof drawMinimap==='function'&&!drawMinimap._stage17){
    var _dmm17=drawMinimap;
    var dmm17=function(){
      var r=_dmm17.apply(this,arguments);
      try{
        var cv=$('minimap');
        if(!cv||typeof player==='undefined'||!player)return r;
        var c=cv.getContext('2d'),W=cv.width,H=cv.height,sc=0.30;
        var px=player.position.x,pz=player.position.z;
        var pts=routePts17();
        if(pts&&typeof dest!=='undefined'&&dest){
          c.save();
          c.strokeStyle='#ffd21f';c.lineWidth=3.4;
          c.lineCap='round';c.lineJoin='round';c.beginPath();
          pts.forEach(function(p,i){
            var x=W/2+(p.x-px)*sc,y=H/2+(p.z-pz)*sc;
            if(i)c.lineTo(x,y);else c.moveTo(x,y);
          });c.stroke();
          var dx=Math.max(8,Math.min(W-8,W/2+(dest.x-px)*sc)),
              dy=Math.max(8,Math.min(H-8,H/2+(dest.z-pz)*sc));
          c.fillStyle='#dc2626';
          c.beginPath();c.arc(dx,dy,5.5,0,Math.PI*2);c.fill();
          c.strokeStyle='#fff';c.lineWidth=2;c.stroke();
          c.restore();
          diag.minimapRoute17=(diag.minimapRoute17||0)+1;
        }
        c.save();c.translate(W/2,H/2);
        c.fillStyle='#2563eb';c.strokeStyle='#fff';c.lineWidth=2;
        c.beginPath();c.moveTo(0,-11);c.lineTo(7,8);c.lineTo(0,4);
        c.lineTo(-7,8);c.closePath();c.fill();c.stroke();c.restore();
      }catch(e){diag.mmErr=String(e);}
      return r;
    };
    dmm17._stage17=true;drawMinimap=dmm17;window.drawMinimap=dmm17;
    diag.drawMinimapWrapped=true;
  }
}catch(e){diag.dmmErr=String(e);}
/* Fit + zoom + drag pan, own handlers */
setInterval(function(){
  try{
    var fit=$('mapFit');
    if(fit&&!fit._stage17){fit._stage17=true;
      fit.onclick=function(){
        try{mapZoom=1;mapOff={x:0,y:0};}catch(e){}
        if(typeof drawMap==='function')drawMap();
        diag.mapFit17=(diag.mapFit17||0)+1;
      };}
    var zi=$('mapZoomIn'),zo=$('mapZoomOut');
    if(zi&&!zi._stage17){zi._stage17=true;
      zi.onclick=function(){
        if(typeof zoomMapAt==='function')zoomMapAt(1.4);
        diag.mapZoom17=(diag.mapZoom17||0)+1;};}
    if(zo&&!zo._stage17){zo._stage17=true;
      zo.onclick=function(){
        if(typeof zoomMapAt==='function')zoomMapAt(1/1.4);
        diag.mapZoom17=(diag.mapZoom17||0)+1;};}
    var mc=$('mapCanvas');
    if(mc&&!mc._stage17){mc._stage17=true;
      var drag=null;
      mc.addEventListener('pointerdown',function(ev){
        drag={x:ev.clientX,y:ev.clientY,moved:false};
      },true);
      mc.addEventListener('pointermove',function(ev){
        if(!drag)return;
        var dx=ev.clientX-drag.x,dy=ev.clientY-drag.y;
        if(!drag.moved&&Math.hypot(dx,dy)<6)return;
        drag.moved=true;
        try{
          var r=mc.getBoundingClientRect();
          var sx=mc.width/Math.max(1,r.width),
              sy=mc.height/Math.max(1,r.height);
          mapOff.x+=dx*sx;mapOff.y+=dy*sy;
        }catch(e){}
        drag.x=ev.clientX;drag.y=ev.clientY;
        if(typeof drawMap==='function')drawMap();
        diag.mapPan17=(diag.mapPan17||0)+1;
      },true);
      var endDrag=function(ev){
        if(drag&&drag.moved){
          ev.stopPropagation();ev.preventDefault();
          diag.mapPanSuppress17=(diag.mapPanSuppress17||0)+1;
        }
        drag=null;
      };
      mc.addEventListener('pointerup',endDrag,true);
      mc.addEventListener('click',function(ev){
        if(diag._panJustEnded&&Date.now()-diag._panJustEnded<250){
          ev.stopPropagation();ev.preventDefault();}
      },true);
      mc.addEventListener('pointerup',function(){
        if(drag===null)diag._panJustEnded=Date.now();
      },true);
    }
  }catch(e){diag.mapCtlErr=String(e);}
},600);

/* ---------- headlight cone: hidden outright -------------------- */
setInterval(function(){
  try{
    if(typeof vehicles3d==='undefined')return;
    vehicles3d.forEach(function(car){
      if(!car||!car.traverse)return;
      car.traverse(function(o){
        if(!o.isMesh||!o.geometry)return;
        var gt=o.geometry.type||'';
        if(gt.indexOf('Cone')>=0&&o.material&&o.material.transparent){
          if(o.visible){o.visible=false;
            diag.coneHidden17=(diag.coneHidden17||0)+1;}
        }
      });
    });
  }catch(e){diag.coneErr=String(e);}
},1200);

/* ---------- foundations flush, canopy, poles, camera ----------- */
var bldDone17={};
function footprintMax17(cx,cz,rot,L,W,margin){
  var s=Math.sin(rot),c=Math.cos(rot),max=-1e9;
  var hl=L/2+(margin||0),hw=W/2+(margin||0);
  for(var ix=-2;ix<=2;ix++)for(var iz=-2;iz<=2;iz++){
    var lx=ix*hw/2,lz=iz*hl/2;
    var y=surfY17(cx+lx*c+lz*s,cz-lx*s+lz*c);
    if(y>max)max=y;
  }
  return max;
}
function foundation17(g){
  try{
    if(!g||bldDone17[g.name]||typeof THREE==='undefined')return;
    var walls=null,roofs=null;
    g.children.forEach(function(o){
      if(o.isInstancedMesh&&(o.userData.gpaFoundation14||
         o.userData.gpaFoundation15||o.userData.gpaFoundation16))
        o.visible=false;                 /* floating plinths off */
      else if(o.isInstancedMesh&&!o.userData.gpaFoundation17){
        if(!walls)walls=o;else if(!roofs)roofs=o;
      }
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
      var fp=footprintMax17(pos.x,pos.z,rot,scl.z,scl.x,2.2);
      /* plinth top flush with surface (+0.10), deep below: the
         building sits ON the ground, never on a floating slab */
      var fTop=fp+0.10,fBot=fp-2.2,fh=fTop-fBot;
      var fp2=new THREE.Vector3(pos.x,fBot+fh/2,pos.z);
      var fs=new THREE.Vector3(scl.x+2.8,fh,scl.z+2.8);
      m4.compose(fp2,quat,fs);found.setMatrixAt(i,m4);
    }
    found.instanceMatrix.needsUpdate=true;
    found.userData.gpaFoundation17=true;
    g.add(found);bldDone17[g.name]=true;
    diag.foundations17=(diag.foundations17||0)+walls.count;
  }catch(e){diag.bldErr=String(e);}
}
function lum17(o){
  try{var c=o.material&&o.material.color;
    return c?(0.3*c.r+0.59*c.g+0.11*c.b):1;}catch(e){return 1;}
}
function sceneScan17(){
  try{
    if(typeof scene==='undefined'||!scene||typeof THREE==='undefined'||
       typeof player==='undefined'||!player)return;
    var sea15=scene.getObjectByName('gpa-sea15');
    if(sea15)sea15.visible=false;
    var sea16=scene.getObjectByName('gpa-sea16');
    if(sea16)sea16.visible=false;
    scene.traverse(function(o){
      if(o.isGroup&&o.name&&o.name.indexOf('city-buildings-')===0&&
         o.visible&&!bldDone17[o.name])foundation17(o);
    });
    var px=player.position.x,pz=player.position.z,sea=seaPoint17();
    scene.traverse(function(o){
      if(!o.isMesh||o.isInstancedMesh||!o.visible||!o.geometry)return;
      if(o.userData.gpaSea17)return;
      var p=o;while(p){if(p===player)return;p=p.parent;}
      if(typeof vehicles3d!=='undefined'&&
         vehicles3d.indexOf(o.parent)>=0)return;
      var wp=new THREE.Vector3();o.getWorldPosition(wp);
      if(Math.hypot(wp.x-px,wp.z-pz)>170&&
         Math.hypot(wp.x-sea.x,wp.z-sea.z)>100)return;
      var bb=new THREE.Box3().setFromObject(o);
      if(!isFinite(bb.min.x))return;
      var sx=bb.max.x-bb.min.x,sz=bb.max.z-bb.min.z,
          sy=bb.max.y-bb.min.y;
      if(sx>90||sz>90)return;
      /* canopy: flat wide sheet above head, any dark shade */
      if(sx>=6&&sz>=3&&sy<=3.4&&bb.min.y>1.3&&lum17(o)<0.5&&
         sy<Math.max(sx,sz)*0.5){
        o.visible=false;
        diag.canopyHidden17=(diag.canopyHidden17||0)+1;return;
      }
      /* floating pole/lamp post: seat it on the surface */
      if(sx<=0.9&&sz<=0.9&&sy>=2.2){
        var syurf=surfY17(wp.x,wp.z);
        if(bb.min.y>syurf+0.35&&o.parent){
          o.position.y-=(bb.min.y-syurf);
          diag.poleGrounded17=(diag.poleGrounded17||0)+1;
        }
      }
    });
  }catch(e){diag.scanErr=String(e);}
}
setInterval(sceneScan17,1800);
/* camera + player ground, every frame via innermost render wrap */
function frameFix17(){
  try{
    if(typeof player==='undefined'||!player)return;
    if(!driving()&&!window._burjRide){
      var w=null;
      try{if(typeof waterAt==='function')
        w=waterAt(player.position.x,player.position.z);}catch(e){}
      var vyv=0;try{vyv=(typeof vy!=='undefined')?vy:0;}catch(e){}
      if(!w&&vyv<=0.1){
        var sy=surfY17(player.position.x,player.position.z);
        if(player.position.y<sy)player.position.y=sy;
        player.visible=true;
      }
    }
    if(typeof camera!=='undefined'&&camera&&!driving()){
      var px=player.position.x,pz=player.position.z;
      var sy2=surfY17(px,pz);
      var dx=camera.position.x-px,dz=camera.position.z-pz;
      var dist=Math.hypot(dx,dz);
      if(camera.position.y<sy2+1.6||dist<4){
        var yawv=(typeof yaw!=='undefined')?yaw:player.rotation.y;
        camera.position.set(px-Math.sin(yawv)*8,
          Math.max(sy2+3,player.position.y+3),
          pz-Math.cos(yawv)*8);
        camera.lookAt(px,player.position.y+1.05,pz);
        diag.cameraFixed17=(diag.cameraFixed17||0)+1;
      }
    }
  }catch(e){diag.frameErr=String(e);}
}
function wrapRenderer17(){
  try{
    if(typeof renderer==='undefined'||!renderer||
       renderer.render._stage17)return false;
    var _render=renderer.render.bind(renderer);
    var r17=function(sc,cam){
      frameFix17();
      return _render(sc,cam);
    };
    r17._stage17=true;renderer.render=r17;
    diag.rendererWrapped=true;return true;
  }catch(e){diag.renderErr=String(e);return false;}
}
wrapRenderer17();
var _rw17=setInterval(function(){
  if(wrapRenderer17())clearInterval(_rw17);},5);
setTimeout(function(){clearInterval(_rw17);},4000);

/* ---------- Sea View own promenade + arrival facing sea -------- */
var seaBuilt17=null;
function buildSea17(){
  try{
    if(typeof THREE==='undefined'||typeof scene==='undefined'||!scene||
       typeof player==='undefined'||!player)return;
    var sea=seaPoint17();window.__gpaSea17=sea;
    if(seaBuilt17&&Math.hypot(seaBuilt17.x-sea.x,seaBuilt17.z-sea.z)<2){
      seaBuilt17.group.visible=true;return;
    }
    if(Math.hypot(player.position.x-sea.x,player.position.z-sea.z)>900)
      return;
    if(seaBuilt17&&seaBuilt17.group.parent)
      seaBuilt17.group.parent.remove(seaBuilt17.group);
    var g=new THREE.Group();g.name='gpa-sea17';
    function box(w,h,d,color,x,y,z){
      var m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),
        new THREE.MeshLambertMaterial({color:color}));
      m.position.set(x,y,z);m.userData.gpaSea17=true;g.add(m);return m;
    }
    var ax=sea.x,az=sea.z,i,j,f;
    for(i=0;i<6;i++){
      box(15,0.5,10,0xc9b18c,ax-37.5+i*15,0.12,az);       /* tiles .37 */
      box(15,0.3,7,0x2b2f36,ax-37.5+i*15,0.15,az-9.5);    /* road */
      box(7,0.34,0.4,0xffffff,ax-37.5+i*15,0.17,az-9.5);  /* lane */
    }
    box(92,0.55,1.4,0xf5b301,ax,0.28,az+5.6);             /* yellow edge */
    box(92,0.3,6,0xe8d9a8,ax,0.15,az+9);                  /* sand */
    var seaPlane=new THREE.Mesh(new THREE.PlaneGeometry(900,320),
      new THREE.MeshLambertMaterial({color:0x0e6ea8}));
    seaPlane.rotation.x=-Math.PI/2;
    seaPlane.position.set(ax,0.04,az+170);
    seaPlane.userData.gpaSea17=true;g.add(seaPlane);
    if(typeof makeNameSprite==='function'){
      var sign=makeNameSprite('Sea View','#ffffff');
      sign.position.set(ax,7.5,az+8);sign.scale.set(17,3.6,1);
      sign.userData.gpaSea17=true;g.add(sign);
    }
    box(0.5,7.13,0.5,0x3a4149,ax-6.5,0.37+3.565,az+8);
    box(0.5,7.13,0.5,0x3a4149,ax+6.5,0.37+3.565,az+8);
    for(j=0;j<6;j++){
      var tx=ax-35+j*14,tz=az+3.2;
      var trunk=new THREE.Mesh(
        new THREE.CylinderGeometry(0.22,0.34,6.2,6),
        new THREE.MeshLambertMaterial({color:0x8a6b45}));
      trunk.position.set(tx,0.37+3.1,tz);trunk.rotation.z=0.08;
      trunk.userData.gpaSea17=true;g.add(trunk);
      for(f=0;f<7;f++){
        var frond=new THREE.Mesh(new THREE.ConeGeometry(0.6,3.8,5),
          new THREE.MeshLambertMaterial({color:0x2e8b57}));
        var fa=f/7*Math.PI*2;
        frond.position.set(tx+0.5+Math.sin(fa)*1.6,0.37+6.7,
          tz+Math.cos(fa)*1.6);
        frond.rotation.set(Math.cos(fa)*1.15,0,-Math.sin(fa)*1.15);
        frond.scale.set(1,1,0.35);
        frond.userData.gpaSea17=true;g.add(frond);
      }
      /* bench with legs to tile top 0.37 */
      var bx=tx+6,bz=az+1.0;
      box(3.2,0.16,0.42,0x9a7b4f,bx,1.02,bz-0.28);
      box(3.2,0.16,0.42,0x9a7b4f,bx,1.02,bz+0.28);
      box(3.2,0.34,0.14,0x9a7b4f,bx,1.62,bz-0.55);
      box(3.2,0.34,0.14,0x9a7b4f,bx,1.24,bz-0.55);
      box(0.18,0.65,0.95,0x6b543a,bx-1.3,0.37+0.325,bz);
      box(0.18,0.65,0.95,0x6b543a,bx+1.3,0.37+0.325,bz);
      /* lamp post from tile top, globe seated on post */
      var lx=tx+10.5,lz=az-5.5;
      box(0.18,4.9,0.18,0x3a4149,lx,0.37+2.45,lz);
      var lamp=new THREE.Mesh(new THREE.SphereGeometry(0.34,8,6),
        new THREE.MeshBasicMaterial({color:0xffe9a8}));
      lamp.position.set(lx,0.37+4.9+0.2,lz);
      lamp.userData.gpaSea17=true;g.add(lamp);
    }
    scene.add(g);
    seaBuilt17={x:ax,z:az,group:g};
    diag.seaScenery17={x:ax,z:az};
  }catch(e){diag.seaErr=String(e);}
}
setInterval(buildSea17,1400);
var lastArrived17=0;
setInterval(function(){
  try{
    if(typeof player==='undefined'||!player)return;
    var sea=seaPoint17();
    var nearSea=Math.hypot(player.position.x-sea.x,
      player.position.z-sea.z)<70;
    if(window.__gpaArrivedAt&&window.__gpaArrivedAt!==lastArrived17){
      lastArrived17=window.__gpaArrivedAt;
      if(nearSea&&!driving()){
        /* on the promenade, facing the sea (south, +z); camera to
           the north behind, so sea/promenade/road are in frame */
        player.position.x=sea.x;
        player.position.z=sea.z-2;
        player.position.y=0.37;
        try{yaw=0;}catch(e){}
        player.rotation.y=0;
        player.visible=true;
        if(typeof camera!=='undefined'&&camera){
          camera.position.set(sea.x,3.6,sea.z-11);
          camera.lookAt(sea.x,1.2,sea.z+30);
        }
        var ib=$('interact');if(ib)ib.style.display='none';
        diag.arrivalSea17=true;
      }
    }
    if(nearSea&&!driving()){
      var it=$('interactTxt'),ib2=$('interact');
      if(it&&/hospital/i.test(it.textContent||'')){
        if(ib2)ib2.style.display='none';it.textContent='';
      }
    }
  }catch(e){diag.arrivalErr=String(e);}
},300);

/* ---------- GARAGE panel17 + DRIVE own car --------------------- */
var garage17Until=0,garage17El=null;
function ownCar17(){
  if(typeof vehicles3d==='undefined')return null;
  var own=null;
  vehicles3d.forEach(function(v){
    if(v.userData&&v.userData.ownedByMe)own=v;});
  return own;
}
function driveOwn17(tries){
  try{
    if(driving())return true;
    var car=ownCar17();
    if(!car||typeof player==='undefined'||!player)return false;
    var rot=car.rotation.y;
    player.position.x=car.position.x+Math.cos(rot)*2.6;
    player.position.z=car.position.z-Math.sin(rot)*2.6;
    player.position.y=surfY17(player.position.x,player.position.z);
    player.visible=true;
    if(typeof enterVehicle==='function')enterVehicle();
    if(driving()){diag.garageDrive17=true;return true;}
    if((tries||0)<4)
      setTimeout(function(){driveOwn17((tries||0)+1);},250);
    return false;
  }catch(e){diag.garageDriveErr=String(e);return false;}
}
diag.driveOwn17=driveOwn17;
function ensureGarage17(){
  if(garage17El&&garage17El.parentNode)return garage17El;
  var d=document.createElement('div');d.id='gpaGarage17';
  d.innerHTML='<div>🚗 Garage — your car</div>'+
    '<div style="font-weight:500;font-size:13px;opacity:.85">'+
    'Your Fortuner is beside you, on the ground. Tap DRIVE.</div>'+
    '<button id="gpaGarageDrive17">DRIVE</button>'+
    '<button class="x" id="gpaGarageClose17">Close</button>';
  document.body.appendChild(d);garage17El=d;
  d.querySelector('#gpaGarageClose17').addEventListener('click',
    function(){garage17Until=0;d.style.display='none';});
  d.querySelector('#gpaGarageDrive17').addEventListener('click',
    function(){
      garage17Until=0;d.style.display='none';
      driveOwn17(0);
    });
  return d;
}
function showGarage17(){
  garage17Until=Date.now()+15000;
  var d=ensureGarage17();
  d.style.display='block';
  var r=d.getBoundingClientRect();
  diag.garagePanel17={w:Math.round(r.width),h:Math.round(r.height),
    visible:r.width>40&&r.height>30};
}
document.addEventListener('pointerdown',function(ev){
  try{
    var t=(ev.target&&ev.target.textContent||'').toUpperCase();
    if(t.indexOf('GARAGE')>=0&&t.indexOf('DRIVE')<0){
      showGarage17();
      setTimeout(showGarage17,400);
      setTimeout(showGarage17,1200);
    }
  }catch(e){}
},true);
setInterval(function(){
  try{
    if(garage17El&&(Date.now()>garage17Until||driving()))
      garage17El.style.display='none';
  }catch(e){}
},300);

/* ---------- pedals: BRAKE reverses at spawn, GAS assist -------- */
var held17={gas:false,brake:false,since:0};
function bindPedal17(id,isGas){
  var b=$(id);if(!b||b._stage17)return;
  b._stage17=true;
  var down=function(){
    if(isGas){held17.gas=true;held17.brake=false;}
    else{held17.brake=true;held17.gas=false;}
    held17.since=Date.now();
    try{pedalGas=held17.gas;pedalBrake=held17.brake;}catch(e){}
  };
  var up=function(){
    if(isGas)held17.gas=false;else held17.brake=false;
    try{pedalGas=held17.gas;pedalBrake=held17.brake;}catch(e){}
  };
  b.addEventListener('pointerdown',down,true);
  b.addEventListener('touchstart',down,{capture:true,passive:true});
  b.addEventListener('pointerup',up,true);
  b.addEventListener('pointercancel',up,true);
  b.addEventListener('touchend',up,true);
  b.addEventListener('touchcancel',up,true);
}
setInterval(function(){bindPedal17('btnGas',true);
  bindPedal17('btnBrake',false);},400);
window.addEventListener('blur',function(){
  held17={gas:false,brake:false,since:0};});
setInterval(function(){
  try{
    if(!driving()||window._travelling||window.__gpaLocalTripActive)
      return;
    var want=held17.gas?1:(held17.brake?-1:0);
    if(!want){
      try{want=pedalGas?1:(pedalBrake?-1:0);}catch(e){}
      if(want&&!held17.since)held17.since=Date.now();
    }
    if(!want){held17.since=0;return;}
    if(Date.now()-held17.since<350)return;
    var u=inVehicle.userData;
    if(want<0&&u.speed>-0.5){
      u.speed=-2.8;                 /* BRAKE at standstill = reverse */
      diag.brakeReverse17=(diag.brakeReverse17||0)+1;
    }else if(want>0&&u.speed<0.5&&u.speed>-0.5){
      u.speed=2.8;
      diag.gasAssist17=(diag.gasAssist17||0)+1;
    }
    if(u.speed<-4)u.speed=-4;       /* reverse cap ~14 km/h */
  }catch(e){diag.pedalErr=String(e);}
},100);

/* ---------- walking translation assist ------------------------- */
var walkWatch17=null;
setInterval(function(){
  try{
    if(driving()||typeof player==='undefined'||!player||
       window._travelling||window.__gpaLocalTripActive){
      walkWatch17=null;return;
    }
    var f=0;
    try{f=-(joyVec.y||0);}catch(e){}
    try{if(keys&&keys.KeyW)f=1;if(keys&&keys.KeyS)f=-1;}catch(e){}
    if(Math.abs(f)<0.15){walkWatch17=null;return;}
    var now=Date.now();
    if(!walkWatch17){
      walkWatch17={x:player.position.x,z:player.position.z,at:now};
      return;
    }
    if(now-walkWatch17.at<600)return;
    var moved=Math.hypot(player.position.x-walkWatch17.x,
      player.position.z-walkWatch17.z);
    walkWatch17={x:player.position.x,z:player.position.z,at:now};
    if(moved>=0.35)return;
    /* stuck on a collider: slide-step along facing, try side offsets */
    var yawv=(typeof yaw!=='undefined')?yaw:player.rotation.y;
    var dir=f>0?1:-1;
    var offs=[0,0.7,-0.7,1.4,-1.4];
    for(var i=0;i<offs.length;i++){
      var a=yawv+offs[i];
      var nx=player.position.x+Math.sin(a)*dir*1.1,
          nz=player.position.z+Math.cos(a)*dir*1.1;
      if(typeof waterAt==='function'&&waterAt(nx,nz))continue;
      if(typeof collides==='function'&&
         collides(nx,nz,player.position.x,player.position.z,player,0.4))
        continue;
      player.position.x=nx;player.position.z=nz;
      player.position.y=surfY17(nx,nz);
      player.visible=true;
      diag.walkAssist17=(diag.walkAssist17||0)+1;
      return;
    }
    diag.walkStuck17=(diag.walkStuck17||0)+1;
  }catch(e){diag.walkErr=String(e);}
},120);

diag.ready=true;
})();
