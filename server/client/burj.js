/* ============================================================================
   Burj Khalifa — standalone module
   SEPARATE PROJECT. Not part of the live game client yet.
   Boss orders (voice calls, 2026-12-08):
     - "build the Burj Khalifa itself" — the real tower, at real scale
     - "برج خلیفہ کو بھی اندر سے اور باہر سے بھی بالکل اصلی جیسا بنانا ہے"
       — EXACTLY like the real one, inside AND outside (top realism rule)
     - "جتنے کمرے ہیں اتنے ہی کمرے بنائیں" — EXACTLY as many rooms as the
       real tower: 900 apartments (levels 19-108) + 304 hotel rooms
       (160 Armani Hotel suites + 144 Armani Residences) = 1,204 rooms.
       Corporate suites on levels 112-154 (excluding the observation
       decks 124 and 148, which are public): exact count not published —
       164 suites (4/floor, estimated, flagged as such below).
     - "اتنے ہی کمرے ہونے چاہیے اور سب کمروں میں ہم اندر باہر جا سکیں"
       — EVERY room enterable, each with a real interior. No fake or
       permanently closed doors.
     - "اور لفٹ بھی لگائیں" — working lifts: 58 elevators (real count),
       top speed 10 m/s, working cars, doors and floor selection.
     - Location: boss said "near water" — WHICH water is not clarified;
       the module stands by its fountain lake; in-game location undecided.

   Real facts (researched 2026-12-08):
     Dubai, UAE — 25.1972 N, 55.2744 E (the real tower is in Dubai, NOT in
     Sindh). Height 828 m architectural (2,717 ft), 829.8 m to the tip.
     163 floors above ground; top occupied floor 585.4 m.
     Observation decks: At The Top level 124 (452 m), At The Top SKY level 148
     (555.7 m). Armani Hotel, Armani Residences, offices, corporate suites.
     Three-storey podium at the base; Dubai Fountain lake at its foot.
     Opened 4 January 2010; architect Adrian Smith (Skidmore, Owings &
     Merrill); developer Emaar. World's tallest building.
     Base width ~75 m, ~26 m at the top; Y-shaped triple-lobed footprint.
   Boss requirements built in here:
     - fully realistic exterior AND interior — enterable, lifts, observation
       decks, hotel / residence / office / corporate floors, lights at night
     - fully grounded and solid (no walking through walls)
     - mobile performance first (TECNO CAMON 20 class) — no lag
   1 unit = 1 m. The tower is built at REAL scale.
   Architecture note (honest): 1,204 rooms + 164 corporate suites (total
   1,368) cannot all exist as 3D geometry at once on a phone. The room REGISTRY is complete
   data (every room exists, with id/floor/type); interiors are built
   per-floor, lazily, when the player (or a lift) arrives there, and a few
   floors are cached. Any room on a built floor is enterable, with a real
   interior and a working door. The 58 lifts exist as a full registry in
   5 banks; 5 physical cars (one per bank) model the banks in the demo —
   the real tower's lifts also run in banks.
   ============================================================================ */
(function () {
'use strict';

var M = {
  height: 828, tip: 829.8, floors: 163, topFloorY: 585.4,
  obs124: 452, sky148: 555.7,
  // Stepped tiers: [y0, y1, coreHalf (m), wingLen (m), wingW (m)]
  // Y-shaped triple-lobed plan; wings step back as the tower rises.
  // Base bounding width ~74 m; top core 26 m wide.
  tiers: [
    [0, 60, 18, 28, 24],
    [60, 120, 17, 26, 24],
    [120, 190, 16, 24, 24],
    [190, 260, 15, 22, 24],
    [260, 330, 14, 20, 24],
    [330, 400, 14, 18, 24],
    [400, 460, 13, 16, 24],
    [460, 520, 13, 14, 24],
    [520, 585.4, 13, 0, 24]
  ],
  podium: { w: 150, d: 140, h: 21 }, // three-storey podium at the base (~150 m)
  entranceW: 16, entranceH: 9,     // south entrance into the lobby
  liftSpeed: 10,                   // m/s — the real top speed
  // Floor-height anchors [level, metres] — interpolated between them.
  anchors: [[0, 0], [1, 7], [38, 152], [100, 380], [120, 442],
            [124, 452], [148, 555.7], [163, 585.4]]
};

function floorY(n) {
  if (n <= 0) return 0;
  if (n >= 163) return M.topFloorY;
  var A = M.anchors;
  for (var i = 1; i < A.length; i++) {
    if (n <= A[i][0]) {
      var a0 = A[i - 1], a1 = A[i];
      return a0[1] + (a1[1] - a0[1]) * (n - a0[0]) / (a1[0] - a0[0]);
    }
  }
  return M.topFloorY;
}
// Height of floor n (distance to the next floor's slab); the top floor
// reuses the step below it.
function floorH(n) {
  if (n >= 163) return floorY(163) - floorY(162);
  return floorY(n + 1) - floorY(n);
}
function coreHalfAt(y) {
  var T = M.tiers;
  for (var i = 0; i < T.length; i++) {
    if (y <= T[i][1]) return T[i][2];
  }
  return T[T.length - 1][2];
}
function wingAt(y) {
  var T = M.tiers;
  for (var i = 0; i < T.length; i++) {
    if (y <= T[i][1]) return { len: T[i][3], w: T[i][4] };
  }
  return { len: 0, w: 24 };
}
function floorType(n) {
  if (n <= 0) return 'lobby';
  if (n >= 1 && n <= 3) return 'podium';
  if (n >= 9 && n <= 16) return 'residence';
  if (n >= 19 && n <= 108) return 'apartment';
  if (n === 38 || n === 39) return 'hotel';
  if (n >= 112 && n <= 154) return 'corporate';
  if (n === 122) return 'office';
  if (n === 124) return 'obs124';
  if (n === 148) return 'sky148';
  if (n >= 155) return 'mechanical';
  return 'generic';
}
function floorLabel(n) {
  var t = floorType(n);
  if (t === 'lobby') return 'Lobby (Ground)';
  if (t === 'podium') return 'Podium — Level ' + n;
  if (t === 'residence') return 'Armani Residences — Level ' + n;
  if (t === 'apartment') return 'Apartments — Level ' + n;
  if (t === 'hotel') return 'Armani Hotel — Level ' + n;
  if (t === 'corporate') return 'Corporate Suites — Level ' + n;
  if (t === 'office') return 'Offices — Level ' + n;
  if (t === 'obs124') return 'At The Top — Level 124 (452 m)';
  if (t === 'sky148') return 'At The Top SKY — Level 148 (555.7 m)';
  if (t === 'mechanical') return 'Mechanical — Level ' + n;
  return 'Level ' + n;
}

/* ---------------- room registry: EXACT real counts ---------------- */
var Rooms = { list: [], all: [], byId: {}, byFloor: {},
  counts: { apartments: 0, hotelSuites: 0, hotelResidences: 0, corporate: 0, total: 0 } };
function addRoom(kind, floor, type) {
  var arr = Rooms.byFloor[floor] || (Rooms.byFloor[floor] = []);
  var n = arr.length + 1;
  var pfx = kind === 'apt' ? 'A' : kind === 'suite' ? 'H' : kind === 'res' ? 'R' : 'C';
  var cat = kind === 'apt' ? 'apartment' : kind === 'suite' ? 'suite' :
            kind === 'res' ? 'residence' : 'corporate';
  var catName = cat === 'apartment' ? 'Apartment' : cat === 'suite' ? 'Hotel Suite' :
                cat === 'residence' ? 'Residence' : 'Corporate Suite';
  var r = { id: pfx + '-' + floor + '-' + String(n).padStart(2, '0'),
            kind: kind, cat: cat, floor: floor, type: type,
            label: catName + ' ' + floor + '-' + String(n).padStart(2, '0') };
  Rooms.list.push(r); Rooms.all.push(r); Rooms.byId[r.id] = r; arr.push(r);
  if (kind === 'apt') Rooms.counts.apartments++;
  else if (kind === 'suite') Rooms.counts.hotelSuites++;
  else if (kind === 'res') Rooms.counts.hotelResidences++;
  else Rooms.counts.corporate++;
  Rooms.counts.total++;
  return r;
}
// Apartments: 900 on levels 19-108 (skipping hotel levels 38-39)
[[19, 37, 12], [40, 59, 11], [60, 79, 10], [80, 99, 9], [100, 108, 8]].forEach(function (p) {
  for (var f = p[0]; f <= p[1]; f++) {
    for (var i = 0; i < p[2]; i++) {
      var t = i % 4 === 0 ? 'studio' : i % 4 === 1 ? '1bed' : i % 4 === 2 ? '2bed' : '3bed';
      addRoom('apt', f, t);
    }
  }
});
// Armani Hotel suites: 160 — podium levels 1-3 (14+13+13) + levels 38-39 (60 each)
[14, 13, 13].forEach(function (c, i) {
  for (var j = 0; j < c; j++) addRoom('suite', i + 1, 'suite');
});
for (var f2 = 38; f2 <= 39; f2++)
  for (var j2 = 0; j2 < 60; j2++) addRoom('suite', f2, 'suite');
// Armani Residences: 144 on levels 9-16 (18 each)
for (var f3 = 9; f3 <= 16; f3++)
  for (var j3 = 0; j3 < 18; j3++) addRoom('res', f3, 'residence');
// Corporate suites: 164 ESTIMATED (4/floor, levels 112-154, EXCLUDING the
// observation decks 124 and 148 which are public; exact count not published)
for (var f4 = 112; f4 <= 154; f4++) {
  if (f4 === 124 || f4 === 148) continue;
  for (var j4 = 0; j4 < 4; j4++) addRoom('corp', f4, 'corp');
}

/* ---------------- lift registry: 58 elevators in 5 banks ---------------- */
var BANKS = [
  { id: 'A', name: 'Low zone',    from: 0,   to: 39,  count: 14, laneX: -8, stops: null },
  { id: 'B', name: 'Mid zone',    from: 40,  to: 108, count: 18, laneX: -4, stops: null },
  { id: 'C', name: 'High zone',   from: 109, to: 154, count: 16, laneX: 0,  stops: null },
  { id: 'D', name: 'Sky express', from: 0,   to: 154, count: 6,  laneX: 4,  stops: [0, 124, 148, 154] },
  { id: 'E', name: 'Service',     from: 0,   to: 154, count: 4,  laneX: 8,  stops: null }
];
var Lifts = { list: [], byId: {}, byBank: {} };
(function () {
  var n = 0;
  BANKS.forEach(function (b) {
    Lifts.byBank[b.id] = b;
    b.lifts = [];
    for (var i = 0; i < b.count; i++) {
      n++;
      var L = { id: 'L' + String(n).padStart(2, '0'), bank: b.id,
                from: b.from, to: b.to, stops: b.stops };
      Lifts.list.push(L); Lifts.byId[L.id] = L; b.lifts.push(L);
    }
  });
})();
function bankServes(bank, floor) {
  if (floor < bank.from || floor > bank.to) return false;
  if (bank.stops) return bank.stops.indexOf(floor) >= 0;
  return true;
}
function banksForFloor(floor) {
  return BANKS.filter(function (b) { return bankServes(b, floor); });
}

/* ---------------- state ---------------- */
var sceneGroup = null;
var MAT = {};
var colliders = [];   // OBB: {cx,cz,hx,hz,angle,y0,y1,active,floor}
var state = { time: 0, night: false, gameLat: 25.1972, gameLng: 55.2744 };
var anim = { fountains: [], beacon: null, floodCones: [], show: false, showT: 0 };
var cars = [];        // physical lift cars, one per bank

/* ---------------- helpers ---------------- */
function canvasTex(w, h, draw) {
  var c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  var t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}
// OBB collider (rotated rectangle). angle = rotation around Y, radians.
function addCollider(cx, cz, hx, hz, angle, y0, y1, floor) {
  var c = { cx: cx, cz: cz, hx: hx, hz: hz, angle: angle || 0,
            y0: y0 === undefined ? 0 : y0, y1: y1 === undefined ? 1000 : y1,
            active: true, floor: floor === undefined ? null : floor };
  colliders.push(c); return c;
}
// AABB convenience wrapper (angle 0, given by corners)
function addColliderBox(x0, z0, x1, z1, y0, y1, floor) {
  return addCollider((x0 + x1) / 2, (z0 + z1) / 2,
    Math.abs(x1 - x0) / 2, Math.abs(z1 - z0) / 2, 0, y0, y1, floor);
}
function box(w, h, d, mat, x, y, z, parent) {
  var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); (parent || sceneGroup).add(m); return m;
}
function cyl(rt, rb, h, mat, x, y, z, parent, seg) {
  var m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 16), mat);
  m.position.set(x, y, z); (parent || sceneGroup).add(m); return m;
}
function sph(r, mat, x, y, z, parent, ws, hs) {
  var m = new THREE.Mesh(new THREE.SphereGeometry(r, ws || 14, hs || 10), mat);
  m.position.set(x, y, z); (parent || sceneGroup).add(m); return m;
}
function textTexture(text, w, h, opts) {
  opts = opts || {};
  return canvasTex(w, h, function (g) {
    g.fillStyle = opts.bg || '#0e1a2c'; g.fillRect(0, 0, w, h);
    if (opts.border) { g.strokeStyle = opts.border; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12); }
    g.fillStyle = opts.fg || '#ffd76a';
    g.font = 'bold ' + (opts.font || Math.floor(h * 0.5)) + 'px Georgia, serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 3);
  });
}
function textPlane(text, w, h, opts) {
  var t = textTexture(text, 1024, Math.max(64, Math.round(1024 * h / w)), opts);
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshLambertMaterial({ map: t, transparent: false }));
}

