/* GPA Sindh — REALISM PASS 2026-12-13 (boss order: cars, people and the
   player must not look like boxes; make them realistic, keep it light on
   the TECNO CAMON 20, no regressions).

   Loaded LAST (after pakistan-map.js). It only wraps existing global
   builders; it never edits the 17MB base index.html game code.

   PEOPLE: NPCs were built with makePerson(o) — detail OFF — so they had
   no eyes/face, single-piece arms/legs (no elbows/knees) and a merged
   waistcoat: that is why they read as stiff boxes. The player already
   gets detail=true. This wrap builds EVERY person with detail=true
   (face, elbow/knee joints, swinging waistcoat panels, cloth hem), then
   merges the tiny static face meshes (eyes/nose/mouth/brows/ears/
   moustache/hairline) into ONE vertex-coloured mesh so the extra draw
   calls stay small. NPCs also get a natural skin-tone and height
   variation so a crowd is not 32 clones. The player (detail already
   true) is left exactly as before.

   TRAFFIC CARS: owned cars already get full detail (glass, mirrors,
   handles, grille, plate) from GPA_GFX.detailVehicle, but traffic cars
   deliberately got ONLY a lamps mesh, so the cars the boss actually
   sees driving past are flat boxes. This wrap adds ONE merged trim mesh
   per traffic vehicle — mirrors, door handles, grille + chrome bar,
   front/rear bumpers, side skirts, B-pillars, exhaust, roof rails on
   SUV/van — 1 extra draw call per vehicle, frustum-culled like the
   rest. Fortuner GLB cars are never touched. Bikes/rickshaws skipped.

   Everything is guarded: any failure leaves the original builder's
   result untouched. */
