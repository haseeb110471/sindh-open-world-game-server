/* Jaggu tour test login: open /client/#testLogin=<one-time token>.
   Redeems server-side (whitelisted test accounts only), stores the normal
   session exactly like a password login, clears the token from the URL,
   reloads and auto-clicks Continue for THAT account. */
(function(){
  try{
    if(sessionStorage.getItem('gpa_test_autocontinue')){
      sessionStorage.removeItem('gpa_test_autocontinue');
      var tries=0, iv=setInterval(function(){
        var b=document.getElementById('btnContinue');
        if(b && !b.classList.contains('hidden')){ clearInterval(iv); b.click(); }
        if(++tries>120) clearInterval(iv);
      },500);
      return;
    }
    var m=(location.hash||'').match(/testLogin=([a-f0-9]{48,128})/i);
    if(!m) return;
    history.replaceState(null,'',location.pathname+location.search);
    fetch('/api/game/testlogin',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({testToken:m[1]})})
      .then(function(r){return r.json();})
      .then(function(r){
        if(!r||!r.ok||!r.token||!r.player) throw new Error((r&&r.error)||'test login failed');
        var key=String(r.player.contact||'').toLowerCase();
        localStorage.setItem('gpa_token',r.token);
        localStorage.setItem('gpa_last',key);
        if(r.saveJson) localStorage.setItem('gpa_'+key,JSON.stringify(r.saveJson));
        sessionStorage.setItem('gpa_test_autocontinue','1');
        location.reload();
      })
      .catch(function(e){ try{alert('Test login failed: '+e.message);}catch(_){} });
  }catch(e){}
})();