/* ---------------- materials ---------------- */
function initMaterials() {
  if (MAT.glass) return;
  function facadeTex(nightMode) {
    return canvasTex(256, 256, function (g, w, h) {
      var grad = g.createLinearGradient(0, 0, 0, h);
      if (nightMode) { grad.addColorStop(0, '#1a2836'); grad.addColorStop(1, '#0d1622'); }
      else { grad.addColorStop(0, '#b9d2e2'); grad.addColorStop(1, '#7fa8c0'); }
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      for (var r = 0; r < 16; r++) for (var c = 0; c < 8; c++) {
        var x = c * 32 + 4, y = r * 16 + 3;
        if (nightMode) {
          var lit = Math.random() < 0.38;
          g.fillStyle = lit ? (Math.random() < 0.8 ? '#ffca5a' : '#cfe8ff') : '#0a141f';
        } else {
          g.fillStyle = 'rgba(30,60,80,0.55)';
        }
        g.fillRect(x, y, 24, 10);
      }
      g.fillStyle = nightMode ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.45)';
      for (var f = 0; f <= 16; f++) g.fillRect(0, f * 16, w, 1);
    });
  }
  var dayTex = facadeTex(false);
  dayTex.wrapS = dayTex.wrapT = THREE.RepeatWrapping; dayTex.repeat.set(3, 3);
  var nightTex = facadeTex(true);
  nightTex.wrapS = nightTex.wrapT = THREE.RepeatWrapping; nightTex.repeat.set(3, 3);
  MAT.glassDay = new THREE.MeshLambertMaterial({ map: dayTex, color: 0xffffff });
  MAT.glassNight = new THREE.MeshLambertMaterial({ map: nightTex, color: 0xffffff, emissive: 0x332200 });
  MAT.glass = MAT.glassDay;
  MAT.glassPane = new THREE.MeshLambertMaterial({ color: 0x9fd4e8, emissive: 0x0e2a38, transparent: true, opacity: 0.55 });
  // painted skyline view behind regular-floor window bands (real see-through
  // glass is only on the observation decks — see README)
  var viewTex = canvasTex(512, 256, function (g, w, h) {
    var sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#7fb8e8'); sky.addColorStop(0.55, '#cfe8f5');
    sky.addColorStop(0.56, '#e8d9a0'); sky.addColorStop(1, '#3a6a8a');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff2c0'; g.beginPath(); g.arc(420, 50, 26, 0, 7); g.fill();
    g.fillStyle = '#5a7a9a';
    var bx = 0;
    while (bx < w) { var bw = 18 + Math.random() * 30, bh = 40 + Math.random() * 70;
      g.fillRect(bx, h * 0.56 - bh, bw, bh); bx += bw + 6; }
    g.fillStyle = '#2a5a7a'; g.fillRect(0, h * 0.72, w, h * 0.28); // sea
    g.fillStyle = 'rgba(255,255,255,0.5)';
    for (var i = 0; i < 5; i++) g.fillRect(40 + i * 90, h * 0.78, 60, 2);
  });
  MAT.view = new THREE.MeshLambertMaterial({ map: viewTex, emissive: 0x555544, side: THREE.DoubleSide });
  MAT.stone = new THREE.MeshLambertMaterial({ color: 0xcfc4ae });
  MAT.stoneDark = new THREE.MeshLambertMaterial({ color: 0x8a7d68 });
  MAT.marble = new THREE.MeshLambertMaterial({ color: 0xf0ece2 });
  MAT.marbleDark = new THREE.MeshLambertMaterial({ color: 0x3a3a44 });
  MAT.steel = new THREE.MeshLambertMaterial({ color: 0x9aa4ac });
  MAT.steelDark = new THREE.MeshLambertMaterial({ color: 0x4a5258 });
  MAT.gold = new THREE.MeshLambertMaterial({ color: 0xd4af37, emissive: 0x442200 });
  MAT.wood = new THREE.MeshLambertMaterial({ color: 0x5a3418 });
  MAT.woodDark = new THREE.MeshLambertMaterial({ color: 0x3a2110 });
  MAT.water = new THREE.MeshLambertMaterial({ color: 0x2e7fb8, transparent: true, opacity: 0.85 });
  MAT.waterShow = new THREE.MeshLambertMaterial({ color: 0x66ccff, emissive: 0x2288cc, transparent: true, opacity: 0.9 });
  MAT.plaza = new THREE.MeshLambertMaterial({ color: 0xb9a98c });
  MAT.asphalt = new THREE.MeshLambertMaterial({ color: 0x1c1c1e });
  MAT.lawn = new THREE.MeshLambertMaterial({ color: 0x3f7a34 });
  MAT.leaf = new THREE.MeshLambertMaterial({ color: 0x2e5d23 });
  MAT.trunk = new THREE.MeshLambertMaterial({ color: 0x6b4a2a });
  MAT.white = new THREE.MeshLambertMaterial({ color: 0xf8f8f8 });
  MAT.carpet = new THREE.MeshLambertMaterial({ color: 0x7a1020 });
  MAT.sofa = new THREE.MeshLambertMaterial({ color: 0x8a2f3c });
  MAT.sofaBlue = new THREE.MeshLambertMaterial({ color: 0x2f4a6b });
  MAT.bed = new THREE.MeshLambertMaterial({ color: 0xe8e2d2 });
  MAT.chand = new THREE.MeshLambertMaterial({ color: 0xffe9a8, emissive: 0xaa7722 });
  MAT.beacon = new THREE.MeshLambertMaterial({ color: 0xff2222, emissive: 0xcc0000 });
  MAT.flood = new THREE.MeshLambertMaterial({ color: 0xfff2c0, emissive: 0xaa8833, transparent: true, opacity: 0.0 });
  MAT.jet = new THREE.MeshLambertMaterial({ color: 0xbfe6ff, emissive: 0x336699, transparent: true, opacity: 0.85 });
  MAT.shop = new THREE.MeshLambertMaterial({ color: 0x2a4a6b });
  MAT.desk = new THREE.MeshLambertMaterial({ color: 0x6b5a44 });
  MAT.screen = new THREE.MeshLambertMaterial({ color: 0x111418, emissive: 0x224455 });
  MAT.lamp = new THREE.MeshLambertMaterial({ color: 0xffe9a8, emissive: 0x886622 });
}

