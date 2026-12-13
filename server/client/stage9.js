/* GPA Sindh STAGE 9 (2026-12-13 evening playtest, JagguTest Karachi).
   Boss order stands: fix every deficiency seen, bullets/P92 STAY.
   Root causes fixed here, loaded last, everything guarded:
   - Stage8 dedupe hid the REAL EXIT (toolbar duplicate came first in DOM)
   - openFullMap auto-opened Places; map-close click fell through to JOB
   - Travel km (city centre) != Places km (player) by ~2.3 km everywhere
   - Places search "Sea View" reformatted to SeaView and matched nothing
   - minimap coast polygon + stale cache = mostly black with a small A
   - map majors at fit zoom = tangled black highways; labels clipped
   - white kameez hem + white shalwar = legs invisible/sunk look
   Diag: window.__gpaStage9 */
(function(){
'use strict';
var diag=window.__gpaStage9={version:1};
function $(id){return document.getElementById(id);}
function toastSafe(m){try{if(typeof toast==='function')toast(m);}catch(e){}}
function fmtClock(mins){mins=((Math.round(mins)%1440)+1440)%1440;
  var h=Math.floor(mins/60),m=mins%60,ap=h>=12?'PM':'AM';
  return (h%12===0?12:h%12)+':'+String(m).padStart(2,'0')+' '+ap;}
function fmtDur(mins){mins=Math.max(1,Math.round(mins));
  if(mins<60)return mins+' min';var h=Math.floor(mins/60),m=mins%60;
  return h+' h'+(m?' '+m+' min':'');}
function runLen(r){var L=0;for(var i=1;i<r.length;i++)
  L+=Math.hypot(r[i][0]-r[i-1][0],r[i][1]-r[i-1][1]);return L;}
function nearCityPt(x,z,rad){try{for(var n in CITY_POS){var c=CITY_POS[n];
  if(Math.hypot(x-c.x,z-c.z)<rad)return c;}}catch(e){}return null;}

/* 1) ROAD UNTANGLE, stronger (data level, before world build):
   Stage8 kept every major whose endpoint was near ANY city, so Karachi
   kept its whole street web. Now a major survives only as a real city
   LINK: long run, or endpoint at a city with the other end far away.
   Highways keep long runs + city ends. Connectors: long only. */
try{
  var RN=window.ROADS_NEW;
  if(RN){
    diag.majorsBefore=(RN.majors||[]).length;
    RN.majors=(RN.majors||[]).filter(function(r){
      if(!r||r.length<2)return false;
      var L=runLen(r);if(L>=110)return true;
      if(L<55)return false;
      var a=r[0],b=r[r.length-1];
      var ca=nearCityPt(a[0],a[1],55),cb=nearCityPt(b[0],b[1],55);
      if(ca&&Math.hypot(b[0]-ca.x,b[1]-ca.z)>130)return true;
      if(cb&&Math.hypot(a[0]-cb.x,a[1]-cb.z)>130)return true;
      return false;
    });
    diag.majorsAfter=RN.majors.length;
    diag.highwaysBefore=(RN.highways||[]).length;
    RN.highways=(RN.highways||[]).filter(function(r){
      if(!r||r.length<2)return false;
      if(runLen(r)>=35)return true;
      var a=r[0],b=r[r.length-1];
      return !!(nearCityPt(a[0],a[1],60)||nearCityPt(b[0],b[1],60));
    });
    diag.highwaysAfter=RN.highways.length;
    diag.connBefore=(RN.connectors||[]).length;
    RN.connectors=(RN.connectors||[]).filter(function(r){
      return r&&r.length>1&&runLen(r)>=110;});
    diag.connAfter=RN.connectors.length;
    window._rnBBH=null;window._rnBBM=null; /* stale map bboxes */
  }
}catch(e){diag.roadErr=String(e);}

/* 2) UI: one canonical control each. Toolbar ENTER/EXIT duplicate is
   removed (btnEnter is canonical and NEVER hidden while driving);
   minimap "MAP — TAP" label removed (toolbar MAP + minimap tap stay);
   RUN/JUMP hidden while driving so EXIT/GAS/BRAKE own the corner;
   GAS/BRAKE pinned above the toolbar, panels can never cover them;
   topbar shrinks so the clock pill is never clipped behind Online. */
try{
  var css=document.createElement('style');
  css.textContent=
   '#topbar{max-width:calc(100% - 270px)!important}'+
   '#topbar .pill{font-size:12px!important;padding:4px 8px!important;white-space:nowrap}'+
   '#netPill{max-width:170px;overflow:hidden;text-overflow:ellipsis}'+
   '#minimapLbl{display:none!important}'+
   '#btnGas,#btnBrake{position:fixed!important;right:14px!important;z-index:10002!important;'+
     'width:92px;height:64px;font-size:16px;font-weight:900;border-radius:14px}'+
   '#btnGas{bottom:150px!important}#btnBrake{bottom:78px!important}'+
   '#btnEnter{z-index:10001!important}'+
   '#panel{z-index:10000!important}'+
   '#gpaToolbar{z-index:9998!important}';
  document.head.appendChild(css);
  diag.css=true;
}catch(e){diag.cssErr=String(e);}
function uiTick(){
  try{
    var driving=(typeof inVehicle!=='undefined'&&!!inVehicle);
    var bar=$('gpaToolbar');
    if(bar)bar.querySelectorAll('button').forEach(function(b){
      var t=(b.textContent||'').trim().toUpperCase();
      if(t==='ENTER'||t==='EXIT'||t==='DRIVE')b.style.display='none';
    });
    var be=$('btnEnter');
    if(be&&driving){be.style.display='';be.innerHTML='EXIT';}
    ['btnRun','btnJump','btnRope'].forEach(function(id){
      var b=$(id);if(b&&driving)b.style.display='none';
      else if(b&&!driving&&b.style.display==='none'&&id!=='btnRope')b.style.display='';
    });
    var gas=$('btnGas'),brk=$('btnBrake');
    if(gas)gas.style.display=driving?'':'none';
    if(brk)brk.style.display=driving?'':'none';
    /* interact pill must not duplicate EXIT/JOB over the pedals */
    var ib=$('interact'),it=$('interactBtn');
    if(ib&&driving&&it&&/^(EXIT|JOB)$/.test((it.textContent||'').trim()))
      ib.style.display='none';
  }catch(e){diag.uiErr=String(e);}
}

/* 3) ONE CLOCK: every clock text copies S.gameMin (stage2 ticker),
   refreshed 4x/s so the top pill can never lag a game minute. */
function clockTick(){
  try{
    if(typeof S==='undefined'||!S||S.gameMin==null)return;
    var txt=fmtClock(S.gameMin);
    var hc=$('hudClock');if(hc&&hc.textContent!==txt)hc.textContent=txt;
    document.querySelectorAll('#hud div,#hud span').forEach(function(el){
      if(el.children.length===0&&
         /^\d{1,2}:\d{2}\s*(AM|PM)$/.test((el.textContent||'').trim())&&
         el.textContent.trim()!==txt)el.textContent=txt;
    });
  }catch(e){}
}

/* 4) PANELS ONLY ON EXPLICIT TAP: Places never auto-opens with the
   map; Passenger Job / Shop panels open only after a matching tap,
   so a map-close click can no longer fall through onto JOB. */
var lastTap={text:'',t:0};
document.addEventListener('pointerdown',function(ev){
  try{lastTap={text:(ev.target&&ev.target.textContent||'').trim(),t:Date.now()};}catch(e){}
},true);
try{
  if(typeof openFullMap==='function'&&!openFullMap._stage9){
    var _ofm=openFullMap;
    var ofm9=function(){
      var r=_ofm.apply(this,arguments);
      var mp=$('mapPlaces');if(mp)mp.style.display='none';
      try{if(typeof sizeMap==='function')sizeMap();
          if(typeof drawMap==='function')drawMap();}catch(e){}
      diag.placesAutoClosed=(diag.placesAutoClosed||0)+1;
      return r;
    };
    ofm9._stage9=true;openFullMap=ofm9;window.openFullMap=ofm9;
  }
  if(typeof openPanel==='function'&&!openPanel._stage9){
    var _op=openPanel;
    var op9=function(title){
      var t=String(title||'');
      if(/Passenger Job/i.test(t)&&
         !(/JOB|Passenger Job/i.test(lastTap.text)&&Date.now()-lastTap.t<1500)){
        diag.jobAutoBlocked=(diag.jobAutoBlocked||0)+1;return;
      }
      if(/Shop/i.test(t)&&
         !(/shop|store|Use/i.test(lastTap.text)&&Date.now()-lastTap.t<1500)){
        diag.shopAutoBlocked=(diag.shopAutoBlocked||0)+1;return;
      }
      return _op.apply(this,arguments);
    };
    op9._stage9=true;openPanel=op9;
  }
  diag.panelGuard=true;
}catch(e){diag.panelErr=String(e);}

/* 5) ONE DISTANCE: player -> destination road km, cached per 15u
   cell, used by Travel list, fare, Places rows and the pill alike.
   (Was: Travel city-centre 75.0 vs Places player 77.4, Gwadar
   302 vs 304.2 — the same ~2.3 km spawn offset every time.) */
var kmCache={};
function roadKmTo(x,z){
  try{
    if(typeof player==='undefined'||!player)return null;
    var key=Math.round(player.position.x/15)+','+Math.round(player.position.z/15)+
            '>'+Math.round(x)+','+Math.round(z);
    if(kmCache[key]!=null)return kmCache[key];
    var km=null;
    if(window._graph&&typeof findRoute==='function'){
      var path=findRoute(window._graph,player.position.x,player.position.z,x,z);
      if(path&&path.length>1){
        var pts=[{x:player.position.x,z:player.position.z}].concat(path,[{x:x,z:z}]);
        var u=0;
        for(var i=1;i<pts.length;i++)
          u+=Math.hypot(pts[i].x-pts[i-1].x,pts[i].z-pts[i-1].z);
        km=Math.round(u*0.05*10)/10;
      }
    }
    if(km==null)
      km=Math.round(Math.hypot(x-player.position.x,z-player.position.z)*0.05*1.18*10)/10;
    if(Object.keys(kmCache).length>600)kmCache={};
    kmCache[key]=km;
    return km;
  }catch(e){return null;}
}
diag.roadKmTo=roadKmTo;
function cityKm(name){
  var c=(typeof CITY_POS!=='undefined')?CITY_POS[name]:null;
  return c?roadKmTo(c.x,c.z):null;
}
var SEA_VIEW={name:'Sea View',lat:24.813,lon:67.03};
function seaViewPos(){return {x:(SEA_VIEW.lon-67.5)*900,z:(24.9-SEA_VIEW.lat)*900};}
function mazarPos(){return {x:(67.0408-67.5)*900,z:(24.9-24.8754)*900};}

/* local trip (Sea View / Mazar-e-Quaid): real fare, real arrival on
   clear ground, never wedged between buildings */
window.__gpaLocalTrip=function(place,rate,mode){
  try{
    var pos=place==='Sea View'?seaViewPos():mazarPos();
    var d=roadKmTo(pos.x,pos.z)||1;
    var fare=Math.max(50,Math.round(d*rate));
    if(typeof S==='undefined'||!S)return;
    if(S.cash+S.bank<fare){toastSafe('Not enough money — fare '+fare);return;}
    var pay=Math.min(S.cash,fare);S.cash-=pay;S.bank-=(fare-pay);
    if(typeof closePanel==='function')closePanel();
    toastSafe(mode+' to '+place+' — '+d.toFixed(1)+' km, fare Rs '+fare);
    setTimeout(function(){
      try{
        if(typeof inVehicle!=='undefined'&&inVehicle&&typeof exitVehicle==='function')
          exitVehicle();
        var spot=null;
        for(var r=0;r<=36&&!spot;r+=4)for(var a=0;a<12;a++){
          var t=a/12*Math.PI*2,x=pos.x+Math.cos(t)*r,z=pos.z+Math.sin(t)*r;
          if(typeof collides!=='function'||!collides(x,z,null,null,player,1.2)){
            spot=[x,z];break;}
        }
        if(!spot)spot=[pos.x,pos.z];
        player.position.x=spot[0];player.position.z=spot[1];
        if(typeof groundH==='function')player.position.y=groundH(spot[0],spot[1]);
        S.city='Karachi';
        if(typeof setDest==='function')setDest(pos.x,pos.z,place);
        toastSafe('Arrived: '+place);
        if(typeof updateHUD==='function')updateHUD();
        if(typeof persist==='function')persist();
        diag.localArrived=place;
      }catch(e){diag.localErr=String(e);}
    },Math.min(20000,Math.max(2500,d*400)));
    if(typeof updateHUD==='function')updateHUD();
    if(typeof persist==='function')persist();
  }catch(e){diag.localErr=String(e);}
};

try{
  if(typeof openTravel==='function'&&!openTravel._stage9){
    var ot9=function(kind){
      var rows=CITIES.filter(function(c){return c.name!==S.city;})
        .map(function(c){return {c:c,d:cityKm(c.name)||0};})
        .sort(function(a,b){return a.d-b.d;})
        .map(function(o){
          var c=o.c,d=o.d;
          return '<div class="item"><b>'+c.name+'</b><p>'+d.toFixed(1)+' km — Bus '+
            fmtDur(d/60*60)+' • Train '+fmtDur(d/45*60)+' • Plane '+fmtDur(d/600*60)+
            ' • Taxi '+fmtDur(d/70*60)+'</p>'+
            (kind==='airport'
              ? '<button class="btnSmall" onclick="travelTo(\''+c.name+'\','+d+',30,\'Plane\')">Plane '+fmt(d*30)+'</button>'
              : '<button class="btnSmall" onclick="travelTo(\''+c.name+'\','+d+',5,\'Bus\')">Bus '+fmt(d*5)+'</button> '+
                '<button class="btnSmall" onclick="travelTo(\''+c.name+'\','+d+',3,\'Train\')">Train '+fmt(d*3)+'</button> '+
                '<button class="btnSmall" onclick="travelTo(\''+c.name+'\','+d+',40,\'Taxi\')">Taxi '+fmt(d*40)+'</button>')+'</div>';
        }).join('');
      var local='';
      if(kind!=='airport'&&S.city==='Karachi'){
        [['Sea View',seaViewPos()],['Mazar-e-Quaid',mazarPos()]].forEach(function(p){
          var d=roadKmTo(p[1].x,p[1].z)||0;
          local+='<div class="item"><b>'+p[0]+' (Karachi)</b><p>'+d.toFixed(1)+
            ' km — Taxi '+fmtDur(d/70*60)+' • Bus '+fmtDur(d/60*60)+'</p>'+
            '<button class="btnSmall" onclick="__gpaLocalTrip(\''+p[0]+'\',40,\'Taxi\')">Taxi '+fmt(Math.max(50,d*40))+'</button> '+
            '<button class="btnSmall" onclick="__gpaLocalTrip(\''+p[0]+'\',5,\'Bus\')">Bus '+fmt(Math.max(50,d*5))+'</button></div>';
        });
      }
      openPanel(kind==='airport'?'Airport — Flights':'Travel — Bus / Train / Taxi',
        '<p>Fares: Bus Rs 5/km • Train Rs 3/km • Plane Rs 30/km • Taxi Rs 40/km. '+
        'Distance is the same road km as Places and the map pill.</p>'+local+rows);
    };
    ot9._stage9=true;openTravel=ot9;
    diag.travelPanel9=true;
  }
  /* fare must equal the unified km x rate, whatever inner wrappers did */
  if(typeof window.travelTo==='function'&&!window.travelTo._stage9){
    var _tt9=window.travelTo;
    var tt9=function(city,d,rate,mode){
      var want=cityKm(city);if(want==null)want=d;
      var before=(typeof S!=='undefined'&&S)?(S.cash+S.bank):null;
      var r=_tt9(city,want,rate,mode);
      try{
        if(before!=null&&S&&S.trip){
          var charged=before-(S.cash+S.bank);
          var listed=Math.round(want*rate);
          if(charged!==listed){
            S.cash+=(charged-listed);
            diag.fareUnified=(diag.fareUnified||0)+1;
          }
          S.trip.farePaid=listed;S.trip.km9=want;
          if(typeof updateHUD==='function')updateHUD();
          if(typeof persist==='function')persist();
        }
      }catch(e){}
      return r;
    };
    tt9._stage9=true;window.travelTo=tt9;
    diag.fareUnifiedGuard=true;
  }
}catch(e){diag.travelErr=String(e);}

/* Places rows: same km, stable Sea View number + one arrival time.
   Stage2 recomputed from a moving route and flipped 1.4/1.9/25.8. */
function placesTick(){
  try{
    var mp=$('mapPlaces');
    if(!mp||mp.style.display==='none')return;
    if(typeof mapPlaceList!=='function'||typeof player==='undefined'||!player)return;
    var list=mapPlaceList();
    var now=(typeof S!=='undefined'&&S)?S.gameMin:null;
    mp.querySelectorAll('.placeBtn').forEach(function(row){
      var m=(row.getAttribute('onclick')||'').match(/markPlace\((\d+)\)/);
      if(!m)return;
      var p=list[parseInt(m[1],10)];if(!p)return;
      var name=p.n.replace(/^[^A-Za-z]+/,'');
      var isCity=(typeof CITY_POS!=='undefined'&&!!CITY_POS[name]);
      if(!isCity&&name!=='Sea View'&&name!=='Mazar-e-Quaid')return;
      var km=roadKmTo(p.x,p.z);if(km==null)return;
      var small=row.querySelector('small');if(!small)return;
      var mins=km; /* 60 km/h drive */
      var t=km.toFixed(1)+' km • ~'+fmtDur(mins)+' drive'+
            (now!=null?' • arrive '+fmtClock(now+mins):'');
      if(small.textContent!==t)small.textContent=t;
    });
  }catch(e){diag.placesTickErr=String(e);}
}

/* 6) MINIMAP never black: bust every stale-cache layer, then verify
   the painted pixels; if mostly dark in daytime, repaint a clean
   minimap (land, sea south, roads, arrow, N) ourselves. */
try{
  if(typeof drawMinimap==='function'&&!drawMinimap._stage9){
    var _dmm9=drawMinimap,lastPaint=0;
    var dmm9=function(){
      window._mmLast=null;
      var r=_dmm9();
      try{
        var cv=$('minimap');
        if(!cv||typeof player==='undefined'||!player)return r;
        if(Date.now()-lastPaint<900)return r;
        var c=cv.getContext('2d'),W=cv.width,H=cv.height;
        var img=c.getImageData(0,0,W,H).data,dark=0,n=0;
        for(var i=0;i<img.length;i+=16*4){
          n++;if(img[i]+img[i+1]+img[i+2]<90)dark++;
        }
        var day=(typeof S!=='undefined'&&S)?(S.gameMin>360&&S.gameMin<1140):true;
        if(day&&n&&dark/n>0.55){
          lastPaint=Date.now();
          var px=player.position.x,pz=player.position.z,sc=0.30;
          c.fillStyle=px<-450?'#a98a56':'#2e6b34';c.fillRect(0,0,W,H);
          /* sea: south of the real coast near Karachi/Gwadar */
          var sv=seaViewPos();
          if(Math.hypot(px-sv.x,pz-sv.z)<900){
            var seaY=H/2+(sv.z+55-pz)*sc;
            c.fillStyle='#0e5e8a';c.fillRect(0,Math.max(0,seaY),W,H);
          }
          c.strokeStyle='#14161a';c.lineCap='round';c.lineWidth=3;
          c.beginPath();
          if(typeof roadLinks!=='undefined')roadLinks.forEach(function(s){
            var x1=W/2+(s[0]-px)*sc,y1=H/2+(s[1]-pz)*sc;
            var x2=W/2+(s[2]-px)*sc,y2=H/2+(s[3]-pz)*sc;
            if((x1<-20&&x2<-20)||(x1>W+20&&x2>W+20)||
               (y1<-20&&y2<-20)||(y1>H+20&&y2>H+20))return;
            c.moveTo(x1,y1);c.lineTo(x2,y2);
          });
          c.stroke();
          if(typeof dest!=='undefined'&&dest&&typeof routeCache!=='undefined'&&
             routeCache.length>1){
            c.strokeStyle='#ffd21f';c.lineWidth=3.6;c.beginPath();
            routeCache.forEach(function(p,i){
              var x=W/2+(p.x-px)*sc,y=H/2+(p.z-pz)*sc;
              if(i)c.lineTo(x,y);else c.moveTo(x,y);
            });c.stroke();
          }
          c.save();c.translate(W/2,H/2);
          c.fillStyle='#2563eb';c.strokeStyle='#fff';c.lineWidth=2;
          c.beginPath();c.moveTo(0,-11);c.lineTo(7,8);c.lineTo(0,4);
          c.lineTo(-7,8);c.closePath();c.fill();c.stroke();c.restore();
          c.fillStyle='rgba(0,0,0,.6)';c.fillRect(4,4,24,20);
          c.fillStyle='#fff';c.font='bold 13px system-ui';c.fillText('N↑',7,19);
          diag.minimapRepainted=(diag.minimapRepainted||0)+1;
        }
      }catch(e){diag.mmErr=String(e);}
      return r;
    };
    dmm9._stage9=true;drawMinimap=dmm9;
    diag.minimapGuard9=true;
  }
}catch(e){diag.mmWrapErr=String(e);}

/* 7) FULL MAP: labels clamped inside the canvas, priority first, no
   overlap, province names only at fit zoom, POI names only zoomed;
   sea repainted over blue wedges/white polygons south of the coast;
   route redrawn on top. */
try{
  if(typeof drawMap==='function'&&!drawMap._stage9){
    var _dm9=drawMap;
    var PRIO=['SINDH','PUNJAB','BALOCHISTAN','KHYBER PAKHTUNKHWA',
      'GILGIT-BALTISTAN','AZAD KASHMIR','ARABIAN SEA','Karachi','Hyderabad',
      'Sukkur','Larkana','Jacobabad','Shikarpur','Ghotki','Khairpur','Thatta',
      'Nawabshah','Dadu','Mirpurkhas','Lahore','Quetta','Peshawar','Islamabad',
      'Multan','Faisalabad','Rawalpindi','You'];
    function rank(t){var i=PRIO.indexOf(t);return i<0?100:i;}
    var dm9=function(){
      var mc=$('mapCanvas');if(!mc)return _dm9();
      var ctx=mc.getContext('2d'),labels=[];
      var of=ctx.fillText,os=ctx.strokeText;
      ctx.fillText=function(t,x,y){
        labels.push({t:String(t),x:x,y:y,font:ctx.font,fill:ctx.fillStyle,
                     align:ctx.textAlign});};
      ctx.strokeText=function(){};
      var r;
      try{r=_dm9();}finally{ctx.fillText=of;ctx.strokeText=os;}
      try{
        var W=mc.width,H=mc.height;
        var zoom=(typeof mapZoom!=='undefined')?mapZoom:1;
        /* sea repaint south of real coast */
        if(typeof REALMAP!=='undefined'&&REALMAP.coast&&
           typeof mapWorldToScreen==='function'){
          ctx.save();ctx.beginPath();
          var started=false;
          REALMAP.coast.forEach(function(q){
            var a=[(q[0]-67.5)*900,(24.9-q[1])*900];
            var b=mapWorldToScreen(a[0],a[1]);
            if(!started){ctx.moveTo(b[0],b[1]);started=true;}
            else ctx.lineTo(b[0],b[1]);
          });
          ctx.lineTo(W,H);ctx.lineTo(0,H);ctx.closePath();
          ctx.fillStyle='#0e5e8a';ctx.fill();ctx.restore();
        }
        /* route back on top of the sea */
        if(typeof dest!=='undefined'&&dest&&typeof routeCache!=='undefined'&&
           routeCache.length>1&&typeof mapWorldToScreen==='function'){
          ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
          [['rgba(0,0,0,.65)',6.5],['#ffd21f',3.8]].forEach(function(st){
            ctx.strokeStyle=st[0];ctx.lineWidth=st[1];ctx.beginPath();
            routeCache.forEach(function(p,i){
              var b=mapWorldToScreen(p.x,p.z);
              if(i)ctx.lineTo(b[0],b[1]);else ctx.moveTo(b[0],b[1]);
            });ctx.stroke();
          });ctx.restore();
        }
        labels.sort(function(a,b){return rank(a.t)-rank(b.t);});
        var boxes=[],seen={},kept=0;
        ctx.save();
        labels.forEach(function(L){
          if(!L.t||/^[^\w]*$/.test(L.t))return;
          var rk=rank(L.t);
          if(zoom<1.7&&rk>7&&rk<100&&
             ['Karachi','Lahore','Quetta','Peshawar','Islamabad'].indexOf(L.t)<0)return;
          if(zoom<3&&rk>=100)return;
          if(zoom>=2&&rk<6)return; /* province names off when zoomed */
          if(seen[L.t])return;
          ctx.font=L.font;
          var fs=parseFloat((String(L.font).match(/([\d.]+)px/)||[0,12])[1])||12;
          var w=ctx.measureText(L.t).width;
          var x=L.x,y=L.y;
          var x0=L.align==='center'?x-w/2:(L.align==='right'?x-w:x);
          if(x0<4){x+=4-x0;x0=4;}
          if(x0+w>W-4){x-=(x0+w-(W-4));x0=W-4-w;}
          if(y<fs+4)y=fs+4;
          if(y>H-4)y=H-4;
          var box=[x0-6,y-fs-4,x0+w+6,y+6];
          for(var i=0;i<boxes.length;i++){var b=boxes[i];
            if(box[0]<b[2]&&box[2]>b[0]&&box[1]<b[3]&&box[3]>b[1])return;}
          boxes.push(box);seen[L.t]=1;kept++;
          ctx.textAlign=L.align||'left';
          ctx.lineWidth=3;ctx.strokeStyle='rgba(0,0,0,.78)';
          ctx.strokeText(L.t,x,y);
          ctx.fillStyle=L.fill;ctx.fillText(L.t,x,y);
        });
        ctx.restore();
        diag.mapLabelsKept=kept;diag.mapLabelsSeen=labels.length;
      }catch(e){diag.mapErr=String(e);}
      return r;
    };
    dm9._stage9=true;drawMap=dm9;
    diag.mapGuard9=true;
  }
}catch(e){diag.mapWrapErr=String(e);}

/* 8) CHARACTER LEGS visible: dark shalwar + shoes, shorter hem,
   frustumCulled off, never sunk below ground on foot. */
function legsTick(){
  try{
    if(typeof playerParts==='undefined'||!playerParts)return;
    var pp=playerParts;
    [pp.legL,pp.legR,pp.shinL,pp.shinR].forEach(function(o){
      if(o){o.visible=true;o.frustumCulled=false;
        o.traverse(function(m){m.visible=true;m.frustumCulled=false;});}
    });
    if(typeof mat==='function'){
      [pp.legMeshL,pp.legMeshR].forEach(function(m){
        if(m)m.material=mat(0x334155);});
      [pp.shinL,pp.shinR].forEach(function(sh){
        if(sh)sh.children.forEach(function(c){
          if(c.isMesh&&c.position.y>-0.3)c.material=mat(0x2b3648);});
      });
    }
    if(pp.hemMesh){pp.hemMesh.scale.y=0.55;pp.hemMesh.position.y=-0.16;}
    if(typeof player!=='undefined'&&player&&
       (typeof inVehicle==='undefined'||!inVehicle)&&
       typeof groundH==='function'){
      var gh=groundH(player.position.x,player.position.z);
      if(player.position.y<gh)player.position.y=gh;
      if(pp.body&&pp.body.position.y<0)pp.body.position.y=0;
      player.visible=true;
    }
  }catch(e){diag.legsErr=String(e);}
}

/* 9) FORTUNER finish: full-width tyres with rims on every wheel
   pivot (GLB bucket cut made them thin/detached), lamp clusters
   inset flush (no protruding tail blocks), stray grey cylinder
   (snorkel) hidden, white stays white / black stays black. */
function fortunerFix(car){
  try{
    if(!car||car.userData._stage9Fixed)return;
    car.userData._stage9Fixed=true;
    var isWhite=/White/.test(car.userData.type||'');
    car.traverse(function(o){
      if(o.userData&&o.userData.isFortunerWheel&&typeof THREE!=='undefined'){
        var tyre=new THREE.Mesh(
          new THREE.CylinderGeometry(0.55,0.55,0.36,20),
          new THREE.MeshLambertMaterial({color:0x14161a}));
        tyre.rotation.x=Math.PI/2;
        var rim=new THREE.Mesh(
          new THREE.CylinderGeometry(0.30,0.30,0.38,12),
          new THREE.MeshLambertMaterial({color:0xb9c0c7}));
        rim.rotation.x=Math.PI/2;
        o.add(tyre);o.add(rim);
        diag.tyresAdded=(diag.tyresAdded||0)+1;
      }
      if(o.isMesh&&o.userData&&
         (o.userData.isFortunerBrake||o.userData.isFortunerHeadlight||
          o.userData.isFortunerIndL||o.userData.isFortunerIndR)){
        o.geometry=o.geometry.clone();
        var rear=!!o.userData.isFortunerBrake;
        var m=new THREE.Matrix4()
          .makeTranslation(rear?-2.50:2.50,0,0)
          .multiply(new THREE.Matrix4().makeScale(0.45,0.85,0.92))
          .multiply(new THREE.Matrix4().makeTranslation(rear?2.56:-2.55,0,0));
        o.geometry.applyMatrix4(m);
        diag.lampsInset=(diag.lampsInset||0)+1;
      }
      /* grey snorkel cylinder stuck on the body */
      if(o.isMesh&&o.geometry&&o.geometry.type==='CylinderGeometry'){
        var p=o.geometry.parameters||{};
        if((p.height||0)>0.8&&(p.radiusTop||1)<0.16&&o.position.y>0.9){
          o.visible=false;diag.snorkelHidden=(diag.snorkelHidden||0)+1;
        }
      }
    });
    diag.fortunerFixed=(diag.fortunerFixed||0)+1;
    diag.fortunerColour=isWhite?'white':'black';
  }catch(e){diag.fortErr=String(e);}
}
function vehiclesTick(){
  try{
    if(typeof vehicles3d==='undefined')return;
    vehicles3d.forEach(function(v){
      if(v.userData&&v.userData.isFortunerGLB)fortunerFix(v);
    });
  }catch(e){}
}
/* GARAGE spawn in view: beside the player, facing him, on ground —
   never clipped at the bottom of the screen. */
document.addEventListener('click',function(ev){
  var t=(ev.target&&ev.target.textContent||'').trim().toUpperCase();
  if(t.indexOf('GARAGE')<0)return;
  setTimeout(function(){
    try{
      if(typeof vehicles3d==='undefined'||typeof player==='undefined'||!player)return;
      var own=null;
      vehicles3d.forEach(function(v){
        if(v.userData&&v.userData.ownedByMe)own=v;});
      if(!own)return;
      var yw=(typeof yaw!=='undefined')?yaw:0;
      var spots=[[6,3],[-6,3],[7,0],[-7,0],[0,8]];
      for(var i=0;i<spots.length;i++){
        var x=player.position.x+Math.sin(yw)*spots[i][1]+Math.cos(yw)*spots[i][0];
        var z=player.position.z+Math.cos(yw)*spots[i][1]-Math.sin(yw)*spots[i][0];
        if(typeof collides==='function'&&collides(x,z,null,null,null,2.6))continue;
        own.position.x=x;own.position.z=z;
        own.rotation.set(0,Math.atan2(player.position.x-x,player.position.z-z),0);
        if(typeof groundH==='function')own.position.y=groundH(x,z);
        diag.garageInView=true;
        break;
      }
      fortunerFix(own);
    }catch(e){diag.garageErr=String(e);}
  },450);
},true);

/* 10) FLOATING JUNK near the player: slab walls/platforms, thin
   planes across the screen, floating/tilted lamp poles, red-orange
   route ribbons (route is yellow only). Chunked, once per area. */
var junkDone={};
function junkTick(){
  try{
    if(typeof scene==='undefined'||!scene||typeof player==='undefined'||!player||
       typeof THREE==='undefined')return;
    var cell=Math.round(player.position.x/300)+','+Math.round(player.position.z/300);
    if(junkDone[cell])return;
    junkDone[cell]=true;
    if(typeof routeDashes!=='undefined'&&routeDashes)routeDashes.visible=false;
    var meshes=[];
    scene.traverse(function(o){
      if(o.isMesh&&o.geometry&&o.visible)meshes.push(o);});
    var idx=0,px=player.position.x,pz=player.position.z;
    (function chunk(){
      var t0=performance.now();
      while(idx<meshes.length&&performance.now()-t0<5){
        var o=meshes[idx++];
        try{
          var wp=new THREE.Vector3();o.getWorldPosition(wp);
          if(Math.hypot(wp.x-px,wp.z-pz)>420)continue;
          var p=o.geometry.parameters||{};
          var w=(p.width||0)*Math.abs(o.scale.x||1),
              h=(p.height||0)*Math.abs(o.scale.y||1),
              d=(p.depth||0)*Math.abs(o.scale.z||1);
          var gh=(typeof groundH==='function')?groundH(wp.x,wp.z):0;
          /* thin plane floating across the view */
          if(o.geometry.type==='PlaneGeometry'&&w>22&&d>8&&wp.y>gh+2.5){
            o.visible=false;diag.planesHidden=(diag.planesHidden||0)+1;continue;
          }
          /* floating slab wall / platform */
          if(w>11&&h>2.5&&d<1.2&&wp.y-h/2>gh+3){
            o.visible=false;diag.slabWallsHidden=(diag.slabWallsHidden||0)+1;continue;
          }
          if(h>0&&h<0.9&&w>14&&d>9&&wp.y>gh+2.5){
            o.visible=false;diag.platformsHidden=(diag.platformsHidden||0)+1;continue;
          }
          /* floating / tilted lamp pole: straighten + ground */
          if(o.geometry.type==='CylinderGeometry'&&(p.height||0)>3.5&&
             (p.radiusTop||1)<0.35&&!o.isInstancedMesh){
            var bottom=wp.y-(p.height||0)/2;
            if(bottom>gh+0.6||Math.abs(o.rotation.x)>0.06||Math.abs(o.rotation.z)>0.06){
              o.rotation.x=0;o.rotation.z=0;
              o.position.y-=(bottom-gh);
              diag.polesGrounded=(diag.polesGrounded||0)+1;
            }
          }
          /* red/orange ribbon lying on the ground (not a vehicle part) */
          if(h>0&&h<0.35&&w>6&&o.material&&o.material.color&&
             wp.y<gh+0.6&&o.parent===scene){
            var c=o.material.color;
            if(c.r>0.55&&c.g<0.45&&c.b<0.25){
              o.visible=false;diag.ribbonsHidden=(diag.ribbonsHidden||0)+1;
            }
          }
        }catch(e){}
      }
      if(idx<meshes.length)setTimeout(chunk,0);
      else diag.junkScanDone=true;
    })();
  }catch(e){diag.junkErr=String(e);}
}

/* 11) SEA VIEW reachable on foot/car: promenade road from Karachi
   centre to Sea View in the routing graph + roadLinks, colliders
   cleared at the destination so the car never wedges. */
var seaRoadDone=false;
function seaRoadTick(){
  try{
    if(seaRoadDone||typeof scene==='undefined'||!scene||
       typeof player==='undefined'||!player)return;
    var k=CITY_POS&&CITY_POS.Karachi;if(!k)return;
    if(Math.hypot(player.position.x-k.x,player.position.z-k.z)>1400)return;
    seaRoadDone=true;
    var sv=seaViewPos();
    if(typeof roadSeg==='function'){
      roadSeg(k.x,k.z+20,sv.x+30,sv.z-16,8,true);
      roadSeg(sv.x-90,sv.z-16,sv.x+90,sv.z-16,8,true);
    }
    if(typeof roadLinks!=='undefined'){
      roadLinks.push([k.x,k.z+20,sv.x+30,sv.z-16]);
      roadLinks.push([sv.x-90,sv.z-16,sv.x+90,sv.z-16]);
    }
    if(window._graph&&window._graph.N&&window._graph.E){
      var g=window._graph,prev=null;
      for(var i=0;i<=10;i++){
        var x=k.x+(sv.x+30-k.x)*i/10,z=(k.z+20)+(sv.z-16-(k.z+20))*i/10;
        g.N.push({x:x,z:z});
        var id=g.N.length-1;g.E[id]=[];
        if(prev!=null){
          var w=Math.hypot(x-g.N[prev].x,z-g.N[prev].z);
          g.E[prev].push([id,w]);g.E[id].push([prev,w]);
        }
        prev=id;
      }
      diag.seaRoadGraph=true;
    }
    if(typeof colliders!=='undefined'){
      var before=colliders.length;
      for(var j=colliders.length-1;j>=0;j--){
        var c=colliders[j];
        if(Math.hypot(c.x-sv.x,c.z-sv.z)<20&&!c.kind)colliders.splice(j,1);
      }
      diag.seaCollidersCleared=before-colliders.length;
      if(typeof buildColliderHash==='function')buildColliderHash();
    }
    kmCache={};
    diag.seaRoad=true;
  }catch(e){diag.seaRoadErr=String(e);}
}

/* 12) CONTINUE first click never lost: if the boss tapped Continue
   while scripts were still loading (early queue in app.js), fire it
   now that the handler exists. */
try{
  window.__gpaContinueReady=true;
  if(window.__gpaContinueQueued){
    var cb=$('btnContinue');
    if(cb&&!cb.classList.contains('hidden')){
      window.__gpaContinueQueued=false;
      setTimeout(function(){try{cb.click();}catch(e){}},300);
      diag.continueQueuedFired=true;
    }
  }
}catch(e){}

setInterval(function(){uiTick();clockTick();placesTick();},250);
setInterval(function(){legsTick();vehiclesTick();junkTick();seaRoadTick();},900);
diag.ready=true;
})();
