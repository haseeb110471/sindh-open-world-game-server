/* ============================================================================
   GPA Sindh — STAGE 2 REPAIRS v4 (2026-12-13, boss: "کام جاری رکھو")
   Loaded LAST (server appends a versioned tag). Base index.html untouched.

   WHY v1 FAILED THE PLAYTEST (root causes, verified offline on real data):
   1. The index was served Cache-Control max-age=3600, so the test browser
      reused the pre-Stage-2 index — stage2.js never even loaded. Fixed in
      server/src/app.js: index is no-cache, script tags carry ?v=mtime-size.
   2. Clock: v1 fought tickClock (+1 game min/sec) with a ">3 min = travel
      jump, rebase" rule — the base clock crossed that every few seconds and
      v1 kept accepting it. v3 hooks S.gameMin itself: +1 ticks are ignored,
      only real jumps (travel/sleep, >10 min) are accepted; our own ticker
      advances 1 game minute per 5 real seconds.
   3. Route: the road graph is 639 components (Karachi and Hyderabad are in
      different ones), so findRoute returned null. The 8u snap-join fixes it
      (offline: Karachi->Hyderabad 75.3 km route). v3 also computes the
      route itself if routeCache is still empty, and draws the yellow line
      on its OWN overlay canvases above map+minimap, so no drawMap wrapper
      or redraw-cache can bury it.
   Diagnostics: window.__gpaStage2 {version, joined, routeKm, labelsKept...}
   Province-border-only-on-highway: still pending (anti-trap test first).
   ============================================================================ */
