/* FULLMAP — the FULL real Sindh map in the game (no buildings).
   Loads AFTER the main game script (like the GPA-GFX bootstrap).
   Wraps buildRealMap: after the original world is built, adds every real
   OSM/HDX layer from FULLMAP (fullmap-data.js): all roads, canals,
   rivers, water polygons, railways, stations, settlements, district and
   tehsil boundaries. Also wraps drawMap/drawMinimap so the new network
   shows on the 2D maps. Never throws: any failure here only skips the
   extra layers — the base game keeps working (no-regression rule). */
(function(){
'use strict';
if (typeof FULLMAP === 'undefined') { console.warn('[fullmap] FULLMAP data not loaded; skipping'); return; }
if (typeof THREE === 'undefined') { console.warn('[fullmap] THREE not ready; skipping'); return; }
/* NOTE: `scene` is only assigned inside initThree() at world entry, so it
   must NOT be checked here at load time — the build runs later, from inside
   the buildRealMap wrapper, when scene exists. */

/* ---------- decoders (mirror of validate-fullmap-data.py) ---------- */
function _b64Bytes(s){
  const bin = atob(s), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}
function _varints(u){
  const out = []; let i = 0;
  while (i < u.length){
    let shift = 0, val = 0;
    for (;;){
      const b = u[i++];
      val |= (b & 0x7F) << shift;
      if (!(b & 0x80)) break;
      shift += 7;
    }
    out.push(val);
  }
  return out;
}
function _unzz(n){ return (n & 1) ? -((n + 1) >> 1) : (n >> 1); }
/* base64 -> array of polylines [[x,z],...] in world units */
function _decLines(b64){
  const v = _varints(_b64Bytes(b64));
  const lines = []; let i = 0;
  while (i < v.length){
    const n = v[i++];
    const pts = [];
    let x = _unzz(v[i]), z = _unzz(v[i + 1]); i += 2;
    pts.push([x / 10, z / 10]);
    for (let k = 1; k < n; k++){
      x += _unzz(v[i]); z += _unzz(v[i + 1]); i += 2;
      pts.push([x / 10, z / 10]);
    }
    lines.push(pts);
  }
  return lines;
}
/* base64 -> array of points [[x,z],...] in world units (uint16 LE pairs) */
function _decPoints(b64){
  const u = _b64Bytes(b64), pts = [];
  for (let i = 0; i + 3 < u.length; i += 4){
    let x = u[i] | (u[i + 1] << 8); if (x >= 32768) x -= 65536;
    let z = u[i + 2] | (u[i + 3] << 8); if (z >= 32768) z -= 65536;
    pts.push([x / 10, z / 10]);
  }
  return pts;
}
function _decIdx(b64){
  return _varints(_b64Bytes(b64));
}
function _bbox(lines){
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (const l of lines) for (const p of l){
    if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0];
    if (p[1] < z0) z0 = p[1]; if (p[1] > z1) z1 = p[1];
  }
  return [x0, z0, x1, z1];
}

/* ---------- decoded data, cached once ---------- */
const D = { roads: {}, canals: {}, waterways: null, waterpoly: null,
            railways: null, stations: null, settlements: null,
            districts: null, tehsils: null };
for (const layer of ['major', 'minor', 'track']){
  D.roads[layer] = [];
  for (let c = 0; c < 36; c++){
    const cell = FULLMAP.roads[layer][String(c)];
    D.roads[layer][c] = cell ? _decLines(cell.data) : [];
  }
}
D.canals = [];
for (let c = 0; c < 36; c++){
  const cell = FULLMAP.canals[String(c)];
  D.canals[c] = cell ? _decLines(cell.data) : [];
}
D.waterways = _decLines(FULLMAP.waterways.data);
D.waterpoly = _decLines(FULLMAP.waterpoly.data);
D.railways = _decLines(FULLMAP.railways.data);
D.districts = _decLines(FULLMAP.districts.data);
D.tehsils = _decLines(FULLMAP.tehsils.data);
D.stations = { pts: _decPoints(FULLMAP.stations.pts),
               idx: _decIdx(FULLMAP.stations.idx),
               names: FULLMAP.stations.names };
D.settlements = { pts: _decPoints(FULLMAP.settlements.pts),
                  idx: _decIdx(FULLMAP.settlements.idx),
                  names: FULLMAP.settlements.names,
                  kind: _b64Bytes(FULLMAP.settlements.kind) };
/* per-line bboxes for the major roads (2D map culling) */
const MAJOR_BB = [];
for (let c = 0; c < 36; c++)
  for (const l of D.roads.major[c]) MAJOR_BB.push(_bbox([l]));
const CELL_BB = [];
for (let c = 0; c < 36; c++){
  const all = D.roads.minor[c].concat(D.roads.track[c]);
  CELL_BB[c] = all.length ? _bbox(all) : null;
}

/* ---------- materials (same look as the base game) ---------- */
let _roadMat = null, _minorMat = null, _trackMat = null, _canalMat = null, _riverMat = null, _railMat = null, _lakeMat = null;
function _mats(){
  if (_roadMat) return;
  _roadMat = new THREE.MeshLambertMaterial({ map: roadTexture(false), polygonOffset: true, polygonOffsetFactor: -1, side: THREE.DoubleSide });
  /* ROAD FIX 2026-12-09: minor lanes (1.6) and dirt tracks (0.8) are too narrow for the
     full highway texture — its grey shoulders + white dashes turn every short lane into a
     striped grey shard, which is most of the "tangled mess" look around cities. Plain
     colours instead: dark asphalt for minor, dirt brown for tracks. Major roads keep the
     full texture. Same polygonOffset so they sit cleanly on the ground. */
  _minorMat = new THREE.MeshLambertMaterial({ color: 0x23262b, polygonOffset: true, polygonOffsetFactor: -1, side: THREE.DoubleSide });
  _trackMat = new THREE.MeshLambertMaterial({ color: 0x6b5d43, polygonOffset: true, polygonOffsetFactor: -1, side: THREE.DoubleSide });
  const canalTex = (window._canalTex) || waterTexture('#2a7fc4', '#9fd8f5', '#1a5a8a');
  const riverTex2 = waterTexture('#1f74bd', '#8fd0f5', '#14507f');
  if (typeof PERF_LOW !== 'undefined' && PERF_LOW){
    _canalMat = new THREE.MeshLambertMaterial({ map: canalTex, side: THREE.DoubleSide });
    _riverMat = new THREE.MeshLambertMaterial({ map: riverTex2, side: THREE.DoubleSide });
    _lakeMat = new THREE.MeshLambertMaterial({ map: canalTex, side: THREE.DoubleSide });
  } else {
    _canalMat = new THREE.MeshPhongMaterial({ map: canalTex, transparent: true, opacity: .92, shininess: 110, specular: 0xbfe3ff, side: THREE.DoubleSide });
    _riverMat = new THREE.MeshPhongMaterial({ map: riverTex2, transparent: true, opacity: .94, shininess: 130, specular: 0xbfe3ff, side: THREE.DoubleSide });
    _lakeMat = new THREE.MeshPhongMaterial({ map: canalTex, transparent: true, opacity: .92, shininess: 110, specular: 0xbfe3ff, side: THREE.DoubleSide });
  }
  _railMat = new THREE.MeshLambertMaterial({ color: 0x374151, side: THREE.DoubleSide });
}
function _mkLines(arr, color, op){
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity: op }));
}
function _ribbon(lines, w, y, material){
  if (!lines.length) return null;
  return new THREE.Mesh(multiRibbonGeo(lines, w, y), material);
}

