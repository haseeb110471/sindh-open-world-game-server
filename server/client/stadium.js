/* ============================================================================
   Haseeb Cricket Stadium — standalone module
   SEPARATE PROJECT. Not part of the live game client yet.
   Built from the boss's decisions (voice call, 2026-12-08) in ~/MEMORY.md
   ("Taj Mahal palace project" bullet — stadium decisions).

   Boss decisions built in here:
     - name: Haseeb Cricket Stadium (حسیب کرکٹ سٹیڈیم)
     - place: Sukkur, NEAR the Taj Mahal palace (Admin House) — standing at the
       palace you can see the stadium. In this module the palace site is
       1,100 m west of the stadium centre; a Taj Mahal silhouette marks it so
       the sightline can be checked in the demo.
     - capacity: 230,000 seats — bigger than the world's largest stadium
       (Narendra Modi Stadium, Ahmedabad, 132,000).
     - facilities: EVERYTHING a real modern cricket stadium has.
     - interior: exactly like a real/original stadium — enterable, real
       interiors (dressing rooms, pavilion, stands, boxes, media centre).
     - windows: as many as wanted, no count limit.
     - LIVE MATCH RULE: whenever a player visits the stadium, a match is
       ALWAYS in progress — NPC teams play a live T20 with score,
       batting/bowling, crowd. When a match ends, the next one starts.
     - PIN ENTRY (boss order 2026-12-08 ~15:41 PKT): the SAME palace
       PIN-code system — every door (4 gates, pavilion entrance, 8 room
       doors) asks for its PIN; nobody enters without the PIN. The boss
       sets/resets all PINs from the admin site. No PIN value is invented.
     - fully grounded and solid (no walking through walls); mobile first.

   Real reference (Narendra Modi Stadium, Ahmedabad — the world's largest):
     capacity 132,000 · 63 acres · field 160 x 140 m · 76 corporate boxes ·
     4 dressing rooms · 11 pitches · 4 gates · LED ring lighting on the roof
     edge (no floodlight towers) · parking 3,000 cars + 10,000 two-wheelers ·
     55-room clubhouse, Olympic-size pool. Ours is bigger in every number.
   ============================================================================ */
(function () {
'use strict';

/* ---------------- measurements (metres, 1 unit = 1 m) ---------------- */
var M = {
  fieldRx: 85, fieldRz: 76.5,          // outfield ellipse (boundary rope)
  pitchLen: 22.12, pitchW: 3.05,       // 22 yards x 10 ft
  seatW: 0.55, rowDepth: 0.85, stepH: 0.45,
  // Bowl tiers, in "u" units: radius = 100*u (x), 90*u (z). All tiers share
  // the same ellipse ratio so the geometry and groundHeight always agree.
  tiers: [
    { name: 'T1', u0: 1.00,  u1: 1.27,  rows: 30, base: 0 },
    { name: 'T2', u0: 1.285, u1: 1.57,  rows: 32, base: 14.5 },
    { name: 'T3', u0: 1.59,  u1: 1.94,  rows: 40, base: 30 },
    { name: 'T4', u0: 1.96,  u1: 2.20,  rows: 30, base: 49 }
  ],
  roofY: 66, roofU0: 1.94, roofU1: 2.34,
  mastH: 78, mastU: 2.42,
  wallU: 2.34, wallH: 4,                // outer boundary wall
  fenceU: 1.0, fenceH: 1.1,             // field-side fence
  pavX0: -60, pavX1: 60, pavZ0: -265, pavZ1: -225, pavFloorH: 5, pavFloors: 4,
  boxes: 100, boxSeats: 25,             // corporate boxes (5 floors x 20)
  dressingRooms: 4, pitches: 11, gates: 4, floodlights: 6,
  palaceDist: 1100                      // palace site, west of the stadium
};

/* Ramanujan's ellipse circumference — the seat count is COMPUTED from the
   bowl geometry, not asserted: seats/row = circumference / seat width. */
function ellC(a, b) {
  return Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));
}
function tierSeats(t) {
  var am = 100 * (t.u0 + t.u1) / 2, bm = 90 * (t.u0 + t.u1) / 2;
  var perRow = Math.floor(ellC(am, bm) / M.seatW);
  return { perRow: perRow, total: perRow * t.rows };
}
var SEATS = 0;
M.tiers.forEach(function (t) { var s = tierSeats(t); t.perRow = s.perRow; t.seats = s.total; SEATS += s.total; });

/* ---------------- PIN doors (palace system, boss order 2026-12-08) ------- */
/* Same PIN-code system as the Taj Mahal palace (Admin House): EVERY door
   has a PIN; a door asks for its PIN when a player comes to it; nobody
   enters without the PIN. The boss sets and resets all PINs from the admin
   site (stadium-admin.html). PIN values are NEVER invented here: a door
   whose PIN is not set cannot be opened at all.
   Doors (13): 4 outer gates + pavilion entrance + 8 interior rooms
   (4 dressing rooms, corporate box 10, media centre, president's box,
   CCTV control room). The upper-floor rooms sit behind the pavilion
   entrance PIN; the dressing rooms have their own PINs like the palace
   guest rooms. Parking and the practice grounds are OUTSIDE the PIN
   perimeter (like the palace forecourt) — the PIN guards the stadium
   itself. PINs persist in localStorage ('stadium.pins.v1'); whether a
   door is open or closed is in-memory only and resets on page reload. */
var LS_PINS = 'stadium.pins.v1';
var Store = {
  state: { pins: {} },   // pins: {doorId: pin}
  load: function () {
    try {
      var raw = localStorage.getItem(LS_PINS);
      if (raw) { var s = JSON.parse(raw); if (s && s.pins) Store.state = s; }
    } catch (e) { /* fresh state */ }
    return Store.state;
  },
  save: function () {
    try { localStorage.setItem(LS_PINS, JSON.stringify(Store.state)); } catch (e) {}
  }
};
Store.load();

/* ---------------- door registry ---------------- */
var doors = [];          // {id, kind, num, label, name, pos, floor, collider, open, onOpen, onClose}
var doorsById = {};
function registerDoor(d) { doors.push(d); doorsById[d.id] = d; return d; }

/* ---------------- Admin API (called by the admin site / admin page) ---- */
var Admin = {
  listDoors: function () {
    Store.load(); // re-read: PINs may have been set on the admin page
    return doors.map(function (d) {
      return { id: d.id, kind: d.kind, num: d.num || null,
        label: d.label, name: d.name || null,
        pinSet: !!Store.state.pins[d.id] };
    });
  },
  setPin: function (doorId, pin) {
    Store.load(); // re-read first, so a write here never clobbers another page's PINs
    if (!doorsById[doorId]) return { ok: false, reason: 'unknown door' };
    pin = String(pin || '').trim();
    if (!/^[0-9]{4,8}$/.test(pin)) return { ok: false, reason: 'PIN must be 4-8 digits' };
    Store.state.pins[doorId] = pin;
    Store.save();
    return { ok: true };
  },
  resetPin: function (doorId) {
    Store.load();
    if (!doorsById[doorId]) return { ok: false, reason: 'unknown door' };
    delete Store.state.pins[doorId];
    Store.save();
    return { ok: true };
  },
  exportState: function () { Store.load(); return JSON.parse(JSON.stringify(Store.state)); },
  importState: function (s) {
    if (!s || typeof s !== 'object') return { ok: false, reason: 'bad state' };
    Store.state = { pins: s.pins || {} };
    Store.save();
    return { ok: true };
  }
};

/* ---------------- door opening rules ---------------- */
// Returns {ok, reason}. PINs are never invented: unset PIN => cannot open.
// The PIN is required for everyone, admin included — same as the palace.
function tryOpen(doorId, playerName, pin, isAdmin) {
  Store.load(); // re-read: the admin site may have set this PIN since this page loaded
  var d = doorsById[doorId];
  if (!d) return { ok: false, reason: 'unknown door' };
  if (d.open) return { ok: true, reason: 'already open' };
  var set = Store.state.pins[doorId];
  if (!set) return { ok: false, reason: 'PIN not set yet — set it from the Admin site' };
  if (String(pin || '').trim() !== set)
    return { ok: false, reason: 'Wrong PIN' };
  d.open = true;
  if (d.onOpen) d.onOpen();
  return { ok: true, reason: 'opened' };
}
function closeDoor(doorId) {
  var d = doorsById[doorId];
  if (!d || !d.open) return;
  d.open = false;
  if (d.onClose) d.onClose();
}
// Nearest CLOSED door within maxDist of (x, z). When floor is given, only
// doors on that floor match (a player on floor 0 must not trigger the
// floor-1 box door above their head).
function nearestDoor(x, z, maxDist, floor) {
  var best = null, bd = maxDist || 5;
  for (var i = 0; i < doors.length; i++) {
    var d = doors[i];
    if (d.open) continue;
    if (floor !== undefined && floor !== null && d.floor !== floor) continue;
    var dx = d.pos.x - x, dz = d.pos.z - z;
    var dist = Math.sqrt(dx * dx + dz * dz);
    if (dist < bd) { bd = dist; best = d; }
  }
  return best;
}

/* ---------------- materials ---------------- */
var MAT = {};
function canvasTex(w, h, draw) {
  var c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  var t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}
function initMaterials() {
  if (MAT.grass) return;
  // Mowed outfield: alternating light/dark green stripes.
  var grassTex = canvasTex(256, 256, function (g, w, h) {
    for (var i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? '#3f8a3a' : '#4c9a44'; g.fillRect(0, i * 32, w, 32);
    }
    for (var j = 0; j < 500; j++) {
      g.fillStyle = 'rgba(20,60,20,0.25)';
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
  });
  grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping;
  grassTex.repeat.set(10, 10);
  // Pitch clay: dry, pale, with crease lines drawn by the module.
  var clayTex = canvasTex(128, 256, function (g, w, h) {
    g.fillStyle = '#d9c49a'; g.fillRect(0, 0, w, h);
    for (var i = 0; i < 700; i++) {
      g.fillStyle = 'rgba(150,120,70,0.3)';
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
  });
  // Tier skirt: step lines + crowd dots (the stands read as full of people
  // at any distance, with zero extra geometry — the mobile-performance way).
  // One canvas row band = one seat row.
  var crowdTex = canvasTex(1024, 512, function (g, w, h) {
    var rows = 32;
    for (var r = 0; r < rows; r++) {
      var y = r * h / rows;
      g.fillStyle = r % 2 ? '#5a6a72' : '#6a7a82'; g.fillRect(0, y, w, h / rows);
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, y + h / rows - 2, w, 2);
      var cols = ['#d8443c', '#2a7ad0', '#f2c230', '#e8e8e8', '#2a9d5c',
                  '#7a4fd0', '#e07020', '#c89878', '#3a3a3a', '#ffd76a'];
      for (var i = 0; i < 130; i++) {
        g.fillStyle = cols[(Math.random() * cols.length) | 0];
        g.fillRect(Math.random() * w, y + 3 + Math.random() * (h / rows - 6), 5, 6);
      }
    }
  });
  crowdTex.wrapS = crowdTex.wrapT = THREE.RepeatWrapping;
  crowdTex.repeat.set(10, 1);
  // Concrete concourse.
  var concTex = canvasTex(256, 256, function (g, w, h) {
    g.fillStyle = '#8a8d90'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 2;
    for (var i = 0; i <= 4; i++) {
      g.beginPath(); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke();
      g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.stroke();
    }
  });
  concTex.wrapS = concTex.wrapT = THREE.RepeatWrapping;
  concTex.repeat.set(16, 16);
  // Locker doors.
  var lockerTex = canvasTex(256, 256, function (g, w, h) {
    g.fillStyle = '#2a5a8a'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#123'; g.lineWidth = 3;
    for (var i = 0; i < 8; i++) { g.strokeRect(4 + i * 31, 4, 27, h - 8); }
    g.fillStyle = '#ffd76a';
    for (var j = 0; j < 8; j++) { g.beginPath(); g.arc(17 + j * 31, h / 2, 3, 0, 7); g.fill(); }
  });
  MAT.grass = new THREE.MeshLambertMaterial({ map: grassTex, color: 0xffffff });
  MAT.grassPlain = new THREE.MeshLambertMaterial({ color: 0x4c9a44 });
  MAT.clay = new THREE.MeshLambertMaterial({ map: clayTex, color: 0xffffff });
  MAT.crowd = new THREE.MeshLambertMaterial({ map: crowdTex, color: 0xffffff });
  MAT.concrete = new THREE.MeshLambertMaterial({ map: concTex, color: 0xffffff });
  MAT.concretePlain = new THREE.MeshLambertMaterial({ color: 0x8a8d90 });
  MAT.standBase = new THREE.MeshLambertMaterial({ color: 0x3a4a55 });
  MAT.roof = new THREE.MeshLambertMaterial({ color: 0xdfe6ea });
  MAT.roofEdge = new THREE.MeshLambertMaterial({ color: 0x1a5a9a });
  MAT.led = new THREE.MeshLambertMaterial({ color: 0x111111, emissive: 0x66bbff });
  MAT.flood = new THREE.MeshLambertMaterial({ color: 0xeeeeee, emissive: 0xffffcc });
  MAT.asphalt = new THREE.MeshLambertMaterial({ color: 0x1c1c1e });
  MAT.white = new THREE.MeshLambertMaterial({ color: 0xf8f8f8 });
  MAT.line = new THREE.MeshLambertMaterial({ color: 0xffffff });
  MAT.wood = new THREE.MeshLambertMaterial({ color: 0x5a3418 });
  MAT.woodDark = new THREE.MeshLambertMaterial({ color: 0x3a2110 });
  MAT.glass = new THREE.MeshLambertMaterial({ color: 0x9fd4e8, emissive: 0x113344 });
  MAT.glassDark = new THREE.MeshLambertMaterial({ color: 0x3a6a8a, emissive: 0x0a2233 });
  MAT.green = new THREE.MeshLambertMaterial({ color: 0x1a7a3a });
  MAT.red = new THREE.MeshLambertMaterial({ color: 0xb02020 });
  MAT.gold = new THREE.MeshLambertMaterial({ color: 0xd4af37, emissive: 0x442200 });
  MAT.locker = new THREE.MeshLambertMaterial({ map: lockerTex, color: 0xffffff });
  MAT.benchWood = new THREE.MeshLambertMaterial({ color: 0x8a6a3a });
  MAT.tv = new THREE.MeshLambertMaterial({ color: 0x0a0a0a, emissive: 0x224466 });
  MAT.net = new THREE.MeshLambertMaterial({ color: 0x222222, transparent: true, opacity: 0.35 });
  MAT.chand = new THREE.MeshLambertMaterial({ color: 0xffe9a8, emissive: 0xaa7722 });
}

/* ---------------- small geometry helpers ---------------- */
var colliders = [];   // {x0,z0,x1,z1,y0,y1} — blocks the walking player
function addCollider(x0, z0, x1, z1, y0, y1) {
  var c = { x0: Math.min(x0, x1), z0: Math.min(z0, z1),
            x1: Math.max(x0, x1), z1: Math.max(z0, z1),
            y0: y0 === undefined ? 0 : y0, y1: y1 === undefined ? 60 : y1 };
  colliders.push(c); return c;
}
// Curved-wall colliders: dotted 1.4 m squares every ~2 m along the ellipse.
// (A chord AABB would be fat at the diagonals and block a wide band.)
function ringColliders(u, y0, y1, gapDegs, gapHalfDeg) {
  var C = ellC(100 * u, 90 * u);
  var n = Math.floor(C / 2);
  for (var i = 0; i < n; i++) {
    var a = i * Math.PI * 2 / n;
    var deg = ((a * 180 / Math.PI) % 360 + 360) % 360;
    var nearGap = gapDegs.some(function (gd) {
      var d = Math.abs(deg - gd); return d < gapHalfDeg || d > 360 - gapHalfDeg;
    });
    if (nearGap) continue;
    var x = Math.cos(a) * 100 * u, z = Math.sin(a) * 90 * u;
    addCollider(x - 0.7, z - 0.7, x + 0.7, z + 0.7, y0, y1);
  }
}
var sceneGroup = null;
function box(w, h, d, mat, x, y, z, parent) {
  var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); (parent || sceneGroup).add(m); return m;
}
function cyl(rt, rb, h, mat, x, y, z, parent, seg) {
  var m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 20), mat);
  m.position.set(x, y, z); (parent || sceneGroup).add(m); return m;
}
function sph(r, mat, x, y, z, parent, ws, hs) {
  var m = new THREE.Mesh(new THREE.SphereGeometry(r, ws || 20, hs || 14), mat);
  m.position.set(x, y, z); (parent || sceneGroup).add(m); return m;
}
function textTexture(text, w, h, opts) {
  opts = opts || {};
  return canvasTex(w, h, function (g) {
    g.fillStyle = opts.bg || '#1a5a9a'; g.fillRect(0, 0, w, h);
    if (opts.border) { g.strokeStyle = opts.border; g.lineWidth = 10; g.strokeRect(8, 8, w - 16, h - 16); }
    g.fillStyle = opts.fg || '#ffffff';
    g.font = 'bold ' + (opts.font || Math.floor(h * 0.52)) + 'px Georgia, serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 4);
  });
}
function textPlane(text, w, h, opts) {
  var t = textTexture(text, 1024, Math.max(64, Math.round(1024 * h / w)), opts);
  var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshLambertMaterial({ map: t, transparent: false }));
  return m;
}

