/* ============================================================================
   Taj Mahal palace ("Admin House") — standalone module
   SEPARATE PROJECT. Not part of the live game client yet.
   Built from the plan in ~/MEMORY.md ("Taj Mahal palace project" bullet).

   Real measurements (metres, 1 unit = 1 m), researched 2026-12-08:
     walled complex 561.2 x 300.84 m (17 ha) | terrace 300 x 111.89 m, 8.7 m high
     mausoleum 56.9 x 56.9 m, 73 m tall | plinth 95 x 95 m, 6.5 m high
     dome ~35 m high, 17.7 m diameter | 4 minarets ~43 m
     charbagh 296.31 x 296.31 m | mosque 56.6 x 23.38 m
     great gate 41.2 x 34 m, 23.07 m high | hall 17.74 x 17.74 m, ~24 m high
   Boss decisions built in here:
     - exterior exactly like the real Taj Mahal; NO tombs inside
     - interior is a home + royal palace (shahi mahal), supremely beautiful
     - red-stone wall on ALL FOUR sides, a gate mid-side, entry only via gates
     - 10 rooms down + 10 rooms up = 20 guest rooms; big central hall
     - "Admin House" banner outside + "Admin House" on the hall middle wall
     - parking + garage; garage door auto-opens; parked cars NEVER disappear
     - PIN on EVERY door (4 gates + 20 room doors); set/reset from admin site
     - gifted rooms: a room opens only for its assigned player (with their PIN)
     - palace shown prominently on the map as the Taj Mahal
   Gate names and PIN values are NOT invented here: names are placeholders
   ("name not set yet") and PINs are unset until the boss sets them.
   ============================================================================ */