/* ---------------- ground, plaza, lake, palms ---------------- */
function buildGround() {
  var g = new THREE.Group(); sceneGroup.add(g);
  if (buildOpts.ground !== false) {
  var plaza = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), MAT.plaza);
  plaza.rotation.x = -Math.PI / 2; plaza.position.y = 0; g.add(plaza);
  var r1 = new THREE.Mesh(new THREE.PlaneGeometry(900, 24), MAT.asphalt);
  r1.rotation.x = -Math.PI / 2; r1.position.set(0, 0.05, 150); g.add(r1);
  var r2 = new THREE.Mesh(new THREE.PlaneGeometry(24, 900), MAT.asphalt);
  r2.rotation.x = -Math.PI / 2; r2.position.set(150, 0.05, 0); g.add(r2);
  var r3 = new THREE.Mesh(new THREE.PlaneGeometry(900, 24), MAT.asphalt);
  r3.rotation.x = -Math.PI / 2; r3.position.set(0, 0.05, -150); g.add(r3);
  }
  // Dubai Fountain lake (north of the tower)
  var lake = new THREE.Mesh(new THREE.PlaneGeometry(320, 170), MAT.water);
  lake.rotation.x = -Math.PI / 2; lake.position.set(0, 0.15, -290); g.add(lake);
  var px = 0, pz = -290, hw = 160, hd = 85, ph = 1.0, pt = 1.2;
  box(hw * 2, ph, pt, MAT.stone, px, ph / 2, pz - hd, g);
  box(hw * 2, ph, pt, MAT.stone, px, ph / 2, pz + hd, g);
  box(pt, ph, hd * 2, MAT.stone, px - hw, ph / 2, pz, g);
  box(pt, ph, hd * 2, MAT.stone, px + hw, ph / 2, pz, g);
  addColliderBox(px - hw, pz - hd - pt, px + hw, pz - hd, 0, 3);
  addColliderBox(px - hw, pz + hd, px + hw, pz + hd + pt, 0, 3);
  addColliderBox(px - hw - pt, pz - hd, px - hw, pz + hd, 0, 3);
  addColliderBox(px + hw, pz - hd, px + hw + pt, pz + hd, 0, 3);
  for (var i = 0; i < 20; i++) {
    var jx = -140 + (i % 10) * 31;
    var jz = -330 + Math.floor(i / 10) * 80 + (i % 2) * 18;
    var jet = cyl(0.5, 1.1, 14, MAT.jet, jx, 7, jz, g, 8);
    jet.scale.y = 0.4;
    anim.fountains.push({ mesh: jet, phase: i * 0.7, base: 14 });
  }
  var palmSpots = [];
  for (var k = 0; k < 12; k++) {
    var a = k / 12 * Math.PI * 2;
    palmSpots.push([Math.cos(a) * 190, Math.sin(a) * 190]);
  }
  palmSpots.push([-200, -220], [200, -220], [-200, 120], [200, 120], [-120, 190], [120, 190]);
  palmSpots.forEach(function (p) {
    cyl(0.35, 0.5, 9, MAT.trunk, p[0], 4.5, p[1], g, 7);
    sph(3.2, MAT.leaf, p[0], 10.2, p[1], g, 8, 6);
  });
  [[-70, -65], [70, -65], [-70, 65], [70, 65]].forEach(function (p) {
    var cone = new THREE.Mesh(new THREE.ConeGeometry(14, 60, 12, 1, true), MAT.flood);
    cone.position.set(p[0], 30, p[1]);
    cone.rotation.x = Math.PI;
    g.add(cone);
    anim.floodCones.push(cone);
  });
}

/* ---------------- tower exterior (hollow core + hollow wings) ---------------- */
// A panel in a wing's local frame: u along the wing, v across it.
function wingPanel(g, a, u, v, w, h, d, mat, y) {
  var m = box(w, h, d, mat, 0, 0, 0, g);
  m.position.set(Math.sin(a) * u + Math.cos(a) * v, y, Math.cos(a) * u - Math.sin(a) * v);
  m.rotation.y = a;
  return m;
}
function buildCoreWalls(g, ch, y0, y1, glassBandY, groundTier) {
  var th = 1.2, h = y1 - y0, gapW = 8, gapH = 3.4;
  // Door gaps where the three wings attach to the core (south wing at x=0;
  // the 120-degree and 240-degree wings cross the east/west walls at
  // z = -0.577*ch). The south gap is also the lobby -> tower entrance.
  var sides = [
    { name: 'N', gaps: [] },
    { name: 'S', gaps: [{ c: 0, w: gapW, h: groundTier ? 4 : gapH }] },
    { name: 'E', gaps: [{ c: -0.577 * ch, w: gapW, h: gapH }] },
    { name: 'W', gaps: [{ c: -0.577 * ch, w: gapW, h: gapH }] }
  ];
  function strip(s, isX, cx, w, ya, yb) {
    if (w <= 0.1 || yb - ya <= 0.01) return;
    var x, z, bw, bd;
    if (s.name === 'N') { x = cx; z = -ch; bw = w; bd = th; }
    if (s.name === 'S') { x = cx; z = ch; bw = w; bd = th; }
    if (s.name === 'E') { x = ch; z = cx; bw = th; bd = w; }
    if (s.name === 'W') { x = -ch; z = cx; bw = th; bd = w; }
    function seg(mat, yA, yB) {
      if (yB - yA <= 0.01) return;
      box(bw, yB - yA, bd, mat, x, (yA + yB) / 2, z, g);
    }
    if (glassBandY !== null && glassBandY > ya && glassBandY < yb) {
      var b0 = glassBandY, b1 = glassBandY + 4.5;
      seg(MAT.glass, ya, Math.min(b0, yb));
      if (b0 < yb) seg(MAT.glassPane, Math.max(b0, ya), Math.min(b1, yb));
      if (b1 < yb) seg(MAT.glass, Math.max(b1, ya), yb);
    } else {
      seg(MAT.glass, ya, yb);
    }
    if (isX) addColliderBox(x - th / 2, z - w / 2, x + th / 2, z + w / 2, ya, yb, -1);
    else addColliderBox(x - w / 2, z - th / 2, x + w / 2, z + th / 2, ya, yb, -1);
  }
  sides.forEach(function (s) {
    var isX = (s.name === 'E' || s.name === 'W');
    var edges = [-ch];
    s.gaps.forEach(function (gp) { edges.push(gp.c - gp.w / 2); edges.push(gp.c + gp.w / 2); });
    edges.push(ch);
    for (var i = 0; i < edges.length; i += 2) {
      strip(s, isX, (edges[i] + edges[i + 1]) / 2, edges[i + 1] - edges[i], y0, y1);
    }
    s.gaps.forEach(function (gp) {
      if (gp.h < h) strip(s, isX, gp.c, gp.w, y0 + gp.h, y1); // lintel above the gap
    });
  });
}
function buildTower() {
  var g = new THREE.Group(); sceneGroup.add(g);
  var T = M.tiers;
  for (var i = 0; i < T.length; i++) {
    var t = T[i], y0 = t[0], y1 = t[1], ch = t[2], wl = t[3], ww = t[4];
    var h = y1 - y0, mid = (y0 + y1) / 2;
    var glassBand = null;
    if (i === 6) glassBand = M.obs124;
    if (i === 7) glassBand = M.sky148;
    buildCoreWalls(g, ch, y0, y1, glassBand, i === 0);
    if (wl > 0) {
      for (var w = 0; w < 3; w++) {
        var a = w * Math.PI * 2 / 3;
        // two side walls + end wall + top slab (hollow wing)
        wingPanel(g, a, wl / 2, -(ww / 2 - 0.6), 1.2, h, wl, MAT.glass, mid);
        wingPanel(g, a, wl / 2, (ww / 2 - 0.6), 1.2, h, wl, MAT.glass, mid);
        wingPanel(g, a, wl - 0.6, 0, ww, h, 1.2, MAT.glass, mid);
        wingPanel(g, a, wl / 2, 0, ww, 1, wl, MAT.stone, y1 - 0.5);
        // solid walls: OBB colliders for the side + end walls (rotated wings)
        [-1, 1].forEach(function (s) {
          var v = s * (ww / 2 - 0.6);
          var cx = Math.sin(a) * (wl / 2) + Math.cos(a) * v;
          var cz = Math.cos(a) * (wl / 2) - Math.sin(a) * v;
          addColliderOBB(cx, cz, 0.6, wl / 2, a, y0, y1, -1);
        });
        var ex = Math.sin(a) * (wl - 0.6), ez = Math.cos(a) * (wl - 0.6);
        addColliderOBB(ex, ez, ww / 2, 0.6, a, y0, y1, -1);
      }
    }
  }
  var spireH = M.tip - M.topFloorY;
  cyl(0.4, 7, spireH, MAT.steel, 0, M.topFloorY + spireH / 2, 0, g, 12);
  anim.beacon = sph(1.1, MAT.beacon, 0, M.tip, 0, g, 10, 8);
  return g;
}