/* ---------------- ground height (terrain function) ---------------- */
// Normalised bowl radius: u = 1 at the T1 inner edge (field side).
function uOf(x, z) {
  return Math.sqrt((x / 100) * (x / 100) + (z / 90) * (z / 90));
}
function inPav(x, z) {
  return x >= M.pavX0 && x <= M.pavX1 && z >= M.pavZ0 && z <= M.pavZ1;
}
// Vomitory stairs: 4 diagonal ramps per tier transition (T1->T2, T2->T3,
// T3->T4). Each ramp is a rectangle in x/z; progress runs outward.
var STAIRS = [];
(function () {
  var diags = [Math.PI / 4, 3 * Math.PI / 4, 5 * Math.PI / 4, 7 * Math.PI / 4];
  var trans = [
    { u0: 1.24, u1: 1.31, h0: 12.6, h1: 14.5 },
    { u0: 1.54, u1: 1.62, h0: 28.0, h1: 30.0 },
    { u0: 1.91, u1: 1.99, h0: 47.1, h1: 49.0 }
  ];
  diags.forEach(function (a) {
    trans.forEach(function (t) {
      var um = (t.u0 + t.u1) / 2;
      var cx = Math.cos(a) * 100 * um, cz = Math.sin(a) * 90 * um;
      var radial = { x: Math.cos(a), z: Math.sin(a) * 0.9 };
      var rl = Math.hypot(radial.x, radial.z);
      radial.x /= rl; radial.z /= rl;
      var tang = { x: -radial.z, z: radial.x };
      STAIRS.push({ cx: cx, cz: cz, radial: radial, tang: tang,
                    halfLen: 4.5, halfWid: 2.2,
                    u0: t.u0, u1: t.u1, h0: t.h0, h1: t.h1 });
    });
  });
})();
// Pavilion stairs: east + west flights, ground -> floor 1 -> 2 -> 3.
// Progress runs along +x on the east flight, -x on the west flight.
var PAV_STAIRS = [
  { x0: 52, x1: 60, z0: -258, z1: -254, dir: 1 },
  { x0: -60, x1: -52, z0: -258, z1: -254, dir: -1 }
];
function stairProgress(x, z) {
  for (var i = 0; i < STAIRS.length; i++) {
    var s = STAIRS[i];
    var dx = x - s.cx, dz = z - s.cz;
    var along = dx * s.radial.x + dz * s.radial.z;
    var across = dx * s.tang.x + dz * s.tang.z;
    if (Math.abs(along) <= s.halfLen && Math.abs(across) <= s.halfWid)
      return { p: (along + s.halfLen) / (2 * s.halfLen),
               h0: s.h0, h1: s.h1, kind: 'bowl' };
  }
  return null;
}
function pavStairProgress(x, z) {
  for (var i = 0; i < PAV_STAIRS.length; i++) {
    var s = PAV_STAIRS[i];
    if (x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1)
      return { p: s.dir > 0 ? (x - s.x0) / (s.x1 - s.x0) : (s.x1 - x) / (s.x1 - s.x0),
               kind: 'pav' };
  }
  return null;
}
// Vomitory ramps: 4 open ramps at the cardinals, from the outer gate (y=0)
// up to Tier 2's base (y=14.5), passing UNDER the stands. Without them the
// bowl is a closed ring and nobody could reach the seats or the field.
function rampHeight(x, z) {
  if (Math.abs(x) <= 3 && z >= 115.65 && z <= 210.6) return 14.5 * (210.6 - z) / 94.95;
  if (Math.abs(x) <= 3 && z >= -210.6 && z <= -115.65) return 14.5 * (z + 210.6) / 94.95;
  if (Math.abs(z) <= 3 && x >= 128.5 && x <= 234) return 14.5 * (234 - x) / 105.5;
  if (Math.abs(z) <= 3 && x >= -234 && x <= -128.5) return 14.5 * (x + 234) / 105.5;
  return -1;
}
function groundHeight(x, z, floor) {
  floor = floor || 0;
  if (inPav(x, z)) {
    var ps = pavStairProgress(x, z);
    if (ps && floor < M.pavFloors - 1) return floor * M.pavFloorH + ps.p * M.pavFloorH;
    return floor * M.pavFloorH;
  }
  var rh = rampHeight(x, z);
  if (rh >= 0) return rh;
  var st = stairProgress(x, z);
  if (st) return st.h0 + (st.h1 - st.h0) * st.p;
  var u = uOf(x, z);
  if (u < 1.0) return 0;                       // the field
  for (var i = 0; i < M.tiers.length; i++) {
    var t = M.tiers[i];
    if (u >= t.u0 && u <= t.u1)
      return t.base + (u - t.u0) / (t.u1 - t.u0) * t.rows * M.stepH;
    if (i < M.tiers.length - 1 && u > t.u1 && u < M.tiers[i + 1].u0)
      return M.tiers[i + 1].base;              // concourse ring between tiers
  }
  return 0;                                    // outside the bowl
}

/* ---------------- vomitory ramps (circulation fix) ---------------- */
// 4 open ramps at the cardinals, from the outer gate (y=0) up to Tier 2's
// base (y=14.5), passing under the stands. Without them the bowl is a
// closed ring: a spectator entering a gate reaches the concourse and faces
// a 49 m cliff with no way to the seats or the field. Sloped floor + side
// walls + mouth frame + sign. Side-wall colliders are split into 3 bands
// that follow the ramp height, so they never block a tier walker walking
// beside the ramp at a lower height.
function buildRamps() {
  var R = [
    { name: 'South', wx: 0, wz: 163.125, len: 94.95, rotX: 0.1527, rotZ: 0,
      side: 'x', lo: 115.65, hi: 210.6, mouth: 210.6, sry: 0 },
    { name: 'North', wx: 0, wz: -163.125, len: 94.95, rotX: -0.1527, rotZ: 0,
      side: 'x', lo: -210.6, hi: -115.65, mouth: -210.6, sry: Math.PI },
    { name: 'East', wx: 181.25, wz: 0, len: 105.5, rotX: 0, rotZ: -0.1365,
      side: 'z', lo: 128.5, hi: 234, mouth: 234, sry: Math.PI / 2 },
    { name: 'West', wx: -181.25, wz: 0, len: 105.5, rotX: 0, rotZ: 0.1365,
      side: 'z', lo: -234, hi: -128.5, mouth: -234, sry: -Math.PI / 2 }
  ];
  R.forEach(function (r) {
    var floor, wallA, wallB;
    if (r.side === 'x') {
      floor = box(6, 0.3, r.len, MAT.concretePlain, r.wx, 7.25, r.wz);
      floor.rotation.x = r.rotX;
      wallA = box(0.4, 3, r.len, MAT.concretePlain, r.wx - 3.2, 8.75, r.wz);
      wallA.rotation.x = r.rotX;
      wallB = box(0.4, 3, r.len, MAT.concretePlain, r.wx + 3.2, 8.75, r.wz);
      wallB.rotation.x = r.rotX;
    } else {
      floor = box(r.len, 0.3, 6, MAT.concretePlain, r.wx, 7.25, r.wz);
      floor.rotation.z = r.rotZ;
      wallA = box(r.len, 3, 0.4, MAT.concretePlain, r.wx, 8.75, r.wz - 3.2);
      wallA.rotation.z = r.rotZ;
      wallB = box(r.len, 3, 0.4, MAT.concretePlain, r.wx, 8.75, r.wz + 3.2);
      wallB.rotation.z = r.rotZ;
    }
    // side-wall colliders: 3 bands following the ramp height
    for (var b = 0; b < 3; b++) {
      var b0 = r.lo + (r.hi - r.lo) * b / 3, b1 = r.lo + (r.hi - r.lo) * (b + 1) / 3;
      var h0, h1;
      if (r.side === 'x') {
        h0 = rampHeight(r.wx, b0); h1 = rampHeight(r.wx, b1);
        var y0 = Math.min(h0, h1), y1 = Math.max(h0, h1) + 3.5;
        addCollider(r.wx - 3.4, b0, r.wx - 3.0, b1, y0, y1);
        addCollider(r.wx + 3.0, b0, r.wx + 3.4, b1, y0, y1);
      } else {
        h0 = rampHeight(b0, r.wz); h1 = rampHeight(b1, r.wz);
        var y0b = Math.min(h0, h1), y1b = Math.max(h0, h1) + 3.5;
        addCollider(b0, r.wz - 3.4, b1, r.wz - 3.0, y0b, y1b);
        addCollider(b0, r.wz + 3.0, b1, r.wz + 3.4, y0b, y1b);
      }
    }
    // mouth frame + sign at the outer end (by the gate)
    if (r.side === 'x') {
      box(0.6, 3.5, 0.6, MAT.standBase, r.wx - 3.2, 1.75, r.mouth);
      box(0.6, 3.5, 0.6, MAT.standBase, r.wx + 3.2, 1.75, r.mouth);
      box(7, 0.8, 0.8, MAT.standBase, r.wx, 3.6, r.mouth);
      var s = textPlane('VOMITORY', 6, 1.2, { bg: '#12351f', fg: '#ffffff', font: 130 });
      s.position.set(r.wx, 7.2, r.mouth); s.rotation.y = r.sry; sceneGroup.add(s);
    } else {
      box(0.6, 3.5, 0.6, MAT.standBase, r.mouth, 1.75, r.wz - 3.2);
      box(0.6, 3.5, 0.6, MAT.standBase, r.mouth, 1.75, r.wz + 3.2);
      box(0.8, 0.8, 7, MAT.standBase, r.mouth, 3.6, r.wz);
      var s2 = textPlane('VOMITORY', 6, 1.2, { bg: '#12351f', fg: '#ffffff', font: 130 });
      s2.position.set(r.mouth, 7.2, r.wz); s2.rotation.y = r.sry; sceneGroup.add(s2);
    }
  });
}