(function () {
'use strict';

var M = {
  complexW: 300.84, complexL: 561.2,      // wall rectangle (x by z)
  wallH: 10, wallT: 2.5,
  terraceW: 300, terraceD: 111.89, terraceH: 8.7,
  plinth: 95, plinthH: 6.5,
  maus: 56.9, mausH: 73, domeD: 17.7, domeH: 35,
  minaretH: 43, minaretR: 1.9,
  charbagh: 296.31,
  mosqueW: 56.6, mosqueD: 23.38, mosqueH: 12,
  gateW: 41.2, gateD: 34, gateH: 23.07,
  hall: 17.74, hallH: 24,
  wallGateW: 12, wallGateH: 9,
  roomDoors: 20
};
// Complex layout along z (north = -z, river side; south = +z, main entry):
//   terrace  z -280.6 .. -168.71 | charbagh z -168.71 .. +127.6
//   great gate z +127.6 .. +161.6 | jilaukhana (forecourt) z +161.6 .. +280.6
var Z = {
  north: -280.6, terraceEnd: -168.71, charEnd: 127.6,
  gateEnd: 161.6, south: 280.6, mausC: -224.15
};
var X = { west: -150.42, east: 150.42 };

/* ---------------- storage (shared by demo + admin page) ---------------- */
var LS_PINS = 'palace.pins.v1';
var LS_CAR = 'palace.parkedCar.v1';
var Store = {
  state: { pins: {}, rooms: {} },   // pins: {doorId: pin}  rooms: {n: {player, pin}}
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
var doors = [];          // {id, kind:'gate'|'room', num, label, name, pos, mesh, open, collider}
var doorsById = {};
function registerDoor(d) { doors.push(d); doorsById[d.id] = d; return d; }

/* ---------------- Admin API (called by the admin site / admin page) ---- */
var Admin = {
  listDoors: function () {
    Store.load(); // re-read: PINs may have been set on the admin page
    return doors.map(function (d) {
      return { id: d.id, kind: d.kind, num: d.num || null,
        label: d.label, name: d.name || null,
        pinSet: !!Store.state.pins[d.id],
        assignedPlayer: (d.kind === 'room' && Store.state.rooms[d.num])
          ? Store.state.rooms[d.num].player : null };
    });
  },
  setPin: function (doorId, pin) {
    Store.load(); // re-read first, so a write here never clobbers another page's PINs
    if (!doorsById[doorId]) return { ok: false, reason: 'unknown door' };
    pin = String(pin || '').trim();
    if (!/^[0-9]{4,8}$/.test(pin)) return { ok: false, reason: 'PIN must be 4-8 digits' };
    Store.state.pins[doorId] = pin;
    if (doorsById[doorId].kind === 'room') {
      var n = doorsById[doorId].num;
      if (Store.state.rooms[n]) Store.state.rooms[n].pin = pin;
    }
    Store.save();
    return { ok: true };
  },
  resetPin: function (doorId) {
    Store.load();
    if (!doorsById[doorId]) return { ok: false, reason: 'unknown door' };
    delete Store.state.pins[doorId];
    if (doorsById[doorId].kind === 'room') {
      var n = doorsById[doorId].num;
      if (Store.state.rooms[n]) delete Store.state.rooms[n].pin;
    }
    Store.save();
    return { ok: true };
  },
  // Gift a room to a player: the room then opens only for that player.
  assignRoom: function (roomNumber, playerName, pin) {
    Store.load();
    roomNumber = parseInt(roomNumber, 10);
    if (!(roomNumber >= 1 && roomNumber <= 20)) return { ok: false, reason: 'room 1-20 only' };
    playerName = String(playerName || '').trim();
    if (!playerName) return { ok: false, reason: 'player name needed' };
    var r = Admin.setPin('room-' + roomNumber, pin);
    if (!r.ok) return r;
    Store.state.rooms[roomNumber] = { player: playerName, pin: String(pin).trim() };
    Store.save();
    return { ok: true };
  },
  unassignRoom: function (roomNumber) {
    Store.load();
    roomNumber = parseInt(roomNumber, 10);
    delete Store.state.rooms[roomNumber];
    Admin.resetPin('room-' + roomNumber);
    Store.save();
    return { ok: true };
  },
  exportState: function () { Store.load(); return JSON.parse(JSON.stringify(Store.state)); },
  importState: function (s) {
    if (!s || typeof s !== 'object') return { ok: false, reason: 'bad state' };
    Store.state = { pins: s.pins || {}, rooms: s.rooms || {} };
    Store.save();
    return { ok: true };
  }
};

/* ---------------- door opening rules ---------------- */
// Returns {ok, reason}. PINs are never invented: unset PIN => cannot open.
function tryOpen(doorId, playerName, pin, isAdmin) {
  Store.load(); // re-read: the admin site may have set this PIN since this page loaded
  var d = doorsById[doorId];
  if (!d) return { ok: false, reason: 'unknown door' };
  if (d.open) return { ok: true, reason: 'already open' };
  var set = Store.state.pins[doorId];
  if (!set) return { ok: false, reason: 'PIN not set yet — set it from the Admin site' };
  if (String(pin || '').trim() !== set)
    return { ok: false, reason: 'Wrong PIN' };
  if (d.kind === 'room') {
    var asg = Store.state.rooms[d.num];
    if (asg && asg.player && !isAdmin &&
        String(playerName || '').trim().toLowerCase() !== asg.player.toLowerCase())
      return { ok: false, reason: 'Room ' + d.num + ' belongs to ' + asg.player };
  }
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
function nearestDoor(x, z, maxDist) {
  var best = null, bd = maxDist || 5;
  for (var i = 0; i < doors.length; i++) {
    var d = doors[i];
    var dx = d.pos.x - x, dz = d.pos.z - z;
    var dist = Math.sqrt(dx * dx + dz * dz);
    if (dist < bd) { bd = dist; best = d; }
  }
  return best;
}

/* ---------------- materials & canvas textures ---------------- */
var MAT = {};
function canvasTex(w, h, draw) {
  var c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  var t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}
function initMaterials() {
  if (MAT.marble) return;
  var marbleTex = canvasTex(256, 256, function (g, w, h) {
    g.fillStyle = '#f4f1e8'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(180,175,160,0.35)'; g.lineWidth = 1;
    for (var i = 0; i < 14; i++) {
      g.beginPath(); var y = Math.random() * h;
      g.moveTo(0, y); g.bezierCurveTo(w * .3, y + 14, w * .6, y - 14, w, y + 8); g.stroke();
    }
  });
  marbleTex.wrapS = marbleTex.wrapT = THREE.RepeatWrapping;
  var sandTex = canvasTex(256, 256, function (g, w, h) {
    g.fillStyle = '#a34d33'; g.fillRect(0, 0, w, h);
    for (var i = 0; i < 2600; i++) {
      g.fillStyle = 'rgba(' + (120 + Math.random() * 90 | 0) + ',' +
        (50 + Math.random() * 40 | 0) + ',' + (30 + Math.random() * 30 | 0) + ',0.35)';
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    g.strokeStyle = 'rgba(60,25,15,0.25)';
    for (var r = 0; r < 4; r++) { g.beginPath(); g.moveTo(0, r * 64); g.lineTo(w, r * 64); g.stroke(); }
  });
  sandTex.wrapS = sandTex.wrapT = THREE.RepeatWrapping;
  var carpetTex = canvasTex(256, 256, function (g, w, h) {
    g.fillStyle = '#7a1020'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d4af37'; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20);
    g.strokeStyle = '#e8c96a'; g.lineWidth = 2; g.strokeRect(26, 26, w - 52, h - 52);
    g.fillStyle = '#d4af37';
    for (var i = 0; i < 5; i++) for (var j = 0; j < 5; j++) {
      g.beginPath(); g.arc(48 + i * 40, 48 + j * 40, 7, 0, 7); g.fill();
    }
  });
  carpetTex.wrapS = carpetTex.wrapT = THREE.RepeatWrapping;
  var lawnTex = canvasTex(128, 128, function (g, w, h) {
    g.fillStyle = '#3f7a34'; g.fillRect(0, 0, w, h);
    for (var i = 0; i < 900; i++) {
      g.fillStyle = 'rgba(' + (40 + Math.random() * 60 | 0) + ',' +
        (110 + Math.random() * 60 | 0) + ',' + (40 + Math.random() * 40 | 0) + ',0.5)';
      g.fillRect(Math.random() * w, Math.random() * h, 2, 3);
    }
  });
  lawnTex.wrapS = lawnTex.wrapT = THREE.RepeatWrapping; lawnTex.repeat.set(24, 24);
  MAT.marble = new THREE.MeshLambertMaterial({ map: marbleTex, color: 0xffffff });
  MAT.marblePlain = new THREE.MeshLambertMaterial({ color: 0xf4f1e8 });
  MAT.sand = new THREE.MeshLambertMaterial({ map: sandTex, color: 0xffffff });
  MAT.sandDark = new THREE.MeshLambertMaterial({ color: 0x7e3a26 });
  MAT.gold = new THREE.MeshLambertMaterial({ color: 0xd4af37, emissive: 0x442200 });
  MAT.goldBright = new THREE.MeshLambertMaterial({ color: 0xffd76a, emissive: 0x664400 });
  MAT.wood = new THREE.MeshLambertMaterial({ color: 0x5a3418 });
  MAT.woodDark = new THREE.MeshLambertMaterial({ color: 0x3a2110 });
  MAT.water = new THREE.MeshLambertMaterial({ color: 0x2e7fb8, transparent: true, opacity: 0.85 });
  MAT.river = new THREE.MeshLambertMaterial({ color: 0x2a6ea6, transparent: true, opacity: 0.92 });
  MAT.lawn = new THREE.MeshLambertMaterial({ map: lawnTex, color: 0xffffff });
  MAT.path = new THREE.MeshLambertMaterial({ color: 0xd8cdb4 });
  MAT.carpet = new THREE.MeshLambertMaterial({ map: carpetTex, color: 0xffffff });
  MAT.asphalt = new THREE.MeshLambertMaterial({ color: 0x1c1c1e });
  MAT.sandBank = new THREE.MeshLambertMaterial({ color: 0xcbb27a });
  MAT.leaf = new THREE.MeshLambertMaterial({ color: 0x2e5d23 });
  MAT.trunk = new THREE.MeshLambertMaterial({ color: 0x6b4a2a });
  MAT.white = new THREE.MeshLambertMaterial({ color: 0xf8f8f8 });
  MAT.glass = new THREE.MeshLambertMaterial({ color: 0x9fd4e8, emissive: 0x113344 });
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
// Flat panel with an arched opening (iwan arch), extruded. Faces +z.
function archedPanel(w, h, archW, archH, depth, mat) {
  var s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.closePath();
  var hole = new THREE.Path();
  var aw = archW / 2, ah = archH - aw; // springing height, then semicircle
  hole.moveTo(-aw, 0); hole.lineTo(-aw, ah);
  hole.absarc(0, ah, aw, Math.PI, 0, true);
  hole.lineTo(aw, 0); hole.closePath();
  s.holes.push(hole);
  var g = new THREE.ExtrudeGeometry(s, { depth: depth, bevelEnabled: false });
  var m = new THREE.Mesh(g, mat);
  return m;
}
function textTexture(text, w, h, opts) {
  opts = opts || {};
  return canvasTex(w, h, function (g) {
    g.fillStyle = opts.bg || '#5a0e14'; g.fillRect(0, 0, w, h);
    if (opts.border) { g.strokeStyle = opts.border; g.lineWidth = 10; g.strokeRect(8, 8, w - 16, h - 16); }
    g.fillStyle = opts.fg || '#ffd76a';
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
// Pure function of (x, z, floor): 0 = ground floor, 1 = upper floor.
function groundHeight(x, z, floor) {
  var inTerrace = (x >= -150 && x <= 150 && z >= Z.north && z <= Z.terraceEnd);
  var inPlinth = (x >= -47.5 && x <= 47.5 && z >= Z.mausC - 47.5 && z <= Z.mausC + 47.5);
  var inMaus = (x >= -28.45 && x <= 28.45 && z >= Z.mausC - 28.45 && z <= Z.mausC + 28.45);
  // river bank slope north of the wall
  if (z < Z.north) {
    var t = Math.min(1, (Z.north - z) / 20);
    return -2.5 * t;
  }
  // stairs inside the mausoleum (ground <-> upper floor)
  var sp = stairProgress(x, z);
  if (sp >= 0) return M.terraceH + M.plinthH + 6 * sp;
  if (inMaus) {
    var inHall = (Math.abs(x) <= M.hall / 2 && Math.abs(z - Z.mausC) <= M.hall / 2);
    if (inHall) return M.terraceH + M.plinthH;               // hall floor (double height)
    if (floor === 1) return M.terraceH + M.plinthH + 6;      // upper rooms
    return M.terraceH + M.plinthH;                            // ground rooms
  }
  if (inPlinth) {
    // south ramp up the plinth
    if (z > Z.mausC + 47.5 - 8 && z <= Z.mausC + 47.5)
      return M.terraceH + M.plinthH * (1 - (z - (Z.mausC + 47.5 - 8)) / 8);
    return M.terraceH + M.plinthH;
  }
  if (inTerrace) {
    // south ramp up the terrace
    if (z > Z.terraceEnd - 10 && z <= Z.terraceEnd)
      return M.terraceH * (1 - (z - (Z.terraceEnd - 10)) / 10);
    return M.terraceH;
  }
  return 0;
}
// Stair ramps inside the mausoleum (east + west), ground -> upper floor.
// Progress runs along +x: stair A low at x=14, high at x=26;
// stair B low at x=-26, high at x=-14. Matches the stair meshes.
var STAIRS = [
  { x0: 14, x1: 26, z0: -237, z1: -233 },
  { x0: -26, x1: -14, z0: -215, z1: -211 }
];
function stairProgress(x, z) {
  for (var i = 0; i < STAIRS.length; i++) {
    var s = STAIRS[i];
    if (x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1)
      return (x - s.x0) / (s.x1 - s.x0);
  }
  return -1;
}

var sceneGroup = null;
var anim = { fountains: [], water: [], flags: [] };

/* ---------------- exterior ---------------- */
function buildGround() {
  var g = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400),
    new THREE.MeshLambertMaterial({ color: 0x5d8a48 }));
  g.rotation.x = -Math.PI / 2; g.position.set(0, -0.05, 0); sceneGroup.add(g);
  // sandy river bank (north of the wall)
  var bank = new THREE.Mesh(new THREE.PlaneGeometry(2400, 60), MAT.sandBank);
  bank.rotation.x = -Math.PI / 2; bank.position.set(0, 0.02, Z.north - 28);
  sceneGroup.add(bank);
  // the Indus — wide river, north of the palace
  var river = new THREE.Mesh(new THREE.PlaneGeometry(2400, 620), MAT.river);
  river.rotation.x = -Math.PI / 2; river.position.set(0, -1.2, Z.north - 340);
  sceneGroup.add(river);
  anim.water.push(river);
  // south road to Sukkur (black asphalt, white centre line)
  var road = new THREE.Mesh(new THREE.PlaneGeometry(12, 340), MAT.asphalt);
  road.rotation.x = -Math.PI / 2; road.position.set(0, 0.03, Z.south + 170);
  sceneGroup.add(road);
  var lineTex = canvasTex(64, 256, function (c, w, h) {
    c.fillStyle = '#1c1c1e'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#f5f5f5'; c.fillRect(w / 2 - 3, 20, 6, 90); c.fillRect(w / 2 - 3, 150, 6, 90);
  });
  lineTex.wrapS = lineTex.wrapT = THREE.RepeatWrapping; lineTex.repeat.set(1, 10);
  var roadTop = new THREE.Mesh(new THREE.PlaneGeometry(12, 340),
    new THREE.MeshLambertMaterial({ map: lineTex }));
  roadTop.rotation.x = -Math.PI / 2; roadTop.position.set(0, 0.05, Z.south + 170);
  sceneGroup.add(roadTop);
  // plaza in front of the south gate
  var plaza = new THREE.Mesh(new THREE.PlaneGeometry(90, 40), MAT.path);
  plaza.rotation.x = -Math.PI / 2; plaza.position.set(0, 0.04, Z.south + 22);
  sceneGroup.add(plaza);
  // riverbank barrier: the player must not walk into deep water
  addCollider(-1200, Z.north - 16, 1200, Z.north - 14, -3, 30);
}

function buildWall() {
  // red-sandstone wall on ALL FOUR sides, 10 m high, 2.5 m thick.
  // Gates sit mid-side; the wall is built as segments with gaps there.
  var hw = X.east, hn = Z.north, hs = Z.south, gw = M.wallGateW / 2 + 2;
  function wallSeg(x0, z0, x1, z1) {
    var w = Math.abs(x1 - x0), d = Math.abs(z1 - z0);
    var cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    box(Math.max(w, M.wallT), M.wallH, Math.max(d, M.wallT), MAT.sand, cx, M.wallH / 2, cz);
    addCollider(cx - Math.max(w, M.wallT) / 2, cz - Math.max(d, M.wallT) / 2,
      cx + Math.max(w, M.wallT) / 2, cz + Math.max(d, M.wallT) / 2, 0, M.wallH);
  }
  // south side (z=+280.6), gap at x -gw..gw
  wallSeg(-hw, hs, -gw, hs); wallSeg(gw, hs, hw, hs);
  // north side (z=-280.6), gap at x -gw..gw
  wallSeg(-hw, hn, -gw, hn); wallSeg(gw, hn, hw, hn);
  // west side (x=-150.42), gap at z -gw..gw
  wallSeg(-hw, hn, -hw, -gw); wallSeg(-hw, gw, -hw, hs);
  // east side (x=+150.42), gap at z -gw..gw
  wallSeg(hw, hn, hw, -gw); wallSeg(hw, gw, hw, hs);
  // crenellation: merlon caps along the top (instanced, one draw call)
  if (THREE.InstancedMesh) {
    var spots = [];
    for (var x = -hw + 4; x <= hw - 4; x += 10) { spots.push([x, hn, 0]); spots.push([x, hs, 0]); }
    for (var z = hn + 4; z <= hs - 4; z += 10) { spots.push([-hw, z, 1]); spots.push([hw, z, 1]); }
    var im = new THREE.InstancedMesh(new THREE.BoxGeometry(2.2, 1.4, 1.2), MAT.sandDark, spots.length);
    var m4 = new THREE.Matrix4();
    spots.forEach(function (s, i) {
      m4.makeRotationY(s[2] ? Math.PI / 2 : 0);
      m4.setPosition(s[0], M.wallH + 0.7, s[1]);
      im.setMatrixAt(i, m4);
    });
    sceneGroup.add(im);
  }
}

// One wall gate: two pillars, arched top, double door panels (slide open).
// Gate names are NOT invented — name stays null ("not set yet") until the boss gives it.
function buildWallGate(side) {
  var pos, rotY;
  if (side === 'south') { pos = { x: 0, z: Z.south }; rotY = 0; }
  if (side === 'north') { pos = { x: 0, z: Z.north }; rotY = Math.PI; }
  if (side === 'west') { pos = { x: X.west, z: 0 }; rotY = -Math.PI / 2; }
  if (side === 'east') { pos = { x: X.east, z: 0 }; rotY = Math.PI / 2; }
  var g = new THREE.Group();
  g.position.set(pos.x, 0, pos.z); g.rotation.y = rotY;
  sceneGroup.add(g);
  var W = M.wallGateW; // 12 m opening
  // pillars
  box(3, M.wallGateH + 2, 4, MAT.sand, -W / 2 - 1.5, (M.wallGateH + 2) / 2, 0, g);
  box(3, M.wallGateH + 2, 4, MAT.sand, W / 2 + 1.5, (M.wallGateH + 2) / 2, 0, g);
  // arched top band + small dome on top
  box(W + 9, 2.5, 4, MAT.sand, 0, M.wallGateH + 1.2, 0, g);
  var dome = sph(2.2, MAT.marblePlain, 0, M.wallGateH + 2.5, 0, g, 16, 10);
  dome.scale.y = 1.3;
  // gold name plate (placeholder text — real name comes from the boss later)
  var plate = textPlane('Gate ' + side.toUpperCase() + '  ·  name not set yet', 10, 1.4,
    { bg: '#3a2110', fg: '#ffd76a', border: '#d4af37', font: 64 });
  plate.position.set(0, M.wallGateH - 0.6, 2.15); g.add(plate);
  var plate2 = plate.clone(); plate2.rotation.y = Math.PI; plate2.position.z = -2.15; g.add(plate2);
  // double door panels (slide sideways when the PIN opens them)
  var panelGeo = new THREE.BoxGeometry(W / 2 - 0.2, M.wallGateH, 0.5);
  var left = new THREE.Mesh(panelGeo, MAT.woodDark); left.position.set(-W / 4, M.wallGateH / 2, 0); g.add(left);
  var right = new THREE.Mesh(panelGeo, MAT.woodDark); right.position.set(W / 4, M.wallGateH / 2, 0); g.add(right);
  var gold1 = box(0.5, 2, 0.2, MAT.gold, 0, 0, 0.35, left);
  var gold2 = box(0.5, 2, 0.2, MAT.gold, 0, 0, 0.35, right);
  // closed-state collider (local x -W/2..W/2, z -2..2) -> world AABB
  var col = null;
  if (side === 'south' || side === 'north')
    col = addCollider(pos.x - W / 2, pos.z - 2, pos.x + W / 2, pos.z + 2, 0, M.wallGateH);
  else
    col = addCollider(pos.x - 2, pos.z - W / 2, pos.x + 2, pos.z + W / 2, 0, M.wallGateH);
  var d = registerDoor({
    id: 'gate-' + side, kind: 'gate', label: 'Gate ' + side, name: null,
    pos: new THREE.Vector3(pos.x, 0, pos.z), open: false, collider: col,
    panels: { left: left, right: right, gold1: gold1, gold2: gold2, span: W / 2 - 0.2 },
    animT: 0
  });
  d.onOpen = function () { col.active = false; };
  d.onClose = function () { col.active = true; };
  return d;
}

function buildTerraceAndMausoleum() {
  var tz = (Z.north + Z.terraceEnd) / 2; // -224.655
  // riverfront terrace: 300 x 111.89 m, 8.7 m high
  box(M.terraceW, M.terraceH, M.terraceD, MAT.sand, 0, M.terraceH / 2, tz);
  var top = new THREE.Mesh(new THREE.PlaneGeometry(M.terraceW, M.terraceD), MAT.marble);
  top.rotation.x = -Math.PI / 2; top.position.set(0, M.terraceH + 0.03, tz); sceneGroup.add(top);
  // terrace side parapets + colliders (north/east/west; south is the broad stair)
  box(M.terraceW, 1.1, 1, MAT.sand, 0, M.terraceH + 0.55, Z.north + 0.5);
  addCollider(-150, Z.north - 1, 150, Z.north + 1, 0, M.terraceH + 1);
  addCollider(-151, Z.north, -149, Z.terraceEnd, 0, M.terraceH);
  addCollider(149, Z.north, 151, Z.terraceEnd, 0, M.terraceH);
  // plinth: 95 x 95 m, 6.5 m high
  var py = M.terraceH + M.plinthH / 2;
  box(M.plinth, M.plinthH, M.plinth, MAT.marble, 0, py, Z.mausC);
  var ptop = new THREE.Mesh(new THREE.PlaneGeometry(M.plinth, M.plinth), MAT.marble);
  ptop.rotation.x = -Math.PI / 2; ptop.position.set(0, M.terraceH + M.plinthH + 0.03, Z.mausC);
  sceneGroup.add(ptop);
  // plinth side colliders (north/east/west; south is the ramp)
  var p0 = M.terraceH, p1 = M.terraceH + M.plinthH;
  addCollider(-47.5, Z.mausC - 48.5, 47.5, Z.mausC - 46.5, p0, p1);
  addCollider(-48.5, Z.mausC - 47.5, -46.5, Z.mausC + 47.5, p0, p1);
  addCollider(46.5, Z.mausC - 47.5, 48.5, Z.mausC + 47.5, p0, p1);

  // ---- mausoleum shell (hollow: hall + 20 rooms inside) ----
  var fy = M.terraceH + M.plinthH;            // floor = 15.2
  var BH = 31.5;                              // main block height
  var mx = 0, mz = Z.mausC, hs = M.maus / 2;  // 28.45
  // south wall = big iwan arch panel (entrance, open passage, no PIN)
  var south = archedPanel(M.maus, BH, 18, 24, 1.5, MAT.marble);
  south.position.set(mx, fy, mz + hs); sceneGroup.add(south);
  // north / east / west walls
  box(M.maus, BH, 1.5, MAT.marble, mx, fy + BH / 2, mz - hs);
  box(1.5, BH, M.maus, MAT.marble, mx - hs, fy + BH / 2, mz);
  box(1.5, BH, M.maus, MAT.marble, mx + hs, fy + BH / 2, mz);
  // roof slab
  box(M.maus, 1.5, M.maus, MAT.marblePlain, mx, fy + BH + 0.75, mz);
  // wall colliders (south wall: two segments either side of the 18 m arch)
  addCollider(mx - hs, mz + hs - 1.5, mx - 9, mz + hs + 1.5, fy, fy + BH);
  addCollider(mx + 9, mz + hs - 1.5, mx + hs, mz + hs + 1.5, fy, fy + BH);
  addCollider(mx - hs, mz - hs - 1.5, mx + hs, mz - hs + 1.5, fy, fy + BH);
  addCollider(mx - hs - 1.5, mz - hs, mx - hs + 1.5, mz + hs, fy, fy + BH);
  addCollider(mx + hs - 1.5, mz - hs, mx + hs + 1.5, mz + hs, fy, fy + BH);
  // corner chhatris (small domed kiosks on the roof corners)
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (s) {
    var cx = mx + s[0] * (hs - 5), cz = mz + s[1] * (hs - 5);
    cyl(2.6, 2.6, 3, MAT.marblePlain, cx, fy + BH + 1.5, cz);
    var dm = sph(2.6, MAT.marblePlain, cx, fy + BH + 3.6, cz, null, 16, 10); dm.scale.y = 1.25;
    cyl(0.25, 0.25, 1.6, MAT.gold, cx, fy + BH + 6.4, cz);
  });
  // drum + onion dome + finial  (total height ~73 m)
  cyl(10, 10.5, 3, MAT.marblePlain, mx, fy + BH + 1.5 + 1.5, mz);
  var dome = sph(8.85, MAT.marblePlain, mx, fy + BH + 4.5, mz, null, 28, 18);
  dome.scale.y = 1.45;
  cyl(0.4, 0.4, 5, MAT.gold, mx, fy + BH + 4.5 + 12.5, mz);
  sph(0.9, MAT.goldBright, mx, fy + BH + 4.5 + 15.2, mz);
  // ---- 4 minarets, ~43 m tall, at the plinth corners ----
  [[-47.5, -47.5], [47.5, -47.5], [-47.5, 47.5], [47.5, 47.5]].forEach(function (o) {
    var x = mx + o[0], z = mz + o[1], by = fy;
    cyl(1.4, M.minaretR, M.minaretH, MAT.marblePlain, x, by + M.minaretH / 2, z);
    cyl(2.4, 2.4, 0.8, MAT.marblePlain, x, by + M.minaretH * 0.45, z);
    cyl(2.4, 2.4, 0.8, MAT.marblePlain, x, by + M.minaretH * 0.8, z);
    var dm = sph(1.7, MAT.marblePlain, x, by + M.minaretH + 1.2, z, null, 14, 10); dm.scale.y = 1.3;
    cyl(0.15, 0.15, 1.8, MAT.gold, x, by + M.minaretH + 3.4, z);
    addCollider(x - 2, z - 2, x + 2, z + 2, by, by + M.minaretH);
  });
  // ---- very big "Admin House" banner on the south facade ----
  var banner = textPlane('Admin House', 30, 5,
    { bg: '#5a0e14', fg: '#ffd76a', border: '#d4af37', font: 150 });
  banner.position.set(mx, fy + BH - 3.4, mz + hs + 1.7);
  sceneGroup.add(banner);
}

function buildMosqueAndJawab() {
  // Mosque (west) + guest house / jawab (east), identical shells on the terrace.
  // Real size 56.6 x 23.38 m: the long (56.6 m) facade faces the mausoleum,
  // so the footprint is 23.38 m along x and 56.6 m along z.
  [['mosque', -136.3], ['jawab', 136.3]].forEach(function (pair) {
    var kind = pair[0], cx = pair[1], cz = Z.mausC;
    var L = M.mosqueW, D = M.mosqueD, H = M.mosqueH, fy = M.terraceH;
    var faceX = kind === 'mosque' ? cx + D / 2 : cx - D / 2; // faces the mausoleum
    var front = archedPanel(L, H, 12, 9, 1.2, MAT.sand);
    front.rotation.y = kind === 'mosque' ? Math.PI / 2 : -Math.PI / 2;
    front.position.set(faceX, fy, cz);
    sceneGroup.add(front);
    // back wall + north/south walls + roof
    var backX = kind === 'mosque' ? cx - D / 2 : cx + D / 2;
    box(1.2, H, L, MAT.sand, backX, fy + H / 2, cz);
    box(D, H, 1.2, MAT.sand, cx, fy + H / 2, cz - L / 2);
    box(D, H, 1.2, MAT.sand, cx, fy + H / 2, cz + L / 2);
    box(D + 1, 1, L + 1, MAT.sandDark, cx, fy + H + 0.5, cz);
    // 3 white domes along the roof
    [-L / 3, 0, L / 3].forEach(function (dz) {
      var dm = sph(4.2, MAT.marblePlain, cx, fy + H + 2.6, cz + dz, null, 18, 12);
      dm.scale.y = 1.2;
      cyl(0.2, 0.2, 1.6, MAT.gold, cx, fy + H + 7, cz + dz);
    });
    // colliders: back + side walls; front wall in two segments either side of the 12 m arch
    addCollider(backX - 0.6, cz - L / 2, backX + 0.6, cz + L / 2, fy, fy + H);
    addCollider(cx - D / 2, cz - L / 2 - 0.6, cx + D / 2, cz - L / 2 + 0.6, fy, fy + H);
    addCollider(cx - D / 2, cz + L / 2 - 0.6, cx + D / 2, cz + L / 2 + 0.6, fy, fy + H);
    addCollider(faceX - 0.6, cz - L / 2, faceX + 0.6, cz - 6, fy, fy + H);
    addCollider(faceX - 0.6, cz + 6, faceX + 0.6, cz + L / 2, fy, fy + H);
    // interior floor + furnishing
    var fl = new THREE.Mesh(new THREE.PlaneGeometry(D - 2, L - 2), MAT.carpet);
    fl.rotation.x = -Math.PI / 2; fl.position.set(cx, fy + 0.06, cz); sceneGroup.add(fl);
    if (kind === 'mosque') {
      box(0.6, 4, 2.4, MAT.gold, backX + 1.2, fy + 2, cz); // mihrab marker
    } else {
      box(6, 1, 3, MAT.wood, cx, fy + 0.8, cz - 8);
      box(6, 1, 3, MAT.wood, cx, fy + 0.8, cz + 8);
      box(2.4, 0.9, 1.4, MAT.woodDark, cx, fy + 0.45, cz);
    }
  });
}

function buildGreatGate() {
  // Great gate (darwaza-i rauza): 41.2 x 34 m, 23.07 m high, south end of the charbagh.
  var cx = 0, z0 = Z.charEnd, z1 = Z.gateEnd, cz = (z0 + z1) / 2;
  var W = M.gateW, D = M.gateD, H = M.gateH;
  // side towers
  box(10, H, D, MAT.sand, cx - W / 2 + 5, H / 2, cz);
  box(10, H, D, MAT.sand, cx + W / 2 + 5, H / 2, cz);
  // top block above the arch
  box(W, H - 18, D, MAT.sand, cx, 18 + (H - 18) / 2, cz);
  // front + back arched panels (the passage runs between them)
  var front = archedPanel(W, H, 16, 18, 1.5, MAT.sand);
  front.position.set(cx, 0, z1 - 1.5); sceneGroup.add(front);
  var back = archedPanel(W, H, 16, 18, 1.5, MAT.sand);
  back.rotation.y = Math.PI; back.position.set(cx, 0, z0 + 1.5); sceneGroup.add(back);
  // small chhatris on top
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (s) {
    var x = cx + s[0] * (W / 2 - 4), z = cz + s[1] * (D / 2 - 4);
    cyl(1.8, 1.8, 2.2, MAT.sandDark, x, H + 1.1, z);
    var dm = sph(1.8, MAT.marblePlain, x, H + 2.6, z, null, 12, 8); dm.scale.y = 1.25;
  });
  // colliders: towers + front/back walls either side of the 16 m arch
  addCollider(cx - W / 2, z0, cx - W / 2 + 10, z1, 0, H);
  addCollider(cx + W / 2 - 10, z0, cx + W / 2, z1, 0, H);
  addCollider(cx - W / 2, z1 - 1.5, cx - 8, z1, 0, H);
  addCollider(cx + 8, z1 - 1.5, cx + W / 2, z1, 0, H);
  addCollider(cx - W / 2, z0, cx - 8, z0 + 1.5, 0, H);
  addCollider(cx + 8, z0, cx + W / 2, z0 + 1.5, 0, H);
  // "Admin House" sign on the great gate (south face)
  var sign = textPlane('Admin House', 18, 3,
    { bg: '#5a0e14', fg: '#ffd76a', border: '#d4af37', font: 130 });
  sign.position.set(cx, H - 2.2, z1 + 0.2); sceneGroup.add(sign);
}

function buildCharbagh() {
  var cz = (Z.terraceEnd + Z.charEnd) / 2; // -20.555
  var S = M.charbagh; // 296.31
  // lawn
  var lawn = new THREE.Mesh(new THREE.PlaneGeometry(S, S), MAT.lawn);
  lawn.rotation.x = -Math.PI / 2; lawn.position.set(0, 0.04, cz); sceneGroup.add(lawn);
  // paths along the axes + perimeter
  function path(w, d, x, z) {
    var p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), MAT.path);
    p.rotation.x = -Math.PI / 2; p.position.set(x, 0.07, z); sceneGroup.add(p);
  }
  path(6, S, 0, cz); path(S, 6, 0, cz);
  path(S, 4, 0, Z.terraceEnd + 2); path(S, 4, 0, Z.charEnd - 2);
  path(4, S, -S / 2 + 2, cz); path(4, S, S / 2 - 2, cz);
  // water channels along the axes + central lotus pool
  function water(w, d, x, z) {
    var p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), MAT.water);
    p.rotation.x = -Math.PI / 2; p.position.set(x, 0.09, z); sceneGroup.add(p);
    anim.water.push(p);
  }
  water(3, S - 8, 0, cz); water(S - 8, 3, 0, cz);
  water(14, 14, 0, cz); // central pool
  // fountains at the 4 quadrant centres
  [[-74, -94], [74, -94], [-74, 53], [74, 53]].forEach(function (q) {
    var x = q[0], z = q[1];
    cyl(3.2, 3.6, 0.9, MAT.marblePlain, x, 0.45, z);
    var w = new THREE.Mesh(new THREE.CircleGeometry(2.9, 20), MAT.water);
    w.rotation.x = -Math.PI / 2; w.position.set(x, 0.95, z); sceneGroup.add(w);
    for (var i = 0; i < 3; i++) {
      var jet = new THREE.Mesh(new THREE.ConeGeometry(0.35, 3.2, 8),
        new THREE.MeshLambertMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.8 }));
      jet.position.set(x + (i - 1) * 1.1, 2.4, z); sceneGroup.add(jet);
      anim.fountains.push({ mesh: jet, phase: i * 2.1 + x * 0.01 });
    }
  });
  // flower beds (4 quadrants) + cypress rows + 4 pavilions
  var flowerTex = canvasTex(128, 128, function (g, w, h) {
    g.fillStyle = '#2e6b2a'; g.fillRect(0, 0, w, h);
    var cols = ['#d43a2f', '#f5f5f5', '#f2c230', '#c65a8a'];
    for (var i = 0; i < 260; i++) {
      g.fillStyle = cols[i % 4];
      g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 3, 0, 7); g.fill();
    }
  });
  flowerTex.wrapS = flowerTex.wrapT = THREE.RepeatWrapping; flowerTex.repeat.set(10, 10);
  var flowerMat = new THREE.MeshLambertMaterial({ map: flowerTex });
  [[-74, -94], [74, -94], [-74, 53], [74, 53]].forEach(function (q) {
    var bed = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), flowerMat);
    bed.rotation.x = -Math.PI / 2; bed.position.set(q[0], 0.06, q[1]); sceneGroup.add(bed);
    // pavilion (open chhatri) at the quadrant centre
    var px = q[0], pz = q[1];
    [[-3, -3], [3, -3], [-3, 3], [3, 3]].forEach(function (o) {
      cyl(0.35, 0.35, 4, MAT.marblePlain, px + o[0], 2, pz + o[1]);
    });
    box(8.5, 0.8, 8.5, MAT.sandDark, px, 4.4, pz);
    var dm = sph(2.6, MAT.marblePlain, px, 5.6, pz, null, 14, 10); dm.scale.y = 1.2;
  });
  // cypress trees along the paths (instanced)
  if (THREE.InstancedMesh) {
    var spots = [];
    for (var x = -140; x <= 140; x += 20) {
      spots.push([x, -168 + 8]); spots.push([x, 120]);
    }
    for (var z = -160; z <= 120; z += 20) {
      spots.push([-140, z]); spots.push([140, z]);
    }
    var cones = new THREE.InstancedMesh(new THREE.ConeGeometry(1.6, 7, 8), MAT.leaf, spots.length);
    var trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.3, 0.4, 1.6, 6), MAT.trunk, spots.length);
    var m4 = new THREE.Matrix4();
    spots.forEach(function (s, i) {
      m4.identity(); m4.setPosition(s[0], 4.6, s[1]); cones.setMatrixAt(i, m4);
      m4.identity(); m4.setPosition(s[0], 0.8, s[1]); trunks.setMatrixAt(i, m4);
    });
    sceneGroup.add(cones); sceneGroup.add(trunks);
  }
}

