/* GPA Sindh STAGE 5 (2026-12-13 boss: start fixing tour defects now)
   Root causes found in code:
   - project5 AND project6 both run visible travel: two trip vehicles
     fight over inVehicle/player (clipped train/bus, GAS does nothing,
     EXIT re-boarded, arrival scene stale until reload, movement-XP
     rocket from seat-lock snapping between vehicles).
   - stage3 plane auto-exit fights the plane trip vehicle.
   - arriveTrip depends on the hidden overlay timer; if it is cleared
     the fare is charged and arrival never happens in place.
   - hudCity/hudClock only set at login/arrival; stale city/clock.
   - syncSave drops saves while one is in flight (no retry), and the
     server blindly overwrote newer saves with older ones (fixed in
     services.js too).
   Loaded last; base index untouched. Diag: window.__gpaStage5 */
(function(){
'use strict';
var diag=window.__gpaStage5={version:1};
function $(id){return document.getElementById(id);}
function toastSafe(m){try{if(typeof toast==='function')toast(m);}catch(e){}}
var BALOCH=['Gwadar','Turbat','Panjgur','Khuzdar','Quetta','Sibi','Chaman','Pishin','Zhob','Dera Murad Jamali','Sui','Hub','Lasbela','Kharan','Washuk','Awaran','Kalat','Mastung','Nushki','Dalbandin','Jiwani','Pasni','Ormara','Bela','Uthal','Dera Bugti','Kohlu','Barkhan','Loralai','Musakhel','Killa Saifullah','Killa Abdullah','Surab','Gandawah','Jhal Magsi','Usta Muhammad','Tambo'];

/* 1) ONE visible-travel system only (project6, the superset).
   project5's trip vehicle is ended and never restarted. */
function killDupTrip(){
  try{
    if(typeof P5_WAVES!=='undefined')P5_WAVES.visibleTravel=false;
    if(typeof P4_WAVES!=='undefined')P4_WAVES.visibleTravel=false;
    if(typeof P5_TRIP!=='undefined'&&P5_TRIP.active&&typeof p5TripEnd==='function'){p5TripEnd();diag.p5TripEnded=(diag.p5TripEnded||0)+1;}
    if(typeof P4_TRIP!=='undefined'&&P4_TRIP.active&&typeof p4TripEnd==='function'){p4TripEnd();diag.p4TripEnded=(diag.p4TripEnded||0)+1;}
  }catch(e){}
}
killDupTrip();setInterval(killDupTrip,1500);

/* 2) TRAVEL: no double fare, clear feedback, arrival watchdog. */
var lastTripKey='';
try{
  if(typeof window.travelTo==='function'){
    var _travelTo=window.travelTo;
    window.travelTo=function(city,d,rate,mode){
      try{
        if(typeof S!=='undefined'&&S&&S.trip){
          toastSafe('🚌 Already travelling to '+S.trip.city+' — wait for arrival');
          diag.doubleFareBlocked=(diag.doubleFareBlocked||0)+1;
          return;
        }
        if(typeof S!=='undefined'&&S&&city===S.city){toastSafe('You are already in '+city);return;}
      }catch(e){}
      var before=(typeof S!=='undefined'&&S)?(S.cash+S.bank):null;
      var r=_travelTo(city,d,rate,mode);
      try{
        if(S&&S.trip){
          diag.tripsBooked=(diag.tripsBooked||0)+1;
          toastSafe(mode+' to '+city+' — arriving automatically, please wait');
        }else if(before!=null&&(S.cash+S.bank)===before){
          /* silent-button defect: say why nothing happened */
          toastSafe('Travel did not start — check money / try again');
          diag.travelSilent=(diag.travelSilent||0)+1;
        }
      }catch(e){}
      return r;
    };
    diag.travelGuard=true;
  }
}catch(e){diag.travelErr=String(e);}

/* EXIT during a booked trip must not eject the player mid-route
   (stage3 plane auto-exit + user EXIT both fought the trip vehicle). */
try{
  if(typeof exitVehicle==='function'){
    var _exitVehicle=exitVehicle;
    exitVehicle=function(){
      try{
        if(typeof S!=='undefined'&&S&&S.trip){
          diag.exitDuringTripBlocked=(diag.exitDuringTripBlocked||0)+1;
          return;
        }
      }catch(e){}
      return _exitVehicle();
    };
    diag.exitGuard=true;
  }
}catch(e){diag.exitErr=String(e);}

function fmtClock(){
  try{
    var gm=S.gameMin%1440,h=Math.floor(gm/60),m=gm%60,ap=h>=12?'PM':'AM';
    return (h%12===0?12:h%12)+':'+String(m).padStart(2,'0')+' '+ap;
  }catch(e){return '';}
}
function nearestCity(){
  try{
    if(typeof player==='undefined'||!player||typeof CITY_POS==='undefined')return null;
    var best=null,bd=1e18;
    for(var name in CITY_POS){
      var cp=CITY_POS[name];if(!cp)continue;
      var d=Math.hypot(player.position.x-cp.x,player.position.z-cp.z);
      if(d<bd){bd=d;best=name;}
    }
    return best?{name:best,d:bd}:null;
  }catch(e){return null;}
}

/* 3) Watchdog + HUD sync + arrival cleanup, 2x/sec (cheap). */
setInterval(function(){
  try{
    if(typeof S==='undefined'||!S)return;
    /* arrival watchdog: fare charged => arrival MUST happen in place */
    if(S.trip&&S.trip.endTs&&Date.now()>=S.trip.endTs&&typeof arriveTrip==='function'){
      diag.watchdogArrivals=(diag.watchdogArrivals||0)+1;
      arriveTrip();
    }
    /* trip just ended: leave trip vehicle, stand in the city */
    var key=S.trip?(S.trip.from+'|'+S.trip.city+'|'+S.trip.startTs):'';
    if(lastTripKey&&!key){ window.__gpaTripEndedAt=Date.now();
      diag.tripsArrived=(diag.tripsArrived||0)+1;
      try{
        if(typeof inVehicle!=='undefined'&&inVehicle&&
           /^(Train|Bus|Plane|Taxi)$/.test(String(inVehicle.userData.type||''))){
          var v=inVehicle;inVehicle=null;v.visible=false;
          if(typeof player!=='undefined'&&player&&typeof CITY_POS!=='undefined'&&CITY_POS[S.city]){
            var cp=CITY_POS[S.city];
            if(Math.hypot(player.position.x-cp.x,player.position.z-cp.z)>500){
              player.position.set(cp.x,0,cp.z+30);
            }
            if(typeof groundH==='function')player.position.y=groundH(player.position.x,player.position.z);
          }
          diag.tripVehicleExited=(diag.tripVehicleExited||0)+1;
        }
      }catch(e){}
      toastSafe('✅ Arrived in '+S.city);
      try{if(typeof updateHUD==='function')updateHUD();if(typeof persist==='function')persist();}catch(e){}
    }
    lastTripKey=key;
    /* stale city: if standing in another city centre, that IS the city */
    if(!S.trip){
      var nc=nearestCity();
      if(nc&&nc.d<180&&nc.name!==S.city){ /* Stage7: 200u margin never fired for close cities */
        S.city=nc.name;diag.cityResynced=(diag.cityResynced||0)+1;
      }
    }
    /* HUD city + clock always agree with S */
    var hc=$('hudCity');
    if(hc)hc.textContent=S.trip?(S.trip.from+' → '+S.trip.city):S.city;
    var hk=$('hudClock');if(hk)hk.textContent=fmtClock();
    var tt=$('toast');
    if(tt&&/^[A-Za-z ]+ • \d{1,2}:\d{2} [AP]M$/.test((tt.textContent||'').trim()))
      tt.textContent=S.city+' • '+fmtClock();
    /* pedals/ENTER make no sense on a booked trip (GAS confusion) */
    var travelling=!!S.trip;
    ['btnGas','btnBrake'].forEach(function(id){
      var b=$(id);if(b&&travelling)b.style.display='none';
    });
    /* duplicate MENU (toolbar + actions) and duplicate Use */
    var bar=$('gpaToolbar'),bm=$('btnMenu');
    if(bar&&bm&&bar.style.display!=='none')bm.style.display='none';
    var ib=$('interact'),it=$('interactTxt');
    if(ib&&it&&/vehicle|car|drive|train|bus|plane|taxi/i.test(it.textContent||''))
      ib.style.display='none';
    /* sunk character: lift back to ground when on foot */
    if(!travelling&&typeof inVehicle!=='undefined'&&!inVehicle&&
       typeof player!=='undefined'&&player&&typeof groundH==='function'){
      var gh=groundH(player.position.x,player.position.z);
      if(player.position.y<gh-0.25){player.position.y=gh;diag.playerLifted=(diag.playerLifted||0)+1;}
    }
  }catch(e){}
},500);

/* 4) XP/level must not rocket while idle/travelling.
   Movement km during a booked trip is already credited at booking;
   addXP is rate-limited (90 XP/min) whatever the source. */
try{
  if(typeof evtKm==='function'){
    var _evtKm=evtKm;
    evtKm=function(km){
      try{
        if(typeof S!=='undefined'&&S&&S.trip&&(Date.now()-S.trip.startTs>2000)){
          diag.tripKmIgnored=(diag.tripKmIgnored||0)+1;return;
        }
        /* Stage7: teleport/arrival frame must not credit whole trip as walked km */
        if(window.__gpaTripEndedAt&&Date.now()-window.__gpaTripEndedAt<4000){
          diag.tripKmIgnored=(diag.tripKmIgnored||0)+1;return;
        }
        km=Math.min(Math.max(km||0,0),2);
      }catch(e){}
      return _evtKm(km);
    };
  }
  if(typeof addXP==='function'){
    var _addXP=addXP,bucket=90,lastRefill=Date.now();
    addXP=function(xp,rp){
      var now=Date.now();
      bucket=Math.min(90,bucket+(now-lastRefill)/60000*90);lastRefill=now;
      var give=Math.min(Math.max(xp||0,0),Math.floor(bucket));
      if(give<(xp||0))diag.xpRateLimited=(diag.xpRateLimited||0)+1;
      bucket-=give;
      return _addXP(give,Math.min(rp||0,Math.ceil(give*0.7)));
    };
  }
  diag.xpGuard=true;
}catch(e){diag.xpErr=String(e);}

/* 5) SAVE: never lose the last state. persist() also records position;
   a debounced server sync retries after any in-flight sync finishes;
   leaving the page saves locally at once. */
try{
  if(typeof persist==='function'){
    var _persist=persist,syncTimer=null;
    persist=function(){
      try{
        if(typeof S!=='undefined'&&S&&!S.trip&&
           typeof player!=='undefined'&&player){
          var cp=(typeof CITY_POS!=='undefined'&&CITY_POS[S.city])||{x:0,z:0};
          S.x=Math.round(player.position.x-cp.x);S.z=Math.round(player.position.z-cp.z); /* Stage7: save is city-relative */
        }
      }catch(e){}
      var r=_persist();
      try{
        if(typeof token!=='undefined'&&token&&typeof syncSaveToServer==='function'){
          clearTimeout(syncTimer);
          syncTimer=setTimeout(function(){try{syncSaveToServer();diag.saveRetries=(diag.saveRetries||0)+1;}catch(e){}},1600);
        }
      }catch(e){}
      return r;
    };
    window.addEventListener('beforeunload',function(){try{_persist();}catch(e){}});
    document.addEventListener('visibilitychange',function(){
      if(document.hidden)try{_persist();}catch(e){}
    });
    diag.saveGuard=true;
  }
}catch(e){diag.saveErr=String(e);}

/* 6) Nameplate clipped at both ends: short label fits the sprite.
   Rank/level already show in the HUD pills. */
try{
  if(typeof spriteLabel==='function'){
    spriteLabel=function(){return (typeof S!=='undefined'&&S&&S.name)?S.name:'Player';};
    diag.shortNameplate=true;
  }
}catch(e){}

/* 7) Minimap: Balochistan is brown/desert (stage3 x<-900 missed
   Quetta/Khuzdar/Chaman). Tint by city, keep the player arrow. */
try{
  if(typeof drawMinimap==='function'){
    var _dmm=drawMinimap;
    drawMinimap=function(){
      var r=_dmm();
      try{
        if(false){ /* Stage8: stage3 already tints; double tint darkened minimap */
          var cv=$('minimap');if(!cv)return r;
          var c=cv.getContext('2d');
          c.save();c.globalCompositeOperation='multiply';
          c.fillStyle='rgba(214,178,120,0.9)';c.fillRect(0,0,cv.width,cv.height);
          c.restore();
          c.save();c.translate(cv.width/2,cv.height/2);
          c.fillStyle='#2563eb';c.strokeStyle='#fff';c.lineWidth=2;
          c.beginPath();c.moveTo(0,-11);c.lineTo(7,8);c.lineTo(0,4);c.lineTo(-7,8);
          c.closePath();c.fill();c.stroke();c.restore();
          diag.minimapBrown=true;
        }
      }catch(e){}
      return r;
    };
  }
}catch(e){diag.mmErr=String(e);}

diag.ready=true;
})();