/* ---------------- exterior: ground, roads, field ---------------- */
var anim = { crowd: null, crowdBase: [], ball: null, screens: [], ledRing: null,
             floodPanels: [], flags: [], players: null, stumps: [] };
var screenCanvases = [];

function buildGround() {
  var g = new THREE.Mesh(new THREE.PlaneGeometry(3600, 3600),
    new THREE.MeshLambertMaterial({ color: 0x6a8a4a }));
  g.rotation.x = -Math.PI / 2; g.position.set(0, -0.05, 0); sceneGroup.add(g);
  // Indus river far to the west (the palace sits on its bank)
  var river = new THREE.Mesh(new THREE.PlaneGeometry(180, 3600),
    new THREE.MeshLambertMaterial({ color: 0x2a6ea6 }));
  river.rotation.x = -Math.PI / 2; river.position.set(-1250, 0.02, 0); sceneGroup.add(river);
  // approach roads (black asphalt, like the game)
  function road(w, l, x, z, rotY) {
    var r = new THREE.Mesh(new THREE.PlaneGeometry(w, l), MAT.asphalt);
    r.rotation.x = -Math.PI / 2; r.rotation.z = rotY || 0;
    r.position.set(x, 0.02, z); sceneGroup.add(r);
    var line = new THREE.Mesh(new THREE.PlaneGeometry(0.3, l), MAT.line);
    line.rotation.x = -Math.PI / 2; line.rotation.z = rotY || 0;
    line.position.set(x, 0.04, z); sceneGroup.add(line);
  }
  road(14, 420, 0, 470, 0);            // main approach from the south
  road(10, 900, -700, 0, Math.PI / 2); // road west to the palace
  // ring road around the complex
  var ring = new THREE.Mesh(new THREE.RingGeometry(238, 250, 64),
    MAT.asphalt);
  ring.rotation.x = -Math.PI / 2; ring.position.set(0, 0.02, 0);
  ring.scale.set(1, 0.9, 1); sceneGroup.add(ring);
}

// Elliptical ring (flat) — used for boundary rope, concourses, roof.
function ellRing(rIn, rOut, mat, y, seg) {
  var g = new THREE.RingGeometry(rIn, rOut, seg || 96);
  var m = new THREE.Mesh(g, mat);
  m.rotation.x = -Math.PI / 2; m.position.y = y;
  m.scale.set(1, 0.9, 1); sceneGroup.add(m); return m;
}

function buildField() {
  // outfield ellipse
  var f = new THREE.Mesh(new THREE.CircleGeometry(1, 96), MAT.grass);
  f.rotation.x = -Math.PI / 2; f.scale.set(M.fieldRx, M.fieldRz, 1);
  f.position.y = 0.05; sceneGroup.add(f);
  // boundary rope (white line ellipse)
  ellRing(83.5, 85, MAT.line, 0.07);
  // the square: 11 pitches side by side (like Narendra Modi Stadium)
  for (var i = 0; i < M.pitches; i++) {
    var px = -25 + i * 5;
    var p = new THREE.Mesh(new THREE.PlaneGeometry(M.pitchW, M.pitchLen), MAT.clay);
    p.rotation.x = -Math.PI / 2; p.rotation.z = Math.PI / 2;
    p.position.set(px, 0.06, 0); sceneGroup.add(p);
  }
  // creases + stumps on the main (centre) pitch, pitch along the X axis
  var W = M.pitchLen / 2;
  [-W, W].forEach(function (cx) {
    var crease = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 3.66), MAT.line);
    crease.rotation.x = -Math.PI / 2; crease.position.set(cx, 0.08, 0); sceneGroup.add(crease);
    var pop = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 3.66), MAT.line);
    pop.rotation.x = -Math.PI / 2; pop.position.set(cx + (cx < 0 ? 1.22 : -1.22), 0.08, 0); sceneGroup.add(pop);
    for (var s = -1; s <= 1; s++) {
      var stump = cyl(0.035, 0.035, 0.71, MAT.white, cx, 0.4, s * 0.11, sceneGroup, 8);
      anim.stumps.push(stump);
    }
  });
  // sight screens behind both ends (white, 5 m high)
  [-1, 1].forEach(function (d) {
    box(0.3, 5, 8, MAT.white, d * (W + 22), 2.5, 0);
    addCollider(d * (W + 22) - 0.5, -4.5, d * (W + 22) + 0.5, 4.5, 0, 5);
  });
  // field-side fence (low wall at u = 1.0) with 4 gates at N/E/S/W
  var fenceSegs = 40;
  for (var i = 0; i < fenceSegs; i++) {
    var a0 = i * Math.PI * 2 / fenceSegs, a1 = (i + 1) * Math.PI * 2 / fenceSegs;
    var am = (a0 + a1) / 2;
    var deg = ((am * 180 / Math.PI) % 360 + 360) % 360;
    var nearGate = [0, 90, 180, 270].some(function (gd) {
      var d = Math.abs(deg - gd); return d < 7 || d > 353;
    });
    if (nearGate) continue;
    var r0 = 100, r1 = 100;
    var x0 = Math.cos(a0) * r0, z0 = Math.sin(a0) * 90;
    var x1 = Math.cos(a1) * r1, z1 = Math.sin(a1) * 90;
    var mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    var len = Math.hypot(x1 - x0, z1 - z0);
    var seg = box(len + 0.3, M.fenceH, 0.35, MAT.standBase, mx, M.fenceH / 2, mz);
    seg.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
  }
  // fence colliders: dotted 1.4 m squares along the arc (a chord AABB would
  // be fat at the diagonals and block a wide band). Gaps at the 4 gates.
  ringColliders(M.fenceU, 0, M.fenceH, [0, 90, 180, 270], 7);
  // gate signs on the fence
  var gateNames = [['North Gate — Players', 0, -100], ['East Gate — Public', 100, 0],
                   ['South Gate — Public', 0, 100], ['West Gate — VIP', -100, 0]];
  gateNames.forEach(function (gn) {
    var s = textPlane(gn[0], 16, 2, { bg: '#1a5a9a', fg: '#ffffff', font: 110 });
    s.position.set(gn[1], 3.2, gn[2]);
    s.rotation.y = Math.atan2(-gn[1], -gn[2]); sceneGroup.add(s);
  });
}

/* ---------------- PIN gate barriers ---------------- */
// Point on the outer wall ellipse at an angle in degrees
// (0 = east, 90 = south, 180 = west, 270 = north).
function wallPoint(deg) {
  var a = deg * Math.PI / 180;
  return { x: Math.cos(a) * 100 * M.wallU, z: Math.sin(a) * 90 * M.wallU };
}
// Dotted 1.4 m colliders every ~2 m along an ellipse arc (same pattern as
// ringColliders, but for one arc range only — used for the gate wings).
function arcColliders(u, y0, y1, deg0, deg1) {
  var C = ellC(100 * u, 90 * u);
  var arcLen = C * (deg1 - deg0) / 360;
  var n = Math.max(2, Math.round(arcLen / 2));
  for (var i = 0; i <= n; i++) {
    var deg = deg0 + (deg1 - deg0) * i / n;
    var a = deg * Math.PI / 180;
    var x = Math.cos(a) * 100 * u, z = Math.sin(a) * 90 * u;
    addCollider(x - 0.7, z - 0.7, x + 0.7, z + 0.7, y0, y1);
  }
}
// PIN gate barrier: fills one wall gap (the wall loop leaves ±11.25 deg
// open at each cardinal) with wing walls and a 6 m sliding gate panel.
// The panel only opens with the gate's PIN (palace system) — without it
// the gap is fully blocked: wings + panel + pillars leave no way in.
function buildGateBarrier(cardDeg, num, label) {
  var a = cardDeg * Math.PI / 180;
  var cx = Math.cos(a) * 100 * M.wallU, cz = Math.sin(a) * 90 * M.wallU;
  // tangent (along the wall) and radial (outward) unit vectors
  var tx = -Math.sin(a), tz = Math.cos(a) * 0.9;
  var tl = Math.hypot(tx, tz); tx /= tl; tz /= tl;
  var rx = Math.cos(a), rz = Math.sin(a) * 0.9;
  var rl = Math.hypot(rx, rz); rx /= rl; rz /= rl;
  // wing walls: gap edge (±11.25 deg) to passage edge (±0.8 deg)
  [[cardDeg - 11.25, cardDeg - 0.8], [cardDeg + 0.8, cardDeg + 11.25]].forEach(function (w) {
    var p0 = wallPoint(w[0]), p1 = wallPoint(w[1]);
    var mx = (p0.x + p1.x) / 2, mz = (p0.z + p1.z) / 2;
    var len = Math.hypot(p1.x - p0.x, p1.z - p0.z);
    var seg = box(len + 0.4, M.wallH, 0.8, MAT.standBase, mx, M.wallH / 2, mz);
    seg.rotation.y = -Math.atan2(p1.z - p0.z, p1.x - p0.x);
    arcColliders(M.wallU, 0, M.wallH, w[0], w[1]);
  });
  // pillars at the passage edges
  [-3.4, 3.4].forEach(function (off) {
    box(1.2, 6, 1.2, MAT.roofEdge, cx + tx * off, 3, cz + tz * off);
  });
  // sliding gate panel (closed = passage blocked) + red stripe
  var pg = new THREE.Group(); pg.userData.noMerge = true;
  pg.position.set(cx, 0, cz);
  pg.rotation.y = Math.atan2(-tz, tx);
  sceneGroup.add(pg);
  box(6, 4, 0.4, MAT.standBase, 0, 2, 0, pg);
  box(6, 0.5, 0.45, MAT.red, 0, 3.8, 0, pg);
  var hw = 3 * Math.abs(tx) + 0.3 * Math.abs(rx);
  var hd = 3 * Math.abs(tz) + 0.3 * Math.abs(rz);
  var col = addCollider(cx - hw, cz - hd, cx + hw, cz + hd, 0, 4);
  // signs, facing outward
  var sry = Math.atan2(rx, rz);
  var s = textPlane(label, 12, 1.8, { bg: '#1a5a9a', fg: '#ffffff', font: 110 });
  s.position.set(cx, 5.6, cz); s.rotation.y = sry; sceneGroup.add(s);
  var ps = textPlane('PIN REQUIRED', 8, 1.4, { bg: '#5a0e14', fg: '#ffd76a', font: 120 });
  ps.position.set(cx, 4.2, cz); ps.rotation.y = sry; sceneGroup.add(ps);
  registerDoor({
    id: 'gate-' + num, kind: 'gate', num: num, label: label, name: null,
    pos: { x: cx, z: cz }, floor: 0, collider: col, open: false,
    onOpen: function () {
      pg.position.set(cx + tx * 6.5, 0, cz + tz * 6.5);
      col.active = false;
    },
    onClose: function () {
      pg.position.set(cx, 0, cz);
      col.active = true;
    }
  });
}