/* ---------------- interior: hall + 20 guest rooms ---------------- */
// Room plan per floor (mausoleum interior, floor y = 15.2 ground / 21.2 upper):
//   north row: 5 rooms (z -252.6..-237), south row: 5 rooms (z -211..-195.7)
//   doors face the corridor ring around the central hall.
//   stairs: NE corner flight (x 14..26, z -237..-233) + SW corner flight (x -26..-14, z -215..-211)
var ROOM_X = [-26, -15.6, -5.2, 5.2, 15.6, 26];
function roomRect(num) {
  var floor = num <= 10 ? 0 : 1;
  var idx = (num - 1) % 10;                 // 0..9
  var north = idx < 5;
  var col = north ? idx : idx - 5;
  var x0 = ROOM_X[col], x1 = ROOM_X[col + 1];
  var z0 = north ? -252.6 : -211, z1 = north ? -237 : -195.7;
  return { floor: floor, north: north, x0: x0, x1: x1, z0: z0, z1: z1,
           cx: (x0 + x1) / 2, cz: (z0 + z1) / 2 };
}
function buildRoom(num) {
  var r = roomRect(num);
  var fy = M.terraceH + M.plinthH + (r.floor === 1 ? 6 : 0); // 15.2 / 21.2
  var WH = 5.4; // room wall height
  // front wall (faces the corridor) with a 2.2 m door gap
  var fz = r.north ? r.z1 : r.z0;           // door wall z
  var doorX = r.cx;
  function wallSeg(x0, x1) {
    if (x1 - x0 < 0.3) return;
    box(x1 - x0, WH, 0.4, MAT.marblePlain, (x0 + x1) / 2, fy + WH / 2, fz);
    addCollider(x0, fz - 0.3, x1, fz + 0.3, fy, fy + WH);
  }
  wallSeg(r.x0, doorX - 1.1); wallSeg(doorX + 1.1, r.x1);
  // side divider walls (shared with the neighbour room)
  [r.x0, r.x1].forEach(function (x) {
    box(0.4, WH, r.z1 - r.z0, MAT.marblePlain, x, fy + WH / 2, r.cz);
    addCollider(x - 0.3, r.z0, x + 0.3, r.z1, fy, fy + WH);
  });
  // carpet + bed + side table + chandelier + window
  var carpet = new THREE.Mesh(new THREE.PlaneGeometry(r.x1 - r.x0 - 2, r.z1 - r.z0 - 2), MAT.carpet);
  carpet.rotation.x = -Math.PI / 2; carpet.position.set(r.cx, fy + 0.05, r.cz); sceneGroup.add(carpet);
  var bedX = r.north ? r.x0 + 3 : r.x1 - 3;
  box(2.2, 0.9, 3.4, MAT.wood, bedX, fy + 0.45, r.cz);
  box(2.0, 0.35, 3.2, MAT.white, bedX, fy + 1.05, r.cz);
  box(1.8, 0.3, 0.7, MAT.gold, bedX, fy + 1.3, r.cz - 1.4);
  box(0.8, 1.1, 0.8, MAT.woodDark, r.cx, fy + 0.55, r.north ? r.z0 + 1 : r.z1 - 1);
  var ch = sph(0.55, MAT.chand, r.cx, fy + WH - 0.7, r.cz, null, 12, 8);
  cyl(0.06, 0.06, 1.2, MAT.gold, r.cx, fy + WH - 0.1, r.cz);
  // window on the outer wall (glowing, palace-like)
  var win = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.2), MAT.glass);
  var wz = r.north ? -252.5 : -195.8;
  win.position.set(r.cx, fy + 2.6, wz); if (!r.north) win.rotation.y = Math.PI;
  sceneGroup.add(win);
  // room number plate beside the door
  var plate = textPlane('Room ' + num, 3.2, 0.8,
    { bg: '#3a2110', fg: '#ffd76a', font: 90 });
  plate.position.set(doorX + 2.2, fy + 3.4, r.north ? fz + 0.35 : fz - 0.35);
  if (!r.north) plate.rotation.y = Math.PI;
  sceneGroup.add(plate);
  // ---- PIN door (hinged panel, swings into the room) ----
  var hinge = new THREE.Group();
  var hingeX = r.north ? doorX - 1.1 : doorX + 1.1;
  hinge.position.set(hingeX, fy, fz);
  sceneGroup.add(hinge);
  var panel = new THREE.Mesh(new THREE.BoxGeometry(2.2, 4.6, 0.25), MAT.wood);
  panel.position.set(r.north ? 1.1 : -1.1, 2.3, 0); hinge.add(panel);
  var knob = sph(0.14, MAT.goldBright, r.north ? 1.9 : -1.9, 2.3, 0.25, hinge, 10, 8);
  var col = addCollider(doorX - 1.1, fz - 0.3, doorX + 1.1, fz + 0.3, fy, fy + 4.6);
  var d = registerDoor({
    id: 'room-' + num, kind: 'room', num: num,
    label: 'Room ' + num + (r.floor === 1 ? ' (upper)' : ' (ground)'),
    name: null, pos: new THREE.Vector3(doorX, fy, r.north ? fz + 1.2 : fz - 1.2),
    open: false, collider: col, hinge: hinge,
    swing: r.north ? 1 : -1, animT: 0
  });
  d.onOpen = function () { col.active = false; };
  d.onClose = function () { col.active = true; };
  return d;
}