/* ---------- dedup: drop fullmap road segments that lie on top of a road the
   base game already draws (national highways, city connectors, rural ways).
   The base roads are wider and drawn first; a fullmap copy on top of one
   doubles the dashes and z-fights (measured 2026-12-09: 426 major + 8,647
   minor lines within 7.5 units of a highway centreline). Old polylines come
   from the globals REALMAP / RURAL_ROADS / roadLinks (same transform as
   buildRealMap). Segment-level: a line is split into runs of kept segments,
   so a road that only touches a highway keeps its free part. A grid hash
   keeps it fast. Fail-safe: any problem -> unfiltered lines. */
const _FM_THR = { major: [7.8, 6.3, 5.8], minor: [6.6, 5.1, 4.6], track: [6.2, 4.7, 4.2] };
/* old-road half-widths: highway 5.5, connector 4, rural 3.5; fullmap
   half-widths: major 2, minor 0.8, track 0.4; +0.3 margin. Type: 0 highway,
   1 connector, 2 rural. */
function _fmOldSegs(){
  const segs = [];
  try {
    const P = (q) => [(q[0] - 67.5) * 900, (24.9 - q[1]) * 900];
    if (typeof REALMAP !== 'undefined' && REALMAP.highways)
      Object.values(REALMAP.highways).forEach((hw) => { const pts = hw.map(P); for (let i = 0; i < pts.length - 1; i++) segs.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 0]); });
    if (typeof roadLinks !== 'undefined' && roadLinks && roadLinks.length)
      roadLinks.forEach((r) => segs.push([r[0], r[1], r[2], r[3], 1]));
    if (typeof RURAL_ROADS !== 'undefined' && RURAL_ROADS)
      RURAL_ROADS.forEach((r) => { const pts = r.map(P); for (let i = 0; i < pts.length - 1; i++) segs.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 2]); });
  } catch (e){ console.warn('[fullmap] old-road refs failed', e); }
  return segs;
}
function _fmSegSegDist(ax, az, bx, bz, cx, cz, dx, dz){
  const ptSeg = (px, pz, x1, z1, x2, z2) => {
    const vx = x2 - x1, vz = z2 - z1, L2 = vx * vx + vz * vz || 1;
    let t = ((px - x1) * vx + (pz - z1) * vz) / L2; t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + vx * t), pz - (z1 + vz * t));
  };
  const orient = (px, pz, qx, qz, rx, rz) => { const v = (qx - px) * (rz - pz) - (qz - pz) * (rx - px); return v > 0 ? 1 : v < 0 ? -1 : 0; };
  const o1 = orient(ax, az, bx, bz, cx, cz), o2 = orient(ax, az, bx, bz, dx, dz);
  const o3 = orient(cx, cz, dx, dz, ax, az), o4 = orient(cx, cz, dx, dz, bx, bz);
  if (o1 !== o2 && o3 !== o4) return 0;
  return Math.min(ptSeg(ax, az, cx, cz, dx, dz), ptSeg(bx, bz, cx, cz, dx, dz), ptSeg(cx, cz, ax, az, bx, bz), ptSeg(dx, dz, ax, az, bx, bz));
}
function _fmBuildGrid(segs){
  const CELL = 24, grid = new Map();
  for (const s of segs){
    const x0 = Math.min(s[0], s[2]) - 8, x1 = Math.max(s[0], s[2]) + 8;
    const z0 = Math.min(s[1], s[3]) - 8, z1 = Math.max(s[1], s[3]) + 8;
    for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++)
      for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++){
        const k = cx + ',' + cz;
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(s);
      }
  }
  return { grid, CELL };
}
function _fmNearOld(ax, az, bx, bz, thr, g){
  const mx = (ax + bx) / 2, mz = (az + bz) / 2;
  const cx = Math.floor(mx / g.CELL), cz = Math.floor(mz / g.CELL);
  for (let i = cx - 1; i <= cx + 1; i++) for (let j = cz - 1; j <= cz + 1; j++){
    const arr = g.grid.get(i + ',' + j);
    if (!arr) continue;
    for (const s of arr){
      if (_fmSegSegDist(ax, az, bx, bz, s[0], s[1], s[2], s[3]) < thr[s[4]]) return true;
    }
  }
  return false;
}
/* CITYFIX 2026-12-09: inside a city grid square, the Dubai-style grid in
   cityfix.js replaces the real minor lanes / dirt tracks as the city's
   internal streets — drop those segments here so the city reads clean
   instead of a tangled mess. Major roads (real arterials) are KEPT. */