/* ---------------- the bowl ---------------- */
function buildBowl() {
  // tier skirts: scaled open cylinders with the crowd/step texture
  M.tiers.forEach(function (t) {
    var h = t.rows * M.stepH;
    var geo = new THREE.CylinderGeometry(100 * t.u1, 100 * t.u0, h, 96, 1, true);
    var m = new THREE.Mesh(geo, MAT.crowd);
    m.scale.set(1, 1, 0.9);
    m.position.set(0, t.base + h / 2, 0);
    sceneGroup.add(m);
    // solid base ring under each tier (so you never see through the bowl).
    // For T2/T3/T4 the ring is built as 4 arc segments with gaps at the
    // cardinals, so the vomitory ramps pass through instead of clipping
    // through the ring. (Cylinder theta: 0 = +z/south, 90 = +x/east.)
    if (t.base > 1) {
      for (var k = 0; k < 4; k++) {
        var arc = new THREE.Mesh(
          new THREE.CylinderGeometry(100 * t.u0 + 0.5, 100 * t.u0 + 0.5, t.base, 24, 1, true,
            (k * 90 + 3) * Math.PI / 180, 84 * Math.PI / 180),
          MAT.standBase);
        arc.scale.set(1, 1, 0.9);
        arc.position.set(0, t.base / 2, 0);
        sceneGroup.add(arc);
      }
    } else {
      var skirt = new THREE.Mesh(
        new THREE.CylinderGeometry(100 * t.u0 + 0.5, 100 * t.u0 + 0.5, t.base || 0.5, 96, 1, true),
        MAT.standBase);
      skirt.scale.set(1, 1, 0.9);
      skirt.position.set(0, (t.base || 0.5) / 2, 0);
      sceneGroup.add(skirt);
    }
  });
  // real step treads on the lowest 3 rows of T1 (walkable, genuinely stepped)
  for (var r = 0; r < 3; r++) {
    var uIn = 1.0 + r * 0.0085, uOut = uIn + 0.0085;
    var tread = new THREE.Mesh(new THREE.RingGeometry(100 * uIn, 100 * uOut, 96), MAT.concretePlain);
    tread.rotation.x = -Math.PI / 2; tread.scale.set(1, 0.9, 1);
    tread.position.y = 0.06 + r * M.stepH; sceneGroup.add(tread);
  }
  // concourse rings between tiers (flat, walkable, with stalls on T2)
  ellRing(100 * 1.27, 100 * 1.285, MAT.concrete, 14.5);
  ellRing(100 * 1.57, 100 * 1.59, MAT.concrete, 30);
  ellRing(100 * 1.94, 100 * 1.96, MAT.concrete, 49);
  // vomitory stair ramps (the diagonal stairs) — visible ramps
  STAIRS.forEach(function (s) {
    var len = 9, wid = 4.4;
    var ramp = box(len, 0.3, wid, MAT.concretePlain,
      s.cx, (s.h0 + s.h1) / 2, s.cz);
    ramp.rotateY(-Math.atan2(s.radial.z, s.radial.x));
    ramp.rotateZ(Math.atan2(s.h1 - s.h0, len));
  });
  // outer boundary wall (4 m) with 4 gates — 32 chord segments, gaps at gates
  var wallSegs = 32;
  for (var i = 0; i < wallSegs; i++) {
    var a0 = i * Math.PI * 2 / wallSegs, a1 = (i + 1) * Math.PI * 2 / wallSegs;
    var am = (a0 + a1) / 2;
    var deg = ((am * 180 / Math.PI) % 360 + 360) % 360;
    var nearGate = [0, 90, 180, 270].some(function (gd) {
      var d = Math.abs(deg - gd); return d < 9 || d > 351;
    });
    var x0 = Math.cos(a0) * 100 * M.wallU, z0 = Math.sin(a0) * 90 * M.wallU;
    var x1 = Math.cos(a1) * 100 * M.wallU, z1 = Math.sin(a1) * 90 * M.wallU;
    var mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    var len = Math.hypot(x1 - x0, z1 - z0);
    if (nearGate) {
      // gate opening: no wall here — the PIN gate barrier (wing walls +
      // sliding gate panel) is built by buildGateBarrier() below.
      continue;
    }
    var seg = box(len + 0.4, M.wallH, 1, MAT.standBase, mx, M.wallH / 2, mz);
    seg.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
  }
  // PIN gates at the 4 cardinals (gate names not set yet — the boss will
  // give them; the labels below are the working names).
  buildGateBarrier(90, 1, 'GATE 1 — PUBLIC');
  buildGateBarrier(0, 2, 'GATE 2 — PUBLIC');
  buildGateBarrier(180, 3, 'GATE 3 — VIP');
  buildGateBarrier(270, 4, 'GATE 4 — PLAYERS');
  // outer-wall colliders: dotted squares along the arc (see fence note).
  ringColliders(M.wallU, 0, M.wallH, [0, 90, 180, 270], 9);
  // roof ring over the top tier + LED ring on its inner edge (Narendra Modi
  // style: LED lights on the roof edge, no floodlight towers — we keep both)
  var roof = new THREE.Mesh(new THREE.RingGeometry(100 * M.roofU0, 100 * M.roofU1, 96), MAT.roof);
  roof.rotation.x = -Math.PI / 2; roof.scale.set(1, 0.9, 1);
  roof.position.y = M.roofY; sceneGroup.add(roof);
  var led = new THREE.Mesh(new THREE.CylinderGeometry(100 * M.roofU0, 100 * M.roofU0, 1.2, 96, 1, true), MAT.led);
  led.scale.set(1, 1, 0.9); led.position.y = M.roofY - 0.4; sceneGroup.add(led);
  anim.ledRing = led;
  // roof support columns
  for (var c = 0; c < 8; c++) {
    var a = c * Math.PI / 4 + Math.PI / 8;
    var cx = Math.cos(a) * 100 * 2.28, cz = Math.sin(a) * 90 * 2.28;
    cyl(1.1, 1.4, M.roofY, MAT.standBase, cx, M.roofY / 2, cz);
    addCollider(cx - 1.5, cz - 1.5, cx + 1.5, cz + 1.5, 0, M.roofY);
  }
  // floodlight masts (6) with lamp panels — angled off the cardinals so
  // no mast stands on a vomitory ramp (ramps run at 0/90/180/270 deg)
  for (var f = 0; f < M.floodlights; f++) {
    var fa = f * Math.PI / 3 + Math.PI / 4;
    var fx = Math.cos(fa) * 100 * M.mastU, fz = Math.sin(fa) * 90 * M.mastU;
    cyl(0.9, 1.5, M.mastH, MAT.standBase, fx, M.mastH / 2, fz);
    var panel = box(10, 4, 0.8, MAT.flood, fx, M.mastH - 2, fz);
    panel.rotation.y = -fa + Math.PI / 2;
    anim.floodPanels.push(panel);
    addCollider(fx - 1.8, fz - 1.8, fx + 1.8, fz + 1.8, 0, M.mastH);
  }
  // big name sign on the roof (south face)
  var sign = textPlane('HASEEB CRICKET STADIUM', 60, 6,
    { bg: '#1a5a9a', fg: '#ffd76a', font: 120 });
  sign.position.set(0, M.roofY + 2, 100 * M.roofU1 * 0.9 + 2);
  sceneGroup.add(sign);
  // near crowd: 2,000 instanced spectators in the lower tier (they bob on
  // boundaries and wickets). The rest of the crowd is the tier texture.
  buildCrowd();
}

function buildCrowd() {
  var N = 2000;
  var geo = new THREE.BoxGeometry(0.42, 1.0, 0.42);
  var mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  var inst = new THREE.InstancedMesh(geo, mat, N);
  inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  var dummy = new THREE.Object3D();
  var cols = [0xd8443c, 0x2a7ad0, 0xf2c230, 0xe8e8e8, 0x2a9d5c,
              0x7a4fd0, 0xe07020, 0xc89878, 0x3a3a3a, 0x1a7a3a];
  var col = new THREE.Color();
  anim.crowdBase = [];
  for (var i = 0; i < N; i++) {
    var a = Math.random() * Math.PI * 2;
    var u = 1.02 + Math.random() * 0.22;
    var x = Math.cos(a) * 100 * u, z = Math.sin(a) * 90 * u;
    var y = groundHeight(x, z, 0) + 0.5;
    dummy.position.set(x, y, z);
    dummy.rotation.y = Math.atan2(-x, -z);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    col.setHex(cols[(Math.random() * cols.length) | 0]);
    inst.setColorAt(i, col);
    anim.crowdBase.push({ x: x, y: y, z: z, a: a, ph: Math.random() * 6.28 });
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  sceneGroup.add(inst);
  anim.crowd = inst;
  anim.wave = 0; // crowd wave energy, 0..1
}

/* ---------------- scoreboard screens ---------------- */
function makeScreen(x, y, z, rotY) {
  var cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512;
  var tex = new THREE.CanvasTexture(cv);
  var m = new THREE.Mesh(new THREE.PlaneGeometry(26, 13),
    new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex }));
  m.position.set(x, y, z); m.rotation.y = rotY; sceneGroup.add(m);
  // frame + support
  box(27, 1, 1, MAT.standBase, x, y - 7, z);
  var sc = { canvas: cv, ctx: cv.getContext('2d'), tex: tex };
  screenCanvases.push(sc);
  anim.screens.push(sc);
  return sc;
}
function drawScreens() {
  var s = Match.scoreText();
  screenCanvases.forEach(function (sc) {
    var g = sc.ctx, W = 1024, H = 512;
    g.fillStyle = '#0a1a2a'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#1a5a9a'; g.fillRect(0, 0, W, 90);
    g.fillStyle = '#ffd76a'; g.font = 'bold 52px Georgia';
    g.textAlign = 'center'; g.fillText('HASEEB CRICKET STADIUM', W / 2, 62);
    g.fillStyle = '#ff5544'; g.font = 'bold 44px Georgia';
    g.textAlign = 'left'; g.fillText('● LIVE', 30, 160);
    g.fillStyle = '#ffffff'; g.font = 'bold 64px Georgia';
    g.fillText(s.line1, 30, 250);
    g.font = '44px Georgia'; g.fillStyle = '#cfe0ff';
    g.fillText(s.line2, 30, 320);
    g.fillText(s.line3, 30, 385);
    g.fillStyle = '#ffd76a'; g.font = 'bold 40px Georgia';
    g.fillText(s.line4, 30, 460);
    sc.tex.needsUpdate = true;
  });
}