function buildInterior() {
  var fy = M.terraceH + M.plinthH; // 15.2
  var mz = Z.mausC, hs = M.hall / 2;
  // ---- central hall floor (marble inlay) + red carpet runner ----
  var inlayTex = canvasTex(512, 512, function (g, w, h) {
    g.fillStyle = '#efe9dc'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#b98a2e'; g.lineWidth = 4;
    g.beginPath(); g.arc(w / 2, h / 2, 200, 0, 7); g.stroke();
    g.beginPath(); g.arc(w / 2, h / 2, 150, 0, 7); g.stroke();
    for (var i = 0; i < 8; i++) {
      var a = i * Math.PI / 4;
      g.beginPath(); g.moveTo(w / 2, h / 2);
      g.lineTo(w / 2 + 200 * Math.cos(a), h / 2 + 200 * Math.sin(a)); g.stroke();
    }
    g.fillStyle = '#7a1020';
    g.beginPath(); g.arc(w / 2, h / 2, 60, 0, 7); g.fill();
    g.fillStyle = '#d4af37';
    g.beginPath(); g.arc(w / 2, h / 2, 40, 0, 7); g.fill();
  });
  var hallFloor = new THREE.Mesh(new THREE.PlaneGeometry(M.hall, M.hall),
    new THREE.MeshLambertMaterial({ map: inlayTex }));
  hallFloor.rotation.x = -Math.PI / 2; hallFloor.position.set(0, fy + 0.06, mz);
  sceneGroup.add(hallFloor);
  var runner = new THREE.Mesh(new THREE.PlaneGeometry(3, 30), MAT.carpet);
  runner.rotation.x = -Math.PI / 2; runner.position.set(0, fy + 0.08, mz + 20);
  sceneGroup.add(runner);
  // ---- hall middle wall with "Admin House" (the wall the boss asked for) ----
  box(12, 10, 0.6, MAT.marble, 0, fy + 5, mz - hs - 0.3);
  addCollider(-6, mz - hs - 0.7, 6, mz - hs + 0.1, fy, fy + 10);
  var hallText = textPlane('Admin House', 11, 2.2,
    { bg: '#efe9dc', fg: '#8a6d1a', font: 130 });
  hallText.position.set(0, fy + 3.2, mz - hs + 0.05); sceneGroup.add(hallText);
  // ---- central fountain (NO tomb — a home feature instead) ----
  cyl(2.6, 2.9, 1, MAT.marblePlain, 0, fy + 0.5, mz);
  var fw = new THREE.Mesh(new THREE.CircleGeometry(2.4, 20), MAT.water);
  fw.rotation.x = -Math.PI / 2; fw.position.set(0, fy + 1.02, mz); sceneGroup.add(fw);
  var jet = new THREE.Mesh(new THREE.ConeGeometry(0.4, 3.4, 8),
    new THREE.MeshLambertMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.8 }));
  jet.position.set(0, fy + 2.6, mz); sceneGroup.add(jet);
  anim.fountains.push({ mesh: jet, phase: 0 });
  addCollider(-2.9, mz - 2.9, 2.9, mz + 2.9, fy, fy + 1.2);
  // ---- big chandelier + 4 hall columns ----
  cyl(0.08, 0.08, 8, MAT.gold, 0, fy + M.hallH - 4, mz);
  var ch = sph(1.6, MAT.chand, 0, fy + M.hallH - 8.5, mz, null, 16, 12);
  var ring = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.18, 8, 24), MAT.gold);
  ring.rotation.x = Math.PI / 2; ring.position.set(0, fy + M.hallH - 8.5, mz); sceneGroup.add(ring);
  for (var i = 0; i < 6; i++) {
    var a = i * Math.PI / 3;
    sph(0.4, MAT.chand, 2.6 * Math.cos(a), fy + M.hallH - 8.5, mz + 2.6 * Math.sin(a), null, 10, 8);
  }
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (s) {
    cyl(0.7, 0.9, M.hallH - 2, MAT.marble, s[0] * (hs - 1), fy + (M.hallH - 2) / 2, mz + s[1] * (hs - 1));
  });
  // ---- 20 guest rooms ----
  for (var n = 1; n <= 20; n++) buildRoom(n);
  // ---- upper floor slab (ring around the hall void) + balustrade ----
  var uy = fy + 6; // 21.2
  function slab(x0, z0, x1, z1) {
    box(x1 - x0, 0.3, z1 - z0, MAT.marblePlain, (x0 + x1) / 2, uy - 0.15, (z0 + z1) / 2);
  }
  // north slab (hole over the NE stair well x 14..26, z -237..-233)
  slab(-28.45, -252.6, 14, -233.02); slab(26, -252.6, 28.45, -233.02);
  slab(14, -252.6, 26, -237);
  // south slab (hole over the SW stair well x -26..-14, z -215..-211)
  slab(-28.45, -215.28, -14, -195.7); slab(-14, -215.28, 28.45, -195.7);
  slab(-26, -211, -14, -195.7);
  // east + west slabs
  slab(8.87, -233.02, 28.45, -215.28);
  slab(-28.45, -233.02, -8.87, -215.28);
  // balustrade around the hall void (upper floor)
  box(M.hall + 0.4, 1.1, 0.3, MAT.marble, 0, uy + 0.55, mz - hs - 0.2);
  box(M.hall + 0.4, 1.1, 0.3, MAT.marble, 0, uy + 0.55, mz + hs + 0.2);
  box(0.3, 1.1, M.hall + 0.4, MAT.marble, -hs - 0.2, uy + 0.55, mz);
  box(0.3, 1.1, M.hall + 0.4, MAT.marble, hs + 0.2, uy + 0.55, mz);
  addCollider(-hs - 0.4, mz - hs - 0.5, hs + 0.4, mz - hs + 0.1, uy, uy + 1.2);
  addCollider(-hs - 0.4, mz + hs - 0.1, hs + 0.4, mz + hs + 0.5, uy, uy + 1.2);
  addCollider(-hs - 0.5, mz - hs, -hs + 0.1, mz + hs, uy, uy + 1.2);
  addCollider(hs - 0.1, mz - hs, hs + 0.5, mz + hs, uy, uy + 1.2);
  // ---- stairs (visual ramps matching the groundHeight stair zones) ----
  function stairMesh(x0, x1, zc, dir) {
    var len = x1 - x0, cx = (x0 + x1) / 2;
    var ramp = new THREE.Mesh(new THREE.BoxGeometry(len + 1, 0.4, 4), MAT.path);
    ramp.position.set(cx, fy + 3, zc);
    ramp.rotation.z = dir * Math.atan2(6, len);
    sceneGroup.add(ramp);
    // side rails
    var rail = new THREE.Mesh(new THREE.BoxGeometry(len + 1, 0.25, 0.25), MAT.gold);
    rail.position.set(cx, fy + 4.6, zc - 1.9); rail.rotation.z = dir * Math.atan2(6, len);
    sceneGroup.add(rail);
    var rail2 = rail.clone(); rail2.position.z = zc + 1.9; sceneGroup.add(rail2);
  }
  stairMesh(14, 26, -235, 1);    // NE flight: low at x=14, high at x=26
  stairMesh(-26, -14, -213, -1); // SW flight: low at x=-26, high at x=-14
}

