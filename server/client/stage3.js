/* GPA Sindh STAGE 3 (2026-12-13 boss: check properly, fix, too late)
   Tour defects: hang/lag, bank math, money/level runaway, plane stuck,
   distance mismatch, Gwadar sea/road, Turbat road/poles, minimap colour,
   giant labels, duplicate Use, rank mismatch, avatar lying, Places lag,
   multiple estimates, camera in terrain, black back panel.
   Loaded after buildings.js; base index untouched. Diag: window.__gpaStage3 */
(function(){
'use strict';
var diag=window.__gpaStage3={version:1};
function $(id){return document.getElementById(id);}
function has(n){try{return typeof eval(n)!=='undefined';}catch(e){return false;}}

/* 1) LOADING SPEED: __gpaYield waited rAF+50ms fallback on every chunk;
   thousands of chunks = minutes at 85-87%. Yield with setTimeout(0) only,
   and tick budget 12ms -> 40ms (fewer yields, bar still moves). */
try{
  __gpaYield=function(){return new Promise(function(r){setTimeout(r,0);});};
  var _tickT=0;
  __gpaTick=function(){var n=Date.now();if(n-_tickT<40)return Promise.resolve();_tickT=n;return __gpaYield();};
  diag.fastYield=true;
}catch(e){diag.yieldErr=String(e);}

/* 2) PLACES LAG: mapPlaceList() rebuilt (~1500 entries) on every minimap
   draw + every Places open. Cache it; render only first 80 rows, search
   filters the cached list (still max 80 DOM rows). */
try{
  if(typeof mapPlaceList==='function'){
    var _mpl=mapPlaceList,_cache=null,_key='';
    mapPlaceList=function(){
      var k='';try{k=(S?S.city:'')+'|'+((S&&S.businesses)?S.businesses.length:0)+'|'+(typeof CITIES!=='undefined'?CITIES.length:0)+'|'+((window.P4_PLACES_BUILT||[]).length)+','+((window.P5_PLACES_BUILT||[]).length)+','+((window.P6_PLACES_BUILT||[]).length);}catch(e){} /* Stage8: province places built late must bust cache */
      if(_cache&&k===_key)return _cache;
      _key=k;_cache=_mpl();diag.placesCount=_cache.length;return _cache;
    };
  }
  window.__gpaRenderPlaces=function(){
    var mp=$('mapPlaces');if(!mp||typeof mapPlaceList!=='function')return;
    var list=mapPlaceList();
    /* Stage9: search ignores spaces/punctuation both ways, so
       "Sea View", "SeaView" and "sea-view" all find Sea View
       (the phone keyboard reformatted the query and matched zero). */
    var normQ=function(s){return String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');};
    var q=normQ(window.__gpaPlaceQ||'');
    var rows=[];
    for(var i=0;i<list.length&&rows.length<40;i++){ /* Stage8: match stage7 trim, less DOM lag */
      var p=list[i];
      if(q&&normQ(p.n).indexOf(q)<0)continue;
      var d=(typeof player!=='undefined'&&player)?Math.hypot(p.x-player.position.x,p.z-player.position.z)*.05:0;
      rows.push('<button class="placeBtn" data-cat="'+p.cat+'" data-name="'+p.n.toLowerCase().replace(/"/g,'')+
        '" onclick="markPlace('+i+')">'+p.n+'<small>'+d.toFixed(1)+' km'+(p.sub?' • '+p.sub:'')+'</small></button>');
    }
    mp.innerHTML='<b>📍 Places ('+list.length+') — tap one</b>'+
      '<input id="mapSearch" placeholder="Search a place…" value="'+(window.__gpaPlaceQ||'').replace(/"/g,'&quot;')+
      '" style="margin:8px 0;min-height:38px;padding:8px 10px;width:100%;box-sizing:border-box"/>'+
      rows.join('')+(rows.length>=40?'<p style="color:#9fb8cc;font-size:12px">Showing first 40 — search to find more.</p>':'');
    var si=$('mapSearch');
    if(si)si.addEventListener('input',function(){
      window.__gpaPlaceQ=si.value;
      clearTimeout(window.__gpaPlaceT);
      window.__gpaPlaceT=setTimeout(function(){
        var pos=si.selectionStart;window.__gpaRenderPlaces();
        var s2=$('mapSearch');if(s2){s2.focus();try{s2.setSelectionRange(pos,pos);}catch(e){}}
      },180);
    });
    diag.placesRows=rows.length;
  };
  renderMapPlaces=function(){window.__gpaRenderPlaces();};
  diag.placesVirtual=true;
}catch(e){diag.placesErr=String(e);}

/* 3) BANK MATH: exact withdraw/deposit. Old code added a hidden
   +25,000 "first gift" on ANY withdraw (cash +30,000 on a 5,000
   withdraw) — boss read it as broken math. Now 5,000 out = 5,000. */
try{
  window.bankAct=function(t){
    if(typeof TEST_UNLIMITED_MONEY!=='undefined'&&TEST_UNLIMITED_MONEY){
      if(typeof topUpUnlimited==='function')topUpUnlimited();
      if(t==='w'){S.firstAtmDone=true;if(typeof evtFlag==='function')evtFlag('atm');}
      toast('♾️ Unlimited money — cash & bank stay full');updateHUD();persist();openBank(true);return;
    }
    var a=Math.max(0,parseInt(($('amt')||{}).value||'0',10));
    if(!a)return toast('Enter an amount');
    if(t==='w'){
      if(S.bank<a)return toast('Not enough bank balance');
      S.bank-=a;S.cash+=a;S.firstAtmDone=true;
      if(typeof evtFlag==='function')evtFlag('atm');
      toast('Withdrawn '+fmt(a)+' — Cash '+fmt(S.cash)+' • Bank '+fmt(S.bank));
    }else{
      if(S.cash<a)return toast('Not enough cash');
      S.cash-=a;S.bank+=a;
      toast('Deposited '+fmt(a)+' — Cash '+fmt(S.cash)+' • Bank '+fmt(S.bank));
    }
    if(typeof beep==='function')beep(700,.1);
    updateHUD();persist();openBank(true);
  };
  diag.bankExact=true;
}catch(e){diag.bankErr=String(e);}

/* 4) MONEY/LEVEL RUNAWAY: travel credited evtKm(haversine km) at once
   (472 km -> +944 XP, mission money) AND the arrival teleport was
   counted again as movement. Cap credited km per call to 25 and XP
   per call to 60; teleports (>60 km in one call) credit nothing. */
try{
  if(typeof evtKm==='function'){
    var _evtKm=evtKm;
    evtKm=function(km){
      if(!(km>0))return;
      if(km>60){diag.teleportKmIgnored=(diag.teleportKmIgnored||0)+1;return;}
      _evtKm(Math.min(km,25));
    };
  }
  if(typeof addXP==='function'){
    var _addXP=addXP;
    addXP=function(xp,rp){_addXP(Math.min(xp||0,60),Math.min(rp||0,40));};
  }
  diag.xpCapped=true;
}catch(e){diag.xpErr=String(e);}

/* 5) ONE DISTANCE EVERYWHERE: travel used real haversine km (472),
   Places/pill use game road km (~305). Canonical = game-scale road
   estimate straight*0.05*1.18 (Karachi-Hyderabad 77.4 vs road pill 77.7), used by travel panel + fare + time. */
function canonKm(fromName,toName){
  try{
    var a=CITY_POS[fromName],b=CITY_POS[toName];if(!a||!b)return null;
    return Math.hypot(b.x-a.x,b.z-a.z)*0.05*1.18;
  }catch(e){return null;}
}
diag.canonKm=canonKm;
try{
  if(typeof window.travelTo==='function'){
    var _travelTo=window.travelTo;
    window.travelTo=function(city,d,rate,mode){
      var c=canonKm(S.city,city);
      return _travelTo(city,c!=null?Math.round(c*10)/10:d,rate,mode);
    };
  }
  if(typeof openTravel==='function'){
    openTravel=function(kind){
      var from=CITIES.find(function(c){return c.name===S.city;})||CITIES[0];
      openPanel(kind==='airport'?'Airport — Flights':'Travel — Bus / Train / Taxi',
        '<p>Fares: Bus Rs 5/km • Train Rs 3/km • Plane Rs 30/km • Taxi Rs 40/km. Distance is the same road km as the map.</p>'+
        CITIES.filter(function(c){return c.name!==S.city;}).map(function(c){
          var d=canonKm(from.name,c.name)||0;
          return '<div class="item"><b>'+c.name+'</b><p>'+d.toFixed(0)+' km — Bus '+fmtDur(tripMin(d,'Bus'))+
            ' • Train '+fmtDur(tripMin(d,'Train'))+' • Plane '+fmtDur(tripMin(d,'Plane'))+' • Taxi '+fmtDur(tripMin(d,'Taxi'))+'</p>'+
            '<button class="btnSmall" onclick="travelTo(\''+c.name+'\','+d+',5,\'Bus\')">Bus '+fmt(d*5)+'</button> '+
            '<button class="btnSmall" onclick="travelTo(\''+c.name+'\','+d+',3,\'Train\')">Train '+fmt(d*3)+'</button> '+
            '<button class="btnSmall" onclick="travelTo(\''+c.name+'\','+d+',30,\'Plane\')">Plane '+fmt(d*30)+'</button> '+
            '<button class="btnSmall" onclick="travelTo(\''+c.name+'\','+d+',40,\'Taxi\')">Taxi '+fmt(d*40)+'</button></div>';
        }).join(''));
    };
  }
  diag.distanceUnified=true;
}catch(e){diag.distErr=String(e);}

/* 6) PLANE STUCK / HUD "Driving: Plane": aircraft have no drive model;
   entering one trapped the player. Block entering aircraft kinds with
   a clear message (use Airport travel instead), and auto-exit if the
   HUD ever says Driving: Plane/helicopter. */
setInterval(function(){
  try{
    if(typeof inVehicle!=='undefined'&&inVehicle){
      var t=String(inVehicle.userData.type||inVehicle.userData.kind||'').toLowerCase();
      if(/plane|aircraft|helicopter|cessna|boeing|airbus|r44/.test(t)){
        if(typeof exitVehicle==='function')exitVehicle();
        toast('✈️ Use Airport travel to fly — planes are not driven here');
        diag.planeAutoExit=(diag.planeAutoExit||0)+1;
      }
    }
  }catch(e){}
},800);

/* 7) ONE ESTIMATE ONLY + no overlapping duplicate text: hide any HUD
   element showing a walking estimate or a second km/time estimate;
   navHint keeps arrow only (stage2), pill is the single estimate. */
setInterval(function(){
  try{
    var pill=$('gpaNavPill');
    document.querySelectorAll('#hud div,#hud span').forEach(function(el){
      if(el===pill||el.children.length)return;
      var tx=el.textContent||'';
      if(/\bwalk\b/i.test(tx)&&/km|h\b|min/.test(tx)&&tx.length<120)el.style.display='none';
    });
    var nh=$('navHint');
    if(nh&&(nh.textContent||'').match(/km/g)&&((nh.textContent||'').match(/km/g)||[]).length>0){
      nh.textContent=(nh.textContent||'').replace(/•[^•]*km[^•]*/g,'').trim();
    }
    var mi=$('mapInfo');
    if(mi){var m=(mi.textContent||'').match(/km/g);if(m&&m.length>1)
      mi.textContent=mi.textContent.replace(/(•\s*~?[\d.]+ km[^•]*)+$/,'');}
  }catch(e){}
},700);

/* 8) DUPLICATE USE + RANK + AVATAR + CAMERA + BACK PANEL + LABELS */
var lastRank='';
setInterval(function(){
  try{
    /* duplicate Use: interact pill vs ENTER/DRIVE button */
    var ib=$('interact'),be=$('btnEnter'),it=$('interactTxt');
    if(ib&&be&&it&&/Near vehicle/.test(it.textContent||'')&&be.style.display!=='none')
      ib.style.display='none';
    if(typeof player==='undefined'||!player)return;
    /* avatar lying horizontal */
    if(Math.abs(player.rotation.x)>0.05||Math.abs(player.rotation.z)>0.05){
      player.rotation.x=0;player.rotation.z=0;diag.avatarUpright=(diag.avatarUpright||0)+1;
    }
    /* camera inside terrain / black after menu */
    if(typeof camera!=='undefined'&&camera&&typeof groundH==='function'){
      var gh=groundH(camera.position.x,camera.position.z);
      if(camera.position.y<gh+1.2){camera.position.y=gh+1.2;diag.camLifted=(diag.camLifted||0)+1;}
    }
    /* rank mismatch: refresh name sprite when rank/level changes */
    if(typeof spriteLabel==='function'&&typeof playerParts!=='undefined'&&playerParts.nameSprite){
      var lbl=spriteLabel();
      if(lbl!==lastRank){
        lastRank=lbl;
        if(typeof makeNameSprite==='function'){
          var ns=makeNameSprite(lbl,'#f5b301');
          playerParts.nameSprite.material.map=ns.material.map;
          playerParts.nameSprite.material.needsUpdate=true;
          diag.rankSprite=lbl;
        }
      }
    }
    /* black back panel: hide flat dark box on player's back */
    if(typeof playerParts!=='undefined'&&playerParts.body){
      playerParts.body.traverse(function(o){
        if(o.isMesh&&o.geometry&&o.geometry.type==='BoxGeometry'){
          var p=o.geometry.parameters||{};
          if(p.depth!=null&&p.depth<0.12&&p.width>0.4&&p.height>0.4&&o.position.z<-0.1)
            o.visible=false;
        }
      });
      if(playerParts.waistBack)playerParts.waistBack.visible=false;
    }
  }catch(e){}
},900);
/* giant clipped city labels: cap sprite scale (throttled, scene scan) */
setInterval(function(){
  try{
    if(typeof scene==='undefined'||!scene)return;
    var n=0;
    scene.traverse(function(o){
      if(o.isSprite&&o.scale.x>4&&o.scale.x<=20&&o.scale.y>0.9&&o.scale.y<=3.4){o.scale.set(Math.min(o.scale.x,7),Math.min(o.scale.y,1.55),1);n++;} /* Stage7: never cap sun/moon/clouds */
    });
    if(n)diag.labelsCapped=(diag.labelsCapped||0)+n;
  }catch(e){}
},4000);

/* 9) MINIMAP TERRAIN: Balochistan (west, x<-900) brown/desert, not green.
   Multiply-tint after the base draw, redraw player arrow on top. */
try{
  if(typeof drawMinimap==='function'){
    var _dmm=drawMinimap;
    drawMinimap=function(){
      var r=_dmm();
      try{
        if(typeof player!=='undefined'&&player&&player.position.x<-450){ /* Stage7: Quetta/Hub included */
          var cv=$('minimap'),c=cv.getContext('2d');
          c.save();c.globalCompositeOperation='multiply';
          c.fillStyle='rgba(205,165,105,0.85)';c.fillRect(0,0,cv.width,cv.height);
          c.restore();
          c.save();c.translate(cv.width/2,cv.height/2);
          c.fillStyle='#2563eb';c.strokeStyle='#fff';c.lineWidth=2;
          c.beginPath();c.moveTo(0,-11);c.lineTo(7,8);c.lineTo(0,4);c.lineTo(-7,8);c.closePath();c.fill();c.stroke();c.restore();
          diag.minimapBrown=true;
        }
      }catch(e){}
      return r;
    };
  }
}catch(e){diag.mmErr=String(e);}

/* 10) GWADAR SEA+ROAD, TURBAT ROAD+POLES at spawn (once per city) */
var built={};
function cityFix(name){
  try{
    if(built[name]||typeof scene==='undefined'||!scene||typeof THREE==='undefined')return;
    var cp=CITY_POS[name];if(!cp)return;
    if(typeof player==='undefined'||!player)return;
    if(Math.hypot(player.position.x-cp.x,player.position.z-cp.z)>700)return;
    built[name]=true;
    /* east-west road through spawn (cp.z+30) with lane feel via roadSeg */
    if(typeof roadSeg==='function'){
      roadSeg(cp.x-260,cp.z+30,cp.x+260,cp.z+30,9,false);
      roadSeg(cp.x,cp.z-160,cp.x,cp.z+160,7,false);
    }
    /* straight grounded poles with lamp heads along the road */
    var poleGeo=new THREE.CylinderGeometry(0.09,0.11,5.2,6);
    var poleMat=new THREE.MeshLambertMaterial({color:0x3a4149});
    var lampGeo=new THREE.SphereGeometry(0.28,8,6);
    var lampMat=new THREE.MeshBasicMaterial({color:0xffe9a8});
    for(var i=-6;i<=6;i++){
      [-7,7].forEach(function(off){
        var p=new THREE.Mesh(poleGeo,poleMat);
        p.position.set(cp.x+i*38,2.6,cp.z+30+off);scene.add(p);
        var l=new THREE.Mesh(lampGeo,lampMat);
        l.position.set(cp.x+i*38,5.35,cp.z+30+off);scene.add(l);
      });
    }
    if(name==='Gwadar'){
      /* Arabian Sea south of Gwadar (+z is south) */
      var sea=new THREE.Mesh(new THREE.PlaneGeometry(1400,520),
        new THREE.MeshLambertMaterial({color:0x0e6ea8}));
      sea.rotation.x=-Math.PI/2;sea.position.set(cp.x,0.14,cp.z+330);scene.add(sea);
      var foam=new THREE.Mesh(new THREE.PlaneGeometry(1400,7),
        new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0.75}));
      foam.rotation.x=-Math.PI/2;foam.position.set(cp.x,0.2,cp.z+76);scene.add(foam);
      diag.gwadarSea=true;
    }
    diag['road_'+name]=true;
  }catch(e){diag.cityErr=String(e);}
}
setInterval(function(){cityFix('Gwadar');cityFix('Turbat');},2500);

diag.ready=true;
})();
