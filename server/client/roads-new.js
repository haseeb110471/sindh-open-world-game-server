// ROADS REBUILD 2026-12-09 — boss order: delete ALL roads, rebuild properly.
// This module builds the NEW road network (ROADS_NEW, from roads-new-data.js)
// after buildRealMap runs. The old road ribbons (base hw/conn/rural meshes +
// fullmap road loop) are skipped in index.html / fullmap.js when ROADS_NEW
// is present, so this file is the only road builder in the rebuilt copy.
// Load order (end of index.html): fullmap-data.js, fullmap.js, cityfix.js,
// roads-new-data.js, roads-new.js — this wraps buildRealMap last, so it runs
// after the original map, fullmap layers and the cityfix grid.
(function(){
  if (typeof THREE === 'undefined') return;
  // Record base bridge/barrage deck positions (built inside buildRealMap) so
  // new bridge decks are not doubled on top of them. Measured 2026-12-09:
  // exactly 4 new bridge runs sit on base decks (0.3-1.9u); the next closest
  // real crossing is 13.1u away — skip threshold 8u catches only the 4.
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
  function buildRoadsNew(cp){
    if (!window.ROADS_NEW){
      console.error('[roads-new] ROADS_NEW data missing — old roads were skipped and NO roads were built');
      return;
    }
    var RN = window.ROADS_NEW;
    var t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : 0;
    var roadMat = new THREE.MeshLambertMaterial({ map: roadTexture(false), polygonOffset: true, polygonOffsetFactor: -1, side: THREE.DoubleSide });
    var deckMat = new THREE.MeshLambertMaterial({ color: 0x9aa0a3, polygonOffset: true, polygonOffsetFactor: -1, side: THREE.DoubleSide });
    function addMesh(lines, w, y, mat, name){
      if (!lines || !lines.length) return null;
      var m = new THREE.Mesh(multiRibbonGeo(lines, w, y), mat);
      m.name = name;
      scene.add(m);
      return m;
    }
    /* LAG-FIX 2026-12-10: ribbons narrowed (7→6, 5→4.5, 4→3.5) — less black
       ground cover in cities; widths are visual only (graph/colliders use
       the data, not the ribbon width). */
    var mH = addMesh(RN.highways, 6, 0.1, roadMat, 'rn-highways');
    var mM = addMesh(RN.majors, 4.5, 0.1, roadMat, 'rn-majors');
    var mC = addMesh(RN.connectors, 3.5, 0.1, roadMat, 'rn-connectors');
    // Bridges: skip runs sitting on a base bridge/barrage deck (same crossing).
    var kept = [], skipped = 0;
    RN.bridges.forEach(function(run){
      var mx = 0, mz = 0;
      run.forEach(function(p){ mx += p[0]; mz += p[1]; });
      mx /= run.length; mz /= run.length;
      var near = false;
      for (var i = 0; i < _baseDecks.length; i++){
        if (Math.hypot(mx - _baseDecks[i][0], mz - _baseDecks[i][1]) < 8){ near = true; break; }
      }
      if (near) skipped++; else kept.push(run);
    });
    var mB = addMesh(kept, 8, 0.3, deckMat, 'rn-bridges');
    // floorZones so cars/players ride up onto the decks (base bridges use h=0.35).
    var fz = 0;
    kept.forEach(function(run){
      var x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      run.forEach(function(p){ x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); });
      floorZones.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, hw: (x1 - x0) / 2 + 3, hd: (z1 - z0) / 2 + 3, h: 0.35 });
      fz++;
    });
    // roadLinks: connectors only (drawMap draws these; highways/majors reach
    // the 2D map through the retargeted fullmap strokes).
    roadLinks.length = 0;
    _segs(RN.connectors).forEach(function(s){ roadLinks.push(s); });
    var tris = _trisOf(mH) + _trisOf(mM) + _trisOf(mC) + _trisOf(mB);
    var ms = (typeof performance !== 'undefined' && performance.now) ? Math.round(performance.now() - t0) : 0;
    window._roadsNew = { built: true, version: RN.version,
      meshes: [mH, mM, mC, mB].filter(Boolean).length, tris: tris,
      bridgesKept: kept.length, bridgesSkippedNearBase: skipped,
      floorZonesAdded: fz, roadLinksN: roadLinks.length,
      baseDecks: _baseDecks.length, buildMs: ms };
    console.log('[roads-new] built: ' + window._roadsNew.meshes + ' meshes, ~' + tris + ' tris, bridges ' + kept.length + ' kept / ' + skipped + ' skipped near base decks, roadLinks ' + roadLinks.length + ' in ' + ms + ' ms');
  }
})();