/* ---------------- parking + garage + demo car ---------------- */
var garage = null;
function buildParkingGarage() {
  // parking area (east forecourt) — 10 marked bays
  var px = 100, pz = 225;
  var lot = new THREE.Mesh(new THREE.PlaneGeometry(46, 28), MAT.asphalt);
  lot.rotation.x = -Math.PI / 2; lot.position.set(px, 0.03, pz); sceneGroup.add(lot);
  for (var i = 0; i < 11; i++) {
    box(0.18, 0.05, 11, MAT.white, px - 22 + i * 4.4, 0.06, pz - 6);
    box(0.18, 0.05, 11, MAT.white, px - 22 + i * 4.4, 0.06, pz + 6);
  }
  var sign = textPlane('Parking', 8, 2, { bg: '#1c4d7a', fg: '#ffffff', font: 150 });
  sign.position.set(px, 4.6, pz - 15); sceneGroup.add(sign);
  cyl(0.12, 0.12, 4.6, MAT.woodDark, px - 3.4, 2.3, pz - 15);
  cyl(0.12, 0.12, 4.6, MAT.woodDark, px + 3.4, 2.3, pz - 15);
  // two static parked cars (scenery — the player's own car is the persistent one)
  buildCar(px - 15, pz - 6, 0, 0x8a1a1a);
  buildCar(px - 6, pz + 6, Math.PI, 0x1a3a6b);
  // scenery cars are solid: nobody walks through a parked car
  addCollider(px - 17.2, pz - 7, px - 12.8, pz - 5, 0, 2);
  addCollider(px - 8.2, pz + 5, px - 3.8, pz + 7, 0, 2);

  // garage (west forecourt), door faces south (toward the gate road)
  var gx = -100, gz = 225, GW = 24, GD = 16, GH = 8;
  box(GW, GH, 0.8, MAT.sand, gx, GH / 2, gz - GD / 2);            // north wall
  box(GW, GH, 0.8, MAT.sand, gx, GH / 2, gz + GD / 2 - 0.8);     // south wall (door gap below)
  box(0.8, GH, GD, MAT.sand, gx - GW / 2, GH / 2, gz);           // west wall
  box(0.8, GH, GD, MAT.sand, gx + GW / 2, GH / 2, gz);           // east wall
  box(GW + 1, 0.6, GD + 1, MAT.sandDark, gx, GH + 0.3, gz);      // roof
  // south wall segments either side of the 9 m door
  box((GW - 9) / 2, GH, 0.8, MAT.sand, gx - (9 / 2 + (GW - 9) / 4), GH / 2, gz + GD / 2 - 0.8);
  box((GW - 9) / 2, GH, 0.8, MAT.sand, gx + (9 / 2 + (GW - 9) / 4), GH / 2, gz + GD / 2 - 0.8);
  box(9, GH - 6, 0.8, MAT.sand, gx, 6 + (GH - 6) / 2, gz + GD / 2 - 0.8); // lintel above door
  // garage door panel (slides up)
  var door = box(9, 6, 0.4, MAT.woodDark, gx, 3, gz + GD / 2 - 0.4);
  // interior: floor + workbench + light
  var fl = new THREE.Mesh(new THREE.PlaneGeometry(GW - 2, GD - 2), MAT.path);
  fl.rotation.x = -Math.PI / 2; fl.position.set(gx, 0.06, gz); sceneGroup.add(fl);
  box(4, 1, 1.2, MAT.wood, gx - 8, 0.5, gz - 5);
  var lamp = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.2), MAT.chand);
  lamp.rotation.x = Math.PI / 2; lamp.position.set(gx, GH - 0.2, gz); sceneGroup.add(lamp);
  // colliders (walls; door gap is blocked by the door panel collider while closed)
  addCollider(gx - GW / 2, gz - GD / 2 - 0.8, gx + GW / 2, gz - GD / 2, 0, GH);
  addCollider(gx - GW / 2, gz + GD / 2 - 1.6, gx - 4.5, gz + GD / 2, 0, GH);
  addCollider(gx + 4.5, gz + GD / 2 - 1.6, gx + GW / 2, gz + GD / 2, 0, GH);
  addCollider(gx - GW / 2 - 0.8, gz - GD / 2, gx - GW / 2, gz + GD / 2, 0, GH);
  addCollider(gx + GW / 2, gz - GD / 2, gx + GW / 2 + 0.8, gz + GD / 2, 0, GH);
  var doorCol = addCollider(gx - 4.5, gz + GD / 2 - 1.6, gx + 4.5, gz + GD / 2, 0, 6);
  garage = { door: door, col: doorCol, open: false, openT: 0,
             front: new THREE.Vector3(gx, 0, gz + GD / 2 + 2), timer: 0 };
  var gsign = textPlane('Garage', 7, 1.8, { bg: '#1c4d7a', fg: '#ffffff', font: 150 });
  gsign.position.set(gx, GH - 1.4, gz + GD / 2 + 0.5); sceneGroup.add(gsign);
}

