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
let _roadMat = null, _canalMat = null, _riverMat = null, _railMat = null, _lakeMat = null;
function _mats(){
  if (_roadMat) return;
  _roadMat = new THREE.MeshLambertMaterial({ map: roadTexture(false), polygonOffset: true, polygonOffsetFactor: -1, side: THREE.DoubleSide });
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
  /* roads: 3 widths x 9 chunks (frustum-cullable). y just above the base
     rural ribbons (0.09) so overlapping ways never z-fight. */
  const WIDTHS = { major: 4, minor: 1.6, track: 0.8 };
  const YS = { major: 0.1, minor: 0.095, track: 0.095 };
  for (const layer of ['major', 'minor', 'track']){
    for (let c = 0; c < 36; c++){
      const m = _ribbon(D.roads[layer][c], WIDTHS[layer], YS[layer], _roadMat);
      _add(m);
    }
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
      sp.scale.set(12, 2.6, 1);
      sp.position.set(D.settlements.pts[i][0], 10, D.settlements.pts[i][1]);
      scene.add(sp);
      if (window._cullables) window._cullables.push(sp);
      done++;
    }
    STATS.cities = done;
  } catch (e){ console.warn('[fullmap] city labels failed', e); }
  window._fullmap = { built: true, meshes: STATS.meshes, tris: Math.round(STATS.tris),
    cities: STATS.cities, counts: FULLMAP.meta };
  console.log('[fullmap] built: ' + STATS.meshes + ' meshes, ~' + Math.round(STATS.tris) + ' tris, ' + STATS.cities + ' city labels');
}

/* ---------- 2D maps: draw the new network on drawMap / drawMinimap ---------- */
function _fmStrokeLines(ctx, P, lines, bboxes, style, width, view){
  ctx.strokeStyle = style; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.lineWidth = width; ctx.beginPath();
  for (let i = 0; i < lines.length; i++){
    if (view){
      const bb = bboxes[i];
      if (bb[2] < view[0] || bb[0] > view[2] || bb[3] < view[1] || bb[1] > view[3]) continue;
    }
    const l = lines[i];
    for (let j = 0; j < l.length; j++){
      const b = P(l[j][0], l[j][1]);
      if (j === 0) ctx.moveTo(b[0], b[1]); else ctx.lineTo(b[0], b[1]);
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
    const flat = [];
    for (let cell = 0; cell < 36; cell++) flat.push.apply(flat, D.roads.major[cell]);
    _fmStrokeLines(c, P, flat, MAJOR_BB, 'rgba(17,24,39,.9)', Math.min(5, Math.max(.7, 15 * sc)), view);
    _fmStrokeLines(c, P, D.railways, null, 'rgba(55,65,81,.9)', Math.min(4, Math.max(.7, 10 * sc)), null);
    _fmStrokeLines(c, P, D.waterways, null, '#1d6fb8', Math.min(4, Math.max(1, 12 * sc)), null);
    /* district names (zoomed in a little) */
    if (typeof mapZoom !== 'undefined' && mapZoom >= 2){
      c.font = 'bold 11px system-ui'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.7)'; c.fillStyle = '#dbeafe';
      FULLMAP.districts.names.forEach((nm, i) => {
        if (!nm) return;
        const ctr = FULLMAP.districts.centers[i];
        if (!ctr) return;
        const b = P(ctr[0] / 10, ctr[1] / 10);
        if (b[0] < 0 || b[1] < 0 || b[0] > W || b[1] > H) return;
        c.strokeText(nm, b[0], b[1]); c.fillText(nm, b[0], b[1]);
      });
    }
    /* minor + track roads only when zoomed right in (1-2 cells visible) */
    if (typeof mapZoom !== 'undefined' && mapZoom >= 8){
      const minor = [];
      for (let cell = 0; cell < 36; cell++){
        const bb = CELL_BB[cell];
        if (!bb) continue;
        if (bb[2] < view[0] || bb[0] > view[2] || bb[3] < view[1] || bb[1] > view[3]) continue;
        minor.push.apply(minor, D.roads.minor[cell]);
        minor.push.apply(minor, D.roads.track[cell]);
      }
      _fmStrokeLines(c, P, minor, null, 'rgba(17,24,39,.75)', Math.min(3, Math.max(.6, 8 * sc)), null);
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
    const flat = [];
    for (let cell = 0; cell < 36; cell++) flat.push.apply(flat, D.roads.major[cell]);
    _fmStrokeLines(c, P, flat, MAJOR_BB, '#14161a', Math.max(1.6, 5 * sc), view);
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
