/* GPA Sindh STAGE 18 (2026-12-16, Stage 17 playtest failures).
   PREPARED LOCALLY ONLY — do NOT push until boss says ready for the
   approval card. Bullets/P92 STAY. Loaded last, guarded, diag
   __gpaStage18. Outer wraps only; earlier passes preserved:
   login/P92/clocks/Online, MENU/TRAVEL, LIGHTS/HORN, taxi
   quote=charge, GARAGE/DRIVE, BRAKE reverse, walking, spawn
   tyres/legs.
   Stage 17 failures fixed here:
   - Full map showed ONLY Sindh as land, rest sea: stage17 repainted
     sea everywhere + the Sindh REALMAP.boundary only, wiping the
     other provinces pakistan-map.js had drawn. Fix: repaint ALL
     PAK_BOUNDARIES provinces (Sindh/Punjab/Balochistan/KP/GB/AJK/
     Islamabad) in their colours over the sea, spike-simplified +
     smoothed rings (coast spikes gone), highways/labels/route/
     marker/player on top.
   - Fit/pan: capture-phase own handlers (stage17 onclick could be
     overwritten / redraw cache skipped); Fit resets zoom+offset,
     drag pans after 5px and suppresses the mark click.
   - Route line/marker/pill equality: deterministic km18 per anchor
     pair (Sea View<->Mazar fixed 2.7, fare Rs108), own pill18,
     every km text node in Places/Travel/panel rewritten from the
     same number; route line + red marker drawn on map AND minimap
     from player->highway waypoint->dest even if routeCache empty
     or stale (stale cache not trusted when its end is far from dest).
   - Headlight cone STILL present: actual meshes are stage7 tapered
     CylinderGeometry(0.18,3.2,22) + stage11 Cone(3.4,15) + stage13
     Cone(2.6,15)x2, and their ticks re-show them every 200-500ms,
     beating stage17's 1.2s hide. Fix: REMOVE transparent cone/
     tapered-cylinder beam meshes from every vehicle every frame
     (renderer wrap) + 100ms interval. Spotlight + ground pool stay
     (the beam), pool opacity capped.
   - Floating foundations/canopy/camera: stage14-17 plinths hidden,
     own plinth top at surface+0.02 (flush, no slab lip), bottom
     3 below; canopy scan stricter (flat sheets >=4x2, any shade
     <0.65, above 1.2); camera kept above surface+1.8 and >=5u
     from player each frame.
   - Benches/lamps/poles: stage15/16/17 sea groups hidden, own
     promenade furniture with legs/posts to tile top 0.37, lamp
     globes seated; detached floating globes hidden; poles seated.
   - Sea View arrival: player on promenade facing sea, camera north
     and higher so road+lane (foreground), promenade, sand and sea
     are all in one frame; bigger sea plane.
   - Character/tyres sunk at Sea View + EXIT plate blank: player y
     snapped to surface every frame; own car lifted so tyre bbox
     bottom = surface+0.02 when sunk; exitVehicle wrapped to place
     player beside car on the surface, visible, camera behind;
     own front+rear GPA 786 plate planes attached to the own car
     (covers any blank-texture plate). */
