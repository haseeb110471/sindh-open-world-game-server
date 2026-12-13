// ROADS REBUILD 2026-12-09 — boss order: delete ALL roads, rebuild properly.
// STAGE 1 HIGHWAY CLEANUP 2026-12-13 — boss order: ONE clean big national
// highway (Sindh -> Balochistan -> whole Pakistan) with lane lines and
// straight poles along its edges, one clean link road to each city, and NO
// many small tangled streets piled on each other. So this builder now:
//   * draws highways WIDE (9u) with the lane-marked road texture,
//   * draws only LONG majors as city link roads (short stubs dropped),
//   * does NOT draw the connector/village-stub web at all,
//   * decimates dense polyline points (lighter build + render on phones),
//   * plants straight instanced poles along the highway edges.
// Data is unchanged (real OSM-derived ROADS_NEW lines, real geography only);
// only which lines are drawn, and how wide, changed. Load order (end of
// index.html): fullmap-data.js, fullmap.js, cityfix.js, roads-new-data.js,
// roads-new.js — this wraps buildRealMap last.
(function(){
  if (typeof THREE === 'undefined') return;
  var _baseDecks = [];
  if (typeof buildBridgeAt === 'function'){
    var _bb = buildBridgeAt;
    buildBridgeAt = function(x, z, name){ var r = _bb(x, z, name); try { _baseDecks.push([r.x, r.z]); } catch(e){ _baseDecks.push([x, z]); } return r; };
  }
  if (typeof buildBarrageAt === 'function'){
    var _ba = buildBarrageAt;
    buildBarrageAt = function(b){ var r = _ba(b); try { _baseDecks.push([r.x, r.z]); } catch(e){} return r; };
  }
  if (typeof buildRealMap !== 'function'){ console.warn('[roads-new] buildRealMap not found'); return; }
  var _brm = buildRealMap;
  buildRealMap = function(cp){
    var r = _brm(cp);
    try { buildRoadsNew(cp); } catch(e){ console.error('[roads-new] build failed', e); }
    return r;
  };
  function _segs(lines){
    var out = [];
    lines.forEach(function(run){ for (var i = 0; i < run.length - 1; i++) out.push([run[i][0], run[i][1], run[i + 1][0], run[i + 1][1]]); });
    return out;
  }
  function _trisOf(m){
    if (!m) return 0;
    var g = m.geometry, idx = g.index, pos = g.attributes.position;
    var n = idx ? idx.count : (pos ? pos.count : 0);
    return Math.floor(n / 3);
  }
  /* Drop short stub runs and thin out points closer than `step` units.
     Real line shape is kept; only invisible micro-detail and stubs go. */
  function _clean(lines, minLen, step){
    var out = [], dropped = 0;
    (lines || []).forEach(function(run){
      if (!run || run.length < 2){ dropped++; return; }
      var len = 0;
      for (var i = 1; i < run.length; i++) len += Math.hypot(run[i][0] - run[i - 1][0], run[i][1] - run[i - 1][1]);
      if (len < minLen){ dropped++; return; }
      var pts = [run[0]], last = run[0];
      for (var j = 1; j < run.length - 1; j++){
        if (Math.hypot(run[j][0] - last[0], run[j][1] - last[1]) >= step){ pts.push(run[j]); last = run[j]; }
      }
      pts.push(run[run.length - 1]);
      out.push(pts);
    });
    return { lines: out, dropped: dropped };
  }
  /* Straight poles along both highway edges, alternating sides.
     One InstancedMesh (1 draw call), capped for phone performance. */
  function _poles(lines, halfW){
    if (!THREE.InstancedMesh || !lines.length) return null;
    var spots = [], CAP = 1600, EVERY = 45;
    for (var li = 0; li < lines.length && spots.length < CAP; li++){
      var run = lines[li], acc = EVERY * 0.5, side = (li % 2) ? 1 : -1;
      for (var i = 1; i < run.length && spots.length < CAP; i++){
        var ax = run[i - 1][0], az = run[i - 1][1], bx = run[i][0], bz = run[i][1];
        var dx = bx - ax, dz = bz - az, seg = Math.hypot(dx, dz);
        if (seg < 0.01) continue;
        var ux = dx / seg, uz = dz / seg, d = acc;
        while (d <= seg && spots.length < CAP){
          var px = ax + ux * d, pz = az + uz * d;
          // perpendicular offset to the road edge; pole itself stays vertical
          spots.push([px - uz * side * (halfW + 1.4), pz + ux * side * (halfW + 1.4)]);
          side = -side;
          d += EVERY;
        }
        acc = d - seg;
      }
    }
    if (!spots.length) return null;
    var geo = new THREE.CylinderGeometry(0.30, 0.38, 6, 7);
    geo.translate(0, 3, 0);
    var mat = new THREE.MeshLambertMaterial({ color: 0x4b5563 });
    var inst = new THREE.InstancedMesh(geo, mat, spots.length);
    var headGeo = new THREE.SphereGeometry(0.42, 8, 6);
    var heads = new THREE.InstancedMesh(headGeo,
      new THREE.MeshBasicMaterial({ color: 0xfff2c4 }), spots.length);
    var m4 = new THREE.Matrix4();
    for (var k = 0; k < spots.length; k++){
      var gy = 0;
      try { if (typeof groundH === 'function') gy = groundH(spots[k][0], spots[k][1]); } catch(e){}
      if (!isFinite(gy)) gy = 0;
      m4.makeTranslation(spots[k][0], gy - 0.25, spots[k][1]); // grounded, straight
      inst.setMatrixAt(k, m4);
      m4.makeTranslation(spots[k][0], gy + 5.85, spots[k][1]);
      heads.setMatrixAt(k, m4);
    }
    inst.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
    inst.name = 'rn-highway-poles';
    heads.name = 'rn-highway-pole-heads';
    scene.add(inst); scene.add(heads);
    return inst;
  }
  function buildRoadsNew(cp){
    if (!window.ROADS_NEW){
      console.error('[roads-new] ROADS_NEW data missing — old roads were skipped and NO roads were built');
      return;
    }
    var RN = window.ROADS_NEW;
    var t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : 0;
    // Rebuild-safe: remove our previous meshes so roads never double up.
    ['rn-highways', 'rn-majors', 'rn-connectors', 'rn-bridges', 'rn-highway-poles', 'rn-highway-pole-heads'].forEach(function(nm){
      try {
        var old = scene.getObjectByName(nm);
        if (old){ scene.remove(old); if (old.geometry) old.geometry.dispose(); }
      } catch(e){}
    });
    var roadMat = new THREE.MeshLambertMaterial({ map: roadTexture(false), polygonOffset: true, polygonOffsetFactor: -1, side: THREE.DoubleSide });
    var deckMat = new THREE.MeshLambertMaterial({ color: 0x9aa0a3, polygonOffset: true, polygonOffsetFactor: -1, side: THREE.DoubleSide });
    function addMesh(lines, w, y, mat, name){
      if (!lines || !lines.length) return null;
      var m = new THREE.Mesh(multiRibbonGeo(lines, w, y), mat);
      m.name = name;
      scene.add(m);
      return m;
    }
    /* STAGE 1: one big national highway + long city links only.
       Connectors (the tangled stub web) are intentionally NOT drawn. */
    var hw = _clean(RN.highways, 60, 3);
    var mj = _clean(RN.majors, 80, 3);
    var mH = addMesh(hw.lines, 9, 0.12, roadMat, 'rn-highways');
    var mM = addMesh(mj.lines, 5, 0.11, roadMat, 'rn-majors');
    var mP = null;
    try { mP = _poles(hw.lines, 4.5); } catch(e){ console.warn('[roads-new] poles failed', e); }
    // Bridges: skip runs sitting on a base bridge/barrage deck (same crossing).
    var kept = [], skipped = 0;
    (RN.bridges || []).forEach(function(run){
      var mx = 0, mz = 0;
      run.forEach(function(p){ mx += p[0]; mz += p[1]; });
      mx /= run.length; mz /= run.length;
      var near = false;
      for (var i = 0; i < _baseDecks.length; i++){
        if (Math.hypot(mx - _baseDecks[i][0], mz - _baseDecks[i][1]) < 8){ near = true; break; }
      }
      if (near) skipped++; else kept.push(run);
    });
    var mB = addMesh(kept, 9, 0.3, deckMat, 'rn-bridges');
    var fz = 0;
    kept.forEach(function(run){
      var x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      run.forEach(function(p){ x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); });
      floorZones.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, hw: (x1 - x0) / 2 + 3, hd: (z1 - z0) / 2 + 3, h: 0.35 });
      fz++;
    });
    // roadLinks: the clean link roads only, so routes follow big roads.
    roadLinks.length = 0;
    _segs(mj.lines).forEach(function(s){ roadLinks.push(s); });
    var tris = _trisOf(mH) + _trisOf(mM) + _trisOf(mB);
    var ms = (typeof performance !== 'undefined' && performance.now) ? Math.round(performance.now() - t0) : 0;
    window._roadsNew = { built: true, version: RN.version, stage: 1,
      meshes: [mH, mM, mB, mP].filter(Boolean).length, tris: tris,
      highwaysKept: hw.lines.length, highwaysDropped: hw.dropped,
      linksKept: mj.lines.length, linksDropped: mj.dropped,
      connectorsDrawn: 0, poles: mP ? mP.count : 0,
      bridgesKept: kept.length, bridgesSkippedNearBase: skipped,
      floorZonesAdded: fz, roadLinksN: roadLinks.length,
      baseDecks: _baseDecks.length, buildMs: ms };
    console.log('[roads-new] STAGE1 built: highway lines ' + hw.lines.length + ' (dropped ' + hw.dropped +
      '), link lines ' + mj.lines.length + ' (dropped ' + mj.dropped + '), connectors not drawn, poles ' +
      (mP ? mP.count : 0) + ', ~' + tris + ' tris, bridges ' + kept.length + ' kept / ' + skipped +
      ' skipped, roadLinks ' + roadLinks.length + ' in ' + ms + ' ms');
  }
})();