/* ---------------- pavilion (north side, 4 floors) ---------------- */
var lifts = []; // {x, z, floor} landing positions, one per floor
function buildPavilion() {
  var x0 = M.pavX0, x1 = M.pavX1, z0 = M.pavZ0, z1 = M.pavZ1;
  var W = x1 - x0, D = z1 - z0, H = M.pavFloors * M.pavFloorH;
  var cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  // shell: floor slabs + roof + side/back walls (south face is glass boxes).
  // Slabs leave a real opening over each stairwell (east x 52..60, west
  // x -60..-52, z -258..-254), so the stairs genuinely connect the floors.
  for (var f = 0; f <= M.pavFloors; f++) {
    box(104, 0.5, D, MAT.concretePlain, 0, f * M.pavFloorH, cz);
    box(8, 0.5, 7, MAT.concretePlain, 56, f * M.pavFloorH, -261.5);
    box(8, 0.5, 29, MAT.concretePlain, 56, f * M.pavFloorH, -239.5);
    box(8, 0.5, 7, MAT.concretePlain, -56, f * M.pavFloorH, -261.5);
    box(8, 0.5, 29, MAT.concretePlain, -56, f * M.pavFloorH, -239.5);
  }
  box(W + 1, 0.6, D + 1, MAT.roof, cx, H + 0.3, cz);          // roof
  box(W, H, 0.8, MAT.concretePlain, cx, H / 2, z0);          // north wall
  box(0.8, H, D, MAT.concretePlain, x0, H / 2, cz);          // west wall
  box(0.8, H, D, MAT.concretePlain, x1, H / 2, cz);          // east wall
  // colliders: outer walls
  addCollider(x0 - 0.8, z0 - 0.8, x1 + 0.8, z0, 0, H);
  addCollider(x0 - 0.8, z0, x0, z1, 0, H);
  addCollider(x1, z0, x1 + 0.8, z1, 0, H);
  // south wall (ground floor): two segments + lintel, leaving the entrance
  // gap x -3..3. The entrance is a PIN door (palace system) — nobody
  // enters the pavilion without the PIN.
  box(57, 5, 0.8, MAT.concretePlain, -31.5, 2.5, z1);
  box(57, 5, 0.8, MAT.concretePlain, 31.5, 2.5, z1);
  box(6, 2, 0.8, MAT.concretePlain, 0, 4, z1);               // lintel y 3..5
  addCollider(x0, z1 - 0.4, -3, z1 + 0.4, 0, 5);
  addCollider(3, z1 - 0.4, x1, z1 + 0.4, 0, 5);
  addCollider(-3, z1 - 0.4, 3, z1 + 0.4, 3, 5);               // lintel
  box(0.4, 3, 1, MAT.concretePlain, -3, 1.5, z1);            // door frame posts
  box(0.4, 3, 1, MAT.concretePlain, 3, 1.5, z1);
  var esign = textPlane('PAVILION ENTRANCE', 12, 1.6, { bg: '#1a5a9a', fg: '#ffffff', font: 120 });
  esign.position.set(0, 5.8, z1 + 0.3); sceneGroup.add(esign);
  var epin = textPlane('PIN REQUIRED', 7, 1.2, { bg: '#5a0e14', fg: '#ffd76a', font: 120 });
  epin.position.set(0, 3.6, z1 + 0.45); sceneGroup.add(epin);
  // double door: two hinged panels, swing inward (red lock plate on each)
  var eCol = addCollider(-3, z1 - 0.4, 3, z1 + 0.4, 0, 3);
  var eWest = new THREE.Group(); eWest.position.set(-3, 0, z1); sceneGroup.add(eWest);
  box(3, 3, 0.15, MAT.woodDark, 1.5, 1.5, 0, eWest);
  box(0.5, 0.5, 0.06, MAT.red, 2.5, 1.5, 0.12, eWest);
  var eEast = new THREE.Group(); eEast.position.set(3, 0, z1); sceneGroup.add(eEast);
  box(3, 3, 0.15, MAT.woodDark, -1.5, 1.5, 0, eEast);
  box(0.5, 0.5, 0.06, MAT.red, -2.5, 1.5, 0.12, eEast);
  registerDoor({
    id: 'entrance-1', kind: 'entrance', num: 1, label: 'Pavilion Entrance',
    name: null, pos: { x: 0, z: z1 }, floor: 0, collider: eCol, open: false,
    onOpen: function () { eWest.rotation.y = 1.9; eEast.rotation.y = -1.9; eCol.active = false; },
    onClose: function () { eWest.rotation.y = 0; eEast.rotation.y = 0; eCol.active = true; }
  });
  // south face: 5 floors x 20 corporate boxes (glass band + mullions texture)
  var boxTex = canvasTex(1024, 128, function (g, w, h) {
    g.fillStyle = '#2a5a7a'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,240,180,0.85)';
    for (var i = 0; i < 20; i++) { g.fillRect(6 + i * 51, 10, 40, h - 20); }
    g.fillStyle = '#123'; for (var j = 0; j <= 20; j++) { g.fillRect(j * 51, 0, 4, h); }
  });
  for (var fl = 1; fl <= 3; fl++) {
    var band = new THREE.Mesh(new THREE.PlaneGeometry(W - 4, 4.2),
      new THREE.MeshLambertMaterial({ map: boxTex }));
    band.position.set(cx, fl * M.pavFloorH + 2.1, z1 + 0.05);
    sceneGroup.add(band);
  }
  // floor 4: president's box balcony (glass) + big sign
  var pb = new THREE.Mesh(new THREE.PlaneGeometry(W - 4, 4.2), MAT.glass);
  pb.position.set(cx, 4 * M.pavFloorH + 2.1, z1 + 0.05); sceneGroup.add(pb);
  var psign = textPlane("PRESIDENT'S BOX", 30, 3, { bg: '#5a0e14', fg: '#ffd76a', font: 130 });
  psign.position.set(cx, 4 * M.pavFloorH + 2.6, z1 + 0.4); sceneGroup.add(psign);
  var hsign = textPlane('HASEEB CRICKET STADIUM — PAVILION', 70, 4,
    { bg: '#1a5a9a', fg: '#ffffff', font: 110 });
  hsign.position.set(cx, H + 3.4, z1 + 0.4); sceneGroup.add(hsign);
  // ---- ground floor rooms ----
  // lobby (centre) with reception + trophy cabinet
  box(10, 1.1, 2, MAT.wood, 0, 0.55, -240);
  box(2, 2.2, 1, MAT.glass, -8, 1.1, -238);
  box(2, 2.2, 1, MAT.glass, 8, 1.1, -238);
  var lobbySign = textPlane('LOBBY', 10, 2, { bg: '#1a5a9a', fg: '#ffffff', font: 130 });
  lobbySign.position.set(0, 4.4, -228); lobbySign.rotation.y = Math.PI; sceneGroup.add(lobbySign);
  // dressing rooms: 4 rooms along the north side (west = Haseeb XI)
  var rooms = [
    { name: 'HASEEB XI — DRESSING ROOM', x0: -58, x1: -34, team: 'Haseeb XI', id: 'room-dress-1', label: 'Haseeb XI Dressing Room' },
    { name: 'SUKKUR XI — DRESSING ROOM', x0: -32, x1: -8, team: 'Sukkur XI', id: 'room-dress-2', label: 'Sukkur XI Dressing Room' },
    { name: 'OFFICIALS — DRESSING ROOM', x0: 12, x1: 32, team: 'Officials', id: 'room-dress-3', label: 'Officials Dressing Room' },
    { name: 'UMPIRES — ROOM', x0: 34, x1: 54, team: 'Umpires', id: 'room-dress-4', label: 'Umpires Room' }
  ];
  rooms.forEach(function (r, ri) {
    var rx0 = r.x0, rx1 = r.x1, rz0 = -263, rz1 = -248;
    // walls between rooms
    box(0.5, 4.6, rz1 - rz0, MAT.concretePlain, rx0, 2.3, (rz0 + rz1) / 2);
    box(0.5, 4.6, rz1 - rz0, MAT.concretePlain, rx1, 2.3, (rz0 + rz1) / 2);
    // lockers along the north wall
    var lock = box(rx1 - rx0 - 2, 2.2, 0.6, MAT.locker, (rx0 + rx1) / 2, 1.1, rz0 + 0.6);
    // benches
    box(rx1 - rx0 - 4, 0.5, 1, MAT.benchWood, (rx0 + rx1) / 2, 0.5, -253);
    // kit bags
    for (var k = 0; k < 3; k++) {
      var bag = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 0.9, 4, 8),
        new THREE.MeshLambertMaterial({ color: k % 2 ? 0x1a5a9a : 0xb02020 }));
      bag.rotation.z = Math.PI / 2;
      bag.position.set(rx0 + 4 + k * 5, 0.4, -251); sceneGroup.add(bag);
    }
    // team sign on the door wall (lobby side)
    var mid = (rx0 + rx1) / 2;
    var s = textPlane(r.name, 18, 2, { bg: '#12351f', fg: '#ffffff', font: 90 });
    s.position.set(mid, 3.6, rz1 + 0.3); sceneGroup.add(s);
    addCollider(rx0, rz0, rx0 + 0.5, rz1, 0, 5);
    addCollider(rx1 - 0.5, rz0, rx1, rz1, 0, 5);
    // south wall with a PIN door (palace system): the room opens only
    // with its own PIN, set from the admin site.
    box(mid - 1.2 - rx0, 4.6, 0.5, MAT.concretePlain, (rx0 + mid - 1.2) / 2, 2.3, rz1);
    box(rx1 - (mid + 1.2), 4.6, 0.5, MAT.concretePlain, (mid + 1.2 + rx1) / 2, 2.3, rz1);
    addCollider(rx0, rz1 - 0.25, mid - 1.2, rz1 + 0.25, 0, 5);
    addCollider(mid + 1.2, rz1 - 0.25, rx1, rz1 + 0.25, 0, 5);
    var dCol = addCollider(mid - 1.2, rz1 - 0.3, mid + 1.2, rz1 + 0.3, 0, 3);
    var hinge = new THREE.Group(); hinge.userData.noMerge = true; hinge.position.set(mid - 1.2, 0, rz1); sceneGroup.add(hinge);
    box(2.4, 3, 0.15, MAT.woodDark, 1.2, 1.5, 0, hinge);
    box(0.5, 0.5, 0.06, MAT.red, 2.0, 1.5, 0.12, hinge);   // red lock plate
    registerDoor({
      id: r.id, kind: 'room', num: ri + 1, label: r.label,
      name: null, pos: { x: mid, z: rz1 }, floor: 0, collider: dCol, open: false,
      onOpen: function () { hinge.rotation.y = 1.9; dCol.active = false; },
      onClose: function () { hinge.rotation.y = 0; dCol.active = true; }
    });
  });
  // gym (east ground floor, behind the lobby)
  box(16, 1, 4, MAT.woodDark, 46, 0.5, -238);
  for (var t = 0; t < 3; t++) box(2, 1.1, 0.8, MAT.standBase, 40 + t * 5, 0.55, -236);
  var gymSign = textPlane('GYM', 8, 2, { bg: '#12351f', fg: '#ffffff', font: 130 });
  gymSign.position.set(46, 4.2, -232); gymSign.rotation.y = Math.PI; sceneGroup.add(gymSign);
  // physio (west ground floor)
  box(4, 0.9, 2, MAT.white, -46, 0.45, -238);
  box(4, 0.9, 2, MAT.white, -46, 0.45, -242);
  var physSign = textPlane('PHYSIO', 9, 2, { bg: '#12351f', fg: '#ffffff', font: 130 });
  physSign.position.set(-46, 4.2, -232); physSign.rotation.y = Math.PI; sceneGroup.add(physSign);
  // ---- floors 1-3: sample corporate box interior (box 10, floor 1) ----
  var bx = -3, bz = -228.5;
  box(5.4, 0.1, 3, MAT.wood, bx, 5.05, bz);                 // floor
  box(5.4, 0.5, 0.4, MAT.woodDark, bx, 5.6, bz - 1.4);      // sofa back
  box(5.4, 0.4, 1.2, MAT.red, bx, 5.5, bz - 0.9);           // sofa
  box(2, 0.4, 1, MAT.wood, bx, 5.4, bz - 0.3);              // table
  for (var c = 0; c < 4; c++) box(0.5, 0.9, 0.5, MAT.standBase, bx - 2 + c * 1.3, 5.5, bz + 0.1);
  var tv = box(2.6, 1.5, 0.15, MAT.tv, bx, 6.8, bz - 1.6);
  var boxSign = textPlane('CORPORATE BOX 10', 8, 1.6, { bg: '#5a0e14', fg: '#ffd76a', font: 120 });
  boxSign.position.set(bx, 8.6, bz - 1.7); sceneGroup.add(boxSign);
  // box 10 is a real room: partition walls + PIN door (palace system).
  // (Table/chairs above sit clear of the door's swing arc.)
  (function () {
    var fy = 5, bx0 = -5.7, bx1 = -0.3, bz0 = -230.5, bz1 = -227, mid = -3;
    box(0.4, 3, bz1 - bz0, MAT.concretePlain, bx0, fy + 1.5, (bz0 + bz1) / 2);
    box(0.4, 3, bz1 - bz0, MAT.concretePlain, bx1, fy + 1.5, (bz0 + bz1) / 2);
    box(bx1 - bx0, 3, 0.4, MAT.concretePlain, mid, fy + 1.5, bz0); // back wall
    box(mid - 0.8 - bx0, 3, 0.4, MAT.concretePlain, (bx0 + mid - 0.8) / 2, fy + 1.5, bz1);
    box(bx1 - (mid + 0.8), 3, 0.4, MAT.concretePlain, (mid + 0.8 + bx1) / 2, fy + 1.5, bz1);
    addCollider(bx0, bz0, bx0 + 0.4, bz1, fy, fy + 3);
    addCollider(bx1 - 0.4, bz0, bx1, bz1, fy, fy + 3);
    addCollider(bx0, bz0 - 0.2, bx1, bz0 + 0.2, fy, fy + 3);
    addCollider(bx0, bz1 - 0.2, mid - 0.8, bz1 + 0.2, fy, fy + 3);
    addCollider(mid + 0.8, bz1 - 0.2, bx1, bz1 + 0.2, fy, fy + 3);
    var dCol = addCollider(mid - 0.8, bz1 - 0.2, mid + 0.8, bz1 + 0.2, fy, fy + 2.6);
    var hinge = new THREE.Group(); hinge.userData.noMerge = true; hinge.position.set(mid - 0.8, fy, bz1); sceneGroup.add(hinge);
    box(1.6, 2.6, 0.15, MAT.woodDark, 0.8, 1.3, 0, hinge);
    box(0.4, 0.4, 0.06, MAT.red, 1.3, 1.3, 0.12, hinge);   // red lock plate
    registerDoor({
      id: 'room-box-10', kind: 'room', num: 5, label: 'Corporate Box 10',
      name: null, pos: { x: mid, z: bz1 }, floor: 1, collider: dCol, open: false,
      onOpen: function () { hinge.rotation.y = 1.9; dCol.active = false; },
      onClose: function () { hinge.rotation.y = 0; dCol.active = true; }
    });
  })();
  // ---- floor 2: media centre + commentary boxes ----
  var mcx = 30;
  for (var d = 0; d < 6; d++) {
    box(4, 0.8, 1.2, MAT.wood, mcx - 10 + d * 4.5, 10.4, -244);
    box(1.2, 0.9, 0.1, MAT.tv, mcx - 10 + d * 4.5, 11.3, -244.5);
  }
  var mediaSign = textPlane('MEDIA CENTRE', 14, 2, { bg: '#1a5a9a', fg: '#ffffff', font: 120 });
  mediaSign.position.set(mcx, 13.6, -232); mediaSign.rotation.y = Math.PI; sceneGroup.add(mediaSign);
  // media centre is a real room: partition walls + PIN door (palace system)
  (function () {
    var fy = 10, mx0 = 18, mx1 = 44, mz0 = -246, mz1 = -242, mid = 31.25;
    box(0.4, 3, mz1 - mz0, MAT.concretePlain, mx0, fy + 1.5, (mz0 + mz1) / 2);
    box(0.4, 3, mz1 - mz0, MAT.concretePlain, mx1, fy + 1.5, (mz0 + mz1) / 2);
    box(mx1 - mx0, 3, 0.4, MAT.concretePlain, (mx0 + mx1) / 2, fy + 1.5, mz0); // back wall
    box(mid - 0.8 - mx0, 3, 0.4, MAT.concretePlain, (mx0 + mid - 0.8) / 2, fy + 1.5, mz1);
    box(mx1 - (mid + 0.8), 3, 0.4, MAT.concretePlain, (mid + 0.8 + mx1) / 2, fy + 1.5, mz1);
    addCollider(mx0, mz0, mx0 + 0.4, mz1, fy, fy + 3);
    addCollider(mx1 - 0.4, mz0, mx1, mz1, fy, fy + 3);
    addCollider(mx0, mz0 - 0.2, mx1, mz0 + 0.2, fy, fy + 3);
    addCollider(mx0, mz1 - 0.2, mid - 0.8, mz1 + 0.2, fy, fy + 3);
    addCollider(mid + 0.8, mz1 - 0.2, mx1, mz1 + 0.2, fy, fy + 3);
    var dCol = addCollider(mid - 0.8, mz1 - 0.2, mid + 0.8, mz1 + 0.2, fy, fy + 2.6);
    var hinge = new THREE.Group(); hinge.userData.noMerge = true; hinge.position.set(mid - 0.8, fy, mz1); sceneGroup.add(hinge);
    box(1.6, 2.6, 0.15, MAT.woodDark, 0.8, 1.3, 0, hinge);
    box(0.4, 0.4, 0.06, MAT.red, 1.3, 1.3, 0.12, hinge);   // red lock plate
    registerDoor({
      id: 'room-media', kind: 'room', num: 6, label: 'Media Centre',
      name: null, pos: { x: mid, z: mz1 }, floor: 2, collider: dCol, open: false,
      onOpen: function () { hinge.rotation.y = 1.9; dCol.active = false; },
      onClose: function () { hinge.rotation.y = 0; dCol.active = true; }
    });
  })();
  for (var cb = 0; cb < 4; cb++) {
    var cbx = -44 + cb * 10;
    box(8, 0.8, 1.5, MAT.wood, cbx, 10.4, -228);
    box(0.15, 0.5, 0.15, MAT.standBase, cbx - 2, 11.2, -228);
    box(0.15, 0.5, 0.15, MAT.standBase, cbx + 2, 11.2, -228);
  }
  var comSign = textPlane('COMMENTARY BOXES', 16, 2, { bg: '#1a5a9a', fg: '#ffffff', font: 120 });
  comSign.position.set(-29, 13.6, -232); comSign.rotation.y = Math.PI; sceneGroup.add(comSign);
  // ---- floor 3: president's box interior + CCTV control room ----
  box(14, 0.5, 4, MAT.red, 0, 15.5, -240);
  box(6, 0.5, 2, MAT.wood, 0, 15.6, -238);
  var cctv = box(10, 4, 0.3, MAT.tv, 44, 17.5, -263.5);
  for (var m = 0; m < 6; m++) box(1.4, 1, 0.1, MAT.tv, 40 + m * 1.6, 17.5, -263.2);
  var cctvSign = textPlane('CCTV CONTROL', 12, 2, { bg: '#5a0e14', fg: '#ffffff', font: 120 });
  cctvSign.position.set(44, 13.6, -232); cctvSign.rotation.y = Math.PI; sceneGroup.add(cctvSign);
  // floor 3: president's box + CCTV control room are real rooms:
  // partition walls + PIN doors (palace system)
  (function () {
    var fy = 15;
    // president's box: carpet area x -7..7, z -242..-238
    var px0 = -8, px1 = 8, pz0 = -243, pz1 = -235, pmid = 0;
    box(0.4, 3, pz1 - pz0, MAT.concretePlain, px0, fy + 1.5, (pz0 + pz1) / 2);
    box(0.4, 3, pz1 - pz0, MAT.concretePlain, px1, fy + 1.5, (pz0 + pz1) / 2);
    box(px1 - px0, 3, 0.4, MAT.concretePlain, 0, fy + 1.5, pz0); // back wall
    box(pmid - 0.8 - px0, 3, 0.4, MAT.concretePlain, (px0 + pmid - 0.8) / 2, fy + 1.5, pz1);
    box(px1 - (pmid + 0.8), 3, 0.4, MAT.concretePlain, (pmid + 0.8 + px1) / 2, fy + 1.5, pz1);
    addCollider(px0, pz0, px0 + 0.4, pz1, fy, fy + 3);
    addCollider(px1 - 0.4, pz0, px1, pz1, fy, fy + 3);
    addCollider(px0, pz0 - 0.2, px1, pz0 + 0.2, fy, fy + 3);
    addCollider(px0, pz1 - 0.2, pmid - 0.8, pz1 + 0.2, fy, fy + 3);
    addCollider(pmid + 0.8, pz1 - 0.2, px1, pz1 + 0.2, fy, fy + 3);
    var dCol = addCollider(pmid - 0.8, pz1 - 0.2, pmid + 0.8, pz1 + 0.2, fy, fy + 2.6);
    var hinge = new THREE.Group(); hinge.userData.noMerge = true; hinge.position.set(pmid - 0.8, fy, pz1); sceneGroup.add(hinge);
    box(1.6, 2.6, 0.15, MAT.woodDark, 0.8, 1.3, 0, hinge);
    box(0.4, 0.4, 0.06, MAT.red, 1.3, 1.3, 0.12, hinge);   // red lock plate
    registerDoor({
      id: 'room-president', kind: 'room', num: 7, label: "President's Box",
      name: null, pos: { x: pmid, z: pz1 }, floor: 3, collider: dCol, open: false,
      onOpen: function () { hinge.rotation.y = 1.9; dCol.active = false; },
      onClose: function () { hinge.rotation.y = 0; dCol.active = true; }
    });
    // CCTV control room: monitors x 40..48, z -263.5 (pavilion north wall is the back)
    var cx0 = 38, cx1 = 50, cz0 = -265, cz1 = -261, cmid = 44;
    box(0.4, 3, cz1 - cz0, MAT.concretePlain, cx0, fy + 1.5, (cz0 + cz1) / 2);
    box(0.4, 3, cz1 - cz0, MAT.concretePlain, cx1, fy + 1.5, (cz0 + cz1) / 2);
    box(cmid - 0.8 - cx0, 3, 0.4, MAT.concretePlain, (cx0 + cmid - 0.8) / 2, fy + 1.5, cz1);
    box(cx1 - (cmid + 0.8), 3, 0.4, MAT.concretePlain, (cmid + 0.8 + cx1) / 2, fy + 1.5, cz1);
    addCollider(cx0, cz0, cx0 + 0.4, cz1, fy, fy + 3);
    addCollider(cx1 - 0.4, cz0, cx1, cz1, fy, fy + 3);
    addCollider(cx0, cz1 - 0.2, cmid - 0.8, cz1 + 0.2, fy, fy + 3);
    addCollider(cmid + 0.8, cz1 - 0.2, cx1, cz1 + 0.2, fy, fy + 3);
    var dCol2 = addCollider(cmid - 0.8, cz1 - 0.2, cmid + 0.8, cz1 + 0.2, fy, fy + 2.6);
    var hinge2 = new THREE.Group(); hinge2.userData.noMerge = true; hinge2.position.set(cmid - 0.8, fy, cz1); sceneGroup.add(hinge2);
    box(1.6, 2.6, 0.15, MAT.woodDark, 0.8, 1.3, 0, hinge2);
    box(0.4, 0.4, 0.06, MAT.red, 1.3, 1.3, 0.12, hinge2);  // red lock plate
    registerDoor({
      id: 'room-cctv', kind: 'room', num: 8, label: 'CCTV Control Room',
      name: null, pos: { x: cmid, z: cz1 }, floor: 3, collider: dCol2, open: false,
      onOpen: function () { hinge2.rotation.y = 1.9; dCol2.active = false; },
      onClose: function () { hinge2.rotation.y = 0; dCol2.active = true; }
    });
  })();
  // ---- pavilion stairs (visual ramps, east + west, one flight per floor) ----
  PAV_STAIRS.forEach(function (s) {
    for (var fl = 0; fl < M.pavFloors - 1; fl++) {
      var ramp = box(8, 0.3, 4, MAT.concretePlain,
        (s.x0 + s.x1) / 2, fl * M.pavFloorH + 2.5, (s.z0 + s.z1) / 2);
      ramp.rotation.z = s.dir > 0 ? 0.6 : -0.6;
    }
  });
  // ---- lifts: 2 shafts, working (demo page opens a floor picker) ----
  [-20, 20].forEach(function (lx) {
    box(3, H, 0.4, MAT.glassDark, lx, H / 2, -240);
    addCollider(lx - 1.5, -240.2, lx + 1.5, -239.8, 0, H); // shaft glass blocks walking
    for (var fl = 0; fl < M.pavFloors; fl++) {
      lifts.push({ x: lx, z: -238.5, floor: fl });
      var ls = textPlane('LIFT', 2.4, 1, { bg: '#1a5a9a', fg: '#ffffff', font: 120 });
      ls.position.set(lx + 2.2, fl * M.pavFloorH + 2.6, -238.5);
      sceneGroup.add(ls);
    }
  });
  // washrooms (every floor, east end) + medical room (ground, west)
  var medSign = textPlane('MEDICAL ROOM', 11, 2, { bg: '#b02020', fg: '#ffffff', font: 120 });
  medSign.position.set(-46, 4.2, -260); sceneGroup.add(medSign);
  box(6, 0.9, 3, MAT.white, -46, 0.45, -260);
}

