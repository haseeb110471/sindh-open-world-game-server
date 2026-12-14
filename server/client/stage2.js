/* ============================================================================
   GPA Sindh — STAGE 2 REPAIRS v5 (2026-12-13, boss: "کام جاری رکھو")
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
  var diag = window.__gpaStage2 = { version: 5, joined: false, routeKm: null,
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
    /* Inside #hud so it rotates WITH the landscape app in portrait and
       never covers joystick/buttons as an unrotated fixed bar. */
    pill.style.cssText = 'position:absolute;left:50%;transform:translateX(-50%);top:88px;z-index:40;' +
      'background:rgba(10,18,32,.94);color:#fff;border:2px solid #ffd21f;border-radius:16px;' +
      'padding:6px 14px;font:600 13px system-ui;white-space:normal;text-align:center;display:none;' +
      'box-shadow:0 4px 18px rgba(0,0,0,.45);pointer-events:none;max-width:92%;box-sizing:border-box';
    (document.getElementById('hud') || document.body).appendChild(pill);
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
      /* ONE estimate only (the pill). navHint keeps just the turn arrow;
         the old roads-new bottom box is hidden for good. */
      var nh = document.getElementById('navHint');
      if (nh) {
        var clean = (nh.textContent || '')
          .replace(/(\s*•\s*~?[\d.]+ km[^•]*)+/g, '')
          .replace(/(\s*•\s*~.*?\(game time\))+/g, '');
        if (nh.textContent !== clean) nh.textContent = clean;
      }
      var oldBox = document.getElementById('gpaNavInfo');
      if (oldBox) oldBox.style.display = 'none';
      var mi = document.getElementById('mapInfo');
      if (mi && /YELLOW|Mark set|follow/.test(mi.textContent || '')) {
        var base = (mi.textContent || '')
          .replace(/(\s*•\s*~?[\d.]+ km.*?\(game time\))+/g, '')
          .replace(/(\s*•\s*~.*?\(game time\))+/g, '');
        var want = base + suffix;
        if (mi.textContent !== want) mi.textContent = want;
      }
    } catch (e) {}
  }, 600);

  /* Places rows: ROAD-route km (same number as the pill), not the
     straight-line distance the base list writes (66.2 vs 77.3 km).
     Computed in small chunks and cached per player area so the phone
     never janks; the current destination row uses the live route. */
  var placeCache = {}, placeQueue = [], placeListCache = null;
  function placeRoadKm(row) {
    try {
      var idx = parseInt((row.getAttribute('onclick') || '').match(/markPlace\((\d+)\)/)[1], 10);
      if (!placeListCache && typeof mapPlaceList === 'function') placeListCache = mapPlaceList();
      var pl = placeListCache && placeListCache[idx];
      if (!pl || typeof player === 'undefined' || !player) return null;
      if (typeof dest !== 'undefined' && dest &&
          Math.hypot(pl.x - dest.x, pl.z - dest.z) < 3 && routePts())
        return ptsKm(routePts());
      var key = idx + '@' + Math.round(player.position.x / 60) + ',' +
                Math.round(player.position.z / 60);
      if (placeCache[key] != null) return placeCache[key];
      if (row.dataset.gpaQueued !== key) {
        row.dataset.gpaQueued = key;
        placeQueue.push({ row: row, pl: pl, key: key });
      }
      return null;
    } catch (e) { return null; }
  }
  setInterval(function () {
    try {
      /* drain a few route computations per tick */
      for (var n = 0; n < 6 && placeQueue.length; n++) {
        var job = placeQueue.shift();
        if (!window._graph || typeof findRoute !== 'function' ||
            typeof player === 'undefined' || !player) break;
        var path = findRoute(window._graph, player.position.x, player.position.z,
                             job.pl.x, job.pl.z);
        if (path && path.length > 1) {
          var pts = [{ x: player.position.x, z: player.position.z }]
            .concat(path, [{ x: job.pl.x, z: job.pl.z }]);
          placeCache[job.key] = ptsKm(pts);
        } else placeCache[job.key] = -1;
      }
      var now = gameNow(); if (now == null) return;
      document.querySelectorAll('#mapPlaces .placeBtn').forEach(function (r) {
        var small = r.querySelector('small'); if (!small) return;
        var roadKm = placeRoadKm(r);
        var m = (small.textContent || '').match(/([\d.]+)\s*km/);
        if (!m) return;
        var km = (roadKm != null && roadKm > 0) ? roadKm : parseFloat(m[1]);
        var mins = km / DRIVE_KMH * 60;
        var sub = '';
        var subM = (small.textContent || '').match(/km\s*•\s*~[^•]*drive\s*•\s*([^•]+?)(?:\s*•\s*arrive.*)?$/);
        if (subM && !/arrive/.test(subM[1])) sub = ' • ' + subM[1].trim();
        else {
          var subM2 = (small.textContent || '').match(/km\s*•\s*([^•~]+?)(?:\s*•\s*arrive.*)?$/);
          if (subM2 && !/arrive|drive/.test(subM2[1])) sub = ' • ' + subM2[1].trim();
        }
        var t = km.toFixed(1) + ' km • ~' + fmtDur(mins) + ' drive' + sub +
                ' • arrive ' + fmtClock(now + mins);
        if (small.textContent !== t) small.textContent = t;
        var arr = r.querySelector('.gpaArrive');
        if (arr) arr.remove();
      });
      diag.placeCacheN = Object.keys(placeCache).length;
    } catch (e) { diag.placeErr = String(e); }
  }, 800);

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
          if (zoom < 4 && rank >= 100) return;      /* POI names only zoomed in */
          if (rank < 12 && zoom >= 2) return;       /* province names off at route zoom */
          if (L.y < 56) return;                     /* never under the map banner */
          var key = rank < 100 ? L.t : L.t + '@' + Math.round(L.x / 24) + ',' + Math.round(L.y / 24);
          if (seen[key]) return;
          ctx.font = L.font;
          var fs = parseFloat((String(L.font).match(/([\d.]+)px/) || [0, 12])[1]) || 12;
          var w = ctx.measureText(L.t).width;
          var x0 = L.align === 'center' ? L.x - w / 2 : (L.align === 'right' ? L.x - w : L.x);
          var _mc = document.getElementById('mapCanvas');
          var _availW = _mc ? _mc.width : 9999;
          try { if (typeof mapAvailW === 'function') _availW = mapAvailW(); } catch (e) {}
          if (x0 < 4) { L.x += 4 - x0; x0 = 4; }
          if (x0 + w > _availW - 4) { L.x -= (x0 + w - (_availW - 4)); x0 = _availW - 4 - w; }
          if (L.y > (_mc ? _mc.height - 4 : L.y)) L.y = _mc.height - 4;
          var box = [x0 - 7, L.y - fs - 5, x0 + w + 7, L.y + 7];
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
          if (Math.abs(diff) > 10 || window.__gpaClockJump) {
            window.__gpaClockJump = false;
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
      clockState.value += Math.min(now - clockState.last, 1500) / 5000; /* Stage10: cap catch-up, no clock jumps after a hang */  /* Stage7: 1 min/5s, catch up after hang (was freezing behind) */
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

  var skyFrameN = 0;
  (function frameLoop() {
    requestAnimationFrame(frameLoop);
    try {
      /* SKY every frame (cheap): dome centred on camera, shrunk inside
         camFar/fog, background+fog = horizon colour so no black half
         can ever show; stars only at night. */
      if ((skyFrameN++ % 6) === 0 && typeof skyGroup !== 'undefined' && skyGroup &&
          typeof camera !== 'undefined' && camera && typeof THREE !== 'undefined') {
        skyGroup.position.copy(camera.position);
        skyGroup.scale.setScalar(0.55);
        var dayF2 = dayFactor();
        var top2 = new THREE.Color(0x060a1c).lerp(new THREE.Color(0x2f7fd6), dayF2);
        var bot2 = new THREE.Color(0x0b1026).lerp(new THREE.Color(0xbfe3ff), dayF2);
        if (typeof skyUniforms !== 'undefined' && skyUniforms) {
          skyUniforms.top.value.copy(top2);
          (skyUniforms.bottom || skyUniforms.bot).value.copy(bot2);
        }
        if (typeof scene !== 'undefined' && scene) {
          if (!scene.background || !scene.background.isColor) scene.background = bot2.clone();
          else scene.background.copy(bot2);
          if (scene.fog && scene.fog.color) scene.fog.color.copy(bot2);
        }
        if (typeof starPoints !== 'undefined' && starPoints) {
          starPoints.material.opacity = Math.max(0, 0.95 - dayF2 * 1.5);
          starPoints.visible = dayF2 < 0.25 && starPoints.material.opacity > 0.02;
        }
        diag.skyDayF = Math.round(dayF2 * 100) / 100;
        diag.skyTop = '#' + top2.getHexString();
      }
    } catch (e) {}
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
        o.position.y = 0;
        o.renderOrder = 6;
        if (o.material) {
          if (o.material.color) o.material.color.setHex(0xffd21f);
          o.material.depthTest = true;   /* never fills the screen / clips walls */
          o.material.transparent = true;
          o.material.opacity = 0.92;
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
      if (playerParts.drapeMesh) {           /* ajrak drape: small, on shoulder */
        playerParts.drapeMesh.scale.set(0.55, 0.6, 0.7);
        playerParts.drapeMesh.rotation.y = 0.5;
        playerParts.drapeMesh.position.x = 0.16;
      }
      if (!playerDone) [-1, 1].forEach(function (s) {
        var pad = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), mat(0xffffff));
        pad.position.set(s * 0.26, 1.56, 0); pad.scale.y = 0.8;
        body.add(pad);
      });
      /* Shorten the kameez hem a little and darken the trousers so the
         legs/knees actually read as legs, not one white block. */
      if (playerParts.hemMesh) {
        playerParts.hemMesh.scale.y = 0.62;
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


  /* ------------------------------------------------------------------ */
  /* 8. V5: thin ground ribbon, complete road route, visible people,     */
  /*    grounded poles, player legs                                      */
  /* ------------------------------------------------------------------ */
  function trimPts(pts, headU, tailU) {
    if (!pts || pts.length < 2) return pts;
    var out = [], acc = 0, total = 0, i, d;
    for (i = 1; i < pts.length; i++)
      total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    for (i = 0; i < pts.length; i++) {
      if (i > 0) acc += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      if (acc >= headU && acc <= total - tailU) out.push(pts[i]);
    }
    return out.length > 1 ? out : pts.slice(0, 2);
  }
  function thinRibbon(pts) {
    /* 0.7u wide total (was 2.3u), at ground level, starts ahead of the
       player's feet — never a yellow wall filling the screen. */
    var t = trimPts(pts, 3, 2), pos = [], idx = [], W = 0.35;
    for (var i = 0; i < t.length; i++) {
      var a = t[Math.max(0, i - 1)], b = t[Math.min(t.length - 1, i + 1)];
      var dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1;
      dx /= L; dz /= L;
      var gy = 0.22;
      try { if (typeof groundH === 'function') gy = groundH(t[i].x, t[i].z) + 0.22; } catch (e) {}
      pos.push(t[i].x - dz * W, gy, t[i].z + dx * W,
               t[i].x + dz * W, gy, t[i].z - dx * W);
      if (i > 0) { var k = (i - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    var m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
      color: 0xffd21f, side: THREE.DoubleSide, transparent: true, opacity: 0.92,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.renderOrder = 6; m.frustumCulled = false;
    diag.ribbonW = W * 2;
    return m;
  }
  var ribbonWrapped = false;
  setInterval(function () {
    try {
      if (ribbonWrapped || typeof buildRouteRibbon !== 'function' ||
          typeof THREE === 'undefined') return;
      buildRouteRibbon = thinRibbon;
      ribbonWrapped = true; diag.ribbonThin = true;
      if (typeof dest !== 'undefined' && dest && typeof updateRoute === 'function')
        updateRoute(true);
    } catch (e) {}
  }, 400);

  /* Route must END at the destination and follow road nodes: append the
     marker, and break any long straight bridge leg through existing
     road-graph nodes near the corridor (no terrain-cutting line). */
  function corridorFill(pts) {
    try {
      var g = window._graph; if (!g || !g.N) return pts;
      var out = [pts[0]];
      for (var i = 1; i < pts.length; i++) {
        var a = out[out.length - 1], b = pts[i], guard = 0;
        while (Math.hypot(b.x - a.x, b.z - a.z) > 26 && guard++ < 6) {
          var mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, best = null, bd = 1e18;
          for (var j = 0; j < g.N.length; j += 3) {
            var n = g.N[j];
            var dd = Math.hypot(n.x - mx, n.z - mz);
            if (dd < bd) { bd = dd; best = n; }
          }
          if (!best || bd > 90) break;
          out.push({ x: best.x, z: best.z }); a = out[out.length - 1];
        }
        out.push(b);
      }
      return out;
    } catch (e) { return pts; }
  }
  var routeWrapped = false;
  setInterval(function () {
    try {
      if (routeWrapped || typeof updateRoute !== 'function') return;
      var orig = updateRoute;
      updateRoute = function (force) {
        var r = orig(force);
        try {
          if (typeof dest !== 'undefined' && dest && routePts()) {
            var pts = routeCache.slice();
            var last = pts[pts.length - 1];
            if (Math.hypot(last.x - dest.x, last.z - dest.z) > 1)
              pts.push({ x: dest.x, z: dest.z });
            pts = corridorFill(pts);
            routeCache = pts;
            diag.routeEndGap = Math.round(Math.hypot(
              pts[pts.length - 1].x - dest.x, pts[pts.length - 1].z - dest.z));
            var mx = 0;
            for (var i = 1; i < pts.length; i++)
              mx = Math.max(mx, Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
            diag.routeMaxSeg = Math.round(mx);
            if (typeof scene !== 'undefined' && scene && ribbonWrapped) {
              if (typeof routeLine !== 'undefined' && routeLine) {
                scene.remove(routeLine);
                if (routeLine.geometry) routeLine.geometry.dispose();
              }
              routeLine = thinRibbon(pts); scene.add(routeLine);
            }
            if (typeof routeDashes !== 'undefined' && routeDashes)
              routeDashes.visible = false;
          }
        } catch (e) { diag.routeWrapErr = String(e); }
        return r;
      };
      routeWrapped = true;
      if (typeof dest !== 'undefined' && dest) updateRoute(true);
    } catch (e) {}
  }, 500);

  /* People + cars the player can actually SEE near spawn. Existing NPCs
     may be culled/invisible on the phone, so count VISIBLE ones within
     45u and top up once with walkers on short routes. */
  var toppedUp = false;
  setInterval(function () {
    try {
      if (!window._worldDone || typeof player === 'undefined' || !player) return;
      var px = player.position.x, pz = player.position.z, visP = 0, visC = 0;
      if (typeof npcs !== 'undefined') npcs.forEach(function (n) {
        if (n.visible && Math.hypot(n.position.x - px, n.position.z - pz) < 45) visP++;
      });
      if (typeof vehicles3d !== 'undefined') vehicles3d.forEach(function (v) {
        if (v.visible && Math.hypot(v.position.x - px, v.position.z - pz) < 90) visC++;
      });
      diag.peopleVisible = visP; diag.carsVisible = visC;
      if (toppedUp) return;
      if (visP < 3 && typeof spawnNPC === 'function' && typeof segRoute === 'function') {
        [['Ali', 0x2e6fb7, 11, 8], ['Fatima', 0xc0392b, -12, 10],
         ['Bilal', 0x1e8a5a, 14, -9], ['Usman', 0xe07b24, -10, -12]].forEach(function (f, i) {
          try {
            var g = spawnNPC(f[0], px + f[2], pz + f[3], f[1], false,
              segRoute(px + f[2] - 13, pz + f[3], px + f[2] + 13, pz + f[3],
                       i % 2 ? -1 : 1, 1.6 + i * 0.25));
            if (g) { g.visible = true; g.userData.gpaTopUp = true; }
            diag.peopleAdded++;
          } catch (e) {}
        });
      }
      if (visC < 2 && window.ROADS_NEW && typeof spawnTrafficOnPoly === 'function' &&
          typeof trafficPool50 === 'function') {
        var best = null, bd = 1e18;
        window.ROADS_NEW.highways.forEach(function (run) {
          for (var i = 0; i < run.length; i += 4) {
            var d = Math.hypot(run[i][0] - px, run[i][1] - pz);
            if (d < bd) { bd = d; best = run; }
          }
        });
        if (best) { spawnTrafficOnPoly(best, 4, trafficPool50(), 0); diag.carsAdded += 4; }
        diag.nearestHighwayU = Math.round(bd);
      }
      toppedUp = true;
    } catch (e) { diag.topUpErr = String(e); }
  }, 5000);

  /* Old city lamp poles: thin black sticks floating through roofs.
     Thicken + ground every instanced cylinder pole once. */
  var polesFixed = false;
  setInterval(function () {
    try {
      if (polesFixed || !window._worldDone || typeof scene === 'undefined' || !scene ||
          typeof THREE === 'undefined') return;
      var fixed = 0, poleTops = [], m4 = new THREE.Matrix4(), pv = new THREE.Vector3(),
          q = new THREE.Quaternion(), sc = new THREE.Vector3();
      scene.traverse(function (o) {
        if (!o.isInstancedMesh || !o.geometry || o.name === 'rn-highway-poles') return;
        var gt = o.geometry.type || '';
        if (gt !== 'CylinderGeometry' || o.count < 8) return;
        var prm = o.geometry.parameters || {};
        if ((prm.radiusTop || 1) > 0.35) return;
        for (var i = 0; i < o.count; i++) {
          o.getMatrixAt(i, m4); m4.decompose(pv, q, sc);
          var gy = 0;
          try { if (typeof groundH === 'function') gy = groundH(pv.x, pv.z); } catch (e) {}
          if (!isFinite(gy) || gy > 0.2) gy = 0;  /* visual ground, not floor zones */
          var h = Math.max(4.5, Math.min(7, sc.y || 6));
          pv.y = gy + h / 2 - 0.2;
          poleTops.push([pv.x, gy + h - 0.2, pv.z]);
          sc.set(2.1, h, 2.1);
          m4.compose(pv, q, sc); o.setMatrixAt(i, m4);
        }
        o.instanceMatrix.needsUpdate = true;
        fixed += o.count;
      });
      /* lamp heads sit ON the fixed poles, not floating beside them */
      if (poleTops.length) scene.traverse(function (o) {
        if (!o.isInstancedMesh || !o.geometry || o.geometry.type !== 'SphereGeometry') return;
        if (o.count < 8 || o.count > poleTops.length * 2) return;
        for (var i = 0; i < o.count; i++) {
          o.getMatrixAt(i, m4); m4.decompose(pv, q, sc);
          var best = null, bd = 1e18;
          poleTops.forEach(function (t) {
            var d = Math.hypot(t[0] - pv.x, t[2] - pv.z);
            if (d < bd) { bd = d; best = t; }
          });
          if (best && bd < 3) {
            pv.set(best[0], best[1] + 0.15, best[2]); sc.set(1.5, 1.5, 1.5);
            m4.compose(pv, q, sc); o.setMatrixAt(i, m4);
          }
        }
        o.instanceMatrix.needsUpdate = true;
      });
      diag.oldPolesFixed = fixed;
      polesFixed = true;
    } catch (e) { diag.poleErr = String(e); }
  }, 6000);

  console.log('[stage2 v5] repairs loaded');
})();
