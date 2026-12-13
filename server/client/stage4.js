/* Stage 4 2026-12-13: desktop controls + garage delivery.
   Tour found only Map/Use after loading on desktop (MENU/joystick off-screen
   in the rotated layout), so Travel was unreachable and the bought white
   Fortuner never appeared near the player. Fix: an always-visible toolbar
   (MENU / TRAVEL / GARAGE / MAP / ENTER) shown once the HUD is up, force
   #actions visible, and GARAGE spawns your owned vehicle beside you.
   Owned vehicle also auto-delivers beside you once per load. */
(function(){
  'use strict';
  var diag = window.__gpaStage4 = {toolbar:false, garageSpawns:0, autoDelivered:false};
  function el(id){ return document.getElementById(id); }
  function hudUp(){ var h=el('hud'); return h && getComputedStyle(h).display!=='none'; }
  function toastSafe(m){ try{ if(typeof toast==='function') toast(m); }catch(e){} }

  function spawnOwned(auto){
    try{
      if(typeof S==='undefined'||!S||!S.vehicles||!S.vehicles.length){
        if(!auto) toastSafe('Garage empty — buy a vehicle in Showroom (MENU)');
        return false;
      }
      if(typeof player==='undefined'||!player||typeof spawnVehicle!=='function') return false;
      if(typeof inVehicle!=='undefined'&&inVehicle){ if(!auto)toastSafe('Already driving'); return false; }
      var name=S.vehicles[S.vehicles.length-1];
      /* Stage7: one owned car only, clear spot, upright, grounded, facing player */
      if(typeof vehicles3d!=='undefined') vehicles3d.slice().forEach(function(v){
        if(v.userData&&v.userData.ownedByMe){ try{scene.remove(v);}catch(e){}
          var i=vehicles3d.indexOf(v); if(i>=0)vehicles3d.splice(i,1); }});
      var yw=(typeof yaw!=='undefined'?yaw:0),spot=null,offs=[[7,0],[-7,0],[7,4],[-7,4],[0,8],[0,-8],[10,0],[-10,0]];
      for(var k=0;k<offs.length;k++){
        var x=player.position.x+Math.sin(yw)*offs[k][0]+Math.cos(yw)*offs[k][1];
        var z=player.position.z+Math.cos(yw)*offs[k][0]-Math.sin(yw)*offs[k][1];
        var clear=true;
        try{ if(typeof collides==='function'&&collides(x,z,null,null,null,2.8)) clear=false; }catch(e){}
        if(clear&&typeof vehicles3d!=='undefined') clear=vehicles3d.every(function(v){
          return Math.hypot(v.position.x-x,v.position.z-z)>7; });
        if(clear){spot=[x,z];break;}
      }
      if(!spot){ if(!auto)toastSafe('No clear space — move to open ground, then GARAGE'); return false; }
      var v=spawnVehicle(name, spot[0], spot[1], false, null, yw);
      if(!v) return false;
      v.rotation.set(0,yw,0); v.scale.set(1,1,1);
      try{ if(typeof groundH==='function') v.position.y=groundH(spot[0],spot[1]); }catch(e){}
      v.userData.ownedByMe=true; v.userData.ownerName=S.name||'Player';
      diag.garageSpawns++;
      toastSafe('🚗 Garage: '+name+' delivered beside you — ENTER / DRIVE to drive');
      return true;
    }catch(e){ return false; }
  }
  window.__gpaGarageSpawn = function(){ return spawnOwned(false); };

  function build(){
    if(el('gpaToolbar')) return;
    var bar=document.createElement('div');
    bar.id='gpaToolbar';
    bar.style.cssText='position:fixed;left:50%;bottom:8px;transform:translateX(-50%);z-index:9998;display:none;gap:6px;background:rgba(8,18,36,.92);border:1px solid #f5b301;border-radius:14px;padding:6px;pointer-events:auto';
    var btns=[
      ['MENU', function(){ try{ openMenu(); }catch(e){ var b=el('btnMenu'); if(b)b.click(); } }],
      ['🚌 TRAVEL', function(){ try{ openTravel('station'); }catch(e){ try{openMenu();}catch(_){}} }],
      ['🚗 GARAGE', function(){ spawnOwned(false); }],
      ['🗺️ MAP', function(){ try{ openFullMap(); }catch(e){ var m=el('minimapWrap'); if(m)m.click(); } }],
      ['ENTER', function(){ var b=el('btnEnter'); if(b)b.click(); }]
    ];
    btns.forEach(function(pair){
      var b=document.createElement('button');
      b.textContent=pair[0];
      b.style.cssText='min-height:44px;padding:8px 14px;border-radius:10px;border:1px solid rgba(255,255,255,.35);background:rgba(20,40,80,.95);color:#fff;font-weight:800;font-size:14px;cursor:pointer';
      b.onclick=pair[1];
      bar.appendChild(b);
    });
    document.body.appendChild(bar);
    diag.toolbar=true;
  }

  var autoTried=false;
  setInterval(function(){
    try{
      build();
      var bar=el('gpaToolbar'), up=hudUp();
      if(bar) bar.style.display=up?'flex':'none';
      var act=el('actions');
      if(act&&up){ act.style.display='grid'; act.style.zIndex='9997'; act.style.pointerEvents='auto'; }
      var joy=el('joy');
      if(joy&&up){ joy.style.zIndex='9997'; joy.style.pointerEvents='auto'; }
      if(up&&!autoTried){
        autoTried=true;
        setTimeout(function(){ if(spawnOwned(true)) diag.autoDelivered=true; }, 12000);
      }
    }catch(e){}
  },1000);
})();