/* ---------------- concourse, gates, parking, practice ---------------- */
function buildConcourse() {
  // ground-level concourse ring (between bowl u=2.20 and wall u=2.34)
  ellRing(100 * 2.20, 100 * 2.34, MAT.concrete, 0.05);
  // food stalls (south concourse) + washrooms + medical room
  var stalls = [
    ['BIRYANI', -40, 212], ['CHAI', -28, 214], ['SAMOSA', -16, 215],
    ['COLD DRINKS', 16, 215], ['BURGER', 28, 214], ['FALOODA', 40, 212]
  ];
  stalls.forEach(function (st) {
    box(6, 3, 4, MAT.wood, st[1], 1.5, st[2]);
    box(6.6, 0.4, 4.6, MAT.red, st[1], 3.2, st[2]);
    var s = textPlane(st[0], 5.4, 1.4, { bg: '#b02020', fg: '#ffffff', font: 130 });
    s.position.set(st[1], 4.2, st[2] + 2.1); sceneGroup.add(s);
    addCollider(st[1] - 3, st[2] - 2, st[1] + 3, st[2] + 2, 0, 3.4);
  });
  var wc = textPlane('WASHROOMS', 8, 2, { bg: '#12351f', fg: '#ffffff', font: 130 });
  wc.position.set(-70, 4.4, 200); wc.rotation.y = Math.PI / 4; sceneGroup.add(wc);
  box(10, 3, 5, MAT.concretePlain, -70, 1.5, 198);
  addCollider(-75, 195.5, -65, 200.5, 0, 3);
  var med = textPlane('MEDICAL', 8, 2, { bg: '#b02020', fg: '#ffffff', font: 130 });
  med.position.set(70, 4.4, 200); med.rotation.y = -Math.PI / 4; sceneGroup.add(med);
  box(10, 3, 5, MAT.white, 70, 1.5, 198);
  addCollider(65, 195.5, 75, 200.5, 0, 3);
  // upper-concourse stalls (T2 walkway, 4 stalls at the diagonals)
  [Math.PI / 4, 3 * Math.PI / 4, 5 * Math.PI / 4, 7 * Math.PI / 4].forEach(function (a, i) {
    var sx = Math.cos(a) * 100 * 1.277, sz = Math.sin(a) * 90 * 1.277;
    box(4, 2.6, 3, MAT.wood, sx, 14.5 + 1.3, sz);
    var s = textPlane(['CHAI', 'SNACKS', 'DRINKS', 'BIRYANI'][i], 3.6, 1,
      { bg: '#b02020', fg: '#ffffff', font: 130 });
    s.position.set(sx, 14.5 + 3.4, sz); s.rotation.y = -a + Math.PI / 2; sceneGroup.add(s);
  });
  // PA speakers on poles around the concourse — angled off the cardinals
  // so no pole stands on a vomitory ramp
  for (var p = 0; p < 8; p++) {
    var a = p * Math.PI / 4 + Math.PI / 8;
    var px = Math.cos(a) * 100 * 2.28, pz = Math.sin(a) * 90 * 2.28;
    cyl(0.12, 0.12, 7, MAT.standBase, px, 3.5, pz);
    box(1.2, 1.2, 0.6, MAT.standBase, px, 7.2, pz);
  }
  // ticket gatehouses outside each gate (Gate 4 moved: its old spot
  // (0,-252) sat inside the pavilion footprint and on the north ramp axis)
  var gates = [
    { name: 'GATE 1 — PUBLIC', hx: 0, hz: 252, ry: 0, kx: 7, kz: 256 },
    { name: 'GATE 2 — PUBLIC', hx: 252, hz: 0, ry: -Math.PI / 2, kx: 256, kz: 7 },
    { name: 'GATE 3 — VIP', hx: -252, hz: 0, ry: Math.PI / 2, kx: -256, kz: 7 },
    { name: 'GATE 4 — PLAYERS', hx: 14, hz: -216, ry: Math.PI, kx: 22, kz: -216 }
  ];
  gates.forEach(function (g) {
    box(8, 3, 5, MAT.concretePlain, g.hx, 1.5, g.hz);
    var s = textPlane(g.name, 9, 2, { bg: '#1a5a9a', fg: '#ffd76a', font: 110 });
    s.position.set(g.hx, 4.6, g.hz); s.rotation.y = g.ry; sceneGroup.add(s);
    var k = textPlane('TICKETS', 5, 1.4, { bg: '#12351f', fg: '#ffffff', font: 130 });
    k.position.set(g.kx, 2.6, g.kz); sceneGroup.add(k);
    box(3, 2.4, 2, MAT.wood, g.kx, 1.2, g.kz);
    addCollider(g.hx - 4, g.hz - 2.5, g.hx + 4, g.hz + 2.5, 0, 3);
    addCollider(g.kx - 1.5, g.kz - 1, g.kx + 1.5, g.kz + 1, 0, 2.4);
  });
}

function simpleCar(x, z, angle, color) {
  var g = new THREE.Group();
  g.position.set(x, 0, z); g.rotation.y = angle || 0;
  sceneGroup.add(g);
  var bodyMat = new THREE.MeshLambertMaterial({ color: color });
  box(4.2, 0.8, 1.9, bodyMat, 0, 0.7, 0, g);
  box(2.2, 0.7, 1.7, bodyMat, -0.2, 1.4, 0, g);
  [[-1.4, -0.9], [1.4, -0.9], [-1.4, 0.9], [1.4, 0.9]].forEach(function (w) {
    var wh = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.25, 10), MAT.woodDark);
    wh.rotation.x = Math.PI / 2; wh.position.set(w[0], 0.38, w[1]); g.add(wh);
  });
  return g;
}

