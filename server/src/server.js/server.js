'use strict';
/** Entry point: node src/server.js — starts the standalone game server. */
const { createApp } = require('./app');
const { getPool } = require('./db');

const PORT = parseInt(process.env.PORT || '3000', 10);

async function main() {
  const pool = getPool();
  // Fail fast if the database is unreachable.
  await pool.query('SELECT 1');
  const app = createApp(pool);
  app.listen(PORT, () => {
    console.log(`Sindh Open World game server listening on port ${PORT}`);
    console.log('Health:  GET  /health');
    console.log('Game:    POST /api/game/:action');
    console.log('Admin:   POST /api/admin/:action');
  });
}

main().catch((err) => {
  console.error('Failed to start:', err.message);
  process.exit(1);
});
