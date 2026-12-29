'use strict';
/**
 * Express app factory. createApp(pool) -> express app.
 * Routes:
 *   GET  /health                 -> { ok, service, time }
 *   GET  /                      -> status page (server/public/index.html)
 *   POST /api/game/:action       -> 47 game actions
 *   POST /api/admin/:action      -> 24 admin-website actions
 *   GET  /api/actions            -> machine-readable list of all actions
 *   /client/*                    -> game client files (added when the source
 *                                   bundle is obtained; see client/README.md)
 */
const express = require('express');
const path = require('path');
const fs = require('fs');
const zlib = require('zlib');
const gameRouter = require('./game');
const adminRouter = require('./adminsite');

function createApp(pool) {
  const app = express();
  app.locals.pool = pool;

  // JSON bodies (game saves can be large-ish).
  app.use(express.json({ limit: '5mb' }));

  // Minimal CORS so the game/admin pages work from any origin while testing.
  // In production the client is served from this same origin.
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });

  app.get('/health', (req, res) => {
    res.json({ ok: true, service: 'sindh-open-world-game-server', time: new Date().toISOString() });
  });

  // Stage 36 diagnostic beacon: client entry steps/heap/longtask/
  // errors/fetch timing, kept in memory (last 20 sessions, 150
  // events each) so a crashed cloud/phone tab still leaves
  // evidence. Sanitized whitelist only — no token/save/cookie
  // content is stored even if a client sent it.
  const _diag36 = new Map();
  const _diagClean = (v, depth) => {
    if (v === null || typeof v === 'number' || typeof v === 'boolean') return v;
    if (typeof v === 'string') return v.slice(0, 200);
    if (depth > 2 || typeof v !== 'object') return undefined;
    const out = {};
    for (const k of Object.keys(v).slice(0, 24)) {
      if (/token|pass|cookie|auth|secret|save_json/i.test(k)) continue;
      const c = _diagClean(v[k], depth + 1);
      if (c !== undefined) out[k.slice(0, 40)] = c;
    }
    return out;
  };
  app.post('/api/diag36', (req, res) => {
    try {
      const b = req.body || {};
      const sid = String(b.sid || 'unknown').slice(0, 40);
      const ev = _diagClean(b, 0) || {};
      ev.receivedAt = new Date().toISOString();
      let sess = _diag36.get(sid);
      if (!sess) {
        sess = { sid, firstAt: ev.receivedAt, events: [] };
        _diag36.set(sid, sess);
        while (_diag36.size > 20) _diag36.delete(_diag36.keys().next().value);
      }
      sess.lastAt = ev.receivedAt;
      sess.events.push(ev);
      if (sess.events.length > 150) sess.events.splice(0, sess.events.length - 150);
      res.json({ ok: true });
    } catch (e) { res.json({ ok: false }); }
  });
  app.get('/api/diag36', (req, res) => {
    const sid = req.query && req.query.sid ? String(req.query.sid) : null;
    const sessions = [..._diag36.values()].reverse()
      .filter((s) => !sid || s.sid === sid)
      .map((s) => ({ sid: s.sid, firstAt: s.firstAt, lastAt: s.lastAt,
        count: s.events.length, events: s.events }));
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, sessions });
  });

  app.get('/api/actions', (req, res) => {
    const game = Object.keys(require('./game-actions.json'));
    const admin = Object.keys(require('./admin-actions.json'));
    res.json({ ok: true, game, admin });
  });

  app.use('/api/game', gameRouter);
  app.use('/api/admin', adminRouter);

  // Game client (static files) — lives in server/client/ once the source
  // bundle is obtained. Until then /client returns 503 with an explanation.
  // Lag fix 2026-12-13: gzip the big client JS/HTML (punjab-roads.js ~18MB,
  // index.html ~17MB) — cached compressed copy per file version, so phones
  // download a fraction of the bytes. Falls through to static otherwise.
  const _gzCache = new Map();
  // Stage 31: the two inline base64 texture packs are 15.8 MB of the
  // 17.4 MB index and splash preload decoded every image before login.
  // Serve them as separate deferred scripts extracted from index.html;
  // stage31.js loads them only after the world is playable.
  const _texCache31 = {};
  function _extractTex31(marker) {
    if (_texCache31[marker]) return _texCache31[marker];
    const html = fs.readFileSync(path.join(__dirname, '..', 'client', 'index.html'), 'utf8');
    const re = new RegExp('<script>(/\\* GPA-GFX-PACK: ' + marker + '[\\s\\S]*?)</script>');
    const m = html.match(re);
    _texCache31[marker] = m ? m[1] : '';
    return _texCache31[marker];
  }
  app.get('/client/stage31-gfx-tex.js', (req, res) => {
    res.setHeader('Content-Type', 'application/javascript');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(_extractTex31('textures \\(base64 atlases\\)'));
  });
  app.get('/client/stage31-veh-tex.js', (req, res) => {
    res.setHeader('Content-Type', 'application/javascript');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(_extractTex31('vehicle textures \\(base64\\)'));
  });
  app.use('/client', (req, res, next) => {
    try {
      if (req.method !== 'GET') return next();
      const rel = decodeURIComponent(req.path);
      const isIndex = rel === '/' || rel === '/index.html';
      if (!isIndex && (!/\.(js|html|css|json|txt)$/.test(rel) || rel.includes('..'))) return next();
      const wantsGzip = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
      if (!isIndex && !wantsGzip) return next();
      const file = path.join(__dirname, '..', 'client', isIndex ? 'index.html' : rel);
      const st = fs.statSync(file);
      if (!st.isFile() || (!isIndex && st.size < 4096)) return next();
      // Cache-busting version per injected file (mtime+size): a changed
      // realism.js/stage2.js always gets a NEW url, so no browser can run
      // a stale copy. ROOT CAUSE of the 2026-12-13 Stage 2 playtest FAIL:
      // the index was served with max-age=3600, so the test browser reused
      // the pre-Stage-2 index (no stage2 tag at all) for up to an hour.
      const _ver = (name) => {
        try { const s = fs.statSync(path.join(__dirname, '..', 'client', name));
          return Math.round(s.mtimeMs) + '-' + s.size; } catch (e) { return '0'; }
      };
      const key = file + ':' + st.mtimeMs + ':' + st.size + ':' +
        (isIndex ? _ver('realism.js') + ':' + _ver('stage2.js') + ':' + _ver('buildings.js') + ':' + _ver('stage3.js') + ':' + _ver('testlogin.js') + ':' + _ver('stage4.js') + ':' + _ver('stage5.js') + ':' + _ver('stage6.js') + ':' + _ver('stage7.js') + ':' + _ver('stage8.js') + ':' + _ver('stage9.js') + ':' + _ver('stage10.js') + ':' + _ver('stage11.js') + ':' + _ver('stage12.js') + ':' + _ver('stage13.js') + ':' + _ver('stage14.js') + ':' + _ver('stage15.js') + ':' + _ver('stage16.js') + ':' + _ver('stage17.js') + ':' + _ver('stage18.js') + ':' + _ver('stage19.js') + ':' + _ver('stage20.js') + ':' + _ver('stage21.js') + ':' + _ver('stage22.js') + ':' + _ver('stage23.js') + ':' + _ver('stage24.js') + ':' + _ver('stage25.js') + ':' + _ver('stage26.js') + ':' + _ver('stage27.js') + ':' + _ver('stage28.js') + ':' + _ver('stage29.js') + ':' + _ver('stage30.js') + ':' + _ver('stage31.js') + ':' + _ver('stage32.js') + ':' + _ver('stage33.js') + ':' + _ver('stage34.js') + ':' + _ver('stage35.js') + ':' + _ver('stage36.js') + ':' + _ver('stage37.js') + ':' + _ver('stage38.js') + ':' + _ver('stage39.js') + ':' + _ver('stage40.js') + ':' : '') +
        (wantsGzip ? 'gz' : 'raw');
      let buf = _gzCache.get(key);
      if (!buf) {
        let raw = fs.readFileSync(file);
        if (isIndex) {
          // Realism pass 2026-12-13: load realism.js LAST without editing
          // the 17MB base index.html (too big for the GitHub connector).
          let html = raw.toString('utf8');
          // Stage 25 2026-12-16: Continue freeze/crash root cause.
          // EARLY tag (before realism/stage2) installs the loop gate
          // before repair stages register ~70+ intervals/RAF loops;
          // LATE tag after stage24 serializes Continue/world-build.
          // Stage 26: html must be declared BEFORE the early-tag
          // check — referencing it first threw, the catch fell
          // through to the raw index, and NO stage script loaded
          // (the game opened, but every repair was missing).
          // Stage 28 2026-12-16: Continue/world-load crash. EARLY
          // tag goes in <head> BEFORE base CSS/body/scripts (the
          // Stage25/27 "early" tags are appended before </body>,
          // after the whole 17 MB index has parsed): Low tier
          // presented to base PERF init, THREE/renderer/texture
          // interception, interval+animate dedupe, overlay strip.
          // LATE tag after stage27 cleans the overlay leak.
          if (!html.includes('stage28.js?phase=early')) {
            const tag28 = '<script src="stage28.js?phase=early&v=' +
              _ver('stage28.js') + '"></script>\n';
            html = html.includes('<meta charset="utf-8"/>')
              ? html.replace('<meta charset="utf-8"/>',
                  '<meta charset="utf-8"/>\n' + tag28)
              : html.replace('<head>', '<head>\n' + tag28);
          }
          // Stage 33 EARLY (head, with Stage28 early): drive
          // column hidden until world done; deferred-script gate
          // queues Stage30/31 appends for paced release after
          // worldDone + grace (post-entry parse saturation was
          // measured heap 68->164MB, 9.5s longtask, page dead).
          if (!html.includes('stage33.js?phase=early')) {
            const tag33 = '<script src="stage33.js?phase=early&v=' +
              _ver('stage33.js') + '"></script>\n';
            html = html.includes('<meta charset="utf-8"/>')
              ? html.replace('<meta charset="utf-8"/>',
                  '<meta charset="utf-8"/>\n' + tag33)
              : html.replace('<head>', '<head>\n' + tag33);
          }
          // Stage 34 EARLY (head): proven early-tap deadlock —
          // Continue is clickable before Stage31 clears the
          // Project6 gate, so an early tap waits 30 s for a
          // deferred script and aborts with the button disabled.
          // Capture-phase gate queues the tap until Stage34 LATE.
          if (!html.includes('stage34.js?phase=early')) {
            const tag34 = '<script src="stage34.js?phase=early&v=' +
              _ver('stage34.js') + '"></script>\n';
            html = html.includes('<meta charset="utf-8"/>')
              ? html.replace('<meta charset="utf-8"/>',
                  '<meta charset="utf-8"/>\n' + tag34)
              : html.replace('<head>', '<head>\n' + tag34);
          }
          // Stage 36 EARLY (head, FIRST): diagnostic beacon —
          // must run before every other stage so a crashed tab
          // still leaves step/heap/longtask evidence on server.
          if (!html.includes('stage36.js')) {
            const tag36 = '<script src="stage36.js?v=' +
              _ver('stage36.js') + '"></script>\n';
            html = html.includes('<meta charset="utf-8"/>')
              ? html.replace('<meta charset="utf-8"/>',
                  '<meta charset="utf-8"/>\n' + tag36)
              : html.replace('<head>', '<head>\n' + tag36);
          }
          if (!html.includes('stage25.js?phase=early')) {
            html = html.replace('</body>',
              '<script src="stage25.js?phase=early&v=' + _ver('stage25.js') + '"></script>\n</body>');
          }
          // Stage 27 2026-12-16: world-build crash 42-74%. EARLY tag
          // (after Stage25 early, before realism/stage2..26) gates
          // Stage26's ungated intervals, retires old clock loops,
          // forces Low quality and caps renderer/geometry BEFORE
          // the build; LATE tag after stage26 chunks yields, defers
          // far builders and owns the clock.
          if (!html.includes('stage27.js?phase=early')) {
            html = html.replace('</body>',
              '<script src="stage27.js?phase=early&v=' + _ver('stage27.js') + '"></script>\n</body>');
          }
          if (!html.includes('realism.js')) {
            html = html.replace('</body>',
              '<script src="realism.js?v=' + _ver('realism.js') + '"></script>\n</body>');
          }
          // Stage 2 repairs 2026-12-13: navigation graph join, sky, clock,
          // map labels — loaded after realism.js, base index untouched.
          if (!html.includes('stage2.js')) {
            html = html.replace('</body>',
              '<script src="stage2.js?v=' + _ver('stage2.js') + '"></script>\n</body>');
          }
          // City buildings 2026-12-13 (boss: thodi thodi har sheher mein) —
          // after stage2.js, versioned like the others, base index untouched.
          if (!html.includes('buildings.js')) {
            html = html.replace('</body>',
              '<script src="buildings.js?v=' + _ver('buildings.js') + '"></script>\n</body>');
          }
          // Stage 3 repairs 2026-12-13: tour defects — after buildings.js.
          if (!html.includes('stage3.js')) {
            html = html.replace('</body>',
              '<script src="stage3.js?v=' + _ver('stage3.js') + '"></script>\n</body>');
          }
          if (!html.includes('testlogin.js')) {
            html = html.replace('</body>',
              '<script src="testlogin.js?v=' + _ver('testlogin.js') + '"></script>\n</body>');
          }
          if (!html.includes('stage4.js')) {
            html = html.replace('</body>',
              '<script src="stage4.js?v=' + _ver('stage4.js') + '"></script>\n</body>');
          }
          // Stage 5 repairs 2026-12-13: tour defects root causes, loaded last.
          if (!html.includes('stage5.js')) {
            html = html.replace('</body>',
              '<script src="stage5.js?v=' + _ver('stage5.js') + '"></script>\n</body>');
          }
          // Stage 6 2026-12-13: multiplayer visibility + 4-seat cars.
          if (!html.includes('stage6.js')) {
            html = html.replace('</body>',
              '<script src="stage6.js?v=' + _ver('stage6.js') + '"></script>\n</body>');
          }
          // Stage 7 2026-12-13: boss-ordered deficiency fixes, loaded last.
          if (!html.includes('stage7.js')) {
            html = html.replace('</body>',
              '<script src="stage7.js?v=' + _ver('stage7.js') + '"></script>\n</body>');
          }
          // Stage 8 2026-12-13: all remaining deficiencies, loaded last.
          if (!html.includes('stage8.js')) {
            html = html.replace('</body>',
              '<script src="stage8.js?v=' + _ver('stage8.js') + '"></script>\n</body>');
          }
          // Stage 9 2026-12-13: evening playtest failures, loaded last.
          if (!html.includes('stage9.js')) {
            html = html.replace('</body>',
              '<script src="stage9.js?v=' + _ver('stage9.js') + '"></script>\n</body>');
          }
          // Stage 10 2026-12-13: night playtest failures, loaded last.
          if (!html.includes('stage10.js')) {
            html = html.replace('</body>',
              '<script src="stage10.js?v=' + _ver('stage10.js') + '"></script>\n</body>');
          }
          // Stage 11 2026-12-14: Stage 10 playtest failures, loaded last.
          if (!html.includes('stage11.js')) {
            html = html.replace('</body>',
              '<script src="stage11.js?v=' + _ver('stage11.js') + '"></script>\n</body>');
          }
          // Stage 12 2026-12-14: Stage 11 playtest failures, loaded last.
          if (!html.includes('stage12.js')) {
            html = html.replace('</body>',
              '<script src="stage12.js?v=' + _ver('stage12.js') + '"></script>\n</body>');
          }
          // Stage 13 2026-12-14: Stage 12 playtest failures, loaded last.
          if (!html.includes('stage13.js')) {
            html = html.replace('</body>',
              '<script src="stage13.js?v=' + _ver('stage13.js') + '"></script>\n</body>');
          }
          // Stage 14 2026-12-14: ground alignment + Stage 13 failures, loaded last.
          if (!html.includes('stage14.js')) {
            html = html.replace('</body>',
              '<script src="stage14.js?v=' + _ver('stage14.js') + '"></script>\n</body>');
          }
          // Stage 15 2026-12-14: tyre/feet bbox ground, plinths, canopy,
          // pedals, canonical km, Sea View promenade, map repaint, loaded last.
          if (!html.includes('stage15.js')) {
            html = html.replace('</body>',
              '<script src="stage15.js?v=' + _ver('stage15.js') + '"></script>\n</body>');
          }
          // Stage 16 2026-12-14: Sea View tyre surface, exit/drive rescue,
          // route pill/beam, anchor km, garage panel, coast, loaded last.
          if (!html.includes('stage16.js')) {
            html = html.replace('</body>',
              '<script src="stage16.js?v=' + _ver('stage16.js') + '"></script>\n</body>');
          }
          // Stage 17 2026-12-15: Stage 16 playtest failures, loaded last.
          // PREPARED LOCALLY ONLY until boss ready for approval card.
          if (!html.includes('stage17.js')) {
            html = html.replace('</body>',
              '<script src="stage17.js?v=' + _ver('stage17.js') + '"></script>\n</body>');
          }
          // Stage 18 2026-12-16: Stage 17 playtest failures, loaded last.
          // PREPARED LOCALLY ONLY until boss ready for approval card.
          if (!html.includes('stage18.js')) {
            html = html.replace('</body>',
              '<script src="stage18.js?v=' + _ver('stage18.js') + '"></script>\n</body>');
          }
          // Stage 19 2026-12-16: Stage 18 playtest failures, loaded last.
          // PREPARED LOCALLY ONLY until boss ready for approval card.
          if (!html.includes('stage19.js')) {
            html = html.replace('</body>',
              '<script src="stage19.js?v=' + _ver('stage19.js') + '"></script>\n</body>');
          }
          // Stage 20 2026-12-16: Stage 19 playtest failures, loaded last.
          // PREPARED LOCALLY ONLY until boss ready for approval card.
          if (!html.includes('stage20.js')) {
            html = html.replace('</body>',
              '<script src="stage20.js?v=' + _ver('stage20.js') + '"></script>\n</body>');
          }
          // Stage 21 2026-12-16: Stage 20 playtest failures, loaded last.
          // PREPARED LOCALLY ONLY until boss ready for approval card.
          if (!html.includes('stage21.js')) {
            html = html.replace('</body>',
              '<script src="stage21.js?v=' + _ver('stage21.js') + '"></script>\n</body>');
          }
          // Stage 22 2026-12-16: Stage 21 playtest failures, loaded last.
          // PREPARED LOCALLY ONLY until boss ready for approval card.
          if (!html.includes('stage22.js')) {
            html = html.replace('</body>',
              '<script src="stage22.js?v=' + _ver('stage22.js') + '"></script>\n</body>');
          }
          // Stage 23 2026-12-16: Stage 22 playtest failures, loaded last.
          // PREPARED LOCALLY ONLY until boss ready for approval card.
          if (!html.includes('stage23.js')) {
            html = html.replace('</body>',
              '<script src="stage23.js?v=' + _ver('stage23.js') + '"></script>\n</body>');
          }
          // Stage 24 2026-12-16: Stage 23 Continue freeze at 30%
          // "Checking server" — hard server-check timeout, watchdog
          // rescue, RAF/bbox performance governor, loaded last.
          // PREPARED LOCALLY ONLY until boss ready for approval card.
          if (!html.includes('stage24.js')) {
            html = html.replace('</body>',
              '<script src="stage24.js?v=' + _ver('stage24.js') + '"></script>\n</body>');
          }
          if (!html.includes('stage25.js?phase=late')) {
            html = html.replace('</body>',
              '<script src="stage25.js?phase=late&v=' + _ver('stage25.js') + '"></script>\n</body>');
          }
          // Stage 26 2026-12-16: game opens; sunk Fortuner/character,
          // ENTER prompt, movement, yellow route, garage/duplicate
          // buy, labels, clocks, save toast. Loaded last.
          // PREPARED LOCALLY ONLY until boss ready for approval card.
          if (!html.includes('stage26.js')) {
            html = html.replace('</body>',
              '<script src="stage26.js?v=' + _ver('stage26.js') + '"></script>\n</body>');
          }
          if (!html.includes('stage27.js?phase=late')) {
            html = html.replace('</body>',
              '<script src="stage27.js?phase=late&v=' + _ver('stage27.js') + '"></script>\n</body>');
          }
          if (!html.includes('stage28.js?phase=late')) {
            html = html.replace('</body>',
              '<script src="stage28.js?phase=late&v=' + _ver('stage28.js') + '"></script>\n</body>');
          }
          // Stage 29 2026-12-17: world build failed at 40% —
          // Stage28 renderer cap recursed setSize<->setPixelRatio.
          // Guard fixed in stage28.js; stage29 is the safety net.
          if (!html.includes('stage29.js')) {
            html = html.replace('</body>',
              '<script src="stage29.js?v=' + _ver('stage29.js') + '"></script>\n</body>');
          }
          // Stage 30 2026-12-17: live Continue crash (heap 326-368MB
          // locally before entry). Defer heavy province DATA scripts
          // (~24.8MB) out of initial parse; stage30.js loads them
          // sequentially when buildProject5/6 run, after worldDone.
          ['punjab-roads.js','punjab-water-polys.js','punjab-water.js',
           'balochistan-roads.js','balochistan-water-polys.js','balochistan-water.js']
          .forEach(function (f) {
            html = html.replace('<script src="' + f + '"></script>',
              '<script type="text/plain" data-gpa-defer="' + f + '"></script>');
          });
          if (!html.includes('stage30.js')) {
            html = html.replace('</body>',
              '<script src="stage30.js?v=' + _ver('stage30.js') + '"></script>\n</body>');
          }
          // Stage 31 2026-12-17: Stage30 still crashed on Continue in
          // cloud though local passed. Strip the 15.8MB inline texture
          // packs from initial parse (served deferred above) and defer
          // remaining non-Sindh/map/landmark scripts (~5MB more).
          // stage31.js loads everything sequentially after worldDone.
          html = html.replace(/<script>\/\* GPA-GFX-PACK: textures \(base64 atlases\)[\s\S]*?<\/script>/,
            '<!-- stage31: gfx textures deferred -->');
          html = html.replace(/<script>\/\* GPA-GFX-PACK: vehicle textures \(base64\)[\s\S]*?<\/script>/,
            '<!-- stage31: vehicle textures deferred -->');
          ['palace.js','stadium.js','burj.js','fullmap-data.js','fullmap.js',
           'punjab-places.js','punjab-boundary.js','punjab-cities.js',
           'punjab-stations.js','punjab-railways.js','wave6-gate.js',
           'wave6-approach.js','punjab-terrain.js','project5.js',
           'balochistan-places.js','balochistan-boundary.js',
           'balochistan-terrain.js','balochistan-cities.js',
           'balochistan-stations.js','balochistan-railways.js',
           'p6-wave6-gate.js','p6-wave6-approach.js','project6.js',
           'pakistan-boundaries.js','pakistan-map.js']
          .forEach(function (f) {
            html = html.replace('<script src="' + f + '"></script>',
              '<script type="text/plain" data-gpa-defer31="' + f + '"></script>');
          });
          if (!html.includes('stage31.js')) {
            html = html.replace('</body>',
              '<script src="stage31.js?v=' + _ver('stage31.js') + '"></script>\n</body>');
          }
          // Stage 32 2026-12-17: live Continue hung at 30% "Checking
          // server" then crashed (local passed). Short server wait +
          // offline entry from local save, paint yield before build,
          // smaller build chunks. Loaded last.
          if (!html.includes('stage32.js')) {
            html = html.replace('</body>',
              '<script src="stage32.js?v=' + _ver('stage32.js') + '"></script>\n</body>');
          }
          // Stage 33 LATE 2026-12-17: profiled first-render
          // block (shader/uniform setup 1.7-2.3s in one task;
          // desktop Very High tier) + post-entry deferred-parse
          // saturation. Gradual entry render ramp, road graph
          // deferred past first frames, paint-yield ticks,
          // minimap throttled while settling, rescue watchdog.
          if (!html.includes('stage33.js?phase=late')) {
            html = html.replace('</body>',
              '<script src="stage33.js?phase=late&v=' + _ver('stage33.js') + '"></script>\n</body>');
          }
          // Stage 34 LATE: all stage scripts executed — release
          // the early-tap gate and fire any queued Continue tap.
          if (!html.includes('stage34.js?phase=late')) {
            html = html.replace('</body>',
              '<script src="stage34.js?phase=late&v=' + _ver('stage34.js') + '"></script>\n</body>');
          }
          // Stage 35: safe entry on software/weak GPUs (cloud
          // crash window = 4.6-7.3s first-render longtask).
          if (!html.includes('stage35.js')) {
            html = html.replace('</body>',
              '<script src="stage35.js?v=' + _ver('stage35.js') + '"></script>\n</body>');
          }
          // Stage 39 diagnostic/bisect (2026-12-22): Stage38
          // cloud diag proved death inside Stage38's yieldPaint
          // await (after step38-enter-start, before enter-call,
          // bindControls, initThree or WebGL). Stage37 died the
          // same way after its enter-start. So Stage37/38 tags
          // are NOT injected in this candidate; stage39.js
          // (beacons + entry tick probe, no yields, no caps)
          // replaces them for one deploy to separate causes.
          // stage37.js/stage38.js files stay in the repo.
          if (!html.includes('stage39.js')) {
            html = html.replace('</body>',
              '<script src="stage39.js?v=' + _ver('stage39.js') + '"></script>\n</body>');
          }
          // Stage 40: boss-phone black screen fix. Diag proved
          // animate throws every frame on CITY_POS[S.city].x
          // when S.city is outside the 20 Sindh cities, before
          // render; mapPlaceList cp.x same. stage40 registers
          // the missing city point + renders on frame error.
          if (!html.includes('stage40.js')) {
            html = html.replace('</body>',
              '<script src="stage40.js?v=' + _ver('stage40.js') + '"></script>\n</body>');
          }
          // Stage 41: boss screenshot 2026-12-29 Faisalabad — black
          // route-casing plane through player, HUD overlap/duplicate
          // city-time pill, DRIVE while on foot, giant nav pill,
          // map only Sindh (Pakistan scripts deferred by stage31).
          if (!html.includes('stage41.js')) {
            html = html.replace('</body>',
              '<script src="stage41.js?v=' + _ver('stage41.js') + '"></script>\n</body>');
          }
          // Stage 9 loading: queue an early Continue tap (scripts stage sat at 25%
          // for 13-26 s and the first Continue click did nothing
          // because its handler is only bound near the end of the
          // 17 MB index). The queue fires from stage9 once ready.
          if (!html.includes('__gpaContinueQueued')) {
            // Stage 28: no Fortuner GLB preloads on first load;
            // GLBs load on demand, one at a time.
            html = html.replace('id="btnContinue"',
              'id="btnContinue" onclick="if(!window.__gpaContinueReady){window.__gpaContinueQueued=true;this.textContent=\'Continue — loading, one moment…\';}"');
          }
          raw = Buffer.from(html, 'utf8');
        }
        buf = wantsGzip ? zlib.gzipSync(raw, { level: 6 }) : raw;
        if (_gzCache.size > 64) _gzCache.clear();
        _gzCache.set(key, buf);
      }
      if (wantsGzip) res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Content-Type', rel.endsWith('.js') ? 'application/javascript'
        : rel.endsWith('.css') ? 'text/css'
        : rel.endsWith('.json') ? 'application/json'
        : rel.endsWith('.txt') ? 'text/plain' : 'text/html');
      // Index must ALWAYS revalidate (it carries the versioned script
      // tags); versioned JS may cache. Never max-age the index again.
      // Stage8 loading: versioned URLs (?v=mtime-size) never change
      // content, so cache them immutably — repeat entries skip the
      // multi-MB road data downloads entirely.
      res.setHeader('Cache-Control', isIndex ? 'no-cache'
        : (/[?&]v=/.test(req.url) ? 'public, max-age=31536000, immutable'
                                  : 'public, max-age=3600'));
      res.setHeader('Vary', 'Accept-Encoding');
      return res.send(buf);
    } catch (e) { return next(); }
  });
  app.use('/client', express.static(path.join(__dirname, '..', 'client'), { fallthrough: true }));
  app.get('/client', (req, res) => {
    res.status(503).json({
      ok: false,
      error: 'Game client not bundled yet. The server and database are ready; the game client (gameHtml) can only be added once the source bundle is obtained from Muse. See BLOCKER.md.',
    });
  });

  // Status page.
  app.use(express.static(path.join(__dirname, '..', 'public')));
  app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
  });

  // 404 + error handler (always JSON for /api, plain text otherwise).
  app.use((req, res) => res.status(404).json({ ok: false, error: 'Not found.' }));
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ ok: false, error: err.message || 'Server error.' });
  });

  return app;
}

module.exports = { createApp };