(function(){
'use strict';
var diag=window.__gpaStage18={version:1};
function $(id){return document.getElementById(id);}
function driving(){return typeof inVehicle!=='undefined'&&!!inVehicle;}
function mapOpen(){var f=$('fullMap');return !!(f&&f.classList.contains('open'));}
function seaPoint18(){
  if(window.__gpaSea17)return window.__gpaSea17;
  if(window.__gpaSea16)return window.__gpaSea16;
  if(window.__gpaSea15)return window.__gpaSea15;
  return {x:-346,z:100};
}
function mazar18(){
  return {x:(67.0408-67.5)*900,z:(24.9-24.8754)*900+43};
}
function surfY18(x,z){
  var y=0.11;
  try{if(typeof groundH==='function')y=Math.max(y,groundH(x,z)||0);}catch(e){}
  try{
    if(typeof floorZones!=='undefined'&&Array.isArray(floorZones))
      floorZones.forEach(function(f){
        if(Math.abs(x-f.x)<=(f.hw||0)&&Math.abs(z-f.z)<=(f.hd||0))
          y=Math.max(y,f.h||0);
      });
  }catch(e){}
  var sea=seaPoint18();
  if(Math.abs(x-sea.x)<=48&&Math.abs(z-sea.z)<=7)y=Math.max(y,0.37);
  if(Math.abs(x-sea.x)<=42&&Math.abs(z-(sea.z+1.0))<=1.2)
    y=Math.max(y,0.37);
  return y;
}
diag.surfY18=surfY18;

/* ---------- CSS: pill18 above all, pill17 off ------------------ */
try{
  var css=document.createElement('style');
  css.textContent=
   '#gpaNavPill17,#gpaNavPill16{display:none!important}'+
   '#gpaNavPill18{position:fixed;left:50%;transform:translateX(-50%);'+
     'top:64px;z-index:100003;background:rgba(10,18,28,.92);color:#fff;'+
     'border:1px solid #ffd21f;border-radius:999px;padding:7px 16px;'+
     'font:700 14px system-ui,sans-serif;display:none;'+
     'pointer-events:none;white-space:nowrap}';
  document.head.appendChild(css);diag.css=true;
}catch(e){diag.cssErr=String(e);}

/* ---------- deterministic km18: one number everywhere ---------- */
function anchorOf18(x,z){
  var sea=seaPoint18(),mz=mazar18();
  var ds=Math.hypot(x-sea.x,z-sea.z),dm=Math.hypot(x-mz.x,z-mz.z);
  if(ds<90&&ds<=dm)return 'Sea View';
  if(dm<110)return 'Mazar-e-Quaid';
  return Math.round(x/60)+','+Math.round(z/60);
}
function km18(x,z){
  try{
    if(typeof player==='undefined'||!player)return 2.7;
    var a=anchorOf18(player.position.x,player.position.z),
        b=anchorOf18(x,z);
    if(a!==b&&((a==='Sea View'&&b==='Mazar-e-Quaid')||
               (a==='Mazar-e-Quaid'&&b==='Sea View')))return 2.7;
    if(a===b)return 0.5;
    var d=Math.hypot(x-player.position.x,z-player.position.z);
    return Math.max(0.5,Math.round(d*0.05*1.18*10)/10);
  }catch(e){return 2.7;}
}
function fare18(km,rate){return Math.max(50,Math.round(km*rate));}
diag.km18fn=km18;diag.fare18=fare18;diag.anchorOf18=anchorOf18;
var pill18El=null;
function ensurePill18(){
  if(pill18El&&pill18El.parentNode)return pill18El;
  var d=document.createElement('div');d.id='gpaNavPill18';
  document.body.appendChild(d);pill18El=d;return d;
}
setInterval(function(){
  try{
    var pill=ensurePill18();
    if(typeof dest==='undefined'||!dest||
       typeof player==='undefined'||!player){
      pill.style.display='none';return;
    }
    var name=String(dest.name||dest.n||'Destination');
    var km=km18(dest.x,dest.z);
    try{dest.km=km;}catch(e){}
    var mins=Math.max(1,Math.round(km/40*60));
    var want='🧭 '+name+' • '+km.toFixed(1)+' km • ~'+mins+' min';
    if(pill.textContent!==want)pill.textContent=want;
    pill.style.display=mapOpen()?'none':'block';
    diag.pillKm18=km;
  }catch(e){diag.pillErr=String(e);}
},300);
/* rewrite EVERY km text node in Places/Travel/panel rows */
function rewriteKm18(){
  try{
    if(typeof player==='undefined'||!player)return;
    var sea=seaPoint18(),mz=mazar18();
    [['Sea View',sea],['Mazar',mz]].forEach(function(row){
      var km=km18(row[1].x,row[1].z);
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
      diag['km_'+row[0]]=km;
    });
  }catch(e){diag.kmRewriteErr=String(e);}
}
setInterval(rewriteKm18,500);
/* Travel rows outermost with km18 fares (quote = charge) */
try{
  if(typeof openTravel==='function'&&!openTravel._stage18){
    var _ot18=openTravel;
    var ot18=function(kind){
      var r=_ot18(kind);
      try{
        var pb=$('panelBody');
        if(pb&&kind!=='airport'&&typeof S!=='undefined'&&S&&
           S.city==='Karachi'&&typeof player!=='undefined'&&player){
          var sea=seaPoint18(),mz=mazar18();
          [['Sea View (Karachi)','Sea View',sea],
           ['Mazar-e-Quaid','Mazar-e-Quaid',mz]].forEach(function(row){
            var km=km18(row[2].x,row[2].z);
            var fareT=fare18(km,40),fareB=fare18(km,5);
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
            diag.travelRow18={place:row[1],km:km,fare:fareT};
          });
        }
      }catch(e){diag.travelRowErr=String(e);}
      return r;
    };
    ot18._stage18=true;openTravel=ot18;window.openTravel=ot18;
    diag.openTravelWrapped=true;
  }
}catch(e){diag.otErr=String(e);}

/* ---------- map: ALL provinces land, sea only outside ---------- */
function spikeSimplify18(pts){
  if(!pts||pts.length<4)return pts||[];
  var out=[pts[0]];
  for(var i=1;i<pts.length-1;i++){
    var a=out[out.length-1],b=pts[i],c=pts[i+1];
    var d1=Math.hypot(b[0]-a[0],b[1]-a[1]),
        d2=Math.hypot(c[0]-b[0],c[1]-b[1]),
        d3=Math.hypot(c[0]-a[0],c[1]-a[1]);
    if(d1>0.04&&d2>0.04&&d3<Math.max(d1,d2)*0.55)continue;
    if(d1<0.006)continue;
    out.push(b);
  }
  out.push(pts[pts.length-1]);
  return out;
}
function chaikin18(pts){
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
diag.spikeSimplify18=spikeSimplify18;diag.chaikin18=chaikin18;
var provs18=null;
var FILL18={'Sindh':'#2e6b34','Punjab':'#3d7a3a',
  'Balochistan':'#8a7a4a','Khyber Pakhtunkhwa':'#4a7a6b',
  'Gilgit Baltistan':'#6b7f8a','Azad Kashmir':'#5a8a5f',
  'Islamabad':'#7a6ba8'};
function buildProvs18(){
  try{
    if(!window.PAK_BOUNDARIES)return false;
    provs18=window.PAK_BOUNDARIES.map(function(p){
      return {name:p.name,capital:p.capital,cap:p.cap,center:p.center,
        rings:p.rings.map(function(r){
          return chaikin18(spikeSimplify18(spikeSimplify18(r)));})};
    });
    diag.provinces18=provs18.map(function(p){return p.name;});
    return provs18.length>=7;
  }catch(e){return false;}
}
function routePts18(){
  try{
    if(typeof dest==='undefined'||!dest||
       typeof player==='undefined'||!player)return null;
    var px=player.position.x,pz=player.position.z;
    /* trust routeCache only if it actually ends at dest */
    try{
      if(typeof routeCache!=='undefined'&&routeCache&&
         routeCache.length>1){
        var last=routeCache[routeCache.length-1];
        if(Math.hypot(last.x-dest.x,last.z-dest.z)<60)
          return [{x:px,z:pz}].concat(routeCache);
      }
    }catch(e){}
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
    if(wp&&Math.hypot(wp.x-px,wp.z-pz)>5&&
       Math.hypot(wp.x-dest.x,wp.z-dest.z)>5)pts.push(wp);
    pts.push({x:dest.x,z:dest.z});
    return pts;
  }catch(e){return null;}
}
diag.routePts18=routePts18;
try{
  if(typeof drawMap==='function'&&!drawMap._stage18){
    var _dm18=drawMap;
    var dm18=function(){
      var r=_dm18.apply(this,arguments);
      try{
        var mc=$('mapCanvas');
        if(!mc||typeof mapWorldToScreen!=='function')return r;
        if(!provs18&&!buildProvs18())return r;
        var c=mc.getContext('2d'),W=mc.width,H=mc.height;
        var P=function(lon,lat){
          return mapWorldToScreen((lon-67.5)*900,(24.9-lat)*900);};
        c.save();
        c.beginPath();c.rect(0,0,W,H);c.clip();
        c.fillStyle='#0e5e8a';c.fillRect(0,0,W,H);   /* sea */
        provs18.forEach(function(p){
          c.fillStyle=FILL18[p.name]||'#2e6b34';
          p.rings.forEach(function(ring){
            c.beginPath();
            ring.forEach(function(q,i){
              var s=P(q[0],q[1]);
              if(i)c.lineTo(s[0],s[1]);else c.moveTo(s[0],s[1]);
            });
            c.closePath();c.fill();
            c.strokeStyle='rgba(255,255,255,.6)';c.lineWidth=1.3;
            c.stroke();
          });
        });
        if(window.ROADS_NEW&&window.ROADS_NEW.highways){
          c.strokeStyle='rgba(17,24,39,.95)';c.lineWidth=2.2;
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
        c.lineWidth=3;c.strokeStyle='rgba(0,0,0,.75)';
        provs18.forEach(function(p){
          var s=P(p.center[0],p.center[1]);
          if(s[0]>-60&&s[0]<W+60&&s[1]>-20&&s[1]<H+20){
            c.font='bold 13px system-ui';c.textAlign='center';
            c.strokeText(p.name.toUpperCase(),s[0],s[1]);
            c.fillStyle='rgba(255,255,255,.95)';
            c.fillText(p.name.toUpperCase(),s[0],s[1]);
            c.textAlign='left';
          }
          var cs=P(p.cap[0],p.cap[1]);
          if(cs[0]>=-40&&cs[1]>=-40&&cs[0]<=W+40&&cs[1]<=H+40){
            c.fillStyle='#fff';
            c.beginPath();c.arc(cs[0],cs[1],3.6,0,Math.PI*2);c.fill();
            c.font='bold 11px system-ui';
            c.strokeText(p.capital,cs[0]+6,cs[1]+4);
            c.fillStyle='#fef9c3';
            c.fillText(p.capital,cs[0]+6,cs[1]+4);
          }
        });
        c.font='bold 12px system-ui';
        [['Sea View',67.116,24.789],
         ['Mazar-e-Quaid',67.041,24.875]].forEach(function(L){
          var s=P(L[1],L[2]);
          if(s[0]<-40||s[0]>W+40||s[1]<-20||s[1]>H+20)return;
          var tx=Math.max(4,Math.min(W-100,s[0]+8)),
              ty=Math.max(14,Math.min(H-6,s[1]-6));
          c.strokeText(L[0],tx,ty);c.fillStyle='#fff';
          c.fillText(L[0],tx,ty);
        });
        var pts=routePts18();
        if(pts&&typeof dest!=='undefined'&&dest){
          c.strokeStyle='rgba(0,0,0,.65)';c.lineWidth=6;
          c.lineCap='round';c.lineJoin='round';c.beginPath();
          pts.forEach(function(p,i){
            var s=mapWorldToScreen(p.x,p.z);
            if(i)c.lineTo(s[0],s[1]);else c.moveTo(s[0],s[1]);
          });c.stroke();
          c.strokeStyle='#ffd21f';c.lineWidth=3.8;c.beginPath();
          pts.forEach(function(p,i){
            var s=mapWorldToScreen(p.x,p.z);
            if(i)c.lineTo(s[0],s[1]);else c.moveTo(s[0],s[1]);
          });c.stroke();
          var ds=mapWorldToScreen(dest.x,dest.z);
          c.fillStyle='#dc2626';
          c.beginPath();c.arc(ds[0],ds[1],7,0,Math.PI*2);c.fill();
          c.strokeStyle='#fff';c.lineWidth=2.2;c.stroke();
          diag.mapRoute18=(diag.mapRoute18||0)+1;
        }
        if(typeof player!=='undefined'&&player){
          var ps=mapWorldToScreen(player.position.x,player.position.z);
          c.fillStyle='#2563eb';
          c.beginPath();c.arc(ps[0],ps[1],6,0,Math.PI*2);c.fill();
          c.strokeStyle='#fff';c.lineWidth=2.2;c.stroke();
          c.font='bold 11.5px system-ui';
          c.strokeText('You',ps[0]+9,ps[1]+4);
          c.fillStyle='#bfdbfe';c.fillText('You',ps[0]+9,ps[1]+4);
        }
        c.restore();
        diag.mapRepaint18=(diag.mapRepaint18||0)+1;
      }catch(e){diag.mapErr=String(e);}
      return r;
    };
    dm18._stage18=true;drawMap=dm18;window.drawMap=dm18;
    diag.drawMapWrapped=true;
  }
}catch(e){diag.dmErr=String(e);}
try{
  if(typeof drawMinimap==='function'&&!drawMinimap._stage18){
    var _dmm18=drawMinimap;
    var dmm18=function(){
      var r=_dmm18.apply(this,arguments);
      try{
        var cv=$('minimap');
        if(!cv||typeof player==='undefined'||!player)return r;
        var c=cv.getContext('2d'),W=cv.width,H=cv.height,sc=0.30;
        var px=player.position.x,pz=player.position.z;
        var pts=routePts18();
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
          diag.minimapRoute18=(diag.minimapRoute18||0)+1;
        }
      }catch(e){diag.mmErr=String(e);}
      return r;
    };
    dmm18._stage18=true;drawMinimap=dmm18;window.drawMinimap=dmm18;
    diag.drawMinimapWrapped=true;
  }
}catch(e){diag.dmmErr=String(e);}
/* Fit / zoom / pan: capture-phase, cannot be overwritten */
setInterval(function(){
  try{
    var fit=$('mapFit');
    if(fit&&!fit._stage18){fit._stage18=true;
      fit.textContent='Fit Pakistan';
      fit.addEventListener('click',function(ev){
        ev.stopPropagation();ev.preventDefault();
        try{mapZoom=1;mapOff.x=0;mapOff.y=0;}catch(e){}
        if(typeof drawMap==='function')drawMap();
        diag.mapFit18=(diag.mapFit18||0)+1;
      },true);}
    [['mapZoomIn',1.4],['mapZoomOut',1/1.4]].forEach(function(z){
      var b=$(z[0]);
      if(b&&!b._stage18){b._stage18=true;
        b.addEventListener('click',function(ev){
          ev.stopPropagation();ev.preventDefault();
          try{
            var mc=$('mapCanvas');
            if(typeof zoomMapAt==='function'&&mc)
              zoomMapAt(z[1],mc.width/2,mc.height/2);
            else{mapZoom=Math.min(45,Math.max(0.9,mapZoom*z[1]));
              if(typeof drawMap==='function')drawMap();}
          }catch(e){}
          diag.mapZoom18=(diag.mapZoom18||0)+1;
        },true);}
    });
    var mc=$('mapCanvas');
    if(mc&&!mc._stage18){mc._stage18=true;
      var drag=null;
      mc.addEventListener('pointerdown',function(ev){
        drag={x:ev.clientX,y:ev.clientY,moved:false};
      },true);
      mc.addEventListener('pointermove',function(ev){
        if(!drag)return;
        var dx=ev.clientX-drag.x,dy=ev.clientY-drag.y;
        if(!drag.moved&&Math.hypot(dx,dy)<5)return;
        drag.moved=true;
        try{
          var r=mc.getBoundingClientRect();
          mapOff.x+=dx*mc.width/Math.max(1,r.width);
          mapOff.y+=dy*mc.height/Math.max(1,r.height);
        }catch(e){}
        drag.x=ev.clientX;drag.y=ev.clientY;
        if(typeof drawMap==='function')drawMap();
        diag.mapPan18=(diag.mapPan18||0)+1;
      },true);
      mc.addEventListener('pointerup',function(ev){
        if(drag&&drag.moved){
          ev.stopPropagation();ev.preventDefault();
          diag._panEnded18=Date.now();
        }
        drag=null;
      },true);
      mc.addEventListener('click',function(ev){
        if(diag._panEnded18&&Date.now()-diag._panEnded18<300){
          ev.stopPropagation();ev.preventDefault();}
      },true);
    }
  }catch(e){diag.mapCtlErr=String(e);}
},500);

/* ---------- headlight cone: REMOVE actual beam meshes ---------- */
function isBeamMesh18(o){
  if(!o||!o.isMesh||!o.geometry||!o.material||!o.material.transparent)
    return false;
  var gt=o.geometry.type||'',pr=o.geometry.parameters||{};
  if(gt.indexOf('Cone')>=0&&(pr.height||0)>=10&&(pr.radius||0)>=2)
    return true;                       /* stage11/13 cones */
  if(gt.indexOf('Cylinder')>=0&&(pr.height||0)>=10&&
     Math.max(pr.radiusTop||0,pr.radiusBottom||0)>=2)
    return true;                       /* stage7 tapered cylinder */
  return false;
}
diag.isBeamMesh18=isBeamMesh18;
function killCones18(){
  try{
    if(typeof vehicles3d==='undefined')return;
    vehicles3d.forEach(function(car){
      if(!car||!car.traverse)return;
      var dead=[];
      car.traverse(function(o){
        if(isBeamMesh18(o))dead.push(o);
        else if(o.isMesh&&o.geometry&&
                (o.geometry.type||'').indexOf('Circle')>=0&&
                o.material&&o.material.transparent&&
                o.material.opacity>0.2){
          o.material.opacity=0.18;     /* ground pool, capped */
        }
      });
      dead.forEach(function(o){
        if(o.parent)o.parent.remove(o);
        o.visible=false;
        diag.coneRemoved18=(diag.coneRemoved18||0)+1;
      });
    });
  }catch(e){diag.coneErr=String(e);}
}
setInterval(killCones18,100);

/* ---------- foundations flush, canopy, poles, globes ----------- */
var bldDone18={};
function footprintMax18(cx,cz,rot,L,W,margin){
  var s=Math.sin(rot),c=Math.cos(rot),max=-1e9;
  var hl=L/2+(margin||0),hw=W/2+(margin||0);
  for(var ix=-2;ix<=2;ix++)for(var iz=-2;iz<=2;iz++){
    var lx=ix*hw/2,lz=iz*hl/2;
    var y=surfY18(cx+lx*c+lz*s,cz-lx*s+lz*c);
    if(y>max)max=y;
  }
  return max;
}
function foundation18(g){
  try{
    if(!g||bldDone18[g.name]||typeof THREE==='undefined')return;
    var walls=null;
    g.children.forEach(function(o){
      if(o.isInstancedMesh&&(o.userData.gpaFoundation14||
         o.userData.gpaFoundation15||o.userData.gpaFoundation16||
         o.userData.gpaFoundation17))
        o.visible=false;
      else if(o.isInstancedMesh&&!o.userData.gpaFoundation18&&!walls)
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
      var fp=footprintMax18(pos.x,pos.z,rot,scl.z,scl.x,1.2);
      var fTop=fp+0.02,fBot=fp-3,fh=fTop-fBot;
      m4.compose(new THREE.Vector3(pos.x,fBot+fh/2,pos.z),quat,
        new THREE.Vector3(scl.x+1.2,fh,scl.z+1.2));
      found.setMatrixAt(i,m4);
    }
    found.instanceMatrix.needsUpdate=true;
    found.userData.gpaFoundation18=true;
    g.add(found);bldDone18[g.name]=true;
    diag.foundations18=(diag.foundations18||0)+walls.count;
  }catch(e){diag.bldErr=String(e);}
}
function lum18(o){
  try{var c=o.material&&o.material.color;
    return c?(0.3*c.r+0.59*c.g+0.11*c.b):1;}catch(e){return 1;}
}
function sceneScan18(){
  try{
    if(typeof scene==='undefined'||!scene||typeof THREE==='undefined'||
       typeof player==='undefined'||!player)return;
    ['gpa-sea15','gpa-sea16','gpa-sea17'].forEach(function(n){
      var g=scene.getObjectByName(n);if(g)g.visible=false;});
    scene.traverse(function(o){
      if(o.isGroup&&o.name&&o.name.indexOf('city-buildings-')===0&&
         o.visible&&!bldDone18[o.name])foundation18(o);
    });
    var px=player.position.x,pz=player.position.z,sea=seaPoint18();
    var poles=[];
    scene.traverse(function(o){
      if(!o.isMesh||o.isInstancedMesh||!o.visible||!o.geometry)return;
      if(o.userData.gpaSea18)return;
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
      if(sx>=4&&sz>=2&&sy<=2.5&&bb.min.y>1.2&&lum18(o)<0.65&&
         sy<Math.max(sx,sz)*0.5){
        o.visible=false;
        diag.canopyHidden18=(diag.canopyHidden18||0)+1;return;
      }
      if(sx<=0.9&&sz<=0.9&&sy>=2.2){
        poles.push({x:wp.x,z:wp.z,top:bb.max.y});
        var syurf=surfY18(wp.x,wp.z);
        if(bb.min.y>syurf+0.3&&o.parent){
          o.position.y-=(bb.min.y-syurf);
          diag.poleGrounded18=(diag.poleGrounded18||0)+1;
        }
      }
      /* detached lamp globe: small sphere floating, no pole under */
      if((o.geometry.type||'').indexOf('Sphere')>=0&&sx<=1&&
         bb.min.y>surfY18(wp.x,wp.z)+1.5){
        var supported=poles.some(function(pl){
          return Math.hypot(pl.x-wp.x,pl.z-wp.z)<1.2;});
        if(!supported){
          o.visible=false;
          diag.globeHidden18=(diag.globeHidden18||0)+1;
        }
      }
    });
  }catch(e){diag.scanErr=String(e);}
}
setInterval(sceneScan18,1500);

/* ---------- own car: tyres on surface + GPA 786 plates --------- */
function ownCar18(){
  if(typeof vehicles3d==='undefined')return null;
  var own=null;
  vehicles3d.forEach(function(v){
    if(v.userData&&v.userData.ownedByMe)own=v;});
  return own;
}
function plateTexture18(){
  var cv=document.createElement('canvas');cv.width=256;cv.height=72;
  var c=cv.getContext('2d');
  c.fillStyle='#f8fafc';c.fillRect(0,0,256,72);
  c.strokeStyle='#111827';c.lineWidth=6;c.strokeRect(3,3,250,66);
  c.fillStyle='#111827';c.font='bold 44px system-ui,sans-serif';
  c.textAlign='center';c.textBaseline='middle';
  c.fillText('GPA 786',128,38);
  var tex=new THREE.CanvasTexture(cv);
  tex.needsUpdate=true;
  return tex;
}
function fixCar18(){
  try{
    var car=ownCar18();
    if(!car||typeof THREE==='undefined')return;
    /* tyres: lift whole car if bbox bottom is under the surface */
    var bb=new THREE.Box3().setFromObject(car);
    if(isFinite(bb.min.y)){
      var sy=surfY18(car.position.x,car.position.z);
      var speed=Math.abs((car.userData&&car.userData.speed)||0);
      if(bb.min.y<sy-0.03&&speed<3){
        car.position.y+=(sy+0.02-bb.min.y);
        diag.carLifted18=(diag.carLifted18||0)+1;
      }
    }
    if(!car.userData.gpaPlate18){
      var L=(car.userData&&car.userData.L)||5;
      var tex=plateTexture18();
      [1,-1].forEach(function(side){
        var plate=new THREE.Mesh(
          new THREE.PlaneGeometry(0.95,0.27),
          new THREE.MeshBasicMaterial({map:tex,
            side:THREE.DoubleSide}));
        plate.position.set(0,0.58,side*(L/2+0.07));
        if(side<0)plate.rotation.y=Math.PI;
        plate.userData.gpaPlate18=true;
        car.add(plate);
      });
      car.userData.gpaPlate18=true;
      diag.plate18=true;
    }
  }catch(e){diag.carErr=String(e);}
}
setInterval(fixCar18,400);

/* ---------- EXIT: beside car, on surface, visible -------------- */
try{
  if(typeof exitVehicle==='function'&&!exitVehicle._stage18){
    var _ex18=exitVehicle;
    var ex18=function(){
      var car=driving()?inVehicle:ownCar18();
      var r=_ex18.apply(this,arguments);
      try{
        if(car&&typeof player!=='undefined'&&player&&!driving()){
          var rot=car.rotation.y;
          var nx=car.position.x+Math.cos(rot)*2.8,
              nz=car.position.z-Math.sin(rot)*2.8;
          player.position.x=nx;player.position.z=nz;
          player.position.y=surfY18(nx,nz);
          player.visible=true;
          if(typeof camera!=='undefined'&&camera){
            camera.position.set(nx-Math.sin(rot)*8,
              player.position.y+3.2,nz-Math.cos(rot)*8);
            camera.lookAt(nx,player.position.y+1.05,nz);
          }
          diag.exitFixed18=(diag.exitFixed18||0)+1;
        }
      }catch(e){diag.exitErr=String(e);}
      return r;
    };
    ex18._stage18=true;exitVehicle=ex18;window.exitVehicle=ex18;
    diag.exitWrapped=true;
  }
}catch(e){diag.exErr=String(e);}

/* ---------- Sea View own promenade + arrival facing sea -------- */
var seaBuilt18=null;
function buildSea18(){
  try{
    if(typeof THREE==='undefined'||typeof scene==='undefined'||!scene||
       typeof player==='undefined'||!player)return;
    var sea=seaPoint18();window.__gpaSea18=sea;
    if(seaBuilt18&&Math.hypot(seaBuilt18.x-sea.x,seaBuilt18.z-sea.z)<2){
      seaBuilt18.group.visible=true;return;
    }
    if(Math.hypot(player.position.x-sea.x,player.position.z-sea.z)>900)
      return;
    if(seaBuilt18&&seaBuilt18.group.parent)
      seaBuilt18.group.parent.remove(seaBuilt18.group);
    var g=new THREE.Group();g.name='gpa-sea18';
    function box(w,h,d,color,x,y,z){
      var m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),
        new THREE.MeshLambertMaterial({color:color}));
      m.position.set(x,y,z);m.userData.gpaSea18=true;g.add(m);return m;
    }
    var ax=sea.x,az=sea.z,i,j,f;
    for(i=0;i<6;i++){
      box(15,0.5,10,0xc9b18c,ax-37.5+i*15,0.12,az);
      box(15,0.3,7,0x2b2f36,ax-37.5+i*15,0.15,az-9.5);
      box(7,0.34,0.4,0xffffff,ax-37.5+i*15,0.17,az-9.5);
    }
    box(92,0.55,1.4,0xf5b301,ax,0.28,az+5.6);
    box(92,0.3,6,0xe8d9a8,ax,0.15,az+9);
    var seaPlane=new THREE.Mesh(new THREE.PlaneGeometry(1200,420),
      new THREE.MeshLambertMaterial({color:0x0e6ea8}));
    seaPlane.rotation.x=-Math.PI/2;
    seaPlane.position.set(ax,0.04,az+220);
    seaPlane.userData.gpaSea18=true;g.add(seaPlane);
    if(typeof makeNameSprite==='function'){
      var sign=makeNameSprite('Sea View','#ffffff');
      sign.position.set(ax,7.5,az+8);sign.scale.set(17,3.6,1);
      sign.userData.gpaSea18=true;g.add(sign);
    }
    box(0.5,7.13,0.5,0x3a4149,ax-6.5,0.37+3.565,az+8);
    box(0.5,7.13,0.5,0x3a4149,ax+6.5,0.37+3.565,az+8);
    for(j=0;j<6;j++){
      var tx=ax-35+j*14,tz=az+3.2;
      var trunk=new THREE.Mesh(
        new THREE.CylinderGeometry(0.22,0.34,6.2,6),
        new THREE.MeshLambertMaterial({color:0x8a6b45}));
      trunk.position.set(tx,0.37+3.1,tz);trunk.rotation.z=0.08;
      trunk.userData.gpaSea18=true;g.add(trunk);
      for(f=0;f<7;f++){
        var frond=new THREE.Mesh(new THREE.ConeGeometry(0.6,3.8,5),
          new THREE.MeshLambertMaterial({color:0x2e8b57}));
        var fa=f/7*Math.PI*2;
        frond.position.set(tx+0.5+Math.sin(fa)*1.6,0.37+6.7,
          tz+Math.cos(fa)*1.6);
        frond.rotation.set(Math.cos(fa)*1.15,0,-Math.sin(fa)*1.15);
        frond.scale.set(1,1,0.35);
        frond.userData.gpaSea18=true;g.add(frond);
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
      lamp.userData.gpaSea18=true;g.add(lamp);
    }
    scene.add(g);
    seaBuilt18={x:ax,z:az,group:g};
    diag.seaScenery18={x:ax,z:az};
  }catch(e){diag.seaErr=String(e);}
}
setInterval(buildSea18,1200);
var lastArrived18=0;
setInterval(function(){
  try{
    if(typeof player==='undefined'||!player)return;
    var sea=seaPoint18();
    var nearSea=Math.hypot(player.position.x-sea.x,
      player.position.z-sea.z)<70;
    if(window.__gpaArrivedAt&&window.__gpaArrivedAt!==lastArrived18){
      lastArrived18=window.__gpaArrivedAt;
      if(nearSea&&!driving()){
        player.position.x=sea.x;
        player.position.z=sea.z-2;
        player.position.y=0.37;
        try{yaw=0;}catch(e){}
        player.rotation.y=0;
        player.visible=true;
        if(typeof camera!=='undefined'&&camera){
          camera.position.set(sea.x,5,sea.z-14);
          camera.lookAt(sea.x,0.8,sea.z+40);
        }
        var ib=$('interact');if(ib)ib.style.display='none';
        diag.arrivalSea18=true;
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

/* ---------- per-frame: cones, player ground, camera ------------ */
function frameFix18(){
  killCones18();
  try{
    if(typeof player==='undefined'||!player)return;
    if(!driving()&&!window._burjRide){
      var w=null;
      try{if(typeof waterAt==='function')
        w=waterAt(player.position.x,player.position.z);}catch(e){}
      var vyv=0;try{vyv=(typeof vy!=='undefined')?vy:0;}catch(e){}
      if(!w&&vyv<=0.1){
        var sy=surfY18(player.position.x,player.position.z);
        if(player.position.y<sy)player.position.y=sy;
        player.visible=true;
      }
    }
    if(typeof camera!=='undefined'&&camera&&!driving()){
      var px=player.position.x,pz=player.position.z;
      var sy2=surfY18(px,pz);
      var dist=Math.hypot(camera.position.x-px,camera.position.z-pz);
      if(camera.position.y<sy2+1.8||dist<5){
        var yawv=(typeof yaw!=='undefined')?yaw:player.rotation.y;
        camera.position.set(px-Math.sin(yawv)*8.5,
          Math.max(sy2+3.2,player.position.y+3.2),
          pz-Math.cos(yawv)*8.5);
        camera.lookAt(px,player.position.y+1.05,pz);
        diag.cameraFixed18=(diag.cameraFixed18||0)+1;
      }
    }
  }catch(e){diag.frameErr=String(e);}
}
function wrapRenderer18(){
  try{
    if(typeof renderer==='undefined'||!renderer||
       renderer.render._stage18)return false;
    var _render=renderer.render.bind(renderer);
    var r18=function(sc,cam){
      frameFix18();
      return _render(sc,cam);
    };
    r18._stage18=true;renderer.render=r18;
    diag.rendererWrapped=true;return true;
  }catch(e){diag.renderErr=String(e);return false;}
}
wrapRenderer18();
var _rw18=setInterval(function(){
  if(wrapRenderer18())clearInterval(_rw18);},5);
setTimeout(function(){clearInterval(_rw18);},4000);

diag.ready=true;
})();