/* ---------------- floor slabs with lift-shaft holes ---------------- */
// Lanes: 5, at x = -8,-4,0,4,8 (pitch 4, hole width 4.0, car 3.4 wide).
// holesLanes: bank ids whose cars pass through this slab (range covers it).
// Returns nothing; adds slab boxes to parent at height y (slab top = y).
function buildSlab(parent, y, hx, hz, holesLanes) {
  var th = 0.6, top = y;
  function slabBox(w, d, x, z) {
    if (w <= 0.1 || d <= 0.1) return;
    box(w, th, d, MAT.marble, x, top - th / 2, z, parent);
  }
  var holeX = {};
  (holesLanes || []).forEach(function (b) { holeX[b.laneX] = true; });
  // north + south of the shaft strip (strip: x -9.7..9.7, z -3..3)
  slabBox(hx * 2, hz - 3, 0, -(3 + (hz - 3) / 2));
  slabBox(hx * 2, hz - 3, 0, 3 + (hz - 3) / 2);
  // strip west + east of the lanes
  slabBox(hx - 9.7, 6, -(9.7 + hx) / 2, 0);
  slabBox(hx - 9.7, 6, (9.7 + hx) / 2, 0);
  // per-lane strip segments (hole where a car passes, slab where it does not)
  BANKS.forEach(function (b) {
    if (!holeX[b.laneX]) slabBox(4, 6, b.laneX, 0);
  });
}

/* ---------------- lift shaft enclosure + doors for one floor ---------------- */
// doorsLanes: bank ids that STOP at this floor (doors); the enclosure walls
// run the full strip (x -9.7..9.7, z -3..3). Returns the door registry.
function buildShaftStrip(parent, y, floor) {
  var doors = {};
  var wallH = 3.4, th = 0.5;
  var serving = {};
  banksForFloor(floor).forEach(function (b) { serving[b.id] = b; });
  // north wall (full) + end walls
  box(19.4, wallH, th, MAT.marbleDark, 0, y + wallH / 2, -3, parent);
  box(th, wallH, 6, MAT.marbleDark, -9.7, y + wallH / 2, 0, parent);
  box(th, wallH, 6, MAT.marbleDark, 9.7, y + wallH / 2, 0, parent);
  addColliderBox(-9.7, -3 - th, 9.7, -3, y, y + wallH, floor);
  addColliderBox(-9.7 - th, -3, -9.7, 3, y, y + wallH, floor);
  addColliderBox(9.7, -3, 9.7 + th, 3, y, y + wallH, floor);
  // south wall: segments between the door gaps of serving lanes
  var gaps = [];
  BANKS.forEach(function (b) {
    if (serving[b.id]) gaps.push(b.laneX);
  });
  gaps.sort(function (a, b) { return a - b; });
  var edges = [-9.7];
  gaps.forEach(function (gx) { edges.push(gx - 1.2); edges.push(gx + 1.2); });
  edges.push(9.7);
  for (var i = 0; i < edges.length; i += 2) {
    var w = edges[i + 1] - edges[i];
    if (w <= 0.1) continue;
    var cx = (edges[i] + edges[i + 1]) / 2;
    box(w, wallH, th, MAT.marbleDark, cx, y + wallH / 2, 3, parent);
    addColliderBox(edges[i], 3, edges[i + 1], 3 + th, y, y + wallH, floor);
  }
  // lintels above each door gap + the door panels themselves
  gaps.forEach(function (gx) {
    box(2.4, 0.4, th, MAT.marbleDark, gx, y + 3.2, 3, parent);
    var left = box(1.2, 3.0, 0.15, MAT.steel, gx - 0.6, y + 1.5, 3, parent);
    var right = box(1.2, 3.0, 0.15, MAT.steel, gx + 0.6, y + 1.5, 3, parent);
    var col = addColliderBox(gx - 1.2, 3 - 0.2, gx + 1.2, 3 + 0.2, y, y + 3.0, floor);
    var bank = BANKS.find(function (b) { return b.laneX === gx; });
    doors[bank.id] = { left: left, right: right, openT: 0, target: 0, col: col,
      cx: gx, bank: bank.id, baseL: gx - 0.6, baseR: gx + 0.6 };
  });
  return doors;
}

/* ---------------- the 5 lift cars (one per bank) ---------------- */
function buildLifts() {
  BANKS.forEach(function (b) {
    var car = new THREE.Group();
    var body = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.2, 3.4), MAT.steel);
    body.position.y = 1.6; car.add(body);
    var door = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.6), MAT.glassPane);
    door.position.set(0, 1.5, 1.72); car.add(door);
    var light = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.5), MAT.chand);
    light.position.set(0, 3.0, 1.71); car.add(light);
    // floor indicator panel inside the car
    var ind = textPlane(b.id, 1.2, 0.8, { bg: '#0e1a2c', fg: '#ffd76a' });
    ind.position.set(0, 2.4, -1.65); ind.rotation.y = Math.PI; car.add(ind);
    car.position.set(b.laneX, 0, 0);
    sceneGroup.add(car);
    cars.push({ bank: b.id, laneX: b.laneX, floor: 0, y: 0,
                target: null, moving: false, doorsOpen: true, car: car });
  });
}
function carForBank(bankId) {
  for (var i = 0; i < cars.length; i++) if (cars[i].bank === bankId) return cars[i];
  return null;
}
// Ask a lift (by bank or by lift id, e.g. "L23") to go to a floor.
// Returns {ok} / {ok:false, reason}.
function liftGoTo(bankOrId, n) {
  var bank = Lifts.byBank[bankOrId] || (Lifts.byId[bankOrId] ? Lifts.byBank[Lifts.byId[bankOrId].bank] : null);
  if (!bank) return { ok: false, reason: 'No such lift' };
  n = Math.max(0, Math.min(163, Math.round(n)));
  if (!bankServes(bank, n)) {
    var alt = BANKS.filter(function (b) { return bankServes(b, n); })
      .map(function (b) { return b.id; }).join(', ');
    return { ok: false, reason: 'Lift ' + bank.id + ' does not stop at level ' + n +
      (alt ? ' — use bank ' + alt : '') };
  }
  var car = carForBank(bank.id);
  if (car.floor === n && !car.moving) { car.doorsOpen = true; return { ok: true, already: true }; }
  car.target = n; car.moving = true; car.doorsOpen = false;
  return { ok: true, from: car.floor, to: n, bank: bank.id };
}

