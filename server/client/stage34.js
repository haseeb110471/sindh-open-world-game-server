/* GPA Sindh STAGE 34 (2026-12-18, live Continue deadlock PROVEN).
   Live reproduction in headless Chromium against the real served
   build (phone 915x412 + desktop 1920, JagguTest-shaped save):
   - Continue tapped AFTER all scripts loaded: world entered
     (~6-7 s, heap 48-69 MB, no console errors).
   - Continue tapped while scripts still loading (login screen +
     Continue are visible/clickable from the inline index long
     before the last stage scripts execute): entry deadlocks.
     enterWorld() gates on window.Project6 (index: __gpaExpectP6
     =true, 30 s wait then abort), but Stage31 defers project6.js
     until AFTER _worldDone and only clears __gpaExpectP6 when
     stage31.js itself executes — near the END of the script
     order. An early tap therefore waits 30 s for a script that
     can never load pre-entry, aborts, and the Continue button
     stays disabled: no retry without reload. Stage9 makes it
     worse: it sets __gpaContinueReady mid-load and fires the
     queued early tap 300 ms later, still before Stage31.
   - Live stage28-33 files are byte-identical to repo; served
     index 1,654,294 B, Cache-Control no-cache; getsession
     10.5 s cold then ~0.65 s; /health ~0.7 s. Server/cache are
     not the blocker — the early-tap race is.
   Fix (minimal, no other system touched): EARLY phase installs
   a capture-phase click gate on Continue/Login. Until the LATE
   phase (after Stage33 late, i.e. every stage script executed,
   Stage31 gate cleared, Stage32/33 wrappers installed) a tap
   is queued, not lost, and the button shows loading text; the
   late phase then fires the queued tap once. P92/bullets STAY.
   Diag __gpaStage34 / gpa_diag34. */
(function(){
'use strict';
var diag=window.__gpaStage34||(window.__gpaStage34={version:1});
var src34='';
try{src34=(document.currentScript&&document.currentScript.src)||'';}catch(e){}
var phase34=/phase=late/.test(src34)?'late':'early';
diag.phase34=phase34;
function saveDiag34(){
  try{localStorage.setItem('gpa_diag34',JSON.stringify({
    t:Date.now(),phase:phase34,ready:!!diag.scriptsReady34,
    queued:diag.queued34||null,fired:!!diag.fired34,
    held:diag.held34||0}));}catch(e){}
}
if(phase34==='early'){
  if(diag.earlyReady34)return;
  diag.earlyReady34=true;
  diag.scriptsReady34=false;
  document.addEventListener('click',function(ev){
    try{
      if(diag.scriptsReady34||window._worldDone)return;
      var t=ev.target;
      var btn=t&&t.closest?t.closest('#btnContinue,#btnLogin'):null;
      if(!btn)return;
      ev.preventDefault();ev.stopPropagation();
      if(ev.stopImmediatePropagation)ev.stopImmediatePropagation();
      diag.queued34=btn.id;diag.held34=(diag.held34||0)+1;
      if(btn.id==='btnContinue'&&!/loading/i.test(btn.textContent))
        btn.textContent='Continue — loading, one moment…';
      saveDiag34();
    }catch(e){diag.gateErr34=String(e);}
  },true);
  saveDiag34();
  return;
}
/* LATE: every stage script has executed. Release the gate and
   fire a queued early tap exactly once. */
diag.scriptsReady34=true;
try{window.__gpaExpectP6=false;}catch(e){}
diag.lateReady34=true;
saveDiag34();
if(diag.queued34){
  var id34=diag.queued34;diag.queued34=null;
  setTimeout(function(){
    try{
      var b=document.getElementById(id34);
      if(b&&!b.disabled&&!b.classList.contains('hidden')){
        diag.fired34=id34;saveDiag34();b.click();
      }else{diag.fireSkipped34=id34;saveDiag34();}
    }catch(e){diag.fireErr34=String(e);}
  },300);
}
})();