/* STAGE 1 NAV 2026-12-13 (boss order): Google-Maps-style marker info.
   Route follows roads/highway (routeCache / findRoute graph), never a
   straight line across land; off-road start first joins the road network.
   Shows written distance (km, existing 0.05 km/unit scale) and travel
   time + arrival in IN-GAME clock time (read from the game clock HUD),
   not real-world time. Cheap 500 ms poll, fully guarded. */
(function(){
  return; /* SUPERSEDED 2026-12-13 stage2 v5: this bottom box showed a
             second, walking-speed estimate next to the drive pill. */
  try {
    if (typeof document === 'undefined') return;
    var box = null, cacheKey = '', cacheKm = 0;
    function ensureBox(){
      if (box && document.body.contains(box)) return box;
      box = document.createElement('div');
      box.id = 'gpaNavInfo';
      box.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:86px;z-index:9999;' +
        'background:rgba(10,18,32,.88);color:#fff;padding:8px 14px;border-radius:999px;' +
        'font:600 14px system-ui,sans-serif;pointer-events:none;display:none;white-space:nowrap;' +
        'box-shadow:0 2px 10px rgba(0,0,0,.45)';
      document.body.appendChild(box);
      return box;
    }
    function pt(p){ return Array.isArray(p) ? { x: p[0], z: p[1] } : p; }
    function routeKm(){
      if (typeof dest === 'undefined' || !dest || typeof player === 'undefined' || !player) return 0;
      var key = Math.round(dest.x) + ',' + Math.round(dest.z) + ',' +
        Math.round(player.position.x / 20) + ',' + Math.round(player.position.z / 20);
      if (key === cacheKey) return cacheKm;
      var pts = null;
      try {
        if (typeof routeCache !== 'undefined' && routeCache && routeCache.length >= 2)
          pts = routeCache.map(pt);
        else if (typeof findRoute === 'function' && window._graph)
          pts = findRoute(window._graph, player.position.x, player.position.z, dest.x, dest.z);
      } catch(e){}
      if (!pts || pts.length < 2){ cacheKey = key; cacheKm = 0; return 0; }
      // off-road legs: player -> first road point, last road point -> marker
      var all = [{ x: player.position.x, z: player.position.z }].concat(pts, [{ x: dest.x, z: dest.z }]);
      var units = 0;
      for (var i = 1; i < all.length; i++)
        units += Math.hypot(all[i].x - all[i - 1].x, all[i].z - all[i - 1].z);
      cacheKey = key;
      cacheKm = units * 0.05; // existing game scale (project4 places list)
      return cacheKm;
    }
    function gameClockMinutes(){
      try {
        var els = document.querySelectorAll('div,span');
        for (var i = 0; i < els.length; i++){
          var t = (els[i].textContent || '').trim();
          var m = t.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
          if (m && t.length < 40){
            var h = parseInt(m[1], 10) % 12;
            if (/PM/i.test(m[3])) h += 12;
            return h * 60 + parseInt(m[2], 10);
          }
        }
      } catch(e){}
      return null;
    }
    function fmtClock(mins){
      mins = ((mins % 1440) + 1440) % 1440;
      var h = Math.floor(mins / 60), m = Math.round(mins % 60);
      if (m === 60){ m = 0; h = (h + 1) % 24; }
      var ap = h >= 12 ? 'PM' : 'AM';
      var h12 = h % 12; if (!h12) h12 = 12;
      return h12 + ':' + (m < 10 ? '0' : '') + m + ' ' + ap;
    }
    setInterval(function(){
      try {
        var b = ensureBox();
        if (typeof dest === 'undefined' || !dest){ b.style.display = 'none'; return; }
        var km = routeKm();
        if (!km){ b.style.display = 'none'; return; }
        var driving = false;
        try { driving = !!(typeof inVehicle !== 'undefined' && inVehicle); } catch(e){}
        var speedKmh = driving ? 60 : 5; // highway drive vs on foot
        var mins = km / speedKmh * 60;
        var eta = mins >= 60
          ? Math.floor(mins / 60) + ' h ' + Math.round(mins % 60) + ' min'
          : Math.max(1, Math.round(mins)) + ' min';
        var now = gameClockMinutes();
        var arrive = (now === null) ? '' : ' • arrive ' + fmtClock(now + mins) + ' (game time)';
        b.textContent = '📍 ' + (dest.name || 'Destination') + ' • ' +
          (km >= 10 ? Math.round(km) : km.toFixed(1)) + ' km • ~' + eta + arrive;
        b.style.display = 'block';
      } catch(e){}
    }, 500);
  } catch(e){}
})();