/* ---------------- podium + lobby ---------------- */
function buildPodium() {
  var g = new THREE.Group(); sceneGroup.add(g);
  var P = M.podium, hw = P.w / 2, hd = P.d / 2, H = P.h;
  // lobby floor slab (with shaft holes for lanes passing through)
  buildSlab(g, 0, hw, hd, BANKS.filter(function (b) { return b.from <= 0; }));
  // podium roof slab: a ring AROUND the tower core (the core passes through
  // the roof — a solid slab here would cut across floor 4's interior)
  (function () {
    var ch0 = 18, th = 0.6;
    box(P.w, th, hd - ch0, MAT.marble, 0, H - th / 2, -(ch0 + (hd - ch0) / 2), g);
    box(P.w, th, hd - ch0, MAT.marble, 0, H - th / 2, ch0 + (hd - ch0) / 2, g);
    box(hw - ch0, th, ch0 * 2, MAT.marble, -(ch0 + (hw - ch0) / 2), H - th / 2, 0, g);
    box(hw - ch0, th, ch0 * 2, MAT.marble, ch0 + (hw - ch0) / 2, H - th / 2, 0, g);
  })();
  // north / east / west walls (full)
  box(P.w, H, 1.5, MAT.stone, 0, H / 2, -hd, g);
  box(1.5, H, P.d, MAT.stone, hw, H / 2, 0, g);
  box(1.5, H, P.d, MAT.stone, -hw, H / 2, 0, g);
  addColliderBox(-hw, -hd - 1.5, hw, -hd, 0, H);
  addColliderBox(hw, -hd, hw + 1.5, hd, 0, H);
  addColliderBox(-hw - 1.5, -hd, -hw, hd, 0, H);
  // south wall: two segments either side of the entrance + lintel above it
  var ew = M.entranceW / 2, eh = M.entranceH;
  var segW = (P.w - M.entranceW) / 2;
  box(segW, H, 1.5, MAT.stone, -ew - segW / 2, H / 2, hd, g);
  box(segW, H, 1.5, MAT.stone, ew + segW / 2, H / 2, hd, g);
  box(M.entranceW, H - eh, 1.5, MAT.stone, 0, eh + (H - eh) / 2, hd, g);
  addColliderBox(-hw, hd, -ew, hd + 1.5, 0, H);
  addColliderBox(ew, hd, hw, hd + 1.5, 0, H);
  addColliderBox(-ew, hd, ew, hd + 1.5, eh, H);
  // entrance columns + BURJ KHALIFA sign above the entrance
  cyl(0.9, 1.1, eh, MAT.stoneDark, -ew - 1.2, eh / 2, hd + 1.2, g, 10);
  cyl(0.9, 1.1, eh, MAT.stoneDark, ew + 1.2, eh / 2, hd + 1.2, g, 10);
  var sign = textPlane('BURJ KHALIFA', 34, 4, { bg: '#0e1a2c', fg: '#ffd76a', border: '#d4af37' });
  sign.position.set(0, 15.5, hd + 0.9); g.add(sign);
  // ---- lobby interior ----
  box(10, 1.2, 2.4, MAT.woodDark, 0, 1.1, -18, g);
  box(10, 0.3, 2.8, MAT.gold, 0, 1.85, -18, g);
  [[-24, -10], [24, -10], [-24, 14], [24, 14]].forEach(function (p) {
    box(6, 1.0, 2.2, MAT.sofa, p[0], 1.0, p[1], g);
    box(3.4, 0.5, 1.6, MAT.wood, p[0], 0.55, p[1] + 4, g);
  });
  [[-16, -20], [16, -20], [-16, 10], [16, 10], [0, -30]].forEach(function (p) {
    cyl(0.08, 0.08, 5, MAT.steelDark, p[0], 18, p[1], g, 6);
    sph(1.6, MAT.chand, p[0], 14.5, p[1], g, 12, 8);
  });
  for (var cx = -3; cx <= 3; cx++) for (var cz = -2; cz <= 2; cz++) {
    if (Math.abs(cx) < 2 && Math.abs(cz) < 2) continue;
    cyl(0.8, 0.9, H - 1, MAT.marbleDark, cx * 14, (H - 1) / 2, cz * 14, g, 10);
  }
  var carpet = new THREE.Mesh(new THREE.PlaneGeometry(8, 92), MAT.carpet);
  carpet.rotation.x = -Math.PI / 2; carpet.position.set(0, 1.06, 52); g.add(carpet);
  // lift shaft enclosure for floor 0 (doors start open — the cars are here)
  liftDoors[0] = buildShaftStrip(g, 0, 0);
  // "At The Top" ticket desk in the lobby
  box(6, 1.1, 2, MAT.wood, -30, 1.05, 40, g);
  var tk = textPlane('AT THE TOP — TICKETS', 9, 1.6, { bg: '#12351f', fg: '#ffffff' });
  tk.position.set(-30, 2.6, 40); g.add(tk);
}

/* ---------------- PIN system (same as the palace) ---------------- */
// PINs are NEVER invented: every door ships with NO PIN set. The boss sets and
// resets all PINs from the admin site (Burj.Admin). An unset PIN cannot open.
// Door ids: 'entrance' + 'room:<roomId>' for every one of the 1,368 rooms.
// A gifted room opens only for its assigned player (with their PIN).
var LS_PINS = 'burj.pins.v1';
var Store = {
  state: { pins: {}, rooms: {} }, // pins: {doorId: pin}  rooms: {roomId: {player, pin}}
  load: function () {
    try {
      var raw = localStorage.getItem(LS_PINS);
      if (raw) { var s = JSON.parse(raw); if (s && s.pins) Store.state = s; }
    } catch (e) {}
  },
  save: function () {
    try { localStorage.setItem(LS_PINS, JSON.stringify(Store.state)); } catch (e) {}
  }
};
var doors = {}; // doorId -> {id, kind, label, floor, x, z, panels, slide, base, col, openT, target}
var Admin = {
  listDoors: function () {
    Store.load();
    var out = [{ id: 'entrance', kind: 'entrance', label: 'Tower Entrance',
      pinSet: !!Store.state.pins['entrance'], assignedPlayer: null }];
    Rooms.all.forEach(function (r) {
      var id = 'room:' + r.id;
      var asg = Store.state.rooms[r.id];
      out.push({ id: id, kind: 'room', label: r.label, floor: r.floor, type: r.cat,
        pinSet: !!Store.state.pins[id], assignedPlayer: asg ? asg.player : null });
    });
    return out;
  },
  setPin: function (doorId, pin) {
    Store.load();
    pin = String(pin || '').trim();
    if (!/^[0-9]{4,8}$/.test(pin)) return { ok: false, reason: 'PIN must be 4-8 digits' };
    Store.state.pins[doorId] = pin;
    if (doorId.indexOf('room:') === 0) {
      var rid = doorId.slice(5);
      if (Store.state.rooms[rid]) Store.state.rooms[rid].pin = pin;
    }
    Store.save();
    return { ok: true };
  },
  resetPin: function (doorId) {
    Store.load();
    delete Store.state.pins[doorId];
    if (doorId.indexOf('room:') === 0) {
      var rid = doorId.slice(5);
      if (Store.state.rooms[rid]) delete Store.state.rooms[rid].pin;
    }
    Store.save();
    if (doors[doorId]) doors[doorId].target = 0; // reset locks the door again
    return { ok: true };
  },
  assignRoom: function (roomId, playerName, pin) {
    var r = Rooms.byId[roomId];
    if (!r) return { ok: false, reason: 'No such room' };
    var s = Admin.setPin('room:' + roomId, pin);
    if (!s.ok) return s;
    Store.state.rooms[roomId] = { player: playerName, pin: String(pin).trim() };
    Store.save();
    return { ok: true };
  },
  unassignRoom: function (roomId) {
    Store.load();
    delete Store.state.rooms[roomId];
    Store.save();
    return { ok: true };
  }
};
// Returns {ok, reason}. Validates only — the caller opens the door on success.
function tryOpen(doorId, playerName, pin, isAdmin) {
  Store.load();
  var set = Store.state.pins[doorId];
  if (!set) return { ok: false, reason: 'PIN not set yet — set it from the Admin site' };
  if (String(pin || '').trim() !== set) return { ok: false, reason: 'Wrong PIN' };
  if (doorId.indexOf('room:') === 0) {
    var asg = Store.state.rooms[doorId.slice(5)];
    if (asg && !isAdmin && asg.player !== (playerName || '')) {
      return { ok: false, reason: 'This room is gifted to ' + asg.player };
    }
  }
  return { ok: true };
}
function openDoor(doorId) {
  var d = doors[doorId];
  if (!d) return { ok: false, reason: 'Door not built yet (floor not loaded)' };
  d.target = 1;
  return { ok: true };
}
function closeDoor(doorId) { // GAME-ONLY: slide a door shut again
  var d = doors[doorId];
  if (!d) return { ok: false, reason: 'unknown door' };
  d.target = 0;
  return { ok: true };
}
function nearestDoor(x, y, z, maxDist) {
  maxDist = maxDist || 3;
  var best = null;
  function consider(d, dx, dz, dy) {
    if (!d || d.target === 1) return;
    var dist = Math.sqrt(dx * dx + dz * dz);
    if (dist > maxDist || Math.abs(dy) > 4) return;
    if (!best || dist < best.dist)
      best = { doorId: d.id, label: d.label, dist: dist, pinSet: !!Store.state.pins[d.id] };
  }
  var ent = doors['entrance'];
  if (ent) consider(ent, x - 0, z - M.podium.d / 2, y - 0);
  Object.keys(doors).forEach(function (id) {
    if (id === 'entrance') return;
    var d = doors[id];
    if (d.floor === undefined) return;
    consider(d, x - d.x, z - d.z, y - floorY(d.floor));
  });
  return best;
}

