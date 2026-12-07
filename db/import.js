'use strict';
/**
 * Import an exported Muse dataset into this server's Postgres.
 * Usage:
 *   DATABASE_URL=postgres://... node db/import.js muse-export.json
 *
 * Input JSON shape (see db/migrate-from-muse.md):
 *   {
 *     "players": [ { "contact": "...", "name": "...", "passwordHash": "bcrypt hash or null",
 *                    "gameId": 100001, "saveJson": {...}, "lastSeenAt": "ISO date" } ],
 *     "gifts":   [ { "playerContact": "...", "kind": "money"|"car", "amount": 25000,
 *                    "vehicle": "carsuv", "status": "pending"|"delivered", "createdAt": "ISO" } ],
 *     "loanRequests": [ { "playerContact": "...", "kind": "loan", "amount": 5000,
 *                    "status": "pending"|"approved"|"denied", "createdAt": "ISO" } ],
 *     "gateRequests": [ { "playerContact": "...", "building": "...",
 *                    "status": "pending"|"allowed"|"denied", "createdAt": "ISO" } ],
 *     "talkRequests": [ { "playerContact": "...", "status": "pending"|"accepted"|"declined",
 *                    "createdAt": "ISO" } ]
 *   }
 *
 * SAFETY: this script NEVER invents passwords. A player whose bcrypt hash is
 * missing gets a random unusable password and must use "forgot password" —
 * but this standalone server has NO password-reset flow yet, so such players
 * must be given a fresh password by the boss and told directly. The boss's
 * admin PIN is NEVER imported: the boss sets a new PIN on first open.
 */
const fs = require('fs');
const crypto = require('crypto');
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');

async function main() {
  const file = process.argv[2];
  if (!file) throw new Error('Usage: node db/import.js muse-export.json');
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set.');
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));

  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_SSL === 'false' ? false : { rejectUnauthorized: false },
  });
  const byContact = new Map();
  try {
    const players = data.players || [];
    for (const p of players) {
      const passwordHash = p.passwordHash || bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 10);
      const r = await pool.query(
        `INSERT INTO players (game_id, contact, password_hash, name, created_at, last_seen_at)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (contact) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
        [p.gameId, p.contact, passwordHash, p.name, p.createdAt || new Date().toISOString(), p.lastSeenAt || new Date().toISOString()]
      );
      const id = r.rows[0].id;
      byContact.set(p.contact, id);
      if (p.saveJson !== undefined) {
        await pool.query(
          `INSERT INTO saves (player_id, save_json) VALUES ($1, $2)
           ON CONFLICT (player_id) DO UPDATE SET save_json = EXCLUDED.save_json`,
          [id, JSON.stringify(p.saveJson)]
        );
      }
      console.log(`player ${p.contact} (game ${p.gameId}) -> id ${id}`);
    }
    const maxGameId = players.reduce((m, p) => Math.max(m, p.gameId || 0), 100000);
    await pool.query("UPDATE meta SET value = $1 WHERE key = 'next_game_id'", [String(maxGameId + 1)]);

    const insertRows = async (table, rows, cols, mapFn) => {
      for (const row of rows || []) {
        const pid = byContact.get(row.playerContact);
        if (!pid) { console.log(`SKIP ${table}: unknown player ${row.playerContact}`); continue; }
        const vals = mapFn(pid, row);
        const placeholders = vals.map((_, i) => `$${i + 1}`).join(', ');
        await pool.query(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`, vals);
      }
    };
    await insertRows('gifts', data.gifts, ['player_id', 'kind', 'amount', 'vehicle', 'status', 'created_at'],
      (pid, g) => [pid, g.kind, g.amount || null, g.vehicle || null, g.status || 'pending', g.createdAt || new Date().toISOString()]);
    await insertRows('loan_requests', data.loanRequests, ['player_id', 'kind', 'amount', 'status', 'created_at'],
      (pid, l) => [pid, l.kind || 'loan', l.amount, l.status || 'pending', l.createdAt || new Date().toISOString()]);
    await insertRows('gate_requests', data.gateRequests, ['player_id', 'building', 'status', 'created_at'],
      (pid, g) => [pid, g.building, g.status || 'pending', g.createdAt || new Date().toISOString()]);
    await insertRows('talk_requests', data.talkRequests, ['player_id', 'status', 'created_at'],
      (pid, t) => [pid, t.status || 'pending', t.createdAt || new Date().toISOString()]);
    console.log('Import complete.');
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Import failed:', err.message);
  process.exit(1);
});
