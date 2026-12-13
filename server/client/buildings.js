/* CITY BUILDINGS — boss order 2026-12-13: "har sheher mein thodi thodi
   buildings, itni zyada na ho". A FEW buildings per city only (big city
   ~14, medium ~9, small ~6), instanced (2 draw calls per visible city),
   distance-hidden, off the main streets, no overlap, seated on ground.
   Existing placed buildings (colliders with kind) count toward the total,
   so a city that already has plenty gets few or none — never duplicates.
   Loaded last via versioned tag from server/src/app.js; base index untouched.
   Never throws: any failure only skips buildings. */
(function () {
'use strict';
var diag = window.__gpaBuildings = { version: 1, built: false, total: 0, cities: {}, visible: 0 };
if (typeof THREE === 'undefined') { diag.err = 'no THREE'; return; }

var BIG = { Karachi: 14, Lahore: 14, Faisalabad: 12, Rawalpindi: 12, Multan: 11,
  Hyderabad: 11, Peshawar: 11, Quetta: 11, Gujranwala: 10, Sukkur: 10 };
var MED = { Larkana: 9, Nawabshah: 9, Khairpur: 9, Jacobabad: 8, Sialkot: 9,
  Bahawalpur: 9, Sargodha: 9, Ghotki: 8, MirpurKhas: 8, 'Mirpur Khas': 8,
  RahimYarKhan: 8, 'Rahim Yar Khan': 8, Gwadar: 8, Hub: 8, Kasur: 8, Sheikhupura: 8 };
var PALETTE = [0xe8dcc4, 0xdfc9a8, 0xd9b48f, 0xcfae94, 0xe3e0d8, 0xc9d4d8,
  0xe6c9b8, 0xd8c7a3, 0xbcc8b8, 0xe0d6c2];
var ROOFS = [0x8a5a44, 0x6e5546, 0x7d6a58, 0x94543e, 0x5f6a72];

function seedOf(name) { var h = 2166136261; for (var i = 0; i < name.length; i++) { h ^= name.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { var s = seed || 1; return function () { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
function targetFor(name) { return BIG[name] || MED[name] || 6; }

function facadeTexture() {
  var c = document.createElement('canvas'); c.width = 128; c.height = 256;
  var x = c.getContext('2d');
  x.fillStyle = '#f2ead8'; x.fillRect(0, 0, 128, 256);
  x.fillStyle = 'rgba(0,0,0,0.08)'; x.fillRect(0, 0, 128, 10); /* parapet shade */
  for (var f = 0; f < 5; f++) for (var w = 0; w < 3; w++) {
    var wx = 14 + w * 40, wy = 22 + f * 42;
    x.fillStyle = '#3d4a55'; x.fillRect(wx, wy, 22, 28);
    x.fillStyle = 'rgba(190,220,240,0.75)'; x.fillRect(wx + 2, wy + 2, 8, 11);
    x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(wx, wy + 28, 22, 3); /* sill */
  }
  x.fillStyle = '#5a4232'; x.fillRect(52, 214, 24, 42); /* door */
  x.fillStyle = '#c9a44e'; x.fillRect(70, 234, 3, 3);
  var t = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace !== undefined) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

var groups = []; /* {name,x,z,group} */
var collidersAdded = false;

function build() {
  if (typeof CITIES === 'undefined' || typeof CITY_POS === 'undefined' ||
      typeof scene === 'undefined' || !window._worldDone) return false;
  /* rebuild if a previous group was dropped from the scene (re-enter world) */
  if (diag.built && groups.length && groups[0].group.parent) return true;
  groups.forEach(function (g) { try { scene.remove(g.group); } catch (e) {} });
  groups = []; diag.cities = {}; diag.total = 0;

  var tex = facadeTexture();
  var wallMat = new THREE.MeshLambertMaterial({ map: tex });
  var roofMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  var box = new THREE.BoxGeometry(1, 1, 1);
  var m4 = new THREE.Matrix4(), q = new THREE.Quaternion(),
      e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(),
      col = new THREE.Color();

  CITIES.forEach(function (c) {
    var p = CITY_POS[c.name]; if (!p) return;
    var target = targetFor(c.name);
    /* existing placed buildings near centre count toward the total */
    var existing = 0;
    try {
      if (typeof colliders !== 'undefined') for (var i = 0; i < colliders.length; i++) {
        var cc = colliders[i];
        if (cc.kind && Math.abs(cc.x - p.x) < 55 && Math.abs(cc.z - p.z) < 55) existing++;
      }
    } catch (err) {}
    var want = Math.max(0, target - existing); /* Stage7: was adding extra buildings past target */
    if (!want) { diag.cities[c.name] = 0; return; }

    var rand = rng(seedOf(c.name));
    var placed = [], tries = 0;
    while (placed.length < want && tries++ < 300) {
      var ang = rand() * Math.PI * 2, rad = 17 + rand() * (target >= 11 ? 36 : 26);
      var bx = p.x + Math.cos(ang) * rad, bz = p.z + Math.sin(ang) * rad;
      if (Math.abs(bx - p.x) < 11 || Math.abs(bz - p.z) < 11) continue; /* off main streets */
      if (Math.hypot(bx - p.x, bz - (p.z + 30)) < 16) continue; /* Stage7: never on arrival spawn */
      try { if (typeof waterAt === 'function' && waterAt(bx, bz)) continue; } catch (err) {}
      var ok = true;
      for (var j = 0; j < placed.length; j++)
        if (Math.hypot(placed[j].x - bx, placed[j].z - bz) < 15) { ok = false; break; }
      if (!ok) continue;
      try {
        if (typeof colliders !== 'undefined') for (var k = 0; k < colliders.length; k++) {
          var oc = colliders[k];
          if (Math.hypot(oc.x - bx, oc.z - bz) < 12) { ok = false; break; }
        }
      } catch (err) {}
      if (!ok) continue;
      var big = target >= 11;
      placed.push({ x: bx, z: bz, w: 7 + rand() * 4, d: 7 + rand() * 4,
        h: (big ? 9 : 6) + rand() * (big ? 13 : 6),
        rot: (rand() < 0.5 ? 0 : Math.PI / 2) + (rand() - 0.5) * 0.12,
        wall: PALETTE[Math.floor(rand() * PALETTE.length)],
        roof: ROOFS[Math.floor(rand() * ROOFS.length)] });
    }
    if (!placed.length) { diag.cities[c.name] = 0; return; }

    var walls = new THREE.InstancedMesh(box, wallMat, placed.length);
    var roofs = new THREE.InstancedMesh(box, roofMat, placed.length);
    placed.forEach(function (b, idx) {
      var gy = 0;
      try { if (typeof terrainH === 'function') gy = terrainH(b.x, b.z) || 0; } catch (err) {}
      e.set(0, b.rot, 0); q.setFromEuler(e);
      v.set(b.x, gy + b.h / 2 - 0.05, b.z); sc.set(b.w, b.h, b.d);
      m4.compose(v, q, sc); walls.setMatrixAt(idx, m4);
      walls.setColorAt(idx, col.setHex(b.wall));
      v.set(b.x, gy + b.h + 0.25, b.z); sc.set(b.w + 0.7, 0.6, b.d + 0.7);
      m4.compose(v, q, sc); roofs.setMatrixAt(idx, m4);
      roofs.setColorAt(idx, col.setHex(b.roof));
      if (!collidersAdded) {
        try { if (typeof colliders !== 'undefined')
          colliders.push({ x: b.x, z: b.z, r: Math.max(b.w, b.d) * 0.72 }); /* Stage7: no kind => no dead Use button */
        } catch (err) {}
      }
    });
    walls.instanceMatrix.needsUpdate = true; roofs.instanceMatrix.needsUpdate = true;
    if (walls.instanceColor) walls.instanceColor.needsUpdate = true;
    if (roofs.instanceColor) roofs.instanceColor.needsUpdate = true;
    var g = new THREE.Group(); g.name = 'city-buildings-' + c.name;
    g.add(walls); g.add(roofs); g.visible = false;
    scene.add(g);
    groups.push({ name: c.name, x: p.x, z: p.z, group: g });
    diag.cities[c.name] = placed.length; diag.total += placed.length;
  });

  if (!collidersAdded) {
    collidersAdded = true;
    try { if (typeof buildColliderHash === 'function') buildColliderHash(); } catch (err) {}
  }
  diag.built = groups.length > 0;
  console.log('[buildings] ' + diag.total + ' buildings in ' + groups.length + ' cities (thodi thodi, boss order)');
  return diag.built;
}

var tries = 0;
var buildTimer = setInterval(function () {
  try { if (build() || ++tries > 120) clearInterval(buildTimer); }
  catch (err) { diag.err = String(err); if (++tries > 120) clearInterval(buildTimer); }
}, 1500);

/* distance visibility: only nearby cities drawn (lag first, TECNO CAMON 20) */
setInterval(function () {
  try {
    if (!groups.length || typeof player === 'undefined' || !player) return;
    if (!groups[0].group.parent) { diag.built = false; build(); return; }
    var px = player.position.x, pz = player.position.z, vis = 0;
    groups.forEach(function (g) {
      var d = Math.hypot(g.x - px, g.z - pz);
      g.group.visible = g.group.visible ? d < 950 : d < 750;
      if (g.group.visible) vis++;
    });
    diag.visible = vis;
  } catch (err) {}
}, 1000);
console.log('[buildings] module loaded');
})();