/* ---------------- tower entrance doors (PIN-gated) ---------------- */
function buildEntranceDoor() {
  var z = M.podium.d / 2, ew = M.entranceW / 2, eh = M.entranceH;
  var left = box(ew, eh, 0.5, MAT.glassPane, -ew / 2, eh / 2, z, sceneGroup);
  var right = box(ew, eh, 0.5, MAT.glassPane, ew / 2, eh / 2, z, sceneGroup);
  var col = addColliderBox(-ew, z - 0.3, ew, z + 0.3, 0, eh, -1);
  doors['entrance'] = { id: 'entrance', kind: 'entrance', label: 'Tower Entrance',
    floor: 0, x: 0, z: z,
    panels: [
      { mesh: left, mode: 'core', x: -ew / 2, z: z, dx: -ew, dz: 0, y: eh / 2 },
      { mesh: right, mode: 'core', x: ew / 2, z: z, dx: ew, dz: 0, y: eh / 2 }
    ],
    col: col, openT: 0, target: 0 };
}

/* ---------------- floor interiors (lazy, 5-floor cache) ---------------- */
var floorCache = {};   // floor -> group
var liftDoors = {};    // floor -> {bankId: door}
var roomDoors = {};    // floor -> {roomId: doorId}
function tierOf(f) {
  var y = floorY(f);
  for (var i = 0; i < M.tiers.length; i++) if (y >= M.tiers[i][0] && y < M.tiers[i][1]) return i;
  return M.tiers.length - 1;
}
// Rotated (OBB) collider: the wings sit at 0/120/240 degrees, so their walls
// cannot use axis-aligned boxes. The demo rotates the player point by -angle
// around (cx,cz) before the AABB test: lx = dx*cosA - dz*sinA,
// lz = dx*sinA + dz*cosA, then |lx|<=hx && |lz|<=hz. Local x = the v
// (across-wing) direction, local z = the u (along-wing) direction.
function addColliderOBB(cx, cz, hx, hz, angle, y0, y1, floor) {
  var c = { cx: cx, cz: cz, hx: hx, hz: hz, angle: angle, y0: y0, y1: y1,
            floor: (floor === undefined ? -1 : floor), active: true };
  colliders.push(c);
  return c;
}
// A plane in a wing's local frame (spans along u, faces across v).
function wingPlane(g, a, u, v, w, h, mat, y) {
  var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(Math.sin(a) * u + Math.cos(a) * v, y, Math.cos(a) * u - Math.sin(a) * v);
  m.rotation.y = a + Math.PI / 2;
  g.add(m);
  return m;
}
// Room-local frame: ru = along the room width, rv = depth from the door wall
// (0) to the back wall. Returns a placer(ru, rv, wu, wd, h, mat, yOff, solid).
// solid=true adds a collider so the player cannot walk through the piece.
function makePlacer(g, frame, y, f) {
  return function (ru, rv, wu, wd, h, mat, yOff, solid) {
    var yy = y + (yOff || 0) + h / 2;
    var mesh;
    if (frame.kind === 'wing') {
      var u = frame.u0 + ru, v = frame.side * (frame.v0 + rv);
      mesh = wingPanel(g, frame.a, u, v, wd, h, wu, mat, yy);
      if (solid) {
        var cx = Math.sin(frame.a) * u + Math.cos(frame.a) * v;
        var cz = Math.cos(frame.a) * u - Math.sin(frame.a) * v;
        addColliderOBB(cx, cz, wd / 2, wu / 2, frame.a, y + (yOff || 0), y + (yOff || 0) + h, f);
      }
    } else {
      var z = frame.side * (frame.v0 + rv), x = frame.u0 + ru;
      mesh = wingPanel(g, 0, z, x, wu, h, wd, mat, yy);
      if (solid) {
        addColliderBox(x - wu / 2, z - wd / 2, x + wu / 2, z + wd / 2,
          y + (yOff || 0), y + (yOff || 0) + h, f);
      }
    }
    return mesh;
  };
}
function furnishRoom(g, place, depth, type, y, rw) {
  if (type === 'obs') return;
  var bw = Math.min(2.0, rw - 0.4);
  place(rw / 2, depth - 1.6, bw, 3.0, 0.5, MAT.bed, 0, true); // bed (back wall)
  place(rw / 2, depth - 0.35, bw, 0.4, 0.35, MAT.white, 0.5); // headboard
  place(1.0, 3.0, 1.4, 0.9, 0.9, MAT.sofa, 0, true);        // sofa (GAME FIX: north side, deeper — doorway line clear)
  place(1.0, 4.5, 1.0, 0.8, 0.6, MAT.wood, 0, true);     // side table (GAME FIX: north side, clear of the entry lane)
  place(0.35, depth - 1.6, 0.15, 1.6, 1.0, MAT.screen, 1.0);   // TV on side wall
  if (type === 'suite' || type === 'residence') {
    place(rw - 0.9, depth - 1.2, 1.4, 0.7, 0.8, MAT.desk, 0, true); // desk
    place(rw - 0.9, depth - 2.3, 0.6, 0.6, 0.9, MAT.woodDark, 0, true); // chair
  }
  if (type === 'corporate') {
    place(rw / 2, depth - 1.8, bw, 1.0, 0.8, MAT.desk, 0, true);     // desk
    place(0.6, depth - 3.1, 0.6, 0.6, 1.0, MAT.woodDark, 0, true);   // chair
    place(rw - 0.6, depth - 3.1, 0.6, 0.6, 1.0, MAT.woodDark, 0, true); // chair
    place(rw / 2, 0.55, bw, 0.15, 1.2, MAT.screen, 1.2);       // screen (door wall)
  }
}
function registerRoomDoor(room, f, x, z, panel, col) {
  var id = 'room:' + room.id;
  doors[id] = { id: id, kind: 'room', label: room.label, floor: f, x: x, z: z,
    panels: [panel], col: col, openT: 0, target: 0 };
  roomDoors[f][room.id] = id;
  return doors[id];
}
// ---- one room in a wing (angle a, starts at u0 along the wing, side +/-1)
function buildWingRoom(g, f, room, a, u0, side, ww, y, rw) {
  var depth = ww / 2 - 2.6, wallH = 3.6, w = rw;
  var frame = { kind: 'wing', a: a, u0: u0, side: side, v0: 2 };
  var place = makePlacer(g, frame, y, f);
  // door wall (v = side*2) with a 1.2 m gap centred at u0+w/2
  [[u0, u0 + w / 2 - 0.6], [u0 + w / 2 + 0.6, u0 + w]].forEach(function (seg) {
    var L = seg[1] - seg[0], uc = (seg[0] + seg[1]) / 2;
    wingPanel(g, a, uc, side * 2, 0.3, wallH, L, MAT.marble, y + wallH / 2);
    var cx = Math.sin(a) * uc + Math.cos(a) * side * 2;
    var cz = Math.cos(a) * uc - Math.sin(a) * side * 2;
    addColliderOBB(cx, cz, 0.15, L / 2, a, y, y + wallH, f);
  });
  wingPanel(g, a, u0 + w / 2, side * 2, 0.3, 1.0, 1.2, MAT.marble, y + 3.1); // lintel
  // side walls (along v)
  [u0, u0 + w].forEach(function (uu) {
    var vc = side * (2 + depth / 2);
    wingPanel(g, a, uu, vc, depth, wallH, 0.3, MAT.marble, y + wallH / 2);
    var cx = Math.sin(a) * uu + Math.cos(a) * vc;
    var cz = Math.cos(a) * uu - Math.sin(a) * vc;
    addColliderOBB(cx, cz, depth / 2, 0.15, a, y, y + wallH, f);
  });
  // PIN door panel (slides along +u when it opens)
  var panel = wingPanel(g, a, u0 + w / 2, side * 2, 0.15, 2.6, 1.2, MAT.steel, y + 1.3);
  var dx = Math.sin(a) * (u0 + w / 2) + Math.cos(a) * side * 2;
  var dz = Math.cos(a) * (u0 + w / 2) - Math.sin(a) * side * 2;
  var col = addColliderOBB(dx, dz, 0.15, 0.6, a, y, y + 2.6, f);
  registerRoomDoor(room, f, dx, dz,
    { mesh: panel, mode: 'wing', a: a, u: u0 + w / 2, v: side * 2, du: 1.2, dv: 0, y: y + 1.3 }, col);
  // painted skyline on the back wall (the wing's outer wall)
  wingPlane(g, a, u0 + w / 2, side * (ww / 2 - 1.2), 4.0, 1.6, MAT.view, y + 2.0);
  furnishRoom(g, place, depth, room.cat, y, rw);
}
// ---- one room in the core north/south strip (axis-aligned)
function buildCoreRoom(g, f, room, x0, side, ch, y, rw) {
  var depth = ch - 5.5, wallH = 3.6, w = rw;
  var frame = { kind: 'core', a: 0, u0: x0, side: side, v0: 5.5 };
  var place = makePlacer(g, frame, y, f);
  var zw = side * 5.5;
  [[x0, x0 + w / 2 - 0.6], [x0 + w / 2 + 0.6, x0 + w]].forEach(function (seg) {
    var L = seg[1] - seg[0], xc = (seg[0] + seg[1]) / 2;
    box(L, wallH, 0.3, MAT.marble, xc, y + wallH / 2, zw, g);
    addColliderBox(xc - L / 2, zw - 0.15, xc + L / 2, zw + 0.15, y, y + wallH, f);
  });
  box(1.2, 1.0, 0.3, MAT.marble, x0 + w / 2, y + 3.1, zw, g); // lintel
  [x0, x0 + w].forEach(function (xx) {
    box(0.3, wallH, depth, MAT.marble, xx, y + wallH / 2, side * (5.5 + depth / 2), g);
    addColliderBox(xx - 0.15, Math.min(side * 5.5, side * ch), xx + 0.15,
      Math.max(side * 5.5, side * ch), y, y + wallH, f);
  });
  var panel = box(1.2, 2.6, 0.15, MAT.steel, x0 + w / 2, y + 1.3, zw, g);
  var col = addColliderBox(x0 + w / 2 - 0.6, zw - 0.15, x0 + w / 2 + 0.6, zw + 0.15, y, y + 2.6, f);
  registerRoomDoor(room, f, x0 + w / 2, zw,
    { mesh: panel, mode: 'core', x: x0 + w / 2, z: zw, dx: 1.2, dz: 0, y: y + 1.3 }, col);
  furnishRoom(g, place, depth, room.cat, y, rw);
}
// Painted skyline behind the window band of a regular floor (obs decks have
// real see-through glass instead). Split around the wing gaps in the walls.
function buildViewPlanes(g, y, ch) {
  var walls = [
    { rot: 0, fixed: -ch + 0.75, gaps: [] },
    { rot: Math.PI, fixed: ch - 0.75, gaps: [[-4, 4]] },
    { rot: -Math.PI / 2, fixed: ch - 0.75, gaps: [[-0.577 * ch - 4, -0.577 * ch + 4]] },
    { rot: Math.PI / 2, fixed: -ch + 0.75, gaps: [[-0.577 * ch - 4, -0.577 * ch + 4]] }
  ];
  walls.forEach(function (wl, wi) {
    var edges = [-ch + 1];
    wl.gaps.forEach(function (gp) { edges.push(gp[0]); edges.push(gp[1]); });
    edges.push(ch - 1);
    for (var i = 0; i < edges.length; i += 2) {
      var a = edges[i], b = edges[i + 1];
      if (b - a <= 0.5) continue;
      var len = b - a, c = (a + b) / 2;
      var m = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.6), MAT.view);
      if (wi < 2) m.position.set(c, y + 2.0, wl.fixed);
      else m.position.set(wl.fixed, y + 2.0, c);
      m.rotation.y = wl.rot;
      g.add(m);
    }
  });
}
function ensureFloor(f) {
  if (f === 0) return null; // lobby is built by buildPodium
  if (floorCache[f]) return floorCache[f];
  var g = new THREE.Group(); sceneGroup.add(g);
  var y = floorY(f), t = tierOf(f);
  var ch = M.tiers[t][2], wl = M.tiers[t][3], ww = M.tiers[t][4];
  var fh = floorH(f);
  var holes = BANKS.filter(function (b) { return b.from <= f && f <= b.to; });
  var holesCeil = BANKS.filter(function (b) { return b.from <= f + 1 && f + 1 <= b.to; });
  buildSlab(g, y, ch, ch, holes);
  buildSlab(g, y + fh - 0.05, ch, ch, holesCeil); // ceiling, 5 cm below next slab
  if (wl > 0) for (var w = 0; w < 3; w++) {
    var a = w * Math.PI * 2 / 3;
    wingPanel(g, a, wl / 2, 0, ww, 0.6, wl, MAT.marble, y - 0.3);
    wingPanel(g, a, wl / 2, 0, ww, 0.6, wl, MAT.marble, y + fh - 0.35);
  }
  var isObs = (f === 124 || f === 148);
  if (!isObs) buildViewPlanes(g, y, ch);
  liftDoors[f] = buildShaftStrip(g, y, f);
  var rooms = Rooms.byFloor[f] || [];
  roomDoors[f] = {};
  // Room width adapts to the floor's count (dense hotel floors get narrower
  // rooms); counts and floor assignments always match the real tower.
  var widths = [4.5, 4.0, 3.5, 3.0, 2.5, 2.4];
  function slotsAt(wd) {
    var s = 0;
    if (wl > 0) s += 6 * Math.max(0, Math.floor((wl - 2) / wd));
    s += Math.max(0, Math.floor((2 * ch - 2) / wd));       // north strip
    s += Math.max(0, Math.floor((2 * ch - 2 - 8) / wd));   // south strip (8 m passage)
    return s;
  }
  var rw = 2.4;
  for (var wi = 0; wi < widths.length; wi++) {
    if (slotsAt(widths[wi]) >= rooms.length) { rw = widths[wi]; break; }
  }
  var idx = 0;
  function nextRoom() { return rooms[idx++]; }
  if (wl > 0) {
    var perRow = Math.max(1, Math.floor((wl - 2) / rw));
    for (var row = 0; row < 6; row++) {
      var wing = Math.floor(row / 2), side = (row % 2 === 0) ? 1 : -1;
      var a2 = wing * Math.PI * 2 / 3;
      for (var s2 = 0; s2 < perRow; s2++) {
        var room = nextRoom();
        if (!room) break;
        buildWingRoom(g, f, room, a2, ch + 1 + s2 * rw, side, ww, y, rw);
      }
    }
  }
  // core north strip, then south strip (x -4..4 left open as the passage to
  // the south wing)
  for (var sideN = -1; sideN <= 1; sideN += 2) {
    var x0 = -ch + 1;
    while (x0 + rw <= ch - 1) {
      var room2 = nextRoom();
      if (!room2) break;
      if (sideN === 1 && x0 + rw > -4 && x0 < 4) { x0 += rw; continue; }
      buildCoreRoom(g, f, room2, x0, sideN, ch, y, rw);
      x0 += rw;
    }
    if (!rooms[idx]) break;
  }
  if (isObs) {
    var sign = textPlane(f === 124 ? 'AT THE TOP — LEVEL 124' : 'AT THE TOP SKY — LEVEL 148',
      20, 2.4, { bg: '#0e1a2c', fg: '#ffd76a' });
    sign.position.set(0, y + 3.0, -ch + 1); g.add(sign);
    for (var k = 0; k < 4; k++) {
      var ang = k * Math.PI / 2 + Math.PI / 4;
      var tx = Math.sin(ang) * (ch - 2), tz = Math.cos(ang) * (ch - 2);
      cyl(0.15, 0.3, 1.4, MAT.steelDark, tx, y + 1.4, tz, g, 8);
      cyl(0.12, 0.12, 1.2, MAT.steel, tx, y + 2.2, tz, g, 8);
      box(3.0, 0.5, 1.0, MAT.wood, -tx, y + 0.5, -tz, g);
    }
  }
  floorCache[f] = g;
  evictFloors(f);
  return g;
}
function evictFloors(keepFloor) {
  var keys = Object.keys(floorCache).map(Number);
  while (keys.length > 5) {
    var far = keys[0], farD = -1;
    keys.forEach(function (k) {
      var d = Math.abs(k - keepFloor);
      if (d > farD) { farD = d; far = k; }
    });
    var g = floorCache[far];
    if (g) sceneGroup.remove(g);
    delete floorCache[far];
    delete liftDoors[far];
    delete roomDoors[far];
    for (var i = colliders.length - 1; i >= 0; i--) {
      if (colliders[i].floor === far) colliders.splice(i, 1);
    }
    Object.keys(doors).forEach(function (id) {
      if (id !== 'entrance' && doors[id].floor === far) delete doors[id];
    });
    keys = Object.keys(floorCache).map(Number);
  }
}