function _fmInCitySq(x, z){
  if (typeof CITY_POS === 'undefined' || typeof CITIES === 'undefined') return false;
  for (let i = 0; i < CITIES.length; i++){
    const p = CITY_POS[CITIES[i].name]; if (!p) continue;
    if (Math.abs(x - p.x) <= 52 && Math.abs(z - p.z) <= 52) return true;
  }
  return false;
}
function _fmDedupLines(lines, layer, g){
  if (!g) return lines;
  const thr = _FM_THR[layer], out = [];
  let dropped = 0, droppedCity = 0;
  for (const l of lines){
    let run = [];
    const flush = () => { if (run.length >= 2) out.push(run); run = []; };
    for (let i = 0; i < l.length - 1; i++){
      const inCity = (layer !== 'major') && _fmInCitySq((l[i][0] + l[i + 1][0]) / 2, (l[i][1] + l[i + 1][1]) / 2);
      if (inCity){ droppedCity++; flush(); }
      else if (_fmNearOld(l[i][0], l[i][1], l[i + 1][0], l[i + 1][1], thr, g)){ dropped++; flush(); }
      else { if (!run.length) run.push(l[i]); run.push(l[i + 1]); }
    }
    flush();
  }
  _fmDedupLines.dropped = (_fmDedupLines.dropped || 0) + dropped;
  _fmDedupLines.droppedCity = (_fmDedupLines.droppedCity || 0) + droppedCity;
  return out;
}

