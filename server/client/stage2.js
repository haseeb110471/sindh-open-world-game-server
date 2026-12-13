/* ============================================================================
   GPA Sindh — STAGE 2 REPAIRS (2026-12-13, boss order: "کام جاری رکھو")
   Loaded LAST (server appends the tag, same safe pattern as realism.js).
   The 17 MB base index.html is not touched.

   Fixes, in boss priority order:
   1. NAVIGATION — root cause found: the road graph is shattered into ~639
      pieces because the base game's extendRoadGraphAsync() snap-join never
      runs (it reads window._p5FmRoads/_p6FmRoads/_p5Connectors, which are
      never assigned anywhere), so findRoute(Karachi -> Hyderabad) returned
      null: no yellow route, no 3D banner, no ETA. Here we run the intended
      8-unit snap join ourselves, in small async slices (phone-safe), then
      re-run the route. Verified offline: Karachi->Hyderabad 74.3 km route.
      Also: the map/minimap yellow route was drawn UNDER the black highways
      (fullmap extra layer runs after base drawMap) — we redraw it on top.
      A clear Google-Maps style pill shows: name • km • drive time •
      arrival time by the IN-GAME clock. Places rows get arrival too.
   2. SKY half day / half night — enforce every 500 ms: sky dome follows the
      player, never frustum-culled, stars only at night (opacity from the
      same day factor), scene background + fog match the sky colours.
   3. MAP LABELS — intercept map text, redraw only labels that do not
      overlap (province/city names first). Highway gap: route + highways
      redrawn continuous on top.
   4. CLOCK — was 1 game minute per real second (full day = 24 real min).
      Now 1 game minute per 5 real seconds (1 game hour per 5 real min,
      full day = 2 real hours). All clocks + ETA use the same S.gameMin.
      Travel time-jumps still work (detected and rebased).
   5. CAMERA under terrain — clamped above ground every frame.
      Route ribbon raised + bright yellow so it is never buried/red.
   6. PLAYER — softened waistcoat back (rounded panel + shoulder pads);
      a few walkers placed near spawn if nobody is nearby, so people are
      visible at start.
   Province-border-only-on-highway: NOT in this stage (needs anti-trap
   playtest first) — reported as remaining, not silently skipped.
   ============================================================================ */