// Simple demo car (white Fortuner-style SUV silhouette, boxy).
function buildCar(x, z, angle, color) {
  var g = new THREE.Group();
  g.position.set(x, 0, z); g.rotation.y = angle || 0;
  sceneGroup.add(g);
  var bodyMat = new THREE.MeshLambertMaterial({ color: color || 0xf0f0f0 });
  box(4.4, 0.85, 2, bodyMat, 0, 0.75, 0, g);
  box(2.4, 0.75, 1.8, bodyMat, -0.2, 1.5, 0, g);
  box(4.42, 0.3, 2.02, MAT.woodDark, 0, 0.45, 0, g);
  [[-1.5, -0.95], [1.5, -0.95], [-1.5, 0.95], [1.5, 0.95]].forEach(function (w) {
    var wh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 12), MAT.woodDark);
    wh.rotation.x = Math.PI / 2; wh.position.set(w[0], 0.42, w[1]); g.add(wh);
  });
  box(0.2, 0.25, 0.5, MAT.chand, 2.25, 0.85, -0.6, g);
  box(0.2, 0.25, 0.5, MAT.chand, 2.25, 0.85, 0.6, g);
  return g;
}

/* ---- parked-car persistence: a parked car NEVER disappears ---- */
var Parking = {
  save: function (x, z, angle) {
    try { localStorage.setItem(LS_CAR, JSON.stringify({ x: x, z: z, angle: angle, savedAt: Date.now() })); } catch (e) {}
  },
  load: function () {
    try { var raw = localStorage.getItem(LS_CAR); return raw ? JSON.parse(raw) : null; }
    catch (e) { return null; }
  },
  clear: function () { try { localStorage.removeItem(LS_CAR); } catch (e) {} }
};

