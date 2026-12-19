/* GPA Sindh STAGE 36 (2026-12-18, diagnostic beacon ONLY).
   Stage35 still crashes in the cloud browser on early AND late
   Continue, while VM headless against the live build enters.
   The difference (cloud profile/GPU/memory/save) is unproven
   because a crashed tab leaves no console behind. This stage
   changes NO gameplay: loaded first in <head>, it beacons
   step timestamps, JS heap, longtasks, errors and fetch
   timing/status (path only) to POST /api/diag36, where the
   server keeps the last sessions in memory for GET /api/diag36.
   No token, password, cookie or save content is ever sent —
   only sizes/counts. P92/bullets STAY. */
(function(){
'use strict';
if(window.__gpaStage36)return;
var t0=(window.performance&&performance.now)?performance.now():0;
var sid=Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4);
var seq=0,sent=0,lastStep='boot',stopped=false;
function heap(){try{var m=performance.memory;
 return m?Math.round(m.usedJSHeapSize/1048576):null;}catch(e){return null;}}
function send(step,extra){
 if(stopped||sent>=120)return;
 lastStep=step;sent++;
 var body={sid:sid,seq:++seq,step:step,
  ms:Math.round(((window.performance&&performance.now)?performance.now():0)-t0),
  heapMB:heap(),world:!!window._worldDone,
  building:!!window._buildingWorld};
 if(extra)for(var k in extra)body[k]=extra[k];
 try{
  var s=JSON.stringify(body);
  if(navigator.sendBeacon&&navigator.sendBeacon('/api/diag36',
    new Blob([s],{type:'application/json'})))return;
 }catch(e){}
 try{fetch('/api/diag36',{method:'POST',keepalive:true,
  headers:{'Content-Type':'application/json'},body:s}).catch(function(){});}catch(e){}
}
window.__gpaStage36={sid:sid,send:send};
function saveShape(){
 /* sizes/counts only — never values */
 var out={};
 try{
  var last=localStorage.getItem('gpa_last');
  out.hasLast=!!last;
  var raw=last?localStorage.getItem('gpa_'+last):null;
  if(!raw&&last)raw=localStorage.getItem(last);
  out.saveBytes=raw?raw.length:0;
  if(raw){try{var o=JSON.parse(raw);
   out.saveKeys=o&&typeof o==='object'?Object.keys(o).length:0;
   out.saveUpdatedAt=(o&&o.updatedAt)||null;}catch(e){out.saveParseErr=1;}}
  var n=0,bytes=0;
  for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);
   if(k&&k.indexOf('gpa')===0){n++;bytes+=(localStorage.getItem(k)||'').length;}}
  out.gpaKeys=n;out.gpaBytes=bytes;
 }catch(e){out.shapeErr=String(e).slice(0,80);}
 return out;
}
send('boot',{ua:String(navigator.userAgent||'').slice(0,160),
 cores:navigator.hardwareConcurrency||null,
 deviceMemory:navigator.deviceMemory||null,
 vw:window.innerWidth,vh:window.innerHeight,
 dpr:window.devicePixelRatio||1,
 touch:('ontouchstart' in window)||navigator.maxTouchPoints>0,
 save:saveShape()});
document.addEventListener('DOMContentLoaded',function(){send('domcontentloaded');});
window.addEventListener('load',function(){send('window-load');});
document.addEventListener('click',function(ev){
 try{var b=ev.target&&ev.target.closest?
  ev.target.closest('#btnContinue,#btnLogin,#btnStart'):null;
  if(b)send('click-'+b.id,{disabled:!!b.disabled,
   ready34:!!(window.__gpaStage34&&window.__gpaStage34.scriptsReady34),
   queued34:(window.__gpaStage34&&window.__gpaStage34.queued34)||null});
 }catch(e){}
},true);
window.addEventListener('error',function(ev){
 send('error',{msg:String(ev.message||'').slice(0,200),
  src:String(ev.filename||'').split('/').pop().slice(0,60),
  line:ev.lineno||null});});
try{['error','warn'].forEach(function(lv){
 var orig=console[lv];if(!orig||orig._stage36)return;
 var wrapped=function(){
  try{send('console-'+lv,{msg:Array.prototype.map.call(arguments,
   function(a){return String(a&&a.message||a);}).join(' ').slice(0,240)});}catch(e){}
  return orig.apply(console,arguments);};
 wrapped._stage36=true;console[lv]=wrapped;});}catch(e){}
window.addEventListener('unhandledrejection',function(ev){
 send('unhandledrejection',
  {msg:String(ev.reason&&ev.reason.message||ev.reason||'').slice(0,200)});});
try{
 var po=new PerformanceObserver(function(list){
  list.getEntries().forEach(function(en){
   if(en.duration>=200)send('longtask',{dur:Math.round(en.duration)});});
 });
 po.observe({entryTypes:['longtask']});
}catch(e){}
/* fetch timing: path + status + ms only, never body/headers */
try{
 var origFetch=window.fetch;
 if(origFetch&&!origFetch._stage36){
  var wrapped=function(input,init){
   var url='';try{url=typeof input==='string'?input:(input&&input.url)||'';}catch(e){}
   var path36='';try{path36=new URL(url,location.href).pathname;}catch(e){path36=String(url).slice(0,80);}
   if(path36.indexOf('/api/diag36')===0)return origFetch.apply(this,arguments);
   var interesting=path36.indexOf('/api/')===0;
   var start=performance.now();
   if(interesting)send('fetch-start',{path:path36.slice(0,80)});
   var p=origFetch.apply(this,arguments);
   if(interesting&&p&&p.then){
    p.then(function(r){send('fetch-end',{path:path36.slice(0,80),
      status:r.status,ms:Math.round(performance.now()-start)});},
     function(err){send('fetch-err',{path:path36.slice(0,80),
      ms:Math.round(performance.now()-start),
      msg:String(err&&err.message||err).slice(0,120)});});
   }
   return p;
  };
  wrapped._stage36=true;window.fetch=wrapped;
 }
}catch(e){}
/* progress text + flag transitions, 500ms, stops after settle */
var lastTxt='',seen={},polls=0,worldAt=0;
var iv=setInterval(function(){
 polls++;
 try{
  var el=document.getElementById('gpaLoadBarTxt')||
         document.getElementById('loadTxt');
  var txt=el?String(el.textContent||'').trim().slice(0,80):'';
  var norm=txt.replace(/\s*•.*$/,'');
  if(norm&&norm!==lastTxt){lastTxt=norm;send('progress',{txt:norm});}
  var flags={ready34:!!(window.__gpaStage34&&window.__gpaStage34.scriptsReady34),
   safe35:!!(window.__gpaStage35&&window.__gpaStage35.safe35),
   building:!!window._buildingWorld,world:!!window._worldDone,
   provinces:!!window._provincesDone,
   three:!!window.THREE,renderer:!!window.renderer,scene:!!window.scene,
   player:!!window.player};
  for(var k in flags)if(flags[k]&&!seen[k]){seen[k]=1;send('flag-'+k);}
  if(window._worldDone&&!worldAt){worldAt=Date.now();send('world-done');}
  if(polls%10===0)send('heartbeat',{last:lastStep,txt:lastTxt});
  if((worldAt&&Date.now()-worldAt>20000)||polls>360){
   send('diag-stop',{last:lastStep});stopped=true;clearInterval(iv);}
 }catch(e){}
},500);
document.addEventListener('visibilitychange',function(){
 send('visibility',{state:document.visibilityState,last:lastStep});});
window.addEventListener('pagehide',function(){
 send('pagehide',{last:lastStep});});
})();
