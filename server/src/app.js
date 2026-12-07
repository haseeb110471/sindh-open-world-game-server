'use strict';
/**
 * Express app factory. createApp(pool) -> express app.
 * Routes:
 *   GET  /health                 -> { ok, service, time }
 *   GET  /                      -> status page (server/public/index.html)
 *   POST /api/game/:action       -> 46 game actions
 *   POST /api/admin/:action      -> 19 admin-website actions
 *   GET  /api/actions            -> machine-readable list of all actions
 *   /client/*                    -> game client files (added when the source
 *                                   bundle is obtained; see client/README.md)
 */
const express = require('express');
const path = require('path');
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

  app.get('/api/actions', (req, res) => {
    const game = Object.keys(require('./game-actions.json'));
    const admin = Object.keys(require('./admin-actions.json'));
    res.json({ ok: true, game, admin });
  });

  app.use('/api/game', gameRouter);
  app.use('/api/admin', adminRouter);

  // Game client (static files) — lives in server/client/ once the source
  // bundle is obtained. Until then /client returns 503 with an explanation.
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