(function () {
  'use strict';
  var KM = 0.05, DRIVE_KMH = 60, WALK_KMH = 5;
  var diag = window.__gpaStage2 = { version: 4, joined: false, routeKm: null,
    labelsSeen: 0, labelsKept: 0, clockHooked: false, peopleAdded: 0, carsAdded: 0 };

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
  function gameNow() {
    try { if (typeof S !== 'undefined' && S && S.gameMin != null) return S.gameMin; } catch (e) {}
    return null;
  }
  function routePts() {
    try {
      if (typeof routeCache !== 'undefined' && routeCache && routeCache.length > 1) return routeCache;
    } catch (e) {}
    return null;
  }
  function ptsKm(pts) {
    var u = 0;
    for (var i = 1; i < pts.length; i++)
      u += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    return u * KM;
  }

  /* ------------------------------------------------------------------ */
  /* 1. GRAPH SNAP-JOIN + own route computation                          */
  /* ------------------------------------------------------------------ */
  var joinState = { started: false, done: false };
  function snapJoin() {
    if (joinState.started) return;
    var g = window._graph;
    if (!g || !g.N || !g.E || g.N.length < 100) return;
    joinState.started = true;
    var N = g.N, E = g.E, CELL = 8, R2 = 64, grid = new Map(), i, k, a;
    for (i = 0; i < N.length; i++) {
      k = Math.floor(N[i].x / CELL) + ',' + Math.floor(N[i].z / CELL);
      a = grid.get(k); if (!a) { a = []; grid.set(k, a); }
      a.push(i);
    }
    var idx = 0, added = 0;
    function slice() {
      var end = Math.min(N.length, idx + 8000);
      for (; idx < end; idx++) {
        var n = N[idx], cx = Math.floor(n.x / CELL), cz = Math.floor(n.z / CELL);
        for (var gx = cx - 1; gx <= cx + 1; gx++) for (var gz = cz - 1; gz <= cz + 1; gz++) {
          var cell = grid.get(gx + ',' + gz); if (!cell) continue;
          for (var j = 0; j < cell.length; j++) {
            var o = cell[j]; if (o <= idx) continue;
            var dx = N[o].x - n.x, dz = N[o].z - n.z, d2 = dx * dx + dz * dz;
            if (d2 > 0.01 && d2 <= R2) {
              var w = Math.sqrt(d2);
              if (!E[idx]) E[idx] = []; if (!E[o]) E[o] = [];
              E[idx].push([o, w]); E[o].push([idx, w]); added++;
            }
          }
        }
      }
      if (idx < N.length) { setTimeout(slice, 0); return; }
      joinState.done = true; diag.joined = true; diag.joinLinks = added;
      window._graphExtended = true;
      console.log('[stage2 v4] graph snap-join done +' + added + ' links');
      forceRoute();
    }
    setTimeout(slice, 0);
  }
  var joinTimer = setInterval(function () {
    snapJoin();
    if (joinState.done) clearInterval(joinTimer);
  }, 700);

  /* ROOT CAUSE v4 (headless-verified 2026-12-13): the 8u snap-join was
     NOT enough. Karachi spawn's nearest graph node sits in an isolated
     8-node component, 23u from the big component (118,802 of 143,524
     nodes; 3,673 components total). findRoute therefore returned null
     forever: no route, no pill km/arrival, no yellow line. Fix: bridge
     every non-big component to its nearest big-component node (<=140u,
     i.e. a short city-link leg), chunked so the phone never janks.
     Runs once on the Sindh graph and again after the Punjab/Balochistan
     extension lands (new nodes = new components). */
  var bridgeState = { running: false, runs: 0, lastN: 0 };
  function bridgeComponents() {
    var g = window._graph;
    if (bridgeState.running || !g || !g.N || g.N.length < 1000) return;
    if (g.N.length === bridgeState.lastN) return;
    bridgeState.running = true;
    var N = g.N, E = g.E, n = N.length;
    var comp = new Int32Array(n).fill(-1), sizes = [];
    for (var i = 0; i < n; i++) {
      if (comp[i] >= 0) continue;
      var id = sizes.length, sz = 0, q = [i]; comp[i] = id;
      while (q.length) {
        var u = q.pop(); sz++;
        var eu = E[u] || [];
        for (var j = 0; j < eu.length; j++)
          if (comp[eu[j][0]] < 0) { comp[eu[j][0]] = id; q.push(eu[j][0]); }
      }
      sizes.push(sz);
    }
    var big = 0;
    for (i = 1; i < sizes.length; i++) if (sizes[i] > sizes[big]) big = i;
    diag.components = sizes.length; diag.bigComponent = sizes[big];
    if (sizes.length <= 1) { bridgeState.running = false; bridgeState.lastN = n; return; }
    /* grid of big-component nodes for nearest search */
    var CELL = 40, grid = new Map();
    for (i = 0; i < n; i++) {
      if (comp[i] !== big) continue;
      var k = Math.floor(N[i].x / CELL) + ',' + Math.floor(N[i].z / CELL);
      var a = grid.get(k); if (!a) { a = []; grid.set(k, a); }
      a.push(i);
    }
    /* nodes per component (sampled) */
    var compNodes = sizes.map(function () { return []; });
    for (i = 0; i < n; i++)
      if (comp[i] !== big && compNodes[comp[i]].length < 300) compNodes[comp[i]].push(i);
    var todo = [];
    for (i = 0; i < sizes.length; i++) if (i !== big) todo.push(i);
    var ti = 0, bridged = 0;
    function nearestBig(x, z, maxR) {
      var cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
      var rings = Math.ceil(maxR / CELL), best = -1, bd = maxR * maxR;
      for (var r = 0; r <= rings; r++) {
        for (var gx = cx - r; gx <= cx + r; gx++)
          for (var gz = cz - r; gz <= cz + r; gz++) {
            if (Math.max(Math.abs(gx - cx), Math.abs(gz - cz)) !== r) continue;
            var cell = grid.get(gx + ',' + gz); if (!cell) continue;
            for (var j = 0; j < cell.length; j++) {
              var dx = N[cell[j]].x - x, dz = N[cell[j]].z - z, d2 = dx * dx + dz * dz;
              if (d2 < bd) { bd = d2; best = cell[j]; }
            }
          }
        if (best >= 0 && r * CELL > Math.sqrt(bd)) break;
      }
      return best >= 0 ? { idx: best, d: Math.sqrt(bd) } : null;
    }
    function slice() {
      var end = Math.min(todo.length, ti + 120);
      for (; ti < end; ti++) {
        var nodes = compNodes[todo[ti]], bestPair = null;
        for (var j = 0; j < nodes.length; j++) {
          var hit = nearestBig(N[nodes[j]].x, N[nodes[j]].z, 140);
          if (hit && (!bestPair || hit.d < bestPair.d))
            bestPair = { from: nodes[j], to: hit.idx, d: hit.d };
          if (bestPair && bestPair.d <= 9) break;
        }
        if (bestPair) {
          var w = Math.max(bestPair.d, 0.1);
          if (!E[bestPair.from]) E[bestPair.from] = [];
          if (!E[bestPair.to]) E[bestPair.to] = [];
          E[bestPair.from].push([bestPair.to, w]);
          E[bestPair.to].push([bestPair.from, w]);
          bridged++;
        }
      }
      if (ti < todo.length) { setTimeout(slice, 0); return; }
      bridgeState.running = false;
      bridgeState.runs++;
      bridgeState.lastN = n; /* graph grew during bridging -> run again */
      diag.bridged = (diag.bridged || 0) + bridged;
      diag.bridgeRuns = bridgeState.runs;
      console.log('[stage2 v4] bridged ' + bridged + ' isolated components to main road graph');
      try { forceRoute(); } catch (e) {}
    }
    setTimeout(slice, 0);
  }
  setInterval(function () {
    try {
      if (!window._graph) return;
      /* bridge early (Sindh) and again after extension changes node count */
      if (joinState.done) bridgeComponents();
    } catch (e) { diag.bridgeErr = String(e); }
  }, 1500);

  function forceRoute() {
    try {
      if (typeof dest === 'undefined' || !dest) return;
      if (typeof updateRoute === 'function') updateRoute(true);
      if (!routePts() && typeof findRoute === 'function' && window._graph &&
          typeof player !== 'undefined' && player) {
        var path = findRoute(window._graph, player.position.x, player.position.z, dest.x, dest.z);
        if (path && path.length > 1) {
          var pts = [{ x: player.position.x, z: player.position.z }].concat(path, [{ x: dest.x, z: dest.z }]);
          routeCache = pts;   /* same lexical global the base game reads */
          if (typeof buildRouteRibbon === 'function' && typeof scene !== 'undefined' && scene) {
            try {
              if (typeof routeLine !== 'undefined' && routeLine) scene.remove(routeLine);
              routeLine = buildRouteRibbon(pts);
              scene.add(routeLine);
            } catch (e) {}
          }
          diag.ownRoute = true;
        }
      }
      if (typeof updateNavHint === 'function') updateNavHint();
    } catch (e) { diag.routeErr = String(e); }
  }
  /* If a destination is set but no route exists yet, keep healing it. */
  setInterval(function () {
    try {
      if (typeof dest !== 'undefined' && dest && !routePts() && joinState.done) forceRoute();
    } catch (e) {}
  }, 1500);

  /* ------------------------------------------------------------------ */
  /* 2. NAVIGATION PILL + banner + Places arrival (game clock)           */
  /* ------------------------------------------------------------------ */
  var pill = null;
  function ensurePill() {
    if (pill && pill.isConnected) return pill;
    pill = document.createElement('div');
    pill.id = 'gpaNavPill';
    pill.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);top:108px;z-index:99999;' +
      'background:rgba(10,18,32,.94);color:#fff;border:2px solid #ffd21f;border-radius:999px;' +
      'padding:7px 16px;font:600 14px system-ui;white-space:nowrap;display:none;' +
      'box-shadow:0 4px 18px rgba(0,0,0,.45);pointer-events:none;max-width:94vw;overflow:hidden;text-overflow:ellipsis';
    document.body.appendChild(pill);
    return pill;
  }
  function setSuffix(el, suffix) {
    if (!el) return;
    var base = (el.textContent || '').replace(/(\s*•\s*~?[\d.]+ km.*\(game time\))+\s*$/, '')
                                     .replace(/\s*•\s*~[^•]*\(game time\)\s*$/, '');
    var want = base + suffix;
    if (el.textContent !== want) el.textContent = want;
  }
  setInterval(function () {
    try {
      var p = ensurePill();
      if (typeof dest === 'undefined' || !dest) { p.style.display = 'none'; diag.routeKm = null; return; }
      var pts = routePts(), name = dest.name || 'Destination', now = gameNow();
      if (!pts) {
        p.textContent = '📍 ' + name + ' — finding road route…';
        p.style.display = 'block';
        return;
      }
      var km = ptsKm(pts); diag.routeKm = Math.round(km * 10) / 10;
      var driving = true; /* boss: Google-Maps style drive estimate */
      var mins = km / (driving ? DRIVE_KMH : WALK_KMH) * 60;
      var arrive = now == null ? '' : ' • arrive ' + fmtClock(now + mins) + ' (game time)';
      var txt = '📍 ' + name + ' — ' + km.toFixed(1) + ' km • ' + fmtDur(mins) +
        (driving ? ' drive' : ' walk') + arrive;
      if (p.textContent !== txt) p.textContent = txt;
      p.style.display = 'block';
      var suffix = ' • ' + km.toFixed(1) + ' km • ~' + fmtDur(mins) + arrive;
      setSuffix(document.getElementById('navHint'), suffix);
      var mi = document.getElementById('mapInfo');
      if (mi && /YELLOW|Mark set|follow/.test(mi.textContent || '')) setSuffix(mi, suffix);
    } catch (e) {}
  }, 600);

  /* Places rows: arrival by game clock, refreshed as the clock moves. */
  setInterval(function () {
    try {
      var now = gameNow(); if (now == null) return;
      document.querySelectorAll('#mapPlaces .placeBtn').forEach(function (r) {
        var m = (r.textContent || '').match(/([\d.]+)\s*km/);
        if (!m) return;
        var mins = parseFloat(m[1]) / DRIVE_KMH * 60;
        var span = r.querySelector('.gpaArrive');
        if (!span) {
          span = document.createElement('span');
          span.className = 'gpaArrive'; span.style.opacity = '.9';
          r.appendChild(span);
        }
        var t = ' • arrive ' + fmtClock(now + mins);
        if (span.textContent !== t) span.textContent = t;
      });
    } catch (e) {}
  }, 1000);

  /* ------------------------------------------------------------------ */
  /* 3. YELLOW ROUTE OVERLAYS (map + minimap) — above every wrapper      */
  /* ------------------------------------------------------------------ */
  function makeOverlay(id) {
    var cv = document.createElement('canvas');
    cv.id = id;
    cv.style.cssText = 'position:absolute;pointer-events:none;z-index:7;display:none';
    return cv;
  }
  var mapOv = null, mmOv = null;
  function placeOverlay(cv, target) {
    if (!cv.isConnected) {
      var parent = target.offsetParent || target.parentElement;
      if (!parent) return false;
      parent.appendChild(cv);
    }
    var r = target.getBoundingClientRect(), pr = cv.offsetParent ?
      cv.offsetParent.getBoundingClientRect() : { left: 0, top: 0 };
    cv.style.left = (r.left - pr.left) + 'px';
    cv.style.top = (r.top - pr.top) + 'px';
    cv.style.width = r.width + 'px';
    cv.style.height = r.height + 'px';
    if (cv.width !== target.width) cv.width = target.width;
    if (cv.height !== target.height) cv.height = target.height;
    return r.width > 10;
  }
  function strokeRoute(ctx, P, width) {
    var pts = routePts(); if (!pts) return false;
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    [ ['rgba(0,0,0,.75)', width + 3.5], ['#ffffff', width + 1.8], ['#ffd21f', width] ]
      .forEach(function (st) {
        ctx.strokeStyle = st[0]; ctx.lineWidth = st[1];
        ctx.beginPath();
        pts.forEach(function (pt, i) {
          var b = P(pt.x, pt.z);
          if (i) ctx.lineTo(b[0], b[1]); else ctx.moveTo(b[0], b[1]);
        });
        ctx.stroke();
      });
    var d = P(pts[pts.length - 1].x, pts[pts.length - 1].z);
    ctx.fillStyle = '#e11d48'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(d[0], d[1], Math.max(5, width + 2), 0, 6.283);
    ctx.fill(); ctx.stroke();
    ctx.restore();
    return true;
  }
  setInterval(function () {
    try {
      var fm = document.getElementById('fullMap');
      var mc = document.getElementById('mapCanvas');
      if (fm && mc && fm.classList.contains('open')) {
        if (!mapOv) mapOv = makeOverlay('gpaRouteOverlay');
        if (placeOverlay(mapOv, mc) && typeof mapWorldToScreen === 'function') {
          var ctx = mapOv.getContext('2d');
          ctx.clearRect(0, 0, mapOv.width, mapOv.height);
          diag.mapRouteDrawn = strokeRoute(ctx, function (x, z) { return mapWorldToScreen(x, z); }, 4.5);
          mapOv.style.display = diag.mapRouteDrawn ? 'block' : 'none';
        }
      } else if (mapOv) mapOv.style.display = 'none';
    } catch (e) {}
    try {
      var mm = document.getElementById('minimap');
      if (mm && typeof player !== 'undefined' && player && routePts()) {
        if (!mmOv) { mmOv = makeOverlay('gpaMmOverlay'); mmOv.style.zIndex = '26'; }
        if (placeOverlay(mmOv, mm)) {
          var c = mmOv.getContext('2d'), W = mm.width, H = mm.height, sc = 0.30;
          var px = player.position.x, pz = player.position.z;
          c.clearRect(0, 0, W, H);
          c.save(); c.beginPath(); c.rect(0, 0, W, H); c.clip();
          diag.mmRouteDrawn = strokeRoute(c, function (x, z) {
            return [W / 2 + (x - px) * sc, H / 2 + (z - pz) * sc];
          }, 3.5);
          c.restore();
          mmOv.style.display = diag.mmRouteDrawn ? 'block' : 'none';
        }
      } else if (mmOv) mmOv.style.display = 'none';
    } catch (e) {}
  }, 350);

  /* ------------------------------------------------------------------ */
  /* 4. MAP LABELS without overlap (intercept, priority first)           */
  /* ------------------------------------------------------------------ */
  var PRIORITY = ['SINDH', 'PUNJAB', 'BALOCHISTAN', 'KHYBER PAKHTUNKHWA',
    'GILGIT BALTISTAN', 'AZAD KASHMIR', 'Sindh', 'Punjab', 'Balochistan',
    'Karachi', 'Hyderabad', 'Sukkur', 'Larkana', 'Jacobabad', 'Shikarpur',
    'Ghotki', 'Khairpur', 'Thatta', 'Nawabshah', 'Dadu', 'Mirpurkhas',
    'Lahore', 'Quetta', 'Peshawar', 'Islamabad', 'Multan', 'Faisalabad',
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
      var ctx = mc.getContext('2d'), labels = [];
      var of = ctx.fillText, os = ctx.strokeText;
      ctx.fillText = function (t, x, y) {
        labels.push({ t: String(t), x: x, y: y, font: ctx.font, fill: ctx.fillStyle,
                      align: ctx.textAlign, lw: ctx.lineWidth });
      };
      ctx.strokeText = function () {};
      var r;
      try { r = orig(); } finally { ctx.fillText = of; ctx.strokeText = os; }
      try {
        diag.labelsSeen = labels.length;
        var zoom = (typeof mapZoom !== 'undefined') ? mapZoom : 1;
        labels.sort(function (a, b) { return labelRank(a.t) - labelRank(b.t); });
        var boxes = [], seen = {}, kept = 0;
        ctx.save();
        labels.forEach(function (L) {
          if (!L.t) return;
          var rank = labelRank(L.t);
          /* At country zoom only province + big-city names; the rest is
             the overlap the boss saw. They return as he zooms in. */
          if (zoom < 1.6 && rank > 24) return;
          if (zoom < 2.6 && rank >= 100) return;
          var key = L.t + '@' + Math.round(L.x / 24) + ',' + Math.round(L.y / 24);
          if (seen[key]) return;
          ctx.font = L.font;
          var fs = parseFloat((String(L.font).match(/([\d.]+)px/) || [0, 12])[1]) || 12;
          var w = ctx.measureText(L.t).width;
          var x0 = L.align === 'center' ? L.x - w / 2 : (L.align === 'right' ? L.x - w : L.x);
          var box = [x0 - 3, L.y - fs - 2, x0 + w + 3, L.y + 4];
          for (var i = 0; i < boxes.length; i++) {
            var b = boxes[i];
            if (box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]) return;
          }
          boxes.push(box); seen[key] = 1; kept++;
          ctx.textAlign = L.align || 'left';
          ctx.lineWidth = Math.max(3, L.lw || 3); ctx.strokeStyle = 'rgba(0,0,0,.78)';
          ctx.strokeText(L.t, L.x, L.y);
          ctx.fillStyle = L.fill; ctx.fillText(L.t, L.x, L.y);
        });
        ctx.restore();
        diag.labelsKept = kept;
      } catch (e) { diag.labelErr = String(e); }
      return r;
    };
    wrapped._stage2 = true;
    drawMap = wrapped;
    return true;
  }
  var wrapTimer = setInterval(function () {
    try { if (wrapDrawMap()) clearInterval(wrapTimer); } catch (e) {}
  }, 600);

  /* ------------------------------------------------------------------ */
  /* 5. CLOCK — hook S.gameMin: 1 game minute per 5 real seconds         */
  /* ------------------------------------------------------------------ */
  var clockState = { obj: null, value: null, last: 0 };
  function hookClock() {
    try {
      if (typeof S === 'undefined' || !S || S.gameMin == null) return;
      if (clockState.obj === S) return;
      clockState.obj = S;
      /* S replaced (save sync): keep OUR clock unless it is a real jump */
      if (clockState.value == null || Math.abs(((S.gameMin - clockState.value) % 1440 + 1440) % 1440) > 10 &&
          Math.abs(((S.gameMin - clockState.value) % 1440 + 1440) % 1440) < 1430)
        clockState.value = S.gameMin;
      clockState.last = performance.now();
      Object.defineProperty(S, 'gameMin', {
        configurable: true, enumerable: true,
        get: function () { return Math.floor(clockState.value) % 1440; },
        set: function (v) {
          if (typeof v !== 'number' || !isFinite(v)) return;
          var cur = Math.floor(clockState.value) % 1440;
          var diff = ((v - cur) % 1440 + 1440) % 1440;
          if (diff > 720) diff -= 1440;
          /* tickClock's +1 (and our own writes) are ignored; a real
             travel/sleep jump (>10 min either way) is accepted. */
          if (Math.abs(diff) > 10) {
            clockState.value = ((v % 1440) + 1440) % 1440;
            clockState.last = performance.now();
          }
        }
      });
      diag.clockHooked = true;
    } catch (e) { diag.clockErr = String(e); }
  }
  setInterval(function () {
    try {
      hookClock();
      if (!diag.clockHooked || clockState.value == null) return;
      var now = performance.now();
      clockState.value += (now - clockState.last) / 5000;  /* 1 min / 5 s */
      clockState.last = now;
      if (clockState.value >= 1440) {
        clockState.value -= 1440;
        try { if (S) S.gameDay = (S.gameDay || 0) + 1; } catch (e) {}
      }
      var el = document.getElementById('hudClock');
      var txt = fmtClock(clockState.value);
      if (el && el.textContent !== txt) {
        el.textContent = txt;
        try { if (typeof updateSky === 'function') updateSky(); } catch (e) {}
      }
    } catch (e) {}
  }, 250);

  /* ------------------------------------------------------------------ */
  /* 6. SKY consistency + camera above ground + yellow ribbon            */
  /* ------------------------------------------------------------------ */
  function dayFactor() {
    var mins = gameNow(); if (mins == null) mins = 480;
    var elev = Math.sin(((mins - 360) / 720) * Math.PI);
    return Math.max(0, Math.min(1, elev * 2.4));
  }
  setInterval(function () {
    try {
      if (typeof skyGroup === 'undefined' || !skyGroup ||
          typeof player === 'undefined' || !player || typeof THREE === 'undefined') return;
      skyGroup.position.set(player.position.x, player.position.y, player.position.z);
      var dayF = dayFactor();
      skyGroup.traverse(function (o) {
        o.frustumCulled = false;
        if (o.isPoints && o.material) {
          o.material.opacity = Math.max(0, 0.95 - dayF * 1.5);
          o.visible = o.material.opacity > 0.02;
        }
        if (o.isMesh && o.material && o.material.isShaderMaterial) {
          o.renderOrder = -10; o.material.depthWrite = false;
        }
      });
      if (typeof scene !== 'undefined' && scene) {
        var top = new THREE.Color(0x060a1c).lerp(new THREE.Color(0x2f7fd6), dayF);
        var bot = new THREE.Color(0x0b1026).lerp(new THREE.Color(0xbfe3ff), dayF);
        if (typeof skyUniforms !== 'undefined' && skyUniforms) {
          skyUniforms.top.value.copy(top); (skyUniforms.bottom||skyUniforms.bot).value.copy(bot);
        }
        if (!scene.background || !scene.background.isColor) scene.background = bot.clone();
        else scene.background.copy(bot);
        if (scene.fog && scene.fog.color) scene.fog.color.copy(bot);
      }
    } catch (e) {}
  }, 500);

  (function frameLoop() {
    requestAnimationFrame(frameLoop);
    try {
      if (typeof camera !== 'undefined' && camera && typeof groundH === 'function') {
        var gy = groundH(camera.position.x, camera.position.z) + 1.2;
        if (typeof player !== 'undefined' && player) gy = Math.max(gy, player.position.y + 0.8);
        if (camera.position.y < gy) camera.position.y = gy;
      }
    } catch (e) {}
    try {
      /* Route ribbon + dashes: bright yellow, raised, never buried/red. */
      [typeof routeLine !== 'undefined' ? routeLine : null,
       typeof routeDashes !== 'undefined' ? routeDashes : null].forEach(function (o) {
        if (!o) return;
        if (o.position.y < 0.9) o.position.y = 0.9;
        o.renderOrder = 60;
        if (o.material) {
          if (o.material.color) o.material.color.setHex(0xffd21f);
          o.material.depthTest = false;
          o.material.transparent = true;
          o.material.opacity = 0.95;
        }
      });
      if (typeof destPin !== 'undefined' && destPin) destPin.renderOrder = 61;
    } catch (e) {}
  })();

  /* ------------------------------------------------------------------ */
  /* 7. PLAYER (no flat black board, visible legs) + people/cars nearby  */
  /* ------------------------------------------------------------------ */
  var playerDone = false;
  function fixPlayer() {
    try {
      if (typeof playerParts === 'undefined' || !playerParts ||
          !playerParts.body || typeof THREE === 'undefined' || typeof mat !== 'function') return;
      var body = playerParts.body;
      if (playerParts.waistBack) playerParts.waistBack.visible = false;
      if (!playerDone && playerParts.waistBack) {
        var back = new THREE.Mesh(
          new THREE.CylinderGeometry(0.27, 0.30, 0.47, 14, 1, false,
            Math.PI - 0.82, 1.64),
          mat(0x2b3038));
        back.scale.z = 0.82; back.position.set(0, 1.35, 0);
        body.add(back);
        playerParts.waistBack.visible = false;
      }
      if (playerParts.drapeMesh) {           /* ajrak drape: soften the slab */
        playerParts.drapeMesh.scale.set(0.85, 0.92, 1);
        playerParts.drapeMesh.rotation.y = 0.35;
      }
      if (!playerDone) [-1, 1].forEach(function (s) {
        var pad = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), mat(0xffffff));
        pad.position.set(s * 0.26, 1.56, 0); pad.scale.y = 0.8;
        body.add(pad);
      });
      /* Shorten the kameez hem a little and darken the trousers so the
         legs/knees actually read as legs, not one white block. */
      if (playerParts.hemMesh) {
        playerParts.hemMesh.scale.y = 0.78;
        playerParts.hemMesh.position.y = -0.20;
      }
      [playerParts.legMeshL, playerParts.legMeshR].forEach(function (m) {
        if (m) m.material = mat(0x46536b);
      });
      [playerParts.shinL, playerParts.shinR].forEach(function (sh) {
        if (sh) sh.children.forEach(function (c) {
          if (c.isMesh && c.position.y > -0.3) c.material = mat(0x3c485e);
        });
      });
      if(!playerDone){playerDone=true;} diag.playerFixed = true;
    } catch (e) { diag.playerErr = String(e); }
  }
  setInterval(fixPlayer, 1200);

  var peopleTries = 0;
  setInterval(function () {
    try {
      if (peopleTries >= 8 || !window._worldDone ||
          typeof player === 'undefined' || !player ||
          typeof spawnNPC !== 'function' || typeof segRoute !== 'function' ||
          typeof npcs === 'undefined') return;
      peopleTries++;
      var px = player.position.x, pz = player.position.z, near = 0;
      npcs.forEach(function (n) {
        if (Math.hypot(n.position.x - px, n.position.z - pz) < 70) near++;
      });
      diag.peopleNear = near;
      if (near >= 3) { peopleTries = 8; return; }
      var folks = [['Ali', 0x2e6fb7, 12, 9], ['Fatima', 0xc0392b, -14, 11],
                   ['Bilal', 0x1e8a5a, 16, -10], ['Usman', 0xe07b24, -11, -13]];
      folks.forEach(function (f, i) {
        try {
          spawnNPC(f[0], px + f[2], pz + f[3], f[1], false,
            segRoute(px + f[2] - 14, pz + f[3], px + f[2] + 14, pz + f[3],
                     i % 2 ? -1 : 1, 1.6 + i * 0.25));
          diag.peopleAdded++;
        } catch (e) {}
      });
      /* A few cars on the nearest real highway stretch, if none nearby. */
      try {
        var carsNear = 0;
        if (typeof vehicles3d !== 'undefined') vehicles3d.forEach(function (v) {
          if (Math.hypot(v.position.x - px, v.position.z - pz) < 120) carsNear++;
        });
        diag.carsNear = carsNear;
        if (carsNear < 2 && window.ROADS_NEW && typeof spawnTrafficOnPoly === 'function' &&
            typeof trafficPool50 === 'function') {
          var best = null, bd = 1e18;
          window.ROADS_NEW.highways.forEach(function (run) {
            for (var i = 0; i < run.length; i += 4) {
              var d = Math.hypot(run[i][0] - px, run[i][1] - pz);
              if (d < bd) { bd = d; best = run; }
            }
          });
          if (best && bd < 400) {
            spawnTrafficOnPoly(best, 4, trafficPool50(), 0);
            diag.carsAdded += 4;
          }
        }
      } catch (e) {}
    } catch (e) {}
  }, 4000);

  console.log('[stage2 v4] repairs loaded');
})();