/* ---------------- ground height / night / update / API ---------------- */
// Is (x,z) inside the plate of floor f (core square or one of the wings)?
function inPlate(x, z, f) {
  if (f === 0) return Math.abs(x) <= 75 && Math.abs(z) <= 70; // podium lobby
  var t = tierOf(f), ch = M.tiers[t][2], wl = M.tiers[t][3], ww = M.tiers[t][4];
  if (Math.abs(x) <= ch && Math.abs(z) <= ch) return true;
  if (wl > 0) for (var w = 0; w < 3; w++) {
    var a = w * Math.PI * 2 / 3;
    var u = x * Math.sin(a) + z * Math.cos(a);
    var v = x * Math.cos(a) - z * Math.sin(a);
    if (u >= ch && u <= ch + wl && Math.abs(v) <= ww / 2) return true;
  }
  return false;
}
function groundHeight(x, z, yHint) {
  yHint = (yHint === undefined ? 0 : yHint);
  var best = -1;
  for (var f = 0; f <= 163; f++) {
    var y = floorY(f);
    if (y > yHint + 0.5) break;
    if (inPlate(x, z, f)) best = f;
  }
  if (best >= 0) return floorY(best);
  if (Math.abs(x) <= 75 && Math.abs(z) <= 70 && yHint >= 20) return 21; // podium roof
  return 0;
}
function setNight(night) {
  state.night = !!night;
  var target = night ? MAT.glassNight : MAT.glassDay;
  sceneGroup.traverse(function (o) {
    if (o.isMesh && (o.material === MAT.glassDay || o.material === MAT.glassNight))
      o.material = target;
  });
  anim.floodCones.forEach(function (c) { c.material.opacity = night ? 0.22 : 0.0; });
  if (anim.beacon) anim.beacon.visible = true;
}
function fountainShow(on) {
  anim.show = !!on;
  return { ok: true, show: anim.show };
}
function update(dt, player) {
  state.time += dt;
  var t = state.time;
  // ---- lift cars (10 m/s, real speed) ----
  cars.forEach(function (car) {
    if (car.moving && car.target !== null) {
      var ty = floorY(car.target);
      var dy = ty - car.y;
      var step = M.liftSpeed * dt;
      if (Math.abs(dy) <= step) {
        car.y = ty; car.floor = car.target; car.moving = false; car.target = null;
        car.doorsOpen = true;
        ensureFloor(car.floor);
      } else {
        car.y += Math.sign(dy) * step;
      }
      car.car.position.y = car.y;
    }
  });
  // ---- lift shaft doors: open only where their car is docked ----
  Object.keys(liftDoors).forEach(function (f) {
    var fl = Number(f);
    Object.keys(liftDoors[f]).forEach(function (bankId) {
      var d = liftDoors[f][bankId];
      var car = carForBank(bankId);
      var want = (car && car.floor === fl && !car.moving && car.doorsOpen) ? 1 : 0;
      if (d.target !== want) d.target = want;
      if (d.openT !== d.target) {
        d.openT += (d.target - d.openT) * Math.min(1, dt * 4);
        if (Math.abs(d.openT - d.target) < 0.01) d.openT = d.target;
        d.left.position.x = d.baseL - 0.55 * d.openT;
        d.right.position.x = d.baseR + 0.55 * d.openT;
        if (d.col) d.col.active = d.openT < 0.5;
      }
    });
  });
  // ---- PIN doors (entrance + rooms): slide panels, toggle colliders ----
  Object.keys(doors).forEach(function (id) {
    var d = doors[id];
    if (d.openT === d.target) return;
    d.openT += (d.target - d.openT) * Math.min(1, dt * 3);
    if (Math.abs(d.openT - d.target) < 0.01) d.openT = d.target;
    d.panels.forEach(function (p) {
      if (p.mode === 'wing') {
        var u = p.u + p.du * d.openT, v = p.v + p.dv * d.openT;
        p.mesh.position.set(Math.sin(p.a) * u + Math.cos(p.a) * v, p.y,
          Math.cos(p.a) * u - Math.sin(p.a) * v);
      } else {
        p.mesh.position.set(p.x + p.dx * d.openT, p.y, p.z + p.dz * d.openT);
      }
    });
    if (d.col) d.col.active = d.openT < 0.5;
  });
  // ---- fountain jets + beacon + floodlights ----
  var show = anim.show ? 1.6 : 1.0;
  anim.fountains.forEach(function (j) {
    var s = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 1.8 + j.phase));
    j.mesh.scale.y = s * show;
  });
  if (anim.beacon) anim.beacon.visible = (Math.floor(t * 1.5) % 2 === 0);
}
function counts() {
  function n(kind) {
    var c = 0;
    Rooms.all.forEach(function (r) { if (r.kind === kind) c++; });
    return c;
  }
  return {
    rooms: Rooms.all.length,
    apartments: n('apt'), hotelSuites: n('suite'),
    residences: n('res'), corporate: n('corp'),
    floors: 164, lifts: 58, liftCars: cars.length,
    heightM: M.height, tipM: M.tip, podiumLevels: 3
  };
}
function mapMarker() {
  return { name: 'Burj Khalifa', lat: state.gameLat, lng: state.gameLng,
    note: 'Real tower is in Dubai, UAE (25.1972, 55.2744). In-game location NOT ' +
      'decided yet (boss: near water).' };
}
function setGameCoords(lat, lng) {
  state.gameLat = lat; state.gameLng = lng;
  return mapMarker();
}
function debug() {
  return { cachedFloors: Object.keys(floorCache).map(Number).sort(function (a, b) { return a - b; }),
    colliders: colliders.length, doors: Object.keys(doors).length,
    liftCars: cars.map(function (c) { return { bank: c.bank, floor: c.floor, moving: c.moving }; }) };
}
var buildOpts = {}; // game options passed to init(scene, opts)
function mergeStaticMeshes() {
  sceneGroup.updateMatrixWorld(true);
  var excluded = new Set();
    cars.forEach(function (c) { if (c.car) excluded.add(c.car); });
  Object.keys(doors).forEach(function (k) {
    var d = doors[k];
    if (d.panels) d.panels.forEach(function (p) { if (p.mesh) excluded.add(p.mesh); });
  });
  anim.fountains.forEach(function (f) { excluded.add(f.mesh); });
  if (anim.beacon) excluded.add(anim.beacon);
  function isExcluded(o) {
    var p = o;
    while (p) {
      if (excluded.has(p)) return true;
      if (p.userData && p.userData.noMerge) return true;
      p = p.parent;
    }
    return false;
  }
  var byMat = new Map();
  sceneGroup.traverse(function (o) {
    if (!o.isMesh || o.isInstancedMesh) return;
    if (isExcluded(o)) return;
    var g = o.geometry;
    if (!g || !g.attributes || !g.attributes.position ||
        !g.attributes.normal || !g.attributes.uv) return;
    if (!byMat.has(o.material)) byMat.set(o.material, []);
    byMat.get(o.material).push(o);
  });
  var merged = 0, removed = 0;
  byMat.forEach(function (list, mat) {
    if (list.length < 2) return;
    var pos = [], nor = [], uv = [];
    var v = new THREE.Vector3(), nv = new THREE.Vector3();
    var nm = new THREE.Matrix3();
    for (var k = 0; k < list.length; k++) {
      var m = list[k];
      var g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
      var p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
      nm.getNormalMatrix(m.matrixWorld);
      for (var i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
        pos.push(v.x, v.y, v.z);
        nv.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
        nor.push(nv.x, nv.y, nv.z);
        uv.push(u.getX(i), u.getY(i));
      }
    }
    var mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    mg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    mg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    mg.computeBoundingSphere();
    var mm = new THREE.Mesh(mg, mat);
    mm.matrixAutoUpdate = false;
    sceneGroup.add(mm);
    list.forEach(function (m) {
      if (m.parent) m.parent.remove(m);
      if (m.geometry && m.geometry.dispose) m.geometry.dispose();
    });
    merged++; removed += list.length;
  });
  return { merged: merged, removed: removed };
}

function init(scene, opts) {
  opts = opts || {}; buildOpts = opts;
  initMaterials();
  sceneGroup = new THREE.Group(); scene.add(sceneGroup);
  buildGround();
  buildTower();
  buildPodium();
  buildEntranceDoor();
  buildLifts();
  setNight(false);
  var _mg = { merged: 0, removed: 0 };
  if (opts.merge !== false) _mg = mergeStaticMeshes();
  sceneGroup.userData.merged = _mg;
  return sceneGroup;
}

window.Burj = {
  init: init, update: update, setNight: setNight, groundHeight: groundHeight,
  counts: counts, mapMarker: mapMarker, setGameCoords: setGameCoords,
  Rooms: Rooms, Lifts: Lifts, liftGoTo: liftGoTo, carForBank: carForBank,
  Admin: Admin, tryOpen: tryOpen, openDoor: openDoor, closeDoor: closeDoor, nearestDoor: nearestDoor,
  ensureFloor: ensureFloor, fountainShow: fountainShow, debug: debug,
  floorY: floorY, floorH: floorH,
  colliders: colliders, doors: doors, version: '1.0.0'
};

})();