/* ---------- build the 3D layers ---------- */
const STATS = { meshes: 0, tris: 0, cities: 0 };
function _add(mesh){
  if (!mesh) return;
  scene.add(mesh);
  STATS.meshes++;
  if (mesh.geometry){
    const pos = mesh.geometry.getAttribute('position');
    if (pos && mesh.geometry.index) STATS.tris += mesh.geometry.index.count / 3;
    else if (pos) STATS.tris += pos.count / 3;
  }
}
function buildFullMapLayers(){
  _mats();
  /* roads: 3 widths x 36 chunks (frustum-cullable). Fullmap ribbons sit just
     BELOW the base roads (highway 0.1, rural 0.09) so the wider base road
     wins where they cross, and segments lying on top of a base road are
     dropped outright (dedup above) instead of doubling its dashes. */
  const WIDTHS = { major: 4, minor: 1.6, track: 0.8 };
  const YS = { major: 0.095, minor: 0.085, track: 0.085 };
  const MATS = { major: _roadMat, minor: _minorMat, track: _trackMat };
  /* ROADS REBUILD 2026-12-09: old fullmap road ribbons are GONE — the new
     network (roads-new.js) replaces them. This loop runs only when the new
     data is missing (fail-safe). */
  if (typeof window !== 'undefined' && window.ROADS_NEW){
    console.log('[fullmap] roads skipped — rebuilt network active');
  } else {
  /* LAG-FIX 2026-12-10 FAIL-SAFE: when ROADS_NEW is missing, build NO old road
     ribbons at all — clean ground, no roads (the old dense set is what covered
     the ground in black marks). Canals, rivers, rail, water, boundaries,
     stations, settlements and labels below still build. */
  window._roadsMissing = true;
  console.warn('[fullmap] ROADS_NEW missing — building NO old road ribbons (clean ground); reload to retry');
  }
  /* canals: 9 chunks, same blue as the 4 main canals */
  for (let c = 0; c < 36; c++) _add(_ribbon(D.canals[c], 1.5, 0.08, _canalMat));
  /* other rivers: one ribbon */
  _add(_ribbon(D.waterways, 2, 0.08, _riverMat));
  /* railways: one thin dark ribbon */
  _add(_ribbon(D.railways, 1.2, 0.095, _railMat));
  /* water polygons (lakes/ponds/reservoirs): ONE ShapeGeometry, all rings
     as subpaths — same (x,-z) trick as the sea. */
  try {
    const shape = new THREE.Shape();
    let first = true;
    for (const ring of D.waterpoly){
      for (let i = 0; i < ring.length; i++){
        const p = ring[i];
        if (i === 0){ if (first){ shape.moveTo(p[0], -p[1]); first = false; } else shape.moveTo(p[0], -p[1]); }
        else shape.lineTo(p[0], -p[1]);
      }
      shape.closePath();
    }
    const lake = new THREE.Mesh(new THREE.ShapeGeometry(shape), _lakeMat);
    lake.rotation.x = -Math.PI / 2;
    lake.position.y = 0.08;
    _add(lake);
  } catch (e){ console.warn('[fullmap] water polygons failed', e); }
  /* district + tehsil boundaries: merged lines, same colours as the base game */
  try {
    const arrD = [], arrT = [];
    const push = (lines, arr, y) => {
      for (const r of lines) for (let i = 0; i < r.length - 1; i++)
        arr.push(r[i][0], y, r[i][1], r[i + 1][0], y, r[i + 1][1]);
    };
    push(D.districts, arrD, 0.4);
    push(D.tehsils, arrT, 0.35);
    _add(_mkLines(arrD, 0x1e40af, 0.85));
    _add(_mkLines(arrT, 0x64748b, 0.3));
  } catch (e){ console.warn('[fullmap] admin lines failed', e); }
  /* stations: ONE InstancedMesh of small blue discs */
  try {
    const geo = new THREE.CircleGeometry(1.6, 12);
    geo.rotateX(-Math.PI / 2);
    const inst = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0x1e40af, side: THREE.DoubleSide }), D.stations.pts.length);
    const m4 = new THREE.Matrix4();
    D.stations.pts.forEach((p, i) => { m4.makeTranslation(p[0], 0.3, p[1]); inst.setMatrixAt(i, m4); });
    inst.instanceMatrix.needsUpdate = true;
    _add(inst);
  } catch (e){ console.warn('[fullmap] stations failed', e); }
  /* settlements: ONE THREE.Points, colour by kind (city/town/village/hamlet).
     Round soft dots (canvas radial texture) — square points looked like
     white blocks on the ground. Small size so dense village areas read as
     dots, not carpet. */
  try {
    const n = D.settlements.pts.length;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const C = { 0: [0.94, 0.27, 0.27], 1: [0.96, 0.62, 0.04], 2: [0.89, 0.91, 0.94], 3: [0.58, 0.64, 0.72], 4: [0.39, 0.45, 0.55] };
    for (let i = 0; i < n; i++){
      const p = D.settlements.pts[i], k = D.settlements.kind[i] || 4, cc = C[k] || C[4];
      pos[i * 3] = p[0]; pos[i * 3 + 1] = 0.5; pos[i * 3 + 2] = p[1];
      col[i * 3] = cc[0]; col[i * 3 + 1] = cc[1]; col[i * 3 + 2] = cc[2];
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const dc = document.createElement('canvas'); dc.width = dc.height = 64;
    const dg = dc.getContext('2d');
    const grad = dg.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.6, 'rgba(255,255,255,.9)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    dg.fillStyle = grad; dg.beginPath(); dg.arc(32, 32, 30, 0, 7); dg.fill();
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.9, map: new THREE.CanvasTexture(dc), sizeAttenuation: true, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false }));
    _add(pts);
  } catch (e){ console.warn('[fullmap] settlements failed', e); }
  /* city name labels (39 cities only — towns would be 201 extra draw calls) */
  try {
    const names = D.settlements.names, idx = D.settlements.idx, kind = D.settlements.kind;
    let done = 0;
    for (let i = 0; i < D.settlements.pts.length; i++){
      if (kind[i] !== 0 || !idx[i]) continue;
      const nm = names[idx[i] - 1];
      if (!nm) continue;
      const sp = makeNameSprite(nm, '#fff');
      sp.scale.set(8, 1.8, 1); /* STAGE 1: smaller labels, less overlap */
      sp.position.set(D.settlements.pts[i][0], 10, D.settlements.pts[i][1]);
      scene.add(sp);
      if (window._cullables) window._cullables.push(sp);
      done++;
    }
    STATS.cities = done;
  } catch (e){ console.warn('[fullmap] city labels failed', e); }
  window._fullmap = { built: true, meshes: STATS.meshes, tris: Math.round(STATS.tris),
    cities: STATS.cities, counts: FULLMAP.meta };
  /* GO-LIVE FIX 2026-12-09: restore the Wave 0 writer the roads rebuild
     dropped with the old road loop — project4 placement/tests (p4FmNearest,
     p4OnRoad) read window._fmRoads; without it every roadside snap fails and
     waves 1-5 lose items. Reference only, no copy, no extra memory; the
     decoded D.roads polylines are already in memory whether or not the old
     ribbons are drawn. */
  try { window._fmRoads = D.roads; } catch (e){} /* [project4] Wave 0: expose decoded fullmap road polylines (major/minor/track x 36 cells) for roadside snapping */
  console.log('[fullmap] built: ' + STATS.meshes + ' meshes, ~' + Math.round(STATS.tris) + ' tris, ' + STATS.cities + ' city labels');
}

