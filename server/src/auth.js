'use strict';
/**
 * Auth helpers: passwords (bcrypt), session tokens, admin PIN.
 * Passwords and the admin PIN are NEVER stored in plain text.
 */
const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const BCRYPT_COST = 10;

function hashPassword(plain) {
  return bcrypt.hashSync(String(plain), BCRYPT_COST);
}

function verifyPassword(plain, hash) {
  if (!hash) return false;
  try {
    return bcrypt.compareSync(String(plain), hash);
  } catch (_) {
    return false;
  }
}

function newToken() {
  return crypto.randomBytes(32).toString('hex');
}

function sessionExpiryDays() {
  const d = parseInt(process.env.SESSION_TTL_DAYS || '30', 10);
  return Number.isFinite(d) && d > 0 ? d : 30;
}

async function createSession(pool, { playerId = null, kind = 'player' }) {
  const token = newToken();
  const expires = new Date(Date.now() + sessionExpiryDays() * 24 * 60 * 60 * 1000);
  await pool.query(
    'INSERT INTO sessions (token, player_id, kind, expires_at) VALUES ($1, $2, $3, $4)',
    [token, playerId, kind, expires.toISOString()]
  );
  return { token, expiresAt: expires.toISOString() };
}

async function deleteSession(pool, token) {
  await pool.query('DELETE FROM sessions WHERE token = $1', [token]);
}

/** Resolve a player session token -> player row, or null. */
async function playerFromToken(pool, token) {
  if (!token) return null;
  const r = await pool.query(
    `SELECT p.* FROM sessions s JOIN players p ON p.id = s.player_id
      WHERE s.token = $1 AND s.kind = 'player' AND s.expires_at > now()`,
    [token]
  );
  return r.rows[0] || null;
}

/** True when the token is a live admin session. */
async function isAdminToken(pool, token) {
  if (!token) return false;
  const r = await pool.query(
    `SELECT 1 FROM sessions WHERE token = $1 AND kind = 'admin' AND expires_at > now()`,
    [token]
  );
  return r.rows.length > 0;
}

async function adminPinSet(pool) {
  const r = await pool.query('SELECT pin_hash FROM admin_settings WHERE id = 1');
  return !!(r.rows[0] && r.rows[0].pin_hash);
}

module.exports = {
  hashPassword,
  verifyPassword,
  newToken,
  createSession,
  deleteSession,
  playerFromToken,
  isAdminToken,
  adminPinSet,
};
