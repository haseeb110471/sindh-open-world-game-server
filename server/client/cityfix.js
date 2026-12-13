/* CITYFIX — Dubai-style city system repair (boss order 2026-12-09 ~08:34 PKT).
   Loads AFTER fullmap.js. Wraps buildRealMap: after the original world +
   fullmap layers are built, adds a straight N-S/E-W street grid inside each
   of the 20 cities, registers the grid in the road lists, sweeps colliders
   off the streets, rebuilds the collider hash. Never throws: any failure
   only skips the city grid — the base game keeps working (no-regression).
   Rules: real OSM roads are never moved/invented; the grid is procedural
   city-internal layout (like the plaza disc + connector). Fullmap minor /
   track lanes inside city squares are dropped in fullmap.js (CITYFIX note
   there) — the grid replaces them as the city's internal streets. */
(function(){
'use strict';
if (typeof THREE === 'undefined') { console.warn('[cityfix] THREE not ready; skipping'); return; }

var GRID_HALF = 48;    // grid extent ±48u around each city centre
var GRID_STEP = 24;    // street spacing (Dubai-style blocks) — LAG-FIX 2026-12-10: 16→24, was 62% black per city square
var GRID_W = 5;        // STAGE 1 2026-12-13: one wide main street each way (boss: no many tangled streets)
var GRID_Y = 0.12;     // above plaza disc (0.05), base roads (0.09-0.1), fullmap (0.085-0.095)
var CITY_SQ = 52;      // city square half-size (must match fullmap.js suppression)

function _inRect(x, z, r){ return x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]; }

function buildCityFix(){
  /* Idempotent: the game can call buildRealMap twice (re-enter world) —
     remove the old grid mesh first so streets never double up / z-fight. */
  try {
    if (window._cityfix && window._cityfix.mesh){
      scene.remove(window._cityfix.mesh);
      if (window._cityfix.mesh.geometry) window._cityfix.mesh.geometry.dispose();
    }
  } catch (e) {}
  var alreadyRegistered = !!(window._cityfix && window._cityfix.registered);
  var report = { cities: [], streets: 0, segments: 0,
    skipped: { water: 0, rect: 0, service: 0, historic: 0, indus: 0 }, tris: 0, meshes: 0 };
  if (typeof CITIES === 'undefined' || typeof CITY_POS === 'undefined' ||
      typeof multiRibbonGeo !== 'function' || typeof scene === 'undefined') {
    console.warn('[cityfix] prerequisites missing; skipping');
    return report;
  }
  /* ---- exclusion rectangles [x0,z0,x1,z1] ---- */
  var rects = [];
  try {
    var mq = _llPt([67.0408, 24.8754]);           // Mazar-e-Quaid centre (real spot)
    rects.push([mq[0] - 51.5, mq[1] - 51.5, mq[0] + 51.5, mq[1] + 51.5]); // plaza 95x95 + 4 margin
    rects.push([mq[0] + 82 - 27, mq[1] - 22, mq[0] + 82 + 27, mq[1] + 22]); // museum slab 46x36 + 4
  } catch (e) { /* Mazar exclusion skipped; grid still avoids water/services */ }
  try {
    if (typeof S !== 'undefined' && S.city && CITY_POS[S.city]) {
      var cp = CITY_POS[S.city];                    // player house plot: centre +45/+45, slab 40x44
      rects.push([cp.x + 45 - 24, cp.z + 45 - 26, cp.x + 45 + 24, cp.z + 45 + 26]);
    }
  } catch (e) {}
  rects.push([1675 - 165, -2375 - 295, 1675 + 165, -2375 + 295]); // palace (far from cities)
  rects.push([2775 - 320, -2375 - 320, 2775 + 320, -2375 + 320]); // stadium (generous)
  rects.push([1570 - 200, -1600 - 200, 1570 + 200, -1600 + 200]); // burj (generous)
  /* ---- keep-out points ---- */
  var svcPts = [];
  try { Object.values(window._servicePos || {}).forEach(function (arr) { arr.forEach(function (p) { svcPts.push(p); }); }); } catch (e) {}
  var histPts = [];
  try { HISTORIC.forEach(function (h) { histPts.push(_llPt([h[2], h[1]])); }); } catch (e) {}
  function nearPts(x, z, pts, r){
    for (var i = 0; i < pts.length; i++){
      var dx = x - pts[i][0], dz = z - pts[i][1];
      if (dx * dx + dz * dz < r * r) return true;
    }
    return false;
  }
  function inAnyRect(x, z){
    for (var i = 0; i < rects.length; i++) if (_inRect(x, z, rects[i])) return true;
    return false;
  }
  function pointOK(x, z){
    if (inAnyRect(x, z)) return 'rect';
    try { if (typeof waterAt === 'function' && waterAt(x, z)) return 'water'; } catch (e) {}
    if (nearPts(x, z, svcPts, 15)) return 'service';
    if (nearPts(x, z, histPts, 20)) return 'historic';
    return null;
  }
  /* ---- build the grid ---- */
  var lines = [], gridSegs = [];
  var offs = [0]; /* STAGE 1 2026-12-13: single N-S + single E-W main street per city; the 5x5 street web is gone (boss order) */
  CITIES.forEach(function (c){
    var p = CITY_POS[c.name]; if (!p) return;
    var cityStreets = 0, citySegs = 0;
    offs.forEach(function (o){
      [[1, 0], [0, 1]].forEach(function (dir){   // [1,0] = N-S street, [0,1] = E-W street
        var pts = [];
        for (var s = -GRID_HALF; s <= GRID_HALF; s += 8)
          pts.push([p.x + (dir[0] ? o : s), p.z + (dir[1] ? o : s)]);
        var run = [];
        var flush = function (){
          if (run.length >= 2){
            lines.push(run.slice());
            for (var i = 0; i < run.length - 1; i++)
              gridSegs.push([run[i][0], run[i][1], run[i + 1][0], run[i + 1][1]]);
            citySegs += run.length - 1;
          }
          run = [];
        };
        for (var i = 0; i < pts.length; i++){
          var bad = pointOK(pts[i][0], pts[i][1]);
          if (bad){ report.skipped[bad] = (report.skipped[bad] || 0) + 1; flush(); continue; }
          if (run.length){
            var a = run[run.length - 1];
            try {
              if (typeof _crossesIndus === 'function' && _crossesIndus(a[0], a[1], pts[i][0], pts[i][1])){
                report.skipped.indus++; flush();
              }
            } catch (e) {}
          }
          run.push(pts[i]);
        }
        flush();
        cityStreets++;
      });
    });
    report.cities.push({ name: c.name, streets: cityStreets, segments: citySegs });
    report.streets += cityStreets; report.segments += citySegs;
  });
  /* ONE merged ribbon mesh for the whole grid (1 draw call). LAG-FIX 2026-12-10:
     streets use the road texture (continuous white centre line + white edges)
     instead of flat near-black — they read as streets, not black marks. */
  var _gridTex = (typeof roadTexture === 'function' ? roadTexture(false) : null);
  var mat = _gridTex
    ? new THREE.MeshLambertMaterial({ map: _gridTex, polygonOffset: true, polygonOffsetFactor: -1, side: THREE.DoubleSide })
    : new THREE.MeshLambertMaterial({ color: 0x23262b, polygonOffset: true, polygonOffsetFactor: -1, side: THREE.DoubleSide });
  var mesh = new THREE.Mesh(multiRibbonGeo(lines, GRID_W, GRID_Y), mat);
  mesh.name = 'cityfix-grid';
  scene.add(mesh);
  report.tris = mesh.geometry.index ? Math.round(mesh.geometry.index.count / 3) : 0;
  report.meshes = 1;
  /* ---- register grid streets in the road lists (services/businesses snap beside them) ----
     Only once: a second buildRealMap call must not duplicate the segments. */
  try { if (!alreadyRegistered && window._svcRoads) gridSegs.forEach(function (s) { window._svcRoads.push(s); }); } catch (e) {}
  try { if (!alreadyRegistered && typeof _bizRoadSegs !== 'undefined') gridSegs.forEach(function (s) { _bizRoadSegs.push(s); }); } catch (e) {}
  /* ---- collider sweep: nothing may block a grid street (same 4.5u rule as buildRealMap).
     GO-LIVE FIX2 (2026-12-09): (a) sweep ONLY against this build's own grid
     segments (gridSegs, 2,766) — the buildRealMap sweep just cleared the full
     116,556-segment network, so re-sweeping all 119,322 _svcRoads segments
     here only re-deleted colliders near non-grid roads (11 in the NO-GO run)
     at ~43x the cost; (b) colliders with a `kind` are deliberate placed
     buildings (services, wave features) and are NEVER swept — the grid
     already avoids service/historic points (pointOK), so no kind collider
     should sit on a grid street. Diagnosis + numbers in
     GO-LIVE-FIX2-VERIFY.json. ---- */
  try {
    var segs = gridSegs;
    var dSeg = window._svcDSeg || (typeof _dSeg !== 'undefined' ? _dSeg : null);
    if (dSeg){
      for (var ci = colliders.length - 1; ci >= 0; ci--){
        var cc = colliders[ci];
        if (cc.kind) continue;
        var rch = cc.r || Math.max(cc.hw || 0, cc.hd || 0) || 0, bad = false;
        for (var si = 0; si < segs.length; si++){
          var sg = segs[si];
          if (dSeg(cc.x, cc.z, sg[0], sg[1], sg[2], sg[3]) - rch < 4.5){ bad = true; break; }
        }
        if (bad) colliders.splice(ci, 1);
      }
      buildColliderHash();
    }
  } catch (e){ console.warn('[cityfix] sweep failed', e); }
  window._cityfix = { built: true, registered: true, mesh: mesh, report: function (){ return report; } };
  console.log('[cityfix] built: ' + report.streets + ' streets, ' + report.segments + ' segments, ' +
    report.tris + ' tris; skipped: ' + JSON.stringify(report.skipped));
  return report;
}

try {
  if (typeof buildRealMap === 'function'){
    var _brm = buildRealMap;
    buildRealMap = function (cp){
      var r = _brm(cp);
      try { buildCityFix(); } catch (e){ console.warn('[cityfix] build failed', e); }
      return r;
    };
  } else console.warn('[cityfix] buildRealMap not found; grid not hooked');
} catch (e){ console.warn('[cityfix] buildRealMap wrap failed', e); }
console.log('[cityfix] module loaded, hooks installed');
})();