function buildParking() {
  // south car park (60 cars) + two-wheeler park (40 bikes)
  var lot = new THREE.Mesh(new THREE.PlaneGeometry(150, 60), MAT.asphalt);
  lot.rotation.x = -Math.PI / 2; lot.position.set(0, 0.03, 340); sceneGroup.add(lot);
  var cols = [0x8a1a1a, 0x1a3a6b, 0xf0f0f0, 0x222222, 0x2a7a3a, 0xc0a020];
  for (var i = 0; i < 60; i++) {
    var row = (i / 10) | 0, col = i % 10;
    simpleCar(-60 + col * 13, 320 + row * 9, (i % 2) ? 0 : Math.PI, cols[i % cols.length]);
  }
  for (var b = 0; b < 40; b++) {
    var br = (b / 10) | 0, bc = b % 10;
    box(1.8, 0.9, 0.5, MAT.woodDark, 80 + bc * 2.4, 0.5, 320 + br * 3);
  }
  var ps = textPlane('PARKING — 3,000 CARS', 40, 4, { bg: '#1a5a9a', fg: '#ffffff', font: 120 });
  ps.position.set(0, 6, 312); sceneGroup.add(ps);
  // VIP west lot (20 cars)
  var lot2 = new THREE.Mesh(new THREE.PlaneGeometry(60, 80), MAT.asphalt);
  lot2.rotation.x = -Math.PI / 2; lot2.position.set(-300, 0.03, 0); sceneGroup.add(lot2);
  for (var v = 0; v < 20; v++) {
    simpleCar(-315 + (v % 4) * 10, -30 + ((v / 4) | 0) * 12, Math.PI / 2, v % 2 ? 0x111111 : 0xf0f0f0);
  }
  var vs = textPlane('VIP PARKING', 24, 3, { bg: '#5a0e14', fg: '#ffd76a', font: 120 });
  vs.position.set(-300, 6, -44); vs.rotation.y = Math.PI / 2; sceneGroup.add(vs);
}

function buildPractice() {
  // two practice grounds east of the stadium, 5 pitches each + nets
  [320, 420].forEach(function (gx) {
    var f = new THREE.Mesh(new THREE.CircleGeometry(55, 48), MAT.grassPlain);
    f.rotation.x = -Math.PI / 2; f.position.set(gx, 0.04, 40); sceneGroup.add(f);
    for (var i = 0; i < 5; i++) {
      var p = new THREE.Mesh(new THREE.PlaneGeometry(M.pitchW, M.pitchLen), MAT.clay);
      p.rotation.x = -Math.PI / 2; p.rotation.z = Math.PI / 2;
      p.position.set(gx - 20 + i * 10, 0.06, 40); sceneGroup.add(p);
    }
    // practice nets: frames + netting
    for (var n = 0; n < 3; n++) {
      var nx = gx - 12 + n * 12;
      box(0.15, 3, 0.15, MAT.standBase, nx - 2, 1.5, 70);
      box(0.15, 3, 0.15, MAT.standBase, nx + 2, 1.5, 70);
      var net = new THREE.Mesh(new THREE.PlaneGeometry(4, 3), MAT.net);
      net.position.set(nx, 1.5, 70); sceneGroup.add(net);
    }
    var s = textPlane('PRACTICE GROUND', 22, 3, { bg: '#12351f', fg: '#ffffff', font: 120 });
    s.position.set(gx, 5, 100); sceneGroup.add(s);
  });
}

/* ---------------- palace sightline marker (1.1 km west) ---------------- */
// A simplified Taj Mahal silhouette at the real palace site, so the demo can
// prove the sightline: from the palace you see the stadium, and from the
// stadium's top tier you see the palace. This is a MARKER, not the palace
// module — the real palace is built by the palace project.
function buildPalaceSilhouette() {
  var px = -M.palaceDist, pz = 0;
  var g = new THREE.Group();
  g.position.set(px, 0, pz); sceneGroup.add(g);
  function b(w, h, d, mat, x, y, z) { return box(w, h, d, mat, x, y, z, g); }
  b(95, 6.5, 95, MAT.white, 0, 3.25, 0);                 // plinth
  b(57, 30, 57, MAT.white, 0, 6.5 + 15, 0);              // main block
  var dome = sph(11, MAT.white, 0, 6.5 + 30 + 8, 0, g, 24, 18);
  dome.scale.y = 1.4;
  b(2, 8, 2, MAT.gold, 0, 6.5 + 30 + 22, 0);             // finial
  [[-32, -32], [32, -32], [-32, 32], [32, 32]].forEach(function (mn) {
    var m = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.4, 43, 12), MAT.white);
    m.position.set(mn[0], 6.5 + 21.5, mn[1]); g.add(m);
  });
  var sign = textPlane('TAJ MAHAL — ADMIN HOUSE', 60, 6,
    { bg: '#5a0e14', fg: '#ffd76a', font: 120 });
  sign.position.set(0, 80, 0); sceneGroup.add(sign);
  addCollider(px - 50, pz - 50, px + 50, pz + 50, 0, 75);
}