/* STAGE 1 FOLLOW-UP 2026-12-13 (boss: "theek hai woh kaam bhi" + "Game"):
   playtest showed ETA only in a pill that could hide behind the map, and
   Places list had distance with no time. Now ETA/arrival is ALSO written
   into the existing #navHint banner and #mapInfo, and every Places row
   gets a drive-time estimate. Clock read straight from S.gameMin (the
   one true game clock) so HUD, toast clock and ETA always agree.
   Sky dome follows the player (dome was fixed at the home city, so far
   from it one side clipped to black = half day / half night). */
(function(){
  return; /* SUPERSEDED 2026-12-13 stage2 v5: suffix/Places estimates
             here fought stage2 and produced three different ETAs. */
  try {
    if (typeof document === 'undefined') return;
    function fmtClock(mins){
      mins = ((mins % 1440) + 1440) % 1440;
      var h = Math.floor(mins / 60), m = Math.round(mins % 60);
      if (m === 60){ m = 0; h = (h + 1) % 24; }
      var ap = h >= 12 ? 'PM' : 'AM', h12 = h % 12; if (!h12) h12 = 12;
      return h12 + ':' + (m < 10 ? '0' : '') + m + ' ' + ap;
    }
    function fmtDur(mins){
      return mins >= 60 ? Math.floor(mins / 60) + ' h ' + Math.round(mins % 60) + ' min'
                        : Math.max(1, Math.round(mins)) + ' min';
    }
    function gameNow(){
      try { if (typeof S !== 'undefined' && S && typeof S.gameMin === 'number') return S.gameMin; } catch(e){}
      return null;
    }
    function routeKm(){
      try {
        if (typeof dest === 'undefined' || !dest || typeof player === 'undefined' || !player) return 0;
        var pts = (typeof routeCache !== 'undefined' && routeCache && routeCache.length >= 2) ? routeCache : null;
        if (!pts && typeof findRoute === 'function' && window._graph)
          pts = findRoute(window._graph, player.position.x, player.position.z, dest.x, dest.z);
        if (!pts || pts.length < 2) return 0;
        var all = [{ x: player.position.x, z: player.position.z }].concat(pts, [{ x: dest.x, z: dest.z }]);
        var u = 0;
        for (var i = 1; i < all.length; i++) u += Math.hypot(all[i].x - all[i-1].x, all[i].z - all[i-1].z);
        return u * 0.05;
      } catch(e){ return 0; }
    }
    function setSuffix(el, suffix){
      if (!el) return;
      var base = (el.textContent || '').replace(/\s*•\s*~[^•]*\(game time\)\s*$/, '');
      var want = base + suffix;
      if (el.textContent !== want) el.textContent = want;
    }
    setInterval(function(){
      try {
        /* sky follows player: no half-black sky far from home city */
        if (typeof skyGroup !== 'undefined' && skyGroup && typeof player !== 'undefined' && player)
          skyGroup.position.set(player.position.x, 0, player.position.z);
        /* one clock everywhere */
        var now = gameNow();
        if (now !== null){
          var hc = document.getElementById('hudClock');
          if (hc && hc.textContent !== fmtClock(now)) hc.textContent = fmtClock(now);
          var toast = document.getElementById('toast');
          if (toast && /•\s*\d{1,2}:\d{2}\s*(AM|PM)\s*$/.test(toast.textContent || ''))
            toast.textContent = toast.textContent.replace(/\d{1,2}:\d{2}\s*(AM|PM)\s*$/, fmtClock(now));
        }
        /* ETA into banner + map info */
        var km = routeKm();
        if (km > 0 && now !== null){
          var driving = false;
          try { driving = !!(typeof inVehicle !== 'undefined' && inVehicle); } catch(e){}
          var mins = km / (driving ? 60 : 5) * 60;
          var suffix = ' • ~' + fmtDur(mins) + ' • arrive ' + fmtClock(now + mins) + ' (game time)';
          setSuffix(document.getElementById('navHint'), suffix);
          var mi = document.getElementById('mapInfo');
          if (mi && /YELLOW|Mark set/.test(mi.textContent || '')) setSuffix(mi, suffix);
        }
        /* Places rows: distance + drive time */
        var rows = document.querySelectorAll('#mapPlaces .placeBtn small');
        for (var i = 0; i < rows.length; i++){
          var t = rows[i].textContent || '';
          if (/drive/.test(t)) continue;
          var m = t.match(/([\d.]+)\s*km/);
          if (!m) continue;
          var dkm = parseFloat(m[1]);
          rows[i].textContent = t.replace(/([\d.]+)\s*km/, '$1 km • ~' + fmtDur(dkm) + ' drive');
        }
      } catch(e){}
    }, 700);
  } catch(e){}
})();