/* ---------------- build + update + public API ---------------- */
// Map marker for the in-game map (minimap + full map): the palace shows
// prominently as the Taj Mahal. Game coords are set at integration time,
// once the exact open-land plot near Sukkur is picked on the real map.
var mapMarker = {
  name: 'Taj Mahal',
  label: 'Taj Mahal — Admin House',
  x: 0, z: 0,                 // palace-local centre (the mausoleum)
  gameCoords: null,          // {lon, lat} — set by the game at integration
  setGameCoords: function (lon, lat) {
    mapMarker.gameCoords = { lon: lon, lat: lat };
    return mapMarker;
  }
};

function build(scene, opts) {
  opts = opts || {};
  initMaterials();
  sceneGroup = new THREE.Group();
  scene.add(sceneGroup);
  // In the live game the world already has its own sky, lights and terrain:
  // opts.lights=false skips the module's own lights, opts.ground=false skips
  // its standalone ground/river/road/plaza (the real Indus and roads are there).
  if (opts.lights !== false) {
    if (!scene.background) scene.background = new THREE.Color(0x9fc8e8);
    if (!scene.fog) scene.fog = new THREE.Fog(0xcfe5f5, 900, 2600);
    var hemi = new THREE.HemisphereLight(0xbfd9ff, 0x8a7a5a, 0.85);
    scene.add(hemi);
    var sun = new THREE.DirectionalLight(0xfff2d8, 1.15);
    sun.position.set(300, 420, 250);
    scene.add(sun);
  }
  if (opts.ground !== false) buildGround();
  buildWall();
  buildWallGate('south'); buildWallGate('north');
  buildWallGate('west'); buildWallGate('east');
  buildTerraceAndMausoleum();
  buildMosqueAndJawab();
  buildGreatGate();
  buildCharbagh();
  buildInterior();
  buildParkingGarage();
  // Merge the static meshes by material (one draw call per material instead
  // of one per mesh): the palace drops from ~600 draw calls to under 100,
  // which is what keeps the game smooth on a phone. Animated parts are
  // never merged: gate panels, room-door hinges, the garage door and the
  // fountain jets keep moving. Text plates keep their own texture/material
  // (one mesh each) and InstancedMesh parts are already single calls.
  var merged = { merged: 0, removed: 0 };
  if (opts.merge !== false) merged = mergeStaticMeshes();
  return {
    group: sceneGroup, doors: doors, colliders: colliders,
    garage: garage, mapMarker: mapMarker, merged: merged
  };
}