/* ---------------- live match: T20, always in progress ---------------- */
// In-game fiction: two teams play a T20. When a match ends, the next one
// starts automatically — so a visitor ALWAYS finds a match in progress.
var Match = (function () {
  var TEAMS = [
    { name: 'Haseeb XI', color: 0x1a7a3a,
      players: ['Haseeb', 'Ahmed', 'Bilal', 'Usman', 'Ali', 'Hassan', 'Omar',
                'Fahad', 'Imran', 'Rashid', 'Tariq'] },
    { name: 'Sukkur XI', color: 0x1a3a8a,
      players: ['Shahid', 'Naveed', 'Kamran', 'Yasir', 'Adil', 'Salman',
                'Junaid', 'Waqar', 'Danish', 'Asif', 'Zahid'] }
  ];
  var W = M.pitchLen / 2; // 11.06 — wicket positions on the X axis
  // Fielder spots (x, z), striker at the east end (+x). Mirrored each over.
  var FIELD = [
    [-16, 8], [-20, 14], [-6, 36], [6, 32], [-4, 28],
    [4, -28], [16, -30], [-4, -36], [-26, -20], [-32, 18], [44, -32]
  ];
  var OUTCOMES = [ // [runs, weight, isWicket]
    [0, 32, false], [1, 30, false], [2, 8, false], [3, 1, false],
    [4, 14, false], [6, 6, false], [0, 9, true]
  ];
  var S = null; // match state
  var figures = null; // {bodies, heads, bats:[m1,m2], ball}
  var dummy = null;

  function newInnings(batFirst) {
    var bat = TEAMS[batFirst], bowl = TEAMS[1 - batFirst];
    return {
      innings: S ? S.innings : 1, batFirst: batFirst,
      bat: bat, bowl: bowl,
      runs: 0, wkts: 0, balls: 0,
      striker: 0, nonStriker: 1, nextBat: 2,
      batRuns: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      batBalls: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      bowler: 0, bowlRuns: 0, bowlWkts: 0, bowlBalls: 0,
      target: S && S.innings === 1 ? null : (S ? S.firstInningsRuns + 1 : null),
      firstInningsRuns: S ? S.firstInningsRuns : null,
      lastBall: 'Match starts — Haseeb XI vs Sukkur XI',
      phase: 'runup', phaseT: 0, ballT: 0,
      ballFrom: null, ballTo: null, ballPeak: 0,
      overEnd: false, inningsOver: false, matchOver: false,
      result: null, breakT: 0, newMatchT: 0, endFlip: 1
    };
  }
  function reset(firstBat) {
    S = newInnings(firstBat);
    S.firstInningsRuns = null;
    placeFielders(true);
  }
  function pickOutcome() {
    var r = Math.random() * 100, acc = 0;
    for (var i = 0; i < OUTCOMES.length; i++) {
      acc += OUTCOMES[i][1];
      if (r < acc) return OUTCOMES[i];
    }
    return OUTCOMES[0];
  }
  function oversText() {
    var ov = Math.floor(S.balls / 6), b = S.balls % 6;
    return ov + '.' + b;
  }
  function scoreText() {
    var line1 = S.bat.name + ' ' + S.runs + '/' + S.wkts + ' (' + oversText() + ' ov)';
    var line2, line3, line4;
    if (S.innings === 1) {
      line2 = '1st innings · ' + S.bowl.name + ' bowling';
    } else {
      var need = S.target - S.runs;
      var left = 120 - S.balls;
      line2 = need > 0
        ? 'Target ' + S.target + ' · need ' + need + ' off ' + left + ' balls'
        : S.bowl.name + ' need ' + (S.runs - S.target + 1) + ' to win';
    }
    var st = S.bat.players[S.striker], nst = S.bat.players[S.nonStriker];
    line3 = st + ' ' + S.batRuns[S.striker] + '(' + S.batBalls[S.striker] + ')' +
            ' · ' + nst + ' ' + S.batRuns[S.nonStriker] + '(' + S.batBalls[S.nonStriker] + ')' +
            ' · ' + S.bowl.players[S.bowler] + ' ' + S.bowlWkts + '/' + S.bowlRuns;
    line4 = S.lastBall;
    return { line1: line1, line2: line2, line3: line3, line4: line4,
             runs: S.runs, wkts: S.wkts, overs: oversText(), innings: S.innings,
             batting: S.bat.name, bowling: S.bowl.name,
             target: S.target, result: S.result, phase: S.phase };
  }

  function fielderPos(i) {
    var f = FIELD[i % FIELD.length];
    return { x: f[0] * S.endFlip, z: f[1] * S.endFlip };
  }
  function placeFielders(snap) {
    if (!figures) return;
    for (var i = 0; i < 11; i++) {
      var p = fielderPos(i);
      setFigure(i, p.x, 0, p.z, Math.atan2(-p.x, -p.z), S.bowl.color);
    }
    // batsmen + bowler + umpires
    setFigure(11, W - 0.9, 0, 0.3, -Math.PI / 2, S.bat.color);   // striker
    setFigure(12, -W + 0.9, 0, -1.6, Math.PI / 2, S.bat.color); // non-striker
    setFigure(13, -W - 18, 0, 0, Math.PI / 2, S.bowl.color);    // bowler (run-up mark)
    setFigure(14, -W - 3.5, 0, 0, Math.PI / 2, 0xf0f0f0);       // umpire (bowler's end)
    setFigure(15, W - 1, 0, -24, 0, 0xf0f0f0);                  // umpire (square leg)
    figures.bats[0].position.set(W - 0.9, 0.9, 0.55);
    figures.bats[0].rotation.set(0, 0, 0.4);
    figures.bats[1].position.set(-W + 0.9, 0.9, -1.35);
    figures.bats[1].rotation.set(0, 0, 0.4);
    updateInstances();
  }
  function setFigure(i, x, y, z, rotY, color) {
    if (!figures) return;
    figures.pos[i] = { x: x, y: y, z: z, rotY: rotY, color: color };
  }
  function updateInstances() {
    if (!figures) return;
    for (var i = 0; i < 16; i++) {
      var p = figures.pos[i];
      if (!p) continue;
      dummy.position.set(p.x, p.y + 0.55, p.z);
      dummy.rotation.set(0, p.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      figures.bodies.setMatrixAt(i, dummy.matrix);
      dummy.position.y = p.y + 1.35;
      dummy.updateMatrix();
      figures.heads.setMatrixAt(i, dummy.matrix);
    }
    figures.bodies.instanceMatrix.needsUpdate = true;
    figures.heads.instanceMatrix.needsUpdate = true;
  }

  function buildFigures() {
    dummy = new THREE.Object3D();
    var bodyGeo = new THREE.BoxGeometry(0.45, 1.1, 0.45);
    var headGeo = new THREE.SphereGeometry(0.22, 10, 8);
    var mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    var bodies = new THREE.InstancedMesh(bodyGeo, mat, 16);
    var heads = new THREE.InstancedMesh(headGeo,
      new THREE.MeshLambertMaterial({ color: 0xc89878 }), 16);
    bodies.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    heads.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    var col = new THREE.Color();
    for (var i = 0; i < 16; i++) { col.setHex(0xffffff); bodies.setColorAt(i, col); }
    sceneGroup.add(bodies); sceneGroup.add(heads);
    // bats (striker + non-striker)
    var bats = [];
    for (var b = 0; b < 2; b++) {
      var bat = box(0.09, 1.0, 0.28, MAT.wood, 0, 0.9, 0);
      bats.push(bat);
    }
    // the ball
    var ball = sph(0.12, MAT.white, 0, 1, 0, sceneGroup, 10, 8);
    figures = { bodies: bodies, heads: heads, bats: bats, ball: ball, pos: [] };
    anim.players = figures;
    anim.ball = ball;
  }

  function startBall() {
    S.phase = 'runup'; S.phaseT = 0;
    setFigure(13, -W - 18, 0, 0, Math.PI / 2, S.bowl.color);
    updateInstances();
  }
  function deliverBall() {
    S.phase = 'delivery'; S.phaseT = 0;
    var out = pickOutcome();
    S.pending = out;
    S.ballFrom = { x: -W - 0.5, y: 1.3, z: 0 };
    S.ballTo = { x: W - 0.6, y: 0.9, z: 0.2 };
    S.ballPeak = 2.2;
    S.ballDur = 0.55;
    S.ballT = 0;
  }
  function resolveBall() {
    var out = S.pending, runs = out[0], isW = out[2];
    S.balls++; S.bowlBalls++;
    S.batBalls[S.striker]++; S.bowlRuns += runs;
    var msg;
    if (isW) {
      S.wkts++; S.bowlWkts++;
      msg = 'WICKET! ' + S.bat.players[S.striker] + ' ' + S.batRuns[S.striker] +
            '(' + S.batBalls[S.striker] + ') — ' + S.bowl.players[S.bowler];
      S.lastBall = msg;
      anim.wave = 1;
      // stumps lean
      anim.stumps.forEach(function (st) { st.rotation.z = 0.5; });
      setTimeout(function () {
        anim.stumps.forEach(function (st) { st.rotation.z = 0; });
      }, 2500);
      S.ballTo = { x: W - 0.4, y: 0.4, z: 0 };
      S.ballPeak = 0.4; S.ballDur = 0.3;
      if (S.wkts >= 10 || (S.innings === 2 && S.runs >= S.target)) {
        endInnings();
      } else {
        S.striker = S.nextBat++;
        S.batRuns[S.striker] = 0; S.batBalls[S.striker] = 0;
        placeFielders(true);
      }
    } else {
      S.runs += runs;
      S.batRuns[S.striker] += runs;
      if (runs === 4) {
        msg = 'FOUR! ' + S.bat.players[S.striker] + ' hits it to the boundary';
        anim.wave = 0.9;
        var a = Math.random() * Math.PI * 2;
        S.ballTo = { x: Math.cos(a) * 84, y: 0.3, z: Math.sin(a) * 76 };
        S.ballPeak = 1.5; S.ballDur = 0.9;
      } else if (runs === 6) {
        msg = 'SIX! Huge hit from ' + S.bat.players[S.striker] + ' — into the stands!';
        anim.wave = 1;
        var a2 = Math.random() * Math.PI * 2;
        S.ballTo = { x: Math.cos(a2) * 100, y: 0.3, z: Math.sin(a2) * 90 };
        S.ballPeak = 26; S.ballDur = 1.4;
      } else if (runs === 0) {
        msg = 'Dot ball — good bowling from ' + S.bowl.players[S.bowler];
        S.ballTo = { x: -W - 3, y: 0.5, z: 0 };
        S.ballPeak = 0.6; S.ballDur = 0.4;
      } else {
        msg = runs + ' run' + (runs > 1 ? 's' : '') + ' — ' + S.bat.players[S.striker];
        var f = fielderPos((Math.random() * 11) | 0);
        S.ballTo = { x: f.x, y: 0.4, z: f.z };
        S.ballPeak = 1.2; S.ballDur = 0.7;
      }
      S.lastBall = msg;
      if (runs % 2 === 1) {
        var tmp = S.striker; S.striker = S.nonStriker; S.nonStriker = tmp;
      }
      if (S.innings === 2 && S.runs >= S.target) endInnings();
    }
    if (S.balls % 6 === 0 && !S.inningsOver) {
      // over ends: swap ends, new bowler
      S.endFlip *= -1;
      var tmp2 = S.striker; S.striker = S.nonStriker; S.nonStriker = tmp2;
      S.bowler = (S.bowler + 1) % 5;
      S.bowlRuns = 0; S.bowlWkts = 0; S.bowlBalls = 0;
      placeFielders(true);
      if (S.balls >= 120) endInnings();
    }
    S.phase = 'result'; S.phaseT = 0;
    S.ballT = 0;
    S.ballFrom = { x: W - 0.6, y: 0.9, z: 0.2 };
    S.scoreChanged = true;
  }
  function endInnings() {
    S.inningsOver = true;
    if (S.innings === 1) {
      S.firstInningsRuns = S.runs;
      S.lastBall = 'Innings break — ' + S.bat.name + ' ' + S.runs + '/' + S.wkts +
                   ' · ' + S.bowl.name + ' need ' + (S.runs + 1) + ' to win';
      S.phase = 'break'; S.phaseT = 0; S.breakT = 25;
    } else {
      var winner = S.runs >= S.target ? S.bat.name : S.bowl.name;
      var margin = S.runs >= S.target
        ? (10 - S.wkts) + ' wickets' : (S.target - S.runs - 1) + ' runs';
      S.result = winner + ' win by ' + margin;
      S.lastBall = 'MATCH OVER — ' + S.result;
      anim.wave = 1;
      S.phase = 'matchover'; S.phaseT = 0; S.newMatchT = 20;
    }
    S.scoreChanged = true;
  }
  function startSecondInnings() {
    var firstRuns = S.firstInningsRuns;
    var batFirst = 1 - S.batFirst;
    S = newInnings(batFirst);
    S.innings = 2;
    S.target = firstRuns + 1;
    S.firstInningsRuns = firstRuns;
    S.lastBall = '2nd innings — ' + S.bat.name + ' need ' + S.target + ' to win';
    placeFielders(true);
    startBall();
  }
  function tick(dt) {
    if (!S) return;
    S.phaseT += dt;
    if (S.phase === 'runup') {
      // bowler runs in from the mark to the crease
      var p = Math.min(1, S.phaseT / 1.0);
      setFigure(13, -W - 18 + p * 17, 0, 0, Math.PI / 2, S.bowl.color);
      updateInstances();
      if (S.phaseT >= 1.0) deliverBall();
    } else if (S.phase === 'delivery') {
      S.ballT += dt;
      var q = Math.min(1, S.ballT / S.ballDur);
      var bx = S.ballFrom.x + (S.ballTo.x - S.ballFrom.x) * q;
      var bz = S.ballFrom.z + (S.ballTo.z - S.ballFrom.z) * q;
      var by = S.ballFrom.y + (S.ballTo.y - S.ballFrom.y) * q +
               Math.sin(q * Math.PI) * S.ballPeak;
      figures.ball.position.set(bx, by, bz);
      // batsman swings as the ball arrives
      figures.bats[0].rotation.z = 0.4 + Math.sin(q * Math.PI) * 1.6;
      if (q >= 1) resolveBall();
    } else if (S.phase === 'result') {
      S.ballT += dt;
      var r = Math.min(1, S.ballT / (S.ballDur || 0.5));
      var rx = S.ballFrom.x + (S.ballTo.x - S.ballFrom.x) * r;
      var rz = S.ballFrom.z + (S.ballTo.z - S.ballFrom.z) * r;
      var ry = S.ballFrom.y + (S.ballTo.y - S.ballFrom.y) * r +
               Math.sin(r * Math.PI) * (S.ballPeak || 0.5);
      figures.ball.position.set(rx, ry, rz);
      figures.bats[0].rotation.z = 0.4;
      if (S.phaseT >= 0.9) {
        if (S.inningsOver) { /* phase already switched */ }
        else {
          // swap striker ends visually
          placeFielders(true);
          startBall();
        }
      }
    } else if (S.phase === 'break') {
      if (S.phaseT >= S.breakT) startSecondInnings();
    } else if (S.phase === 'matchover') {
      if (S.phaseT >= S.newMatchT) {
        reset(1 - S.batFirst);
        S.lastBall = 'New match — ' + S.bat.name + ' vs ' + S.bowl.name;
        startBall();
      }
    }
    // crowd wave decays
    if (anim.wave > 0) anim.wave = Math.max(0, anim.wave - dt * 0.25);
  }
  return {
    init: function () {
      buildFigures();
      reset(0);
      startBall();
    },
    tick: tick,
    scoreText: scoreText,
    state: function () { return S; },
    skipOver: function () {
      if (!S || S.inningsOver) return;
      S.balls = Math.min(120, S.balls + (6 - S.balls % 6));
      if (S.balls >= 120) endInnings();
      else { S.endFlip *= -1; placeFielders(true); startBall(); }
      S.scoreChanged = true;
    },
    newMatch: function () { reset(1 - (S ? S.batFirst : 0)); startBall(); }
  };
})();

/* ---------------- build + update + public API ---------------- */
var sceneRef = null, hemiRef = null, sunRef = null;
var night = false, nightT = 0;

var mapMarker = {
  name: 'Haseeb Cricket Stadium',
  label: 'Haseeb Cricket Stadium — 230,940 seats',
  x: 0, z: 0,
  gameCoords: null,
  setGameCoords: function (lon, lat) {
    mapMarker.gameCoords = { lon: lon, lat: lat };
    return mapMarker;
  }
};
var palaceSite = {
  name: 'Taj Mahal — Admin House',
  label: 'Taj Mahal palace site (1.1 km west)',
  x: -M.palaceDist, z: 0, dist: M.palaceDist
};

function setNight(on) {
  night = !!on;
  return night;
}

var gameMode = false; // game owns sky/lights when opts.game is set
function mergeStaticMeshes() {
  sceneGroup.updateMatrixWorld(true);
  var excluded = new Set();
    if (anim.ball) excluded.add(anim.ball);
  if (anim.players && anim.players.bats) anim.players.bats.forEach(function (b) { excluded.add(b); });
  anim.screens.forEach(function (sc) { excluded.add(sc); });
  anim.stumps.forEach(function (st) { excluded.add(st); });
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

function build(scene, opts) {
  opts = opts || {};
  gameMode = !!opts.game;
  sceneRef = scene;
  initMaterials();
  sceneGroup = new THREE.Group();
  scene.add(sceneGroup);
  if (!gameMode && !scene.background) scene.background = new THREE.Color(0x9fc8e8);
  if (!gameMode && !scene.fog) scene.fog = new THREE.Fog(0xcfe5f5, 1400, 4200);
  if (opts.lights !== false) {
    hemiRef = new THREE.HemisphereLight(0xbfd9ff, 0x8a7a5a, 0.85);
    scene.add(hemiRef);
    sunRef = new THREE.DirectionalLight(0xfff2d8, 1.15);
    sunRef.position.set(300, 420, 250);
    scene.add(sunRef);
  }
  if (opts.ground !== false) buildGround();
  buildField();
  buildBowl();
  buildRamps();
  buildPavilion();
  buildConcourse();
  buildParking();
  buildPractice();
  if (opts.silhouette !== false) buildPalaceSilhouette();
  // two big LED screens (north + south ends, under the roof)
  makeScreen(0, 58, -196, 0);
  makeScreen(0, 58, 196, Math.PI);
  Match.init();
  drawScreens();
  var _mg = { merged: 0, removed: 0 };
  if (opts.merge !== false) _mg = mergeStaticMeshes();
  return {
    group: sceneGroup, colliders: colliders,
    mapMarker: mapMarker, palaceSite: palaceSite, lifts: lifts,
    merged: _mg
  };
}

var crowdTimer = 0;
var _dummy = null;
function update(dt, t, playerPos) {
  Match.tick(dt);
  if (Match.state() && Match.state().scoreChanged) {
    Match.state().scoreChanged = false;
    drawScreens();
  }
  // night transition (lerped)
  nightT += ((night ? 1 : 0) - nightT) * Math.min(1, dt * 2);
  if (!gameMode && sceneRef) {
    sceneRef.background.setRGB(
      0.62 - nightT * 0.55, 0.78 - nightT * 0.68, 0.91 - nightT * 0.78);
    if (sceneRef.fog) sceneRef.fog.color.copy(sceneRef.background);
  }
  if (hemiRef) hemiRef.intensity = 0.85 - nightT * 0.6;
  if (sunRef) sunRef.intensity = 1.15 - nightT * 0.95;
  if (anim.ledRing) anim.ledRing.material.emissive.setHex(night ? 0x99ccff : 0x66bbff);
  anim.floodPanels.forEach(function (p) {
    p.material.emissive.setHex(night ? 0xffffff : 0xffffcc);
  });
  // crowd bob (throttled to 10 Hz — cheap, still alive)
  crowdTimer += dt;
  if (anim.crowd && crowdTimer > 0.1) {
    crowdTimer = 0;
    if (!_dummy) _dummy = new THREE.Object3D();
    var wave = anim.wave;
    for (var i = 0; i < anim.crowdBase.length; i++) {
      var b = anim.crowdBase[i];
      var bob = 1 + 0.12 * Math.sin(t * 2 + b.ph) +
                wave * 0.55 * Math.max(0, Math.sin(t * 7 - b.a * 3));
      _dummy.position.set(b.x, b.y - 0.5 + bob * 0.5, b.z);
      _dummy.rotation.set(0, Math.atan2(-b.x, -b.z), 0);
      _dummy.scale.set(1, bob, 1);
      _dummy.updateMatrix();
      anim.crowd.setMatrixAt(i, _dummy.matrix);
    }
    anim.crowd.instanceMatrix.needsUpdate = true;
  }
}

function counts() {
  Store.load();
  var pinsSet = 0;
  doors.forEach(function (d) { if (Store.state.pins[d.id]) pinsSet++; });
  return { seats: SEATS, boxes: M.boxes, boxSeats: M.boxes * M.boxSeats,
           dressingRooms: M.dressingRooms, pitches: M.pitches, gates: M.gates,
           floodlights: M.floodlights, colliders: colliders.length,
           screens: anim.screens.length, crowdRendered: anim.crowdBase.length,
           tiers: M.tiers.length, playersOnField: 16,
           doors: doors.length, pinsSet: pinsSet,
           perTier: M.tiers.map(function (t) { return t.seats; }) };
}

window.Stadium = {
  version: '1.0.0',
  M: M,
  build: build,
  update: update,
  counts: counts,
  colliders: colliders,
  groundHeight: groundHeight,
  stairProgress: stairProgress,
  pavStairProgress: pavStairProgress,
  uOf: uOf,
  inPav: inPav,
  Match: Match,
  mapMarker: mapMarker,
  palaceSite: palaceSite,
  lifts: lifts,
  setNight: setNight,
  isNight: function () { return night; },
  drawScreens: drawScreens,
  Admin: Admin,
  tryOpen: tryOpen,
  closeDoor: closeDoor,
  nearestDoor: nearestDoor,
  doors: doors,
  ballPos: function () {
    if (anim.ball) return { x: anim.ball.position.x, y: anim.ball.position.y, z: anim.ball.position.z };
    return { x: 0, y: 1, z: 0 };
  }
};

})();