(function () {
  if (typeof THREE === "undefined") return;

  /* ---------- people ---------- */
  var SKINS = [0xd9a066, 0xc98a54, 0xb97a45, 0xe3ac72, 0xa96b3a, 0xd29a5f];
  var _skinSeq = 0;

  function mergeFaceBits(parts) {
    try {
      if (typeof _mergeGeos !== "function" || typeof _mergeMatBody !== "function") return;
      var body = parts.body;
      if (!body) return;
      var items = [], kill = [];
      body.children.slice().forEach(function (m) {
        if (!m.isMesh || !m.geometry || !m.material || m.material.map) return;
        if (m.position.y < 1.6) return;                 /* head area only */
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        var bb = m.geometry.boundingBox;
        var sx = (bb.max.x - bb.min.x) * Math.abs(m.scale.x);
        var sy = (bb.max.y - bb.min.y) * Math.abs(m.scale.y);
        var sz = (bb.max.z - bb.min.z) * Math.abs(m.scale.z);
        if (Math.max(sx, sy, sz) > 0.17) return;        /* keep head/cap/beard */
        m.updateMatrix();
        items.push({
          geo: m.geometry, matrix: m.matrix.clone(),
          color: (m.material.color) ? m.material.color.getHex() : 0xffffff
        });
        kill.push(m);
      });
      if (items.length < 3) return;                     /* nothing worth merging */
      var merged = new THREE.Mesh(_mergeGeos(items), _mergeMatBody());
      kill.forEach(function (m) { body.remove(m); });
      body.add(merged);
      if (parts.eyeL && kill.indexOf(parts.eyeL) >= 0) parts.eyeL = null;
      if (parts.eyeR && kill.indexOf(parts.eyeR) >= 0) parts.eyeR = null;
    } catch (e) { /* face merge is cosmetic only */ }
  }

  if (typeof makePerson === "function" && !makePerson._realismWrapped) {
    var _origMakePerson = makePerson;
    makePerson = function (o, detail) {
      var isNpc = !detail;
      o = o || {};
      if (isNpc && o.skin == null) {
        o = Object.assign({}, o, { skin: SKINS[(_skinSeq++) % SKINS.length] });
      }
      var parts = _origMakePerson(o, true);             /* detail for everyone */
      try {
        mergeFaceBits(parts);
        if (isNpc && parts.group) {
          var h = 0.95 + Math.random() * 0.09;          /* 0.95–1.04 height */
          parts.group.scale.set(h, h, h);
        }
      } catch (e) {}
      return parts;
    };
    makePerson._realismWrapped = true;
  }

  /* ---------- traffic vehicles ---------- */
  function trafficTrim(g) {
    try {
      var ud = g.userData || {};
      if (!ud.traffic || ud.isFortunerGLB || ud._realismTrim) return;
      var type = ud.type || "";
      if (/fortuner/i.test(type)) return;
      var spec = (typeof CAR_SPECS !== "undefined" && CAR_SPECS[type]) || {};
      var kind = ud.kind || spec.kind || "sedan";
      if (kind === "bike" || kind === "bicycle" || kind === "rickshaw") return;
      if (typeof mergeParts !== "function" || typeof _mergeMatBody !== "function") return;
      var L = ud.L || spec.L || 4.4, W = ud.W || spec.W || 2.0;
      var bodyH = spec.bodyH || 1.0, cabL = spec.cabL || L * 0.45;
      var cabZ = (spec.cabZ == null) ? -0.3 : spec.cabZ;
      var roofH = spec.roofH || 0.72;
      var DARK = 0x14181d, GREY = 0x2a2f36, CHROME = 0xb9c2ca;
      var big = (kind === "bus" || kind === "truck");
      var parts = [
        /* mirrors (stalk + head) */
        { box: [0.05, 0.05, 0.16], x: -(W / 2 + 0.03), y: bodyH + 0.42, z: cabZ + cabL / 2 - 0.12, c: DARK },
        { box: [0.05, 0.05, 0.16], x: (W / 2 + 0.03), y: bodyH + 0.42, z: cabZ + cabL / 2 - 0.12, c: DARK },
        { box: [0.07, 0.16, 0.24], x: -(W / 2 + 0.10), y: bodyH + 0.46, z: cabZ + cabL / 2 - 0.12, c: DARK },
        { box: [0.07, 0.16, 0.24], x: (W / 2 + 0.10), y: bodyH + 0.46, z: cabZ + cabL / 2 - 0.12, c: DARK },
        /* grille + chrome bar */
        { box: [W * 0.44, 0.24, 0.06], y: 0.58, z: L / 2 + 0.01, c: 0x0c0e11 },
        { box: [W * 0.44, 0.05, 0.07], y: 0.66, z: L / 2 + 0.01, c: CHROME },
        /* bumpers */
        { box: [W * 0.97, 0.30, 0.20], y: 0.40, z: L / 2 - 0.03, c: GREY },
        { box: [W * 0.97, 0.30, 0.20], y: 0.42, z: -L / 2 + 0.03, c: GREY },
        /* side skirts */
        { box: [0.06, 0.24, L * 0.60], x: -(W / 2 - 0.01), y: 0.34, c: GREY },
        { box: [0.06, 0.24, L * 0.60], x: (W / 2 - 0.01), y: 0.34, c: GREY },
        /* exhaust */
        { cyl: [0.055, 0.055, 0.30, 10], x: W * 0.26, y: 0.26, z: -L / 2 - 0.08, rx: Math.PI / 2, c: 0x8a929c }
      ];
      if (!big) {
        /* door handles (4) */
        [-1, 1].forEach(function (s) {
          [-0.26, 0.26].forEach(function (f) {
            parts.push({ box: [0.03, 0.05, 0.24], x: s * (W / 2 + 0.01), y: bodyH * 0.68, z: cabZ + cabL * f, c: DARK });
          });
          /* B-pillar */
          parts.push({ box: [0.04, 0.44, 0.07], x: s * (W / 2 + 0.005), y: bodyH + roofH * 0.52, z: cabZ, c: DARK });
        });
        /* roof rails on SUV / van */
        if (kind === "suv" || kind === "van") {
          var ry = 0.28 + bodyH + roofH;
          parts.push({ box: [0.05, 0.05, cabL * 0.78], x: -W * 0.33, y: ry, z: cabZ, c: DARK });
          parts.push({ box: [0.05, 0.05, cabL * 0.78], x: W * 0.33, y: ry, z: cabZ, c: DARK });
        }
      }
      var mesh = new THREE.Mesh(mergeParts(parts), _mergeMatBody());
      mesh.userData._realismTrim = true;
      g.add(mesh);
      ud._realismTrim = true;
    } catch (e) { /* trim is cosmetic only */ }
  }

  if (typeof spawnVehicle === "function" && !spawnVehicle._realismWrapped) {
    var _origSpawnVehicle = spawnVehicle;
    spawnVehicle = function (type, x, z, traffic, route, rotY) {
      var g = _origSpawnVehicle(type, x, z, traffic, route, rotY);
      if (g && traffic) trafficTrim(g);
      return g;
    };
    spawnVehicle._realismWrapped = true;
  }

  window.__realismPass = true;
})();
