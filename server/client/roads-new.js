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
    var geo = new THREE.CylinderGeometry(0.16, 0.22, 7, 5);
    geo.translate(0, 3.5, 0);
    var mat = new THREE.MeshLambertMaterial({ color: 0x4b5563 });
    var inst = new THREE.InstancedMesh(geo, mat, spots.length);
    var m4 = new THREE.Matrix4();
    for (var k = 0; k < spots.length; k++){
      m4.makeTranslation(spots[k][0], 0, spots[k][1]); // no rotation: straight
      inst.setMatrixAt(k, m4);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.name = 'rn-highway-poles';
    scene.add(inst);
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
    ['rn-highways', 'rn-majors', 'rn-connectors', 'rn-bridges', 'rn-highway-poles'].forEach(function(nm){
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