/* ---------- 2D maps: draw the new network on drawMap / drawMinimap ---------- */
/* ROADS REBUILD 2026-12-09: per-line bounding boxes, computed once and
   cached — the 2D maps must cull the 7k new road lines to the visible view,
   or every minimap redraw (every 120 ms) stalls the frame loop. */
function _fmLineBBoxes(lines){
  const out = new Array(lines.length);
  for (let i = 0; i < lines.length; i++){
    const l = lines[i]; let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let j = 0; j < l.length; j++){ const p = l[j]; if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < z0) z0 = p[1]; if (p[1] > z1) z1 = p[1]; }
    out[i] = [x0, z0, x1, z1];
  }
  return out;
}
function _fmStrokeLines(ctx, P, lines, bboxes, style, width, view){
  ctx.strokeStyle = style; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.lineWidth = width; ctx.beginPath();
  /* perf-graphics fix: cull off-canvas SEGMENTS, not just whole lines.
     A province-spanning highway whose bbox touches the minimap was
     stroked end-to-end thousands of pixels off-canvas every 260 ms,
     stalling walking frames. Same picture inside the canvas. */
  const W = ctx.canvas.width, H = ctx.canvas.height, M = 80;
  /* perf-graphics fix: decimate points closer than ~3px on the small
     minimap canvas (1.5px on the full map). Karachi majors alone were
     11,200 lineTo per minimap redraw, most under a pixel apart —
     invisible detail that stalled walking frames in canvas raster.
     Same roads, same picture at this scale. */
  const MINSTEP2 = W <= 300 ? 25 : 2.25; /* 5px on minimap: still reads as the same road network at 248px */
  for (let i = 0; i < lines.length; i++){
    if (view){
      const bb = bboxes[i];
      if (bb[2] < view[0] || bb[0] > view[2] || bb[3] < view[1] || bb[1] > view[3]) continue;
    }
    const l = lines[i];
    let pen = false, ox = 0, oy = 0, ex = 0, ey = 0;
    for (let j = 0; j < l.length; j++){
      const b = P(l[j][0], l[j][1]);
      if (j > 0){
        const out = (ox < -M && b[0] < -M) || (ox > W + M && b[0] > W + M) ||
                    (oy < -M && b[1] < -M) || (oy > H + M && b[1] > H + M);
        if (out) pen = false;
        else if (!pen){ ctx.moveTo(ox, oy); ctx.lineTo(b[0], b[1]); pen = true; ex = b[0]; ey = b[1]; }
        else if ((b[0] - ex) * (b[0] - ex) + (b[1] - ey) * (b[1] - ey) >= MINSTEP2 ||
                 j === l.length - 1){ ctx.lineTo(b[0], b[1]); ex = b[0]; ey = b[1]; }
      }
      ox = b[0]; oy = b[1];
    }
  }
  ctx.stroke();
}
function _fmDrawMapExtra(){
  try {
    if (typeof FULLMAP === 'undefined' || typeof drawMap === 'undefined') return;
    const mc = document.getElementById('mapCanvas');
    if (!mc) return;
    const c = mc.getContext('2d'), W = mc.width, H = mc.height, sc = mapScale();
    const P = (x, z) => mapWorldToScreen(x, z);
    /* visible world rect, for culling */
    const tl = mapScreenToWorld(0, 0), br = mapScreenToWorld(W, H);
    const view = [Math.min(tl.x, br.x), Math.min(tl.z, br.z), Math.max(tl.x, br.x), Math.max(tl.z, br.z)];
    /* ROADS REBUILD: draw the new network instead of the old fullmap roads. */
    if (typeof window !== 'undefined' && window.ROADS_NEW){
      const rn = window.ROADS_NEW;
      /* ROADS REBUILD: cull to the visible view — 7k lines unculled every
         drawMap stalled the map; bboxes are computed once and cached. */
      if (typeof mapZoom === 'undefined' || mapZoom >= 2.6){ /* Stage10: zoom1=whole Pakistan, detail later */
        /* STAGE 1: one big national highway reads first, city links second.
           STAGE 9: majors only when zoomed in (>=3.2) — at fit zoom they
           were the tangled black web crisscrossing Sindh/Karachi coast. */
        if (!window._rnBBH){ window._rnBBH = _fmLineBBoxes(rn.highways); window._rnBBM = _fmLineBBoxes(rn.majors); }
        if (typeof mapZoom === 'undefined' || mapZoom >= 5)
          _fmStrokeLines(c, P, rn.majors, window._rnBBM, 'rgba(75,85,99,.75)', Math.min(2.5, Math.max(.5, 7 * sc)), view);
        _fmStrokeLines(c, P, rn.highways, window._rnBBH, 'rgba(17,24,39,.95)', Math.min(6, Math.max(1, 18 * sc)), view);
      }
    } else {
      /* LAG-FIX 2026-12-10 FAIL-SAFE: no old majors on the map when ROADS_NEW is missing — clean map, no dense black roads. */
    }
    /* MAP-LAG FIX 2026-12-11: rail/water were stroked UNCULLLED on every
       drawMap (500-2000 ms measured) and the whole extra layer ran even at
       whole-Pakistan fit zoom where Sindh road detail is invisible mush.
       Cull to the visible view and skip the detail layer below zoom 1.7;
       province fills/boundaries/cities (pakistan-map.js) carry the fit view. */
    if (typeof mapZoom === 'undefined' || mapZoom >= 4){
      if (!window._fmRailBB) window._fmRailBB = _fmLineBBoxes(D.railways);
      if (!window._fmWaterBB) window._fmWaterBB = _fmLineBBoxes(D.waterways);
      _fmStrokeLines(c, P, D.railways, window._fmRailBB, 'rgba(55,65,81,.9)', Math.min(4, Math.max(.7, 10 * sc)), view);
      _fmStrokeLines(c, P, D.waterways, window._fmWaterBB, '#1d6fb8', Math.min(4, Math.max(1, 12 * sc)), view);
    }
    /* district names (zoomed in a little) */
    if (typeof mapZoom !== 'undefined' && mapZoom >= 5){
      /* STAGE 1: district names only when zoomed in, never piled up */
      c.font = 'bold 11px system-ui'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.7)'; c.fillStyle = '#dbeafe';
      const _used = [];
      FULLMAP.districts.names.forEach((nm, i) => {
        if (!nm) return;
        const ctr = FULLMAP.districts.centers[i];
        if (!ctr) return;
        const b = P(ctr[0] / 10, ctr[1] / 10);
        if (b[0] < 0 || b[1] < 0 || b[0] > W || b[1] > H) return;
        for (let u = 0; u < _used.length; u++)
          if (Math.abs(_used[u][0] - b[0]) < 90 && Math.abs(_used[u][1] - b[1]) < 16) return;
        _used.push(b);
        c.strokeText(nm, b[0], b[1]); c.fillText(nm, b[0], b[1]);
      });
    }
    /* minor + track roads only when zoomed right in (1-2 cells visible) */
    if (false){
      /* STAGE 1: connector stub web is never drawn (boss: no tangled small roads) */
      if (typeof window !== 'undefined' && window.ROADS_NEW){
      } else {
        /* LAG-FIX 2026-12-10 FAIL-SAFE: no old minor/track on the map when ROADS_NEW is missing. */
      }
    }
  } catch (e){ console.warn('[fullmap] drawMap extra failed', e); }
}
function _fmDrawMinimapExtra(){
  try {
    if (typeof FULLMAP === 'undefined' || typeof drawMinimap === 'undefined') return;
    const cv = document.getElementById('minimap');
    if (!cv || typeof player === 'undefined' || !player) return;
    const c = cv.getContext('2d'), W = cv.width, H = cv.height;
    const sc = .30, px = player.position.x, pz = player.position.z;
    const X = wx => W / 2 + (wx - px) * sc, Y = wz => H / 2 + (wz - pz) * sc;
    const P = (x, z) => [X(x), Y(z)];
    const view = [px - W / 2 / sc - 50, pz - H / 2 / sc - 50, px + W / 2 / sc + 50, pz + H / 2 / sc + 50];
    /* ROADS REBUILD: minimap draws the new network. */
    if (typeof window !== 'undefined' && window.ROADS_NEW){
      const rn = window.ROADS_NEW;
      /* ROADS REBUILD: cull to the minimap view — 7k lines unculled every
         120 ms stalled the frame loop (minimap FPS 0.5). */
      if (!window._rnBBH){ window._rnBBH = _fmLineBBoxes(rn.highways); window._rnBBM = _fmLineBBoxes(rn.majors); }
      _fmStrokeLines(c, P, rn.majors, window._rnBBM, 'rgba(75,85,99,.8)', Math.max(1, 3 * sc), view);
      _fmStrokeLines(c, P, rn.highways, window._rnBBH, '#14161a', Math.max(2.2, 7 * sc), view);
    } else {
      /* LAG-FIX 2026-12-10 FAIL-SAFE: no old majors on the minimap when ROADS_NEW is missing. */
    }
  } catch (e){ console.warn('[fullmap] minimap extra failed', e); }
}

/* ---------- hooks: wrap buildRealMap + the 2D maps ---------- */
try {
  if (typeof buildRealMap === 'function'){
    const _brm = buildRealMap;
    buildRealMap = function(cp){
      const r = _brm(cp);
      try { buildFullMapLayers(); } catch (e){ console.warn('[fullmap] build failed', e); }
      return r;
    };
  } else console.warn('[fullmap] buildRealMap not found; 3D layers not hooked');
} catch (e){ console.warn('[fullmap] buildRealMap wrap failed', e); }
try {
  if (typeof drawMap === 'function'){
    const _dm = drawMap;
    drawMap = function(){ const r = _dm(); _fmDrawMapExtra(); return r; };
  }
  if (typeof drawMinimap === 'function'){
    const _dmm = drawMinimap;
    drawMinimap = function(){ const r = _dmm(); _fmDrawMinimapExtra(); return r; };
  }
} catch (e){ console.warn('[fullmap] 2D map wrap failed', e); }
console.log('[fullmap] module loaded, hooks installed');
})();