(function () {
  'use strict';
  var KM = 0.05;               /* game scale: 1 unit = 0.05 km (as base) */
  var DRIVE_KMH = 60, WALK_KMH = 5;

  function fmtClock(mins) {
    mins = ((Math.round(mins) % 1440) + 1440) % 1440;
    var h = Math.floor(mins / 60), m = mins % 60, ap = h >= 12 ? 'PM' : 'AM';
    return (h % 12 === 0 ? 12 : h % 12) + ':' + String(m).padStart(2, '0') + ' ' + ap;
  }
  function fmtDur(mins) {
    mins = Math.max(1, Math.round(mins));
    if (mins < 60) return mins + ' min';
    var h = Math.floor(mins / 60), m = mins % 60;
    return h + ' h' + (m ? ' ' + m + ' min' : '');
  }
  function routeKm() {
    try {
      if (typeof routeCache !== 'undefined' && routeCache && routeCache.length > 1) {
        var u = 0;
        for (var i = 1; i < routeCache.length; i++)
          u += Math.hypot(routeCache[i].x - routeCache[i - 1].x, routeCache[i].z - routeCache[i - 1].z);
        if (u > 0) return u * KM;
      }
    } catch (e) {}
    return null;
  }

  /* ------------------------------------------------------------------ */
  /* 1a. GRAPH SNAP-JOIN (the missing extendRoadGraphAsync step)         */
  /* ------------------------------------------------------------------ */
  var joinState = { started: false, done: false };
  function snapJoin() {
    if (joinState.started) return;
    var g;
    try { g = window._graph; } catch (e) { g = null; }
    if (!g || !g.N || !g.E || g.N.length < 100) return;   /* not built yet */
    joinState.started = true;
    var N = g.N, E = g.E, CELL = 8, R2 = 64;
    var grid = new Map();
    for (var i = 0; i < N.length; i++) {
      var k = Math.floor(N[i].x / CELL) + ',' + Math.floor(N[i].z / CELL);
      var a = grid.get(k); if (!a) { a = []; grid.set(k, a); }
      a.push(i);
    }
    var idx = 0, added = 0;
    function slice() {
      var end = Math.min(N.length, idx + 6000);
      for (; idx < end; idx++) {
        var n = N[idx];
        var cx = Math.floor(n.x / CELL), cz = Math.floor(n.z / CELL);
        for (var gx = cx - 1; gx <= cx + 1; gx++) for (var gz = cz - 1; gz <= cz + 1; gz++) {
          var cell = grid.get(gx + ',' + gz); if (!cell) continue;
          for (var j = 0; j < cell.length; j++) {
            var o = cell[j]; if (o <= idx) continue;
            var dx = N[o].x - n.x, dz = N[o].z - n.z, d2 = dx * dx + dz * dz;
            if (d2 > 0.01 && d2 <= R2) {
              var w = Math.sqrt(d2);
              E[idx].push([o, w]); E[o].push([idx, w]); added++;
            }
          }
        }
      }
      if (idx < N.length) { setTimeout(slice, 0); return; }
      joinState.done = true;
      window._graphExtended = true;
      console.log('[stage2] road graph snap-join done, +' + added + ' links, ' + N.length + ' nodes');
      /* Re-run the current route now that the graph is connected. */
      try { if (typeof dest !== 'undefined' && dest && typeof updateRoute === 'function') updateRoute(true); } catch (e) {}
      try { if (typeof updateNavHint === 'function') updateNavHint(); } catch (e) {}
    }
    setTimeout(slice, 0);
  }
  var joinTimer = setInterval(function () {
    snapJoin();
    if (joinState.done) clearInterval(joinTimer);
  }, 800);

  /* ------------------------------------------------------------------ */
  /* 1b. NAVIGATION PILL — km + travel time + arrival (game clock)       */
  /* ------------------------------------------------------------------ */
  var pill = null;
  function ensurePill() {
    if (pill && pill.isConnected) return pill;
    pill = document.createElement('div');
    pill.id = 'gpaNavPill';
    pill.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);top:64px;z-index:60;' +
      'background:rgba(10,18,32,.92);color:#fff;border:2px solid #ffd21f;border-radius:999px;' +
      'padding:7px 16px;font:600 14px system-ui;white-space:nowrap;display:none;' +
      'box-shadow:0 4px 18px rgba(0,0,0,.45);pointer-events:none;max-width:94vw;overflow:hidden;text-overflow:ellipsis';
    document.body.appendChild(pill);
    return pill;
  }
  function navTick() {
    try {
      var p = ensurePill();
      if (typeof dest === 'undefined' || !dest || typeof S === 'undefined' || !S) { p.style.display = 'none'; return; }
      var km = routeKm();
      var name = dest.name || 'Destination';
      if (km == null) {
        /* route still computing / graph joining — say so, never fake numbers */
        p.textContent = '📍 ' + name + ' — finding road route…';
        p.style.display = 'block';
        return;
      }
      var driving = (typeof inVehicle !== 'undefined' && inVehicle);
      var mins = km / (driving ? DRIVE_KMH : WALK_KMH) * 60;
      var txt = '📍 ' + name + ' — ' + km.toFixed(1) + ' km • ' + fmtDur(mins) +
        (driving ? ' drive' : ' walk') + ' • arrive ' + fmtClock(S.gameMin + mins) + ' (game time)';
      if (p.textContent !== txt) p.textContent = txt;
      p.style.display = 'block';
      /* Map banner gets the same numbers appended (once). */
      var mi = document.getElementById('mapInfo');
      if (mi && mi.textContent && mi.textContent.indexOf('arrive') < 0 && mi.textContent.indexOf(name) >= 0)
        mi.textContent += ' — ' + km.toFixed(1) + ' km • ' + fmtDur(mins) + ' • arrive ' + fmtClock(S.gameMin + mins) + ' (game time)';
    } catch (e) {}
  }
  setInterval(navTick, 700);

  /* Places rows: add arrival time by game clock (drive estimate). */
  setInterval(function () {
    try {
      if (typeof S === 'undefined' || !S) return;
      var rows = document.querySelectorAll('#mapPlaces .placeBtn');
      rows.forEach(function (r) {
        var t = r.textContent || '';
        if (t.indexOf('arrive') >= 0) return;
        var m = t.match(/([\d.]+)\s*km/);
        if (!m) return;
        var km = parseFloat(m[1]); if (!isFinite(km)) return;
        var mins = km / DRIVE_KMH * 60;
        var span = document.createElement('span');
        span.textContent = ' • arrive ' + fmtClock(S.gameMin + mins);
        span.style.opacity = '.85';
        r.appendChild(span);
      });
    } catch (e) {}
  }, 1200);

  /* ------------------------------------------------------------------ */
  /* 1c/3. MAP + MINIMAP: route ON TOP, labels without overlap           */
  /* ------------------------------------------------------------------ */
  function drawRouteOn(ctx, P, width) {
    try {
      if (typeof routeCache === 'undefined' || !routeCache || routeCache.length < 2) return;
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      /* white casing, then bright yellow — Google-Maps style, always visible */
      ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = width + 3;
      ctx.beginPath();
      routeCache.forEach(function (pt, i) { var b = P(pt.x, pt.z); i ? ctx.lineTo(b[0], b[1]) : ctx.moveTo(b[0], b[1]); });
      ctx.stroke();
      ctx.strokeStyle = '#ffd21f'; ctx.lineWidth = width;
      ctx.beginPath();
      routeCache.forEach(function (pt, i) { var b = P(pt.x, pt.z); i ? ctx.lineTo(b[0], b[1]) : ctx.moveTo(b[0], b[1]); });
      ctx.stroke();
      /* destination pin */
      var d = P(routeCache[routeCache.length - 1].x, routeCache[routeCache.length - 1].z);
      ctx.fillStyle = '#e11d48'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(d[0], d[1], Math.max(5, width + 2), 0, 6.283); ctx.fill(); ctx.stroke();
      ctx.restore();
    } catch (e) {}
  }
  var PRIORITY = ['Sindh', 'Punjab', 'Balochistan', 'Khyber Pakhtunkhwa', 'Gilgit-Baltistan', 'Azad Kashmir',
    'Karachi', 'Hyderabad', 'Sukkur', 'Larkana', 'Jacobabad', 'Shikarpur', 'Ghotki', 'Khairpur', 'Thatta',
    'Nawabshah', 'Dadu', 'Mirpurkhas', 'Lahore', 'Quetta', 'Peshawar', 'Islamabad', 'Multan', 'Faisalabad',
    'Rawalpindi', 'Gujranwala', 'Sialkot', 'Bahawalpur', 'Sargodha', 'You'];
  function labelRank(t) {
    for (var i = 0; i < PRIORITY.length; i++) if (t === PRIORITY[i]) return i;
    return 100;
  }
  function wrapDrawMap() {
    if (typeof drawMap !== 'function' || drawMap._stage2) return false;
    var orig = drawMap;
    var wrapped = function () {
      var mc = document.getElementById('mapCanvas');
      if (!mc) return orig();
      var ctx = mc.getContext('2d');
      var labels = [];
      var of = ctx.fillText, os = ctx.strokeText;
      ctx.fillText = function (t, x, y) {
        labels.push({ t: String(t), x: x, y: y, font: ctx.font, fill: ctx.fillStyle,
                      align: ctx.textAlign, lw: ctx.lineWidth });
      };
      ctx.strokeText = function () {};
      var r;
      try { r = orig(); } finally { ctx.fillText = of; ctx.strokeText = os; }
      /* redraw labels de-overlapped, important names first */
      try {
        labels.sort(function (a, b) { return labelRank(a.t) - labelRank(b.t); });
        var boxes = [], seen = {};
        ctx.save();
        labels.forEach(function (L) {
          if (!L.t || seen[L.t + '@' + Math.round(L.x / 30) + ',' + Math.round(L.y / 30)]) return;
          ctx.font = L.font;
          var w = ctx.measureText(L.t).width;
          var x0 = L.align === 'center' ? L.x - w / 2 : (L.align === 'right' ? L.x - w : L.x);
          var box = [x0 - 2, L.y - 11, x0 + w + 2, L.y + 3];
          for (var i = 0; i < boxes.length; i++) {
            var b = boxes[i];
            if (box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]) return; /* overlap: skip */
          }
          boxes.push(box); seen[L.t + '@' + Math.round(L.x / 30) + ',' + Math.round(L.y / 30)] = 1;
          ctx.textAlign = L.align || 'left';
          ctx.lineWidth = Math.max(3, L.lw || 3); ctx.strokeStyle = 'rgba(0,0,0,.75)';
          ctx.strokeText(L.t, L.x, L.y);
          ctx.fillStyle = L.fill; ctx.fillText(L.t, L.x, L.y);
        });
        ctx.restore();
      } catch (e) {}
      /* route above everything */
      try {
        if (typeof mapWorldToScreen === 'function')
          drawRouteOn(ctx, function (x, z) { return mapWorldToScreen(x, z); }, 4);
      } catch (e) {}
      return r;
    };
    wrapped._stage2 = true;
    drawMap = wrapped;
    return true;
  }
  function wrapMinimap() {
    if (typeof drawMinimap !== 'function' || drawMinimap._stage2) return false;
    var orig = drawMinimap;
    var wrapped = function () {
      var r = orig();
      try {
        var cv = document.getElementById('minimap');
        if (cv && typeof player !== 'undefined' && player) {
          var c = cv.getContext('2d'), W = cv.width, H = cv.height, sc = 0.30;
          var px = player.position.x, pz = player.position.z;
          drawRouteOn(c, function (x, z) { return [W / 2 + (x - px) * sc, H / 2 + (z - pz) * sc]; }, 3.5);
        }
      } catch (e) {}
      return r;
    };
    wrapped._stage2 = true;
    drawMinimap = wrapped;
    return true;
  }
  var wrapTimer = setInterval(function () {
    var a = wrapDrawMap(), b = wrapMinimap();
    if (a && b) clearInterval(wrapTimer);
  }, 600);

  /* ------------------------------------------------------------------ */
  /* 4. CLOCK — 1 game minute per 5 real seconds                         */
  /* ------------------------------------------------------------------ */
  var clock = { vMin: null, last: 0, lastShown: -1 };
  setInterval(function () {
    try {
      if (typeof S === 'undefined' || !S || S.gameMin == null) return;
      var now = performance.now();
      if (clock.vMin == null) { clock.vMin = S.gameMin; clock.last = now; return; }
      var elapsedMin = (now - clock.last) / 5000;      /* 1 game min / 5 s */
      clock.last = now;
      clock.vMin += elapsedMin;
      var expected = ((Math.floor(clock.vMin) % 1440) + 1440) % 1440;
      var diff = S.gameMin - expected;
      if (diff > 720) diff -= 1440; if (diff < -720) diff += 1440;
      if (Math.abs(diff) > 3) {
        /* travel / sleep jump from the game itself — accept and rebase */
        clock.vMin = S.gameMin;
        expected = S.gameMin;
      } else {
        if (clock.vMin >= 1440) { clock.vMin -= 1440; S.gameDay = (S.gameDay || 0) + 1; }
        S.gameMin = expected;
      }
      if (expected !== clock.lastShown) {
        clock.lastShown = expected;
        var el = document.getElementById('hudClock');
        if (el) el.textContent = fmtClock(expected);
        try { if (typeof updateSky === 'function') updateSky(); } catch (e) {}
      }
    } catch (e) {}
  }, 250);

  /* ------------------------------------------------------------------ */
  /* 2. SKY — dome follows player, stars only at night, colours agree    */
  /* ------------------------------------------------------------------ */
  function dayFactor() {
    var mins = 480;
    try { if (typeof S !== 'undefined' && S && S.gameMin != null) mins = S.gameMin; } catch (e) {}
    var elev = Math.sin(((mins - 360) / 720) * Math.PI);
    return Math.max(0, Math.min(1, elev * 2.4));
  }
  setInterval(function () {
    try {
      if (typeof skyGroup === 'undefined' || !skyGroup ||
          typeof player === 'undefined' || !player || typeof THREE === 'undefined') return;
      skyGroup.position.x = player.position.x;
      skyGroup.position.z = player.position.z;
      skyGroup.position.y = player.position.y;
      var dayF = dayFactor();
      skyGroup.traverse(function (o) {
        o.frustumCulled = false;
        if (o.isPoints && o.material) {           /* stars */
          o.material.opacity = Math.max(0, 0.95 - dayF * 1.5);
          o.visible = o.material.opacity > 0.02;
        }
        if (o.isMesh && o.material && o.material.isShaderMaterial) {
          o.renderOrder = -10;
          o.material.depthWrite = false;
        }
      });
      /* background + fog = sky horizon colour, so no black half can show */
      if (typeof scene !== 'undefined' && scene) {
        var top = new THREE.Color(0x060a1c).lerp(new THREE.Color(0x2f7fd6), dayF);
        var bot = new THREE.Color(0x0b1026).lerp(new THREE.Color(0xbfe3ff), dayF);
        if (typeof skyUniforms !== 'undefined' && skyUniforms) {
          skyUniforms.top.value.copy(top);
          skyUniforms.bot.value.copy(bot);
        }
        if (!scene.background || !scene.background.isColor) scene.background = bot.clone();
        else scene.background.copy(bot);
        if (scene.fog && scene.fog.color) scene.fog.color.copy(bot);
      }
    } catch (e) {}
  }, 500);

  /* ------------------------------------------------------------------ */
  /* 5. CAMERA above ground + route ribbon bright/raised (every frame)   */
  /* ------------------------------------------------------------------ */
  (function frameLoop() {
    requestAnimationFrame(frameLoop);
    try {
      if (typeof camera !== 'undefined' && camera && typeof groundH === 'function') {
        var gy = groundH(camera.position.x, camera.position.z) + 0.7;
        if (camera.position.y < gy) camera.position.y = gy;
      }
    } catch (e) {}
    try {
      if (typeof routeLine !== 'undefined' && routeLine) {
        if (routeLine.position.y < 0.9) routeLine.position.y = 0.9;   /* never buried */
        routeLine.renderOrder = 50;
        if (routeLine.material && routeLine.material.color)
          routeLine.material.color.setHex(0xffd21f);                   /* yellow, never red */
      }
      if (typeof destPin !== 'undefined' && destPin) destPin.renderOrder = 51;
    } catch (e) {}
  })();

  /* ------------------------------------------------------------------ */
  /* 6. PLAYER softening + people near spawn                             */
  /* ------------------------------------------------------------------ */
  var playerDone = false, peopleDone = false;
  setInterval(function () {
    try {
      if (!playerDone && typeof playerParts !== 'undefined' && playerParts && playerParts.body &&
          typeof THREE !== 'undefined' && typeof mat === 'function') {
        var body = playerParts.body;
        if (playerParts.waistBack) {
          /* rounded waistcoat back instead of a flat black board */
          var back = new THREE.Mesh(
            new THREE.CylinderGeometry(0.27, 0.30, 0.47, 12, 1, false, Math.PI * 0.72, Math.PI * 0.56),
            mat(0x23272e));
          back.scale.z = 0.82; back.position.set(0, 1.35, 0);
          body.add(back);
          playerParts.waistBack.visible = false;
        }
        [-1, 1].forEach(function (s) {           /* shoulder pads */
          var pad = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), mat(0xffffff));
          pad.position.set(s * 0.26, 1.56, 0); pad.scale.y = 0.8;
          body.add(pad);
        });
        playerDone = true;
      }
    } catch (e) { playerDone = true; }
    try {
      if (!peopleDone && typeof player !== 'undefined' && player &&
          typeof spawnNPC === 'function' && typeof segRoute === 'function' &&
          typeof npcs !== 'undefined') {
        var near = 0;
        npcs.forEach(function (n) {
          if (Math.hypot(n.position.x - player.position.x, n.position.z - player.position.z) < 70) near++;
        });
        if (near < 3) {
          var px = player.position.x, pz = player.position.z;
          var folks = [['Ali', 0x2e6fb7, 14, 10], ['Fatima', 0xc0392b, -16, 12],
                       ['Bilal', 0x1e8a5a, 18, -12], ['Usman', 0xe07b24, -13, -15]];
          folks.forEach(function (f, i) {
            try {
              spawnNPC(f[0], px + f[2], pz + f[3], f[1], false,
                segRoute(px + f[2] - 12, pz + f[3], px + f[2] + 12, pz + f[3], i % 2 ? -1 : 1, 1.6 + i * 0.25));
            } catch (e) {}
          });
          console.log('[stage2] walkers placed near spawn (was ' + near + ' nearby)');
        }
        peopleDone = true;
      }
    } catch (e) { peopleDone = true; }
  }, 1500);

  console.log('[stage2] repairs loaded');
})();