/* Merge every static mesh that shares a material into one mesh per material.
   Geometry is baked into group-local coordinates (matrixWorld at build time),
   so the merged meshes move with the group exactly like the originals. */
function mergeStaticMeshes() {
  sceneGroup.updateMatrixWorld(true);
  var excluded = new Set();
  doors.forEach(function (d) {
    if (d.panels) { excluded.add(d.panels.left); excluded.add(d.panels.right); }
    if (d.hinge) excluded.add(d.hinge);
  });
  if (garage && garage.door) excluded.add(garage.door);
  anim.fountains.forEach(function (f) { excluded.add(f.mesh); });
  function isExcluded(o) {
    var p = o;
    while (p) { if (excluded.has(p)) return true; p = p.parent; }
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

function update(dt, t, playerPos, carPos) {
  // fountain jets pulse
  for (var i = 0; i < anim.fountains.length; i++) {
    var f = anim.fountains[i];
    var s = 1 + 0.3 * Math.sin(t * 2.2 + f.phase);
    f.mesh.scale.set(1, s, 1);
  }
  // door animations (gates slide, room doors swing)
  for (var j = 0; j < doors.length; j++) {
    var d = doors[j];
    var target = d.open ? 1 : 0;
    if (Math.abs(d.animT - target) < 0.001 && d.animT === target) continue;
    d.animT += (target - d.animT) * Math.min(1, dt * 4);
    if (Math.abs(d.animT - target) < 0.01) d.animT = target;
    if (d.panels) {
      var W = 12, slide = d.animT * (W / 2);
      d.panels.left.position.x = -W / 4 - slide;
      d.panels.right.position.x = W / 4 + slide;
    }
    if (d.hinge) d.hinge.rotation.y = d.swing * d.animT * 1.9;
  }
  // garage door: auto-opens on approach (player or car), closes 5 s after
  if (garage) {
    var near = false;
    if (playerPos) {
      var dx = playerPos.x - garage.front.x, dz = playerPos.z - garage.front.z;
      if (dx * dx + dz * dz < 14 * 14) near = true;
    }
    if (!near && carPos) {
      var cx = carPos.x - garage.front.x, cz = carPos.z - garage.front.z;
      if (cx * cx + cz * cz < 14 * 14) near = true;
    }
    if (near) { garage.open = true; garage.timer = 0; }
    else {
      garage.timer += dt;
      if (garage.timer > 5) garage.open = false;
    }
    var gt = garage.open ? 1 : 0;
    garage.openT += (gt - garage.openT) * Math.min(1, dt * 3);
    if (Math.abs(garage.openT - gt) < 0.02) garage.openT = gt;
    garage.door.position.y = 3 + garage.openT * 5.6;
    garage.col.active = garage.openT < 0.5;
  }
}

function counts() {
  var rooms = 0, gates = 0;
  doors.forEach(function (d) { if (d.kind === 'room') rooms++; else gates++; });
  return { doors: doors.length, rooms: rooms, gates: gates,
           colliders: colliders.length, fountains: 4, jets: anim.fountains.length,
           minarets: 4, pavilions: 4, trees: 60 };
}

window.Palace = {
  version: '1.0.0',
  M: M, Z: Z, X: X,
  build: build,
  update: update,
  buildCar: buildCar,
  Admin: Admin,
  Parking: Parking,
  doors: doors,
  doorsById: doorsById,
  colliders: colliders,
  groundHeight: groundHeight,
  stairProgress: stairProgress,
  tryOpen: tryOpen,
  closeDoor: closeDoor,
  nearestDoor: nearestDoor,
  mapMarker: mapMarker,
  counts: counts,
  get garage() { return garage; }
};

})();
