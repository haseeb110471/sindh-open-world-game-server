'use strict';
/** Small shared helpers: errors, token extraction, public shapes, rate limit. */

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function badRequest(msg) { return new ApiError(400, msg); }
function unauthorized(msg) { return new ApiError(401, msg || 'Not logged in.'); }
function forbidden(msg) { return new ApiError(403, msg || 'Not allowed.'); }
function notFound(msg) { return new ApiError(404, msg || 'Not found.'); }

/** Token may arrive as body.token, body.sessionToken, body.adminToken, or Bearer. */
function extractToken(req) {
  const b = req.body || {};
  if (b.token) return String(b.token);
  if (b.sessionToken) return String(b.sessionToken);
  if (b.adminToken) return String(b.adminToken);
  const h = req.headers.authorization || '';
  const m = h.match(/^Bearer\s+(.+)$/i);
  return m ? m[1] : null;
}

function publicPlayer(p) {
  return {
    id: p.id,
    gameId: p.game_id,
    name: p.name,
    contact: p.contact,
    createdAt: p.created_at,
    lastSeenAt: p.last_seen_at,
  };
}

function toInt(v, fallback = null) {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : fallback;
}

function cleanStr(v, max = 500) {
  if (v === undefined || v === null) return '';
  return String(v).slice(0, max);
}

/** Tiny in-memory rate limiter (per key): max `limit` hits per `windowMs`. */
function rateLimit({ limit, windowMs }) {
  const hits = new Map();
  return function (key) {
    const now = Date.now();
    const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
    arr.push(now);
    hits.set(key, arr);
    return arr.length <= limit;
  };
}

module.exports = {
  ApiError,
  badRequest,
  unauthorized,
  forbidden,
  notFound,
  extractToken,
  publicPlayer,
  toInt,
  cleanStr,
  rateLimit,
};
