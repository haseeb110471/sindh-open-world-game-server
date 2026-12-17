'use strict';
/**
 * Business logic for the Sindh Open World Game server.
 *
 * Implements the exact action surface published by the Muse-hosted artifacts:
 *  - 46 game actions (sindh-open-world-game-server)
 *  - 19 admin-website actions (game-admin-website)
 *
 * The game client and the admin website share ONE database. The admin
 * website reads the same players / gifts / requests tables the game writes.
 * Voice audio itself is peer-to-peer WebRTC; this server only relays the
 * signalling messages (offers / answers / ICE candidates).
 *
 * Save-JSON field names used here (bank, cash, garage, vehicle, notices)
 * are the documented contract: money gifts land in `bank`, car gifts land
 * in `garage` (and become the current `vehicle`), each with a `notices`
 * entry. If the real game client uses different field names, change them
 * ONLY in applyGiftToSave() below — the rest of the server does not care
 * what is inside save_json.
 */
const crypto = require('crypto');
const {
  badRequest,
  unauthorized,
  forbidden,
  notFound,
  publicPlayer,
  toInt,
  cleanStr,
} = require('./helpers');
const {
  hashPassword,
  verifyPassword,
  newToken,
  createSession,
  deleteSession,
  playerFromToken,
  playerSessionFromToken,
  isAdminToken,
  adminPinSet,
} = require('./auth');

const ONLINE_WINDOW_SECONDS = 90;

/* ------------------------------------------------------------------ */
/* small helpers                                                       */
/* ------------------------------------------------------------------ */

/** Normalise a login id: Urdu/Arabic digits -> ASCII, trim, lowercase Gmail. */
function normalizeContact(raw) {
  let s = String(raw || '').trim();
  const digitMap = { '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9', '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9' };
  s = s.replace(/[۰-۹٠-٩]/g, (d) => digitMap[d]);
  s = s.replace(/[\s-]/g, '');
  if (s.includes('@')) s = s.toLowerCase();
  return s;
}

function requirePlayer(player) {
  if (!player) throw unauthorized();
  return player;
}

async function requireAdmin(pool, token) {
  if (!(await isAdminToken(pool, token))) throw unauthorized('Admin login required.');
}

async function findPlayerByRef(pool, ref) {
  if (ref === undefined || ref === null || ref === '') return null;
  const s = String(ref).trim();
  const asInt = toInt(s, null);
  let r;
  if (asInt !== null && /^\d+$/.test(s)) {
    r = await pool.query('SELECT * FROM players WHERE id = $1 OR game_id = $1', [asInt]);
  } else {
    r = await pool.query('SELECT * FROM players WHERE contact = $1', [normalizeContact(s)]);
  }
  return r.rows[0] || null;
}

function saveMoney(saveJson) {
  const s = saveJson || {};
  return {
    bank: toInt(s.bank, 0) || 0,
    cash: toInt(s.cash, 0) || 0,
  };
}

function saveVehicle(saveJson) {
  const s = saveJson || {};
  if (typeof s.vehicle === 'string') return s.vehicle;
  if (s.vehicle && typeof s.vehicle === 'object') return s.vehicle.id || s.vehicle.name || null;
  return null;
}

function saveBusinesses(saveJson) {
  const s = saveJson || {};
  if (Array.isArray(s.biz)) return s.biz;
  if (Array.isArray(s.businesses)) return s.businesses;
  return [];
}

/** Apply one delivered gift to the player's stored save JSON. */
function applyGiftToSave(saveJson, gift) {
  const s = { ...(saveJson || {}) };
  s.notices = Array.isArray(s.notices) ? [...s.notices] : [];
  if (gift.kind === 'money') {
    s.bank = (toInt(s.bank, 0) || 0) + (gift.amount || 0);
    s.notices.push({ type: 'gift-money', amount: gift.amount, at: new Date().toISOString() });
  } else if (gift.kind === 'car') {
    const garage = Array.isArray(s.garage) ? [...s.garage] : [];
    if (!garage.includes(gift.vehicle)) garage.push(gift.vehicle);
    s.garage = garage;
    // Stage8: client GARAGE reads S.vehicles — keep both schemas in sync
    const vehicles = Array.isArray(s.vehicles) ? [...s.vehicles] : [];
    if (!vehicles.includes(gift.vehicle)) vehicles.push(gift.vehicle);
    s.vehicles = vehicles;
    s.vehicle = gift.vehicle;
    s.notices.push({ type: 'gift-car', vehicle: gift.vehicle, at: new Date().toISOString() });
  }
  return s;
}

async function getSave(pool, playerId) {
  const r = await pool.query('SELECT save_json FROM saves WHERE player_id = $1', [playerId]);
  return r.rows[0] ? r.rows[0].save_json : {};
}

async function putSave(pool, playerId, saveJson) {
  await pool.query(
    `INSERT INTO saves (player_id, save_json, updated_at) VALUES ($1, $2, now())
     ON CONFLICT (player_id) DO UPDATE SET save_json = EXCLUDED.save_json, updated_at = now()`,
    [playerId, JSON.stringify(saveJson)]
  );
}

function onlineCutoff() {
  return new Date(Date.now() - ONLINE_WINDOW_SECONDS * 1000).toISOString();
}

/* ------------------------------------------------------------------ */
/* accounts / session                                                  */
/* ------------------------------------------------------------------ */

async function login(pool, args) {
  const contact = normalizeContact(args.contact);
  const password = String(args.password || '');
  if (!contact) throw badRequest('Mobile number or Gmail is required.');
  if (!password) throw badRequest('Password is required.');

  let player;
  const existing = await pool.query('SELECT * FROM players WHERE contact = $1', [contact]);
  if (existing.rows[0]) {
    player = existing.rows[0];
    if (!verifyPassword(password, player.password_hash)) {
      throw unauthorized('Wrong password.');
    }
  } else {
    const name = cleanStr(args.name, 100);
    if (!name) throw badRequest('Name is required for a new account.');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const counter = await client.query(
        "SELECT value FROM meta WHERE key = 'next_game_id' FOR UPDATE"
      );
      const gameId = parseInt(counter.rows[0].value, 10);
      await client.query("UPDATE meta SET value = $1, updated_at = now() WHERE key = 'next_game_id'", [
        String(gameId + 1),
      ]);
      const ins = await client.query(
        'INSERT INTO players (game_id, contact, password_hash, name) VALUES ($1, $2, $3, $4) RETURNING *',
        [gameId, contact, hashPassword(password), name]
      );
      player = ins.rows[0];
      await client.query('INSERT INTO saves (player_id, save_json) VALUES ($1, $2)', [
        player.id,
        JSON.stringify({ bank: 10000, cash: 2000, garage: [], vehicle: 'stock', notices: [] }),
      ]);
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  await pool.query('UPDATE players SET last_seen_at = now() WHERE id = $1', [player.id]);
  const session = await createSession(pool, { playerId: player.id, kind: 'player' });
  const saveJson = await getSave(pool, player.id);
  return { ok: true, token: session.token, player: publicPlayer(player), saveJson };
}

/* Jaggu tour test login 2026-12-13 (boss order: run it yourself).
   One-time tokens, hashed at rest, ONLY for the four whitelisted tour
   accounts below. Never a real/boss account, never admin. Tokens are
   minted out-of-band (DB) and delivered via a private file; redeeming
   burns the token atomically. Normal password auth is untouched. */
const TEST_LOGIN_CONTACTS = new Set([
  'jaggu.test2@gpasindh.local','jaggu.test3@gpasindh.local',
  'jaggu.test4@gpasindh.local','jaggu.test5@gpasindh.local',
  'jaggu.test6@gpasindh.local',
]);
async function testLogin(pool, args) {
  const raw = String((args && args.testToken) || '').trim();
  if (!/^[a-f0-9]{48,128}$/i.test(raw)) throw unauthorized('Invalid test login link.');
  await pool.query(`CREATE TABLE IF NOT EXISTS test_login_tokens (
    token_hash text PRIMARY KEY, player_id bigint NOT NULL,
    expires_at timestamptz NOT NULL, used_at timestamptz)`);
  const hash = crypto.createHash('sha256').update(raw).digest('hex');
  const used = await pool.query(
    `UPDATE test_login_tokens SET used_at = now()
      WHERE token_hash = $1 AND expires_at > now() AND used_at IS NULL
      RETURNING player_id`, [hash]);
  if (!used.rows[0]) throw unauthorized('Test login link is expired or already used.');
  const r = await pool.query('SELECT * FROM players WHERE id = $1', [used.rows[0].player_id]);
  const player = r.rows[0];
  if (!player || !TEST_LOGIN_CONTACTS.has(player.contact)) throw forbidden('Not a test account.');
  await pool.query('UPDATE players SET last_seen_at = now() WHERE id = $1', [player.id]);
  const session = await createSession(pool, { playerId: player.id, kind: 'player' });
  const saveJson = await getSave(pool, player.id);
  return { ok: true, token: session.token, player: publicPlayer(player), saveJson };
}

async function getSession(pool, token) {
  // Stage32: hard cap — Continue must fall back to the local save
  // instead of hanging at "Checking server" on a stalled DB.
  const work = (async () => {
    const ps = await playerSessionFromToken(pool, token);
    if (!ps) return { ok: true, player: null, saveJson: null, isAdmin: false };
    const saveJson = await getSave(pool, ps.player.id);
    return { ok: true, player: publicPlayer(ps.player), saveJson, isAdmin: ps.isAdmin };
  })();
  let timer;
  const cap = new Promise((resolve) => {
    timer = setTimeout(() => resolve(
      { ok: false, offline: true, error: 'getsession timeout' }), 4000);
  });
  try { return await Promise.race([work, cap]); }
  finally { clearTimeout(timer); }
}

async function logout(pool, token) {
  if (token) await deleteSession(pool, token);
  return { ok: true };
}

async function syncSave(pool, player, args) {
  requirePlayer(player);
  if (args.saveJson === undefined || args.saveJson === null) throw badRequest('saveJson is required.');
  let saveJson = args.saveJson;
  if (typeof saveJson === 'string') {
    try { saveJson = JSON.parse(saveJson); } catch (_) { throw badRequest('saveJson is not valid JSON.'); }
  }
  if (typeof saveJson !== 'object') throw badRequest('saveJson must be an object.');
  // Defence in depth: admin state is NEVER stored in a save. The server is
  // the only source of isAdmin (session flag); a forged save cannot plant it.
  delete saveJson.isAdmin;
  delete saveJson.admin;
  delete saveJson.unlimited;
  // Stage7: sane clamps so an inflated/admin-unlimited save cannot persist forever.
  for (const k of ['cash','bank']) {
    const v = Number(saveJson[k]);
    saveJson[k] = Number.isFinite(v) ? Math.min(20000000000, Math.max(0, Math.floor(v))) : 0;
  }
  if (Number(saveJson.xp) > 5000000) saveJson.xp = 5000000;
  if (Number(saveJson.xp) < 0 || !Number.isFinite(Number(saveJson.xp))) saveJson.xp = 0;
  if (!Array.isArray(saveJson.vehicles)) saveJson.vehicles = [];
  if (!Array.isArray(saveJson.garage)) saveJson.garage = [];
  saveJson.vehicles = [...new Set([...saveJson.vehicles, ...saveJson.garage])].slice(0, 200);
  saveJson.garage = [...new Set([...saveJson.garage, ...saveJson.vehicles])].slice(0, 200);
  // Pending gifts are deliberately NOT merged here: the game applies them
  // through pendingGifts/ackGifts so a mid-game merge cannot be overwritten.
  // Stale-save guard 2026-12-13: an old tab / reload race must never
  // overwrite newer progress (tour Test3 reset to Lv1/Rs2,000).
  const existing = await getSave(pool, player.id);
  if (existing && Number(existing.updatedAt || 0) > Number(saveJson.updatedAt || 0)) {
    return { ok: true, stale: true };
  }
  await putSave(pool, player.id, saveJson);
  await pool.query('UPDATE players SET last_seen_at = now() WHERE id = $1', [player.id]);
  return { ok: true };
}

async function heartbeat(pool, player) {
  requirePlayer(player);
  await pool.query('UPDATE players SET last_seen_at = now() WHERE id = $1', [player.id]);
  return { ok: true };
}

async function syncPresence(pool, player, args, isAdmin) {
  requirePlayer(player);
  const mode = args.mode === 'car' ? 'car' : args.mode === 'passenger' ? 'passenger' : 'walk';
  const vehicle = args.vehicle ? cleanStr(args.vehicle, 200) : null;
  const x = Number(args.x) || 0;
  const y = Number(args.y) || 0;
  const heading = Number(args.heading) || 0;
  const adminFlag = !!isAdmin;
  await pool.query(
    `INSERT INTO presence (player_id, mode, vehicle, x, y, heading, is_admin, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, now())
     ON CONFLICT (player_id) DO UPDATE
       SET mode = EXCLUDED.mode, vehicle = EXCLUDED.vehicle, x = EXCLUDED.x,
           y = EXCLUDED.y, heading = EXCLUDED.heading, is_admin = EXCLUDED.is_admin,
           updated_at = now()`,
    [player.id, mode, vehicle, x, y, heading, adminFlag]
  );
  await pool.query('UPDATE players SET last_seen_at = now() WHERE id = $1', [player.id]);
  const others = await pool.query(
    `SELECT p.game_id AS "gameId", p.name, pr.is_admin AS "isAdmin", pr.mode, pr.vehicle, pr.x, pr.y, pr.y AS z, pr.heading, pr.updated_at AS "updatedAt"
       FROM presence pr JOIN players p ON p.id = pr.player_id
      WHERE pr.player_id <> $1 AND pr.updated_at > $2::timestamptz
      ORDER BY pr.updated_at DESC`,
    [player.id, onlineCutoff()]
  );
  return { ok: true, players: others.rows };
}

/* ------------------------------------------------------------------ */
/* gifts                                                               */
/* ------------------------------------------------------------------ */

async function pendingGifts(pool, player) {
  requirePlayer(player);
  const r = await pool.query(
    `SELECT id, kind, amount, vehicle, status, created_at AS "createdAt"
       FROM gifts WHERE player_id = $1 AND status = 'pending' ORDER BY created_at ASC`,
    [player.id]
  );
  return { ok: true, gifts: r.rows };
}

async function ackGifts(pool, player, args) {
  requirePlayer(player);
  const ids = Array.isArray(args.giftIds) ? args.giftIds.map((v) => toInt(v, null)).filter((v) => v !== null) : null;
  const pending = await pool.query(
    ids && ids.length
      ? `SELECT * FROM gifts WHERE player_id = $1 AND status = 'pending' AND id = ANY($2::int[]) ORDER BY created_at ASC`
      : `SELECT * FROM gifts WHERE player_id = $1 AND status = 'pending' ORDER BY created_at ASC`,
    ids && ids.length ? [player.id, ids] : [player.id]
  );
  if (pending.rows.length === 0) return { ok: true, delivered: [] };
  let saveJson = await getSave(pool, player.id);
  for (const gift of pending.rows) {
    saveJson = applyGiftToSave(saveJson, gift);
  }
  // Stage8: bump updatedAt so an in-flight pre-gift sync cannot overwrite the gift
  saveJson.updatedAt = Date.now();
  await putSave(pool, player.id, saveJson);
  await pool.query(
    `UPDATE gifts SET status = 'delivered', applied_at = now()
      WHERE player_id = $1 AND status = 'pending' ${ids && ids.length ? 'AND id = ANY($2::int[])' : ''}`,
    ids && ids.length ? [player.id, ids] : [player.id]
  );
  return { ok: true, delivered: pending.rows.map((g) => g.id), saveJson };
}

async function giveMoney(pool, args) {
  const target = await findPlayerByRef(pool, args.playerId ?? args.gameId ?? args.contact);
  if (!target) throw notFound('Player not found.');
  const amount = toInt(args.amount, null);
  if (!amount || amount <= 0) throw badRequest('A positive PKR amount is required.');
  const r = await pool.query(
    "INSERT INTO gifts (player_id, kind, amount, status) VALUES ($1, 'money', $2, 'pending') RETURNING id",
    [target.id, amount]
  );
  return { ok: true, giftId: r.rows[0].id, player: publicPlayer(target), amount };
}

async function giveCar(pool, args) {
  const target = await findPlayerByRef(pool, args.playerId ?? args.gameId ?? args.contact);
  if (!target) throw notFound('Player not found.');
  const vehicle = cleanStr(args.vehicle || 'carsuv', 100);
  const r = await pool.query(
    "INSERT INTO gifts (player_id, kind, vehicle, status) VALUES ($1, 'car', $2, 'pending') RETURNING id",
    [target.id, vehicle]
  );
  return { ok: true, giftId: r.rows[0].id, player: publicPlayer(target), vehicle };
}

async function recentGifts(pool) {
  const r = await pool.query(
    `SELECT g.id, g.kind, g.amount, g.vehicle, g.status, g.created_at AS "createdAt",
            g.applied_at AS "appliedAt", p.name AS "playerName", p.game_id AS "playerGameId"
       FROM gifts g JOIN players p ON p.id = g.player_id
      ORDER BY g.created_at DESC LIMIT 50`
  );
  return { ok: true, gifts: r.rows };
}

/* ------------------------------------------------------------------ */
/* loans                                                               */
/* ------------------------------------------------------------------ */

async function requestLoan(pool, player, args) {
  requirePlayer(player);
  const amount = toInt(args.amount, null);
  if (!amount || amount <= 0) throw badRequest('A positive PKR amount is required.');
  const kind = args.kind === 'request' ? 'request' : 'loan';
  const existing = await pool.query(
    `SELECT * FROM loan_requests WHERE player_id = $1 AND delivered = FALSE
      ORDER BY created_at DESC LIMIT 1`,
    [player.id]
  );
  if (existing.rows[0]) return { ok: true, request: loanRow(existing.rows[0]), alreadyWaiting: true };
  const r = await pool.query(
    'INSERT INTO loan_requests (player_id, kind, amount) VALUES ($1, $2, $3) RETURNING *',
    [player.id, kind, amount]
  );
  return { ok: true, request: loanRow(r.rows[0]) };
}

function loanRow(row) {
  return {
    id: row.id, playerId: row.player_id, kind: row.kind, amount: row.amount,
    status: row.status, delivered: row.delivered,
    createdAt: row.created_at, decidedAt: row.decided_at,
  };
}

async function loanStatus(pool, player) {
  requirePlayer(player);
  const r = await pool.query(
    'SELECT * FROM loan_requests WHERE player_id = $1 ORDER BY created_at DESC LIMIT 1',
    [player.id]
  );
  if (!r.rows[0]) return { ok: true, request: null };
  return { ok: true, request: loanRow(r.rows[0]) };
}

async function ackLoan(pool, player) {
  requirePlayer(player);
  await pool.query(
    `UPDATE loan_requests SET delivered = TRUE
      WHERE player_id = $1 AND delivered = FALSE AND status <> 'pending'`,
    [player.id]
  );
  return { ok: true };
}

async function decideLoan(pool, args) {
  const requestId = toInt(args.requestId ?? args.id, null);
  if (requestId === null) throw badRequest('requestId is required.');
  const approve = args.approve === true || args.decision === 'approved' || args.approved === true;
  const r = await pool.query('SELECT * FROM loan_requests WHERE id = $1', [requestId]);
  const req = r.rows[0];
  if (!req) throw notFound('Loan request not found.');
  if (req.status !== 'pending') throw badRequest('This request was already decided.');
  await pool.query(
    "UPDATE loan_requests SET status = $1, decided_at = now() WHERE id = $2",
    [approve ? 'approved' : 'denied', requestId]
  );
  let giftId = null;
  if (approve) {
    const g = await pool.query(
      "INSERT INTO gifts (player_id, kind, amount, status) VALUES ($1, 'money', $2, 'pending') RETURNING id",
      [req.player_id, req.amount]
    );
    giftId = g.rows[0].id;
  }
  return { ok: true, requestId, status: approve ? 'approved' : 'denied', giftId };
}

async function listLoanRequests(pool) {
  const r = await pool.query(
    `SELECT l.*, p.name AS "playerName", p.contact AS "playerContact", p.game_id AS "playerGameId"
       FROM loan_requests l JOIN players p ON p.id = l.player_id
      ORDER BY (l.status = 'pending') DESC, l.created_at DESC LIMIT 200`
  );
  return { ok: true, requests: r.rows.map((row) => ({ ...loanRow(row), playerName: row.playerName, playerContact: row.playerContact, playerGameId: row.playerGameId })) };
}

/* ------------------------------------------------------------------ */
/* building entry requests                                             */
/* ------------------------------------------------------------------ */

function gateRow(row) {
  return {
    id: row.id, playerId: row.player_id, building: row.building,
    status: row.status, delivered: row.delivered,
    createdAt: row.created_at, decidedAt: row.decided_at,
  };
}

async function requestEntry(pool, player, args) {
  requirePlayer(player);
  const building = cleanStr(args.building || args.place || args.name, 200);
  if (!building) throw badRequest('Building name is required.');
  const existing = await pool.query(
    `SELECT * FROM gate_requests WHERE player_id = $1 AND delivered = FALSE
      ORDER BY created_at DESC LIMIT 1`,
    [player.id]
  );
  if (existing.rows[0]) return { ok: true, request: gateRow(existing.rows[0]), alreadyWaiting: true };
  const r = await pool.query(
    'INSERT INTO gate_requests (player_id, building) VALUES ($1, $2) RETURNING *',
    [player.id, building]
  );
  return { ok: true, request: gateRow(r.rows[0]) };
}

async function entryStatus(pool, player) {
  requirePlayer(player);
  const r = await pool.query(
    'SELECT * FROM gate_requests WHERE player_id = $1 ORDER BY created_at DESC LIMIT 1',
    [player.id]
  );
  if (!r.rows[0]) return { ok: true, request: null };
  return { ok: true, request: gateRow(r.rows[0]) };
}

async function ackEntry(pool, player) {
  requirePlayer(player);
  await pool.query(
    `UPDATE gate_requests SET delivered = TRUE
      WHERE player_id = $1 AND delivered = FALSE AND status <> 'pending'`,
    [player.id]
  );
  return { ok: true };
}

async function decideEntry(pool, args) {
  const requestId = toInt(args.requestId ?? args.id, null);
  if (requestId === null) throw badRequest('requestId is required.');
  const allow = args.allow === true || args.decision === 'allowed' || args.approved === true;
  const r = await pool.query('SELECT * FROM gate_requests WHERE id = $1', [requestId]);
  const req = r.rows[0];
  if (!req) throw notFound('Entry request not found.');
  if (req.status !== 'pending') throw badRequest('This request was already decided.');
  await pool.query(
    "UPDATE gate_requests SET status = $1, decided_at = now() WHERE id = $2",
    [allow ? 'allowed' : 'denied', requestId]
  );
  return { ok: true, requestId, status: allow ? 'allowed' : 'denied' };
}

async function listEntryRequests(pool) {
  const r = await pool.query(
    `SELECT g.*, p.name AS "playerName", p.contact AS "playerContact", p.game_id AS "playerGameId"
       FROM gate_requests g JOIN players p ON p.id = g.player_id
      ORDER BY (g.status = 'pending') DESC, g.created_at DESC LIMIT 200`
  );
  return { ok: true, requests: r.rows.map((row) => ({ ...gateRow(row), playerName: row.playerName, playerContact: row.playerContact, playerGameId: row.playerGameId })) };
}

/* ------------------------------------------------------------------ */
/* voice-talk requests to the boss                                     */
/* ------------------------------------------------------------------ */

function talkRow(row) {
  return {
    id: row.id, playerId: row.player_id, status: row.status,
    createdAt: row.created_at, decidedAt: row.decided_at,
  };
}

async function requestTalk(pool, player) {
  requirePlayer(player);
  const existing = await pool.query(
    `SELECT * FROM talk_requests WHERE player_id = $1 AND status = 'pending'
      ORDER BY created_at DESC LIMIT 1`,
    [player.id]
  );
  if (existing.rows[0]) return { ok: true, request: talkRow(existing.rows[0]), alreadyWaiting: true };
  const r = await pool.query(
    'INSERT INTO talk_requests (player_id) VALUES ($1) RETURNING *',
    [player.id]
  );
  return { ok: true, request: talkRow(r.rows[0]) };
}

async function listTalkRequests(pool) {
  const r = await pool.query(
    `SELECT t.*, p.name AS "playerName", p.contact AS "playerContact", p.game_id AS "playerGameId",
            (p.last_seen_at > $1::timestamptz) AS online
       FROM talk_requests t JOIN players p ON p.id = t.player_id
      ORDER BY (t.status = 'pending') DESC, t.created_at DESC LIMIT 200`,
    [onlineCutoff()]
  );
  return { ok: true, requests: r.rows.map((row) => ({ ...talkRow(row), playerName: row.playerName, playerContact: row.playerContact, playerGameId: row.playerGameId, online: row.online })) };
}

async function decideTalk(pool, args) {
  const requestId = toInt(args.requestId ?? args.id, null);
  if (requestId === null) throw badRequest('requestId is required.');
  const accept = args.accept === true || args.decision === 'accepted' || args.approved === true;
  const r = await pool.query('SELECT * FROM talk_requests WHERE id = $1', [requestId]);
  const req = r.rows[0];
  if (!req) throw notFound('Talk request not found.');
  if (req.status !== 'pending') throw badRequest('This request was already decided.');
  await pool.query(
    "UPDATE talk_requests SET status = $1, decided_at = now() WHERE id = $2",
    [accept ? 'accepted' : 'declined', requestId]
  );
  let callId = null;
  if (accept) {
    const call = await pool.query(
      'INSERT INTO voice_calls (caller_id, caller_is_admin, callee_id, status) VALUES (NULL, TRUE, $1, $2) RETURNING id',
      [req.player_id, 'ringing']
    );
    callId = call.rows[0].id;
  }
  return { ok: true, requestId, status: accept ? 'accepted' : 'declined', callId };
}

/* ------------------------------------------------------------------ */
/* friends                                                             */
/* ------------------------------------------------------------------ */

async function relationBetween(pool, meId, otherId) {
  const r = await pool.query(
    `SELECT requester_id, status FROM friendships
      WHERE (requester_id = $1 AND addressee_id = $2) OR (requester_id = $2 AND addressee_id = $1)`,
    [meId, otherId]
  );
  if (!r.rows[0]) return 'none';
  const row = r.rows[0];
  if (row.status === 'blocked') return 'blocked';
  if (row.status === 'accepted') return 'friend';
  if (row.status === 'declined') return 'declined';
  return row.requester_id === meId ? 'pending-out' : 'pending-in';
}

async function searchPlayers(pool, player, args) {
  requirePlayer(player);
  const q = cleanStr(args.query ?? args.name ?? args.gameId ?? '', 100);
  if (!q) throw badRequest('A name or game ID is needed to search.');
  let r;
  if (/^\d+$/.test(q)) {
    r = await pool.query(
      'SELECT * FROM players WHERE game_id = $1 AND id <> $2 LIMIT 20',
      [parseInt(q, 10), player.id]
    );
  } else {
    r = await pool.query(
      'SELECT * FROM players WHERE name ILIKE $1 AND id <> $2 ORDER BY name ASC LIMIT 20',
      [`%${q}%`, player.id]
    );
  }
  const out = [];
  for (const p of r.rows) {
    out.push({ ...publicPlayer(p), relation: await relationBetween(pool, player.id, p.id) });
  }
  return { ok: true, players: out };
}

async function sendFriendRequest(pool, player, args) {
  requirePlayer(player);
  const other = await findPlayerByRef(pool, args.playerId ?? args.gameId);
  if (!other) throw notFound('Player not found.');
  if (other.id === player.id) throw badRequest('You cannot add yourself.');
  const rel = await relationBetween(pool, player.id, other.id);
  if (rel === 'blocked') throw forbidden('This player is blocked.');
  if (rel === 'friend') return { ok: true, alreadyFriends: true };
  if (rel === 'pending-in') {
    // They already asked us: accept at once.
    await pool.query(
      `UPDATE friendships SET status = 'accepted', updated_at = now()
        WHERE requester_id = $1 AND addressee_id = $2`,
      [other.id, player.id]
    );
    return { ok: true, accepted: true };
  }
  if (rel === 'pending-out') return { ok: true, alreadyWaiting: true };
  await pool.query(
    `INSERT INTO friendships (requester_id, addressee_id, status) VALUES ($1, $2, 'pending')
     ON CONFLICT (requester_id, addressee_id) DO UPDATE SET status = 'pending', updated_at = now()`,
    [player.id, other.id]
  );
  return { ok: true };
}

async function decideFriendRequest(pool, player, args) {
  requirePlayer(player);
  const other = await findPlayerByRef(pool, args.playerId ?? args.gameId ?? args.requesterId);
  if (!other) throw notFound('Player not found.');
  const accept = args.accept === true || args.decision === 'accepted' || args.approved === true;
  const r = await pool.query(
    `SELECT * FROM friendships WHERE requester_id = $1 AND addressee_id = $2 AND status = 'pending'`,
    [other.id, player.id]
  );
  if (!r.rows[0]) throw notFound('No pending friend request from this player.');
  if (accept) {
    await pool.query("UPDATE friendships SET status = 'accepted', updated_at = now() WHERE id = $1", [r.rows[0].id]);
  } else {
    await pool.query("UPDATE friendships SET status = 'declined', updated_at = now() WHERE id = $1", [r.rows[0].id]);
  }
  return { ok: true, accepted: accept };
}

async function friendsState(pool, player) {
  requirePlayer(player);
  const incoming = await pool.query(
    `SELECT p.* FROM friendships f JOIN players p ON p.id = f.requester_id
      WHERE f.addressee_id = $1 AND f.status = 'pending' ORDER BY f.created_at DESC`,
    [player.id]
  );
  const outgoing = await pool.query(
    `SELECT p.* FROM friendships f JOIN players p ON p.id = f.addressee_id
      WHERE f.requester_id = $1 AND f.status = 'pending' ORDER BY f.created_at DESC`,
    [player.id]
  );
  const friends = await pool.query(
    `SELECT p.*, (p.last_seen_at > $2::timestamptz) AS online
       FROM friendships f JOIN players p
         ON p.id = CASE WHEN f.requester_id = $1 THEN f.addressee_id ELSE f.requester_id END
      WHERE (f.requester_id = $1 OR f.addressee_id = $1) AND f.status = 'accepted'
      ORDER BY p.name ASC`,
    [player.id, onlineCutoff()]
  );
  const blocked = await pool.query(
    `SELECT p.* FROM friendships f JOIN players p
         ON p.id = CASE WHEN f.requester_id = $1 THEN f.addressee_id ELSE f.requester_id END
      WHERE (f.requester_id = $1 OR f.addressee_id = $1) AND f.status = 'blocked'`,
    [player.id]
  );
  return {
    ok: true,
    gameId: player.game_id,
    incoming: incoming.rows.map(publicPlayer),
    outgoing: outgoing.rows.map(publicPlayer),
    friends: friends.rows.map((p) => ({ ...publicPlayer(p), online: p.online })),
    blocked: blocked.rows.map(publicPlayer),
  };
}

async function blockPlayer(pool, player, args) {
  requirePlayer(player);
  const other = await findPlayerByRef(pool, args.playerId ?? args.gameId);
  if (!other) throw notFound('Player not found.');
  if (other.id === player.id) throw badRequest('You cannot block yourself.');
  await pool.query(
    `INSERT INTO friendships (requester_id, addressee_id, status) VALUES ($1, $2, 'blocked')
     ON CONFLICT (requester_id, addressee_id) DO UPDATE SET status = 'blocked', updated_at = now()`,
    [player.id, other.id]
  );
  // Also block the reverse row if one exists.
  await pool.query(
    "UPDATE friendships SET status = 'blocked', updated_at = now() WHERE requester_id = $1 AND addressee_id = $2",
    [other.id, player.id]
  );
  return { ok: true };
}

async function unblockPlayer(pool, player, args) {
  requirePlayer(player);
  const other = await findPlayerByRef(pool, args.playerId ?? args.gameId);
  if (!other) throw notFound('Player not found.');
  await pool.query(
    `DELETE FROM friendships
      WHERE ((requester_id = $1 AND addressee_id = $2) OR (requester_id = $2 AND addressee_id = $1))
        AND status = 'blocked'`,
    [player.id, other.id]
  );
  return { ok: true };
}

async function removeFriend(pool, player, args) {
  requirePlayer(player);
  const other = await findPlayerByRef(pool, args.playerId ?? args.gameId);
  if (!other) throw notFound('Player not found.');
  await pool.query(
    `DELETE FROM friendships
      WHERE ((requester_id = $1 AND addressee_id = $2) OR (requester_id = $2 AND addressee_id = $1))
        AND status = 'accepted'`,
    [player.id, other.id]
  );
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* voice calls (signalling only — audio is peer-to-peer WebRTC)        */
/* ------------------------------------------------------------------ */

function callRow(row) {
  return {
    id: row.id, callId: row.id,
    callerId: row.caller_id, callerIsAdmin: row.caller_is_admin,
    calleeId: row.callee_id, status: row.status,
    createdAt: row.created_at, endedAt: row.ended_at,
  };
}

async function signalsSince(pool, callId, sinceId, sender) {
  const r = await pool.query(
    `SELECT id, sender, kind, payload, created_at AS "createdAt" FROM voice_call_signals
      WHERE call_id = $1 AND id > $2 ${sender ? 'AND sender = $3' : ''} ORDER BY id ASC`,
    sender ? [callId, sinceId, sender] : [callId, sinceId]
  );
  return r.rows;
}

async function activeCallForPlayer(pool, playerId, callId) {
  let r;
  if (callId) {
    r = await pool.query(
      `SELECT * FROM voice_calls WHERE id = $1 AND (caller_id = $2 OR callee_id = $2)`,
      [callId, playerId]
    );
  } else {
    r = await pool.query(
      `SELECT * FROM voice_calls
        WHERE (caller_id = $1 OR callee_id = $1) AND status IN ('ringing', 'connected')
        ORDER BY created_at DESC LIMIT 1`,
      [playerId]
    );
  }
  return r.rows[0] || null;
}

async function startCall(pool, player, args) {
  requirePlayer(player);
  const other = await findPlayerByRef(pool, args.playerId ?? args.gameId);
  if (!other) throw notFound('Player not found.');
  if ((await relationBetween(pool, player.id, other.id)) !== 'friend') {
    throw forbidden('You can only call accepted friends.');
  }
  const r = await pool.query(
    'INSERT INTO voice_calls (caller_id, caller_is_admin, callee_id, status) VALUES ($1, FALSE, $2, $3) RETURNING *',
    [player.id, other.id, 'ringing']
  );
  return { ok: true, callId: r.rows[0].id, call: callRow(r.rows[0]) };
}

async function answerCall(pool, player, args) {
  requirePlayer(player);
  const callId = toInt(args.callId ?? args.id, null);
  const call = await activeCallForPlayer(pool, player.id, callId);
  if (!call) throw notFound('Call not found.');
  if (call.callee_id !== player.id) throw forbidden('Only the player being called can answer.');
  if (call.status !== 'ringing') throw badRequest('This call is no longer ringing.');
  const accept = args.accept !== false && args.decline !== true && args.decision !== 'declined';
  const status = accept ? 'connected' : 'declined';
  await pool.query("UPDATE voice_calls SET status = $1 WHERE id = $2", [status, call.id]);
  if (!accept) await pool.query('UPDATE voice_calls SET ended_at = now() WHERE id = $1', [call.id]);
  return { ok: true, callId: call.id, status };
}

async function callState(pool, player, args) {
  requirePlayer(player);
  const callId = toInt(args.callId ?? args.id, null);
  const sinceId = toInt(args.sinceId ?? args.lastSignalId ?? 0, 0) || 0;
  const call = await activeCallForPlayer(pool, player.id, callId);
  if (!call) return { ok: true, call: null, signals: [] };
  // Signals from the OTHER side only: admin signals, plus the other
  // player's signals (our own echoes are filtered by sender_player_id).
  const signals = await pool.query(
    `SELECT id, sender, kind, payload, created_at AS "createdAt" FROM voice_call_signals
      WHERE call_id = $1 AND id > $2
        AND (sender_player_id IS NULL OR sender_player_id <> $3)
      ORDER BY id ASC`,
    [call.id, sinceId, player.id]
  );
  return { ok: true, call: callRow(call), signals: signals.rows };
}

async function sendSignal(pool, player, args) {
  requirePlayer(player);
  const callId = toInt(args.callId ?? args.id, null);
  const call = await activeCallForPlayer(pool, player.id, callId);
  if (!call) throw notFound('Call not found.');
  const kind = ['offer', 'answer', 'ice'].includes(args.kind) ? args.kind : 'ice';
  const payload = args.payload && typeof args.payload === 'object' ? args.payload : (args.signal || {});
  const r = await pool.query(
    'INSERT INTO voice_call_signals (call_id, sender, sender_player_id, kind, payload) VALUES ($1, $2, $3, $4, $5) RETURNING id',
    [call.id, 'player', player.id, kind, JSON.stringify(payload)]
  );
  return { ok: true, signalId: r.rows[0].id };
}

async function endCall(pool, player, args) {
  requirePlayer(player);
  const callId = toInt(args.callId ?? args.id, null);
  const call = await activeCallForPlayer(pool, player.id, callId);
  if (!call) throw notFound('Call not found.');
  await pool.query("UPDATE voice_calls SET status = 'ended', ended_at = now() WHERE id = $1", [call.id]);
  return { ok: true, callId: call.id };
}

async function adminStartCall(pool, args) {
  const target = await findPlayerByRef(pool, args.playerId ?? args.gameId ?? args.contact);
  if (!target) throw notFound('Player not found.');
  const r = await pool.query(
    'INSERT INTO voice_calls (caller_id, caller_is_admin, callee_id, status) VALUES (NULL, TRUE, $1, $2) RETURNING *',
    [target.id, 'ringing']
  );
  return { ok: true, callId: r.rows[0].id, call: callRow(r.rows[0]) };
}

async function adminCallState(pool, args) {
  const callId = toInt(args.callId ?? args.id, null);
  const sinceId = toInt(args.sinceId ?? args.lastSignalId ?? 0, 0) || 0;
  let call = null;
  if (callId) {
    const r = await pool.query('SELECT * FROM voice_calls WHERE id = $1 AND caller_is_admin = TRUE', [callId]);
    call = r.rows[0] || null;
  } else {
    const r = await pool.query(
      `SELECT * FROM voice_calls WHERE caller_is_admin = TRUE AND status IN ('ringing', 'connected')
        ORDER BY created_at DESC LIMIT 1`
    );
    call = r.rows[0] || null;
  }
  if (!call) return { ok: true, call: null, signals: [] };
  const signals = await signalsSince(pool, call.id, sinceId, 'player');
  return { ok: true, call: callRow(call), signals };
}

async function adminSendSignal(pool, args) {
  const callId = toInt(args.callId ?? args.id, null);
  if (callId === null) throw badRequest('callId is required.');
  const r = await pool.query('SELECT * FROM voice_calls WHERE id = $1 AND caller_is_admin = TRUE', [callId]);
  if (!r.rows[0]) throw notFound('Call not found.');
  const kind = ['offer', 'answer', 'ice'].includes(args.kind) ? args.kind : 'ice';
  const payload = args.payload && typeof args.payload === 'object' ? args.payload : (args.signal || {});
  const ins = await pool.query(
    'INSERT INTO voice_call_signals (call_id, sender, sender_player_id, kind, payload) VALUES ($1, $2, NULL, $3, $4) RETURNING id',
    [callId, 'admin', kind, JSON.stringify(payload)]
  );
  return { ok: true, signalId: ins.rows[0].id };
}

async function adminEndCall(pool, args) {
  const callId = toInt(args.callId ?? args.id, null);
  if (callId === null) throw badRequest('callId is required.');
  const r = await pool.query('SELECT * FROM voice_calls WHERE id = $1 AND caller_is_admin = TRUE', [callId]);
  if (!r.rows[0]) throw notFound('Call not found.');
  await pool.query("UPDATE voice_calls SET status = 'ended', ended_at = now() WHERE id = $1", [callId]);
  return { ok: true, callId };
}

/* ------------------------------------------------------------------ */
/* reports                                                             */
/* ------------------------------------------------------------------ */

async function reportPlayer(pool, player, args) {
  requirePlayer(player);
  const other = await findPlayerByRef(pool, args.playerId ?? args.gameId);
  if (!other) throw notFound('Player not found.');
  const reason = cleanStr(args.reason, 500);
  await pool.query(
    'INSERT INTO reports (reporter_id, reported_id, reason) VALUES ($1, $2, $3)',
    [player.id, other.id, reason]
  );
  return { ok: true };
}

async function listReports(pool) {
  const r = await pool.query(
    `SELECT r.id, r.reason, r.created_at AS "createdAt",
            rp.name AS "reporterName", rp.game_id AS "reporterGameId",
            rd.name AS "reportedName", rd.game_id AS "reportedGameId"
       FROM reports r
       JOIN players rp ON rp.id = r.reporter_id
       JOIN players rd ON rd.id = r.reported_id
      ORDER BY r.created_at DESC LIMIT 200`
  );
  return { ok: true, reports: r.rows };
}

/* ------------------------------------------------------------------ */
/* admin                                                               */
/* ------------------------------------------------------------------ */

async function adminStatus(pool) {
  return { ok: true, pinSet: await adminPinSet(pool) };
}

async function adminSetup(pool, args) {
  if (await adminPinSet(pool)) throw badRequest('The admin PIN is already set.');
  const pin = String(args.pin || '');
  if (pin.length < 4) throw badRequest('Choose a PIN of at least 4 digits.');
  await pool.query('UPDATE admin_settings SET pin_hash = $1, updated_at = now() WHERE id = 1', [
    hashPassword(pin),
  ]);
  const session = await createSession(pool, { playerId: null, kind: 'admin' });
  return { ok: true, adminToken: session.token };
}

async function adminLogin(pool, args) {
  const pin = String(args.pin || '');
  const r = await pool.query('SELECT pin_hash FROM admin_settings WHERE id = 1');
  const hash = r.rows[0] ? r.rows[0].pin_hash : null;
  if (!hash || !verifyPassword(pin, hash)) throw unauthorized('Wrong PIN.');
  const session = await createSession(pool, { playerId: null, kind: 'admin' });
  return { ok: true, adminToken: session.token };
}

async function adminLogout(pool, token) {
  if (token) await deleteSession(pool, token);
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* admin entry (admin site -> game)                                    */
/* ------------------------------------------------------------------ */
// One-time entry token: issued only from a live admin (PIN) session,
// valid 5 minutes, dies on first use. Redeemed together with the boss's
// normal player login — the link alone cannot log anyone in as admin.
const ADMIN_ENTRY_TTL_MS = 5 * 60 * 1000;

async function createAdminEntryToken(pool, adminToken) {
  await requireAdmin(pool, adminToken);
  const entryToken = newToken();
  const expires = new Date(Date.now() + ADMIN_ENTRY_TTL_MS);
  await pool.query(
    'INSERT INTO admin_entry_tokens (token, expires_at) VALUES ($1, $2)',
    [entryToken, expires.toISOString()]
  );
  return { ok: true, entryToken, expiresAt: expires.toISOString() };
}

async function redeemAdminEntry(pool, args, playerToken) {
  const entryToken = String(args.entryToken || '').trim();
  if (!entryToken) throw badRequest('entryToken is required.');
  // Player session first, so a bad login does not burn the one-time token.
  const ps = await playerSessionFromToken(pool, playerToken);
  if (!ps) throw unauthorized('Log in as a player first.');
  // Atomic single-use: the UPDATE only succeeds for a live, unused token.
  const used = await pool.query(
    `UPDATE admin_entry_tokens SET used_at = now()
      WHERE token = $1 AND expires_at > now() AND used_at IS NULL RETURNING token`,
    [entryToken]
  );
  if (!used.rows[0]) throw unauthorized('Admin entry token is expired or already used.');
  await pool.query('UPDATE sessions SET is_admin = TRUE WHERE token = $1', [playerToken]);
  return { ok: true, isAdmin: true, player: publicPlayer(ps.player) };
}

/* ------------------------------------------------------------------ */
/* admin announcements (boss -> all players)                           */
/* ------------------------------------------------------------------ */
// Stored in meta['announcements'] as JSON [{id, text, at}] (max 20, newest
// last) — same pattern as the palace PINs. The boss posts from the in-game
// admin panel; every player's game polls and shows new ones as a toast.
async function adminAnnounce(pool, args) {
  const text = cleanStr(args.text, 300).trim();
  if (!text) throw badRequest('Announcement text is required.');
  const r = await pool.query("SELECT value FROM meta WHERE key = 'announcements'");
  let list = [];
  if (r.rows[0]) { try { list = JSON.parse(r.rows[0].value) || []; } catch (e) { list = []; } }
  if (!Array.isArray(list)) list = [];
  list.push({ id: Date.now(), text, at: new Date().toISOString() });
  list = list.slice(-20);
  await pool.query(
    "INSERT INTO meta (key, value) VALUES ('announcements', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()",
    [JSON.stringify(list)]
  );
  return { ok: true, announcements: list };
}

async function announcements(pool) {
  const r = await pool.query("SELECT value FROM meta WHERE key = 'announcements'");
  let list = [];
  if (r.rows[0]) { try { list = JSON.parse(r.rows[0].value) || []; } catch (e) { list = []; } }
  return { ok: true, announcements: Array.isArray(list) ? list : [] };
}

async function listPlayers(pool) {
  const r = await pool.query(
    `SELECT p.*, s.save_json,
            (p.last_seen_at > $1::timestamptz) AS online
       FROM players p LEFT JOIN saves s ON s.player_id = p.id
      ORDER BY p.last_seen_at DESC`,
    [onlineCutoff()]
  );
  const out = [];
  for (const row of r.rows) {
    const money = saveMoney(row.save_json);
    const biz = await pool.query(
      'SELECT id, type, name, place, earned, open FROM businesses WHERE player_id = $1 ORDER BY created_at ASC',
      [row.id]
    );
    const businesses = [...biz.rows, ...saveBusinesses(row.save_json)];
    out.push({
      ...publicPlayer(row),
      money: money.bank + money.cash,
      bank: money.bank,
      cash: money.cash,
      vehicle: saveVehicle(row.save_json),
      businesses,
      online: row.online,
    });
  }
  return { ok: true, players: out };
}

/* ------------------------------------------------------------------ */
/* palace PINs (Taj Mahal "Admin House")                               */
/* ------------------------------------------------------------------ */
// PIN state lives in the meta key-value table (no schema change):
//   meta['palace_pins'] = JSON { pins: {doorId: "1234"}, rooms: {n: {player, pin}} }
// Door IDs are fixed by the palace module: gate-north/south/east/west + room-1..20.
// Players only READ this state (the game checks the PIN the player types);
// only the boss, via the admin site, can set, reset or gift.
const PALACE_GATES = ['gate-north', 'gate-south', 'gate-east', 'gate-west'];
function palaceDoorIds() {
  const ids = [...PALACE_GATES];
  for (let n = 1; n <= 20; n++) ids.push('room-' + n);
  return ids;
}
function cleanPalaceState(raw) {
  const state = { pins: {}, rooms: {} };
  if (!raw || typeof raw !== 'object') return state;
  if (raw.pins && typeof raw.pins === 'object') {
    for (const id of palaceDoorIds()) {
      const pin = String(raw.pins[id] || '').trim();
      if (/^[0-9]{4,8}$/.test(pin)) state.pins[id] = pin;
    }
  }
  if (raw.rooms && typeof raw.rooms === 'object') {
    for (let n = 1; n <= 20; n++) {
      const r = raw.rooms[n] || raw.rooms[String(n)];
      if (r && typeof r === 'object' && String(r.player || '').trim()) {
        const pin = String(r.pin || '').trim();
        state.rooms[n] = {
          player: String(r.player).trim(),
          pin: /^[0-9]{4,8}$/.test(pin) ? pin : (state.pins['room-' + n] || ''),
        };
      }
    }
  }
  return state;
}
async function getPalacePins(pool) {
  const r = await pool.query("SELECT value FROM meta WHERE key = 'palace_pins'");
  let state = { pins: {}, rooms: {} };
  if (r.rows[0]) {
    try { state = cleanPalaceState(JSON.parse(r.rows[0].value)); } catch (e) { /* corrupt row -> empty state */ }
  }
  return { ok: true, pins: state.pins, rooms: state.rooms };
}
async function savePalacePins(pool, state) {
  const clean = cleanPalaceState(state);
  await pool.query(
    "INSERT INTO meta (key, value) VALUES ('palace_pins', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()",
    [JSON.stringify(clean)]
  );
  return clean;
}
async function setPalacePin(pool, args) {
  const doorId = String(args.doorId || '').trim();
  if (!palaceDoorIds().includes(doorId)) throw badRequest('Unknown palace door.');
  const pin = String(args.pin || '').trim();
  if (!/^[0-9]{4,8}$/.test(pin)) throw badRequest('PIN must be 4-8 digits.');
  const cur = await getPalacePins(pool);
  cur.pins[doorId] = pin;
  if (doorId.startsWith('room-')) {
    const n = parseInt(doorId.slice(5), 10);
    if (cur.rooms[n]) cur.rooms[n].pin = pin;
  }
  const clean = await savePalacePins(pool, cur);
  return { ok: true, pins: clean.pins, rooms: clean.rooms };
}
async function resetPalacePin(pool, args) {
  const doorId = String(args.doorId || '').trim();
  if (!palaceDoorIds().includes(doorId)) throw badRequest('Unknown palace door.');
  const cur = await getPalacePins(pool);
  delete cur.pins[doorId];
  if (doorId.startsWith('room-')) {
    const n = parseInt(doorId.slice(5), 10);
    if (cur.rooms[n]) delete cur.rooms[n].pin;
  }
  const clean = await savePalacePins(pool, cur);
  return { ok: true, pins: clean.pins, rooms: clean.rooms };
}
async function assignPalaceRoom(pool, args) {
  const room = parseInt(args.room, 10);
  if (!(room >= 1 && room <= 20)) throw badRequest('Room 1-20 only.');
  const player = String(args.player || '').trim();
  if (!player) throw badRequest('Player name needed.');
  const pin = String(args.pin || '').trim();
  if (!/^[0-9]{4,8}$/.test(pin)) throw badRequest('PIN must be 4-8 digits.');
  const cur = await getPalacePins(pool);
  cur.pins['room-' + room] = pin;
  cur.rooms[room] = { player, pin };
  const clean = await savePalacePins(pool, cur);
  return { ok: true, pins: clean.pins, rooms: clean.rooms };
}
async function unassignPalaceRoom(pool, args) {
  const room = parseInt(args.room, 10);
  if (!(room >= 1 && room <= 20)) throw badRequest('Room 1-20 only.');
  const cur = await getPalacePins(pool);
  delete cur.rooms[room];
  delete cur.pins['room-' + room];
  const clean = await savePalacePins(pool, cur);
  return { ok: true, pins: clean.pins, rooms: clean.rooms };
}

/* ------------------------------------------------------------------ */
/* stadium PINs (Haseeb Cricket Stadium)                               */
/* ------------------------------------------------------------------ */
// PIN state lives in the meta key-value table (no schema change):
//   meta['stadium_pins'] = JSON { pins: {doorId: "1234"} }
// Door IDs are fixed by the stadium module (4 gates + pavilion entrance +
// 4 dressing rooms + box 10 + media + president + CCTV = 13). No gifted
// rooms in the stadium. Players only READ; only the boss can set/reset.
const STADIUM_DOORS = [
  ['gate-1', 'GATE 1 — PUBLIC'], ['gate-2', 'GATE 2 — PUBLIC'],
  ['gate-3', 'GATE 3 — VIP'], ['gate-4', 'GATE 4 — PLAYERS'],
  ['entrance-1', 'Pavilion Entrance'],
  ['room-dress-1', 'Haseeb XI Dressing Room'],
  ['room-dress-2', 'Sukkur XI Dressing Room'],
  ['room-dress-3', 'Officials Dressing Room'],
  ['room-dress-4', 'Umpires Room'],
  ['room-box-10', 'Corporate Box 10'], ['room-media', 'Media Centre'],
  ['room-president', "President's Box"], ['room-cctv', 'CCTV Control Room'],
];
function stadiumDoorIds() { return STADIUM_DOORS.map((d) => d[0]); }
function cleanStadiumState(raw) {
  const state = { pins: {} };
  if (!raw || typeof raw !== 'object') return state;
  if (raw.pins && typeof raw.pins === 'object') {
    for (const id of stadiumDoorIds()) {
      const pin = String(raw.pins[id] || '').trim();
      if (/^[0-9]{4,8}$/.test(pin)) state.pins[id] = pin;
    }
  }
  return state;
}
async function getStadiumPins(pool) {
  const r = await pool.query("SELECT value FROM meta WHERE key = 'stadium_pins'");
  let state = { pins: {} };
  if (r.rows[0]) {
    try { state = cleanStadiumState(JSON.parse(r.rows[0].value)); } catch (e) { /* corrupt row -> empty state */ }
  }
  return { ok: true, pins: state.pins };
}
async function saveStadiumPins(pool, state) {
  const clean = cleanStadiumState(state);
  await pool.query(
    "INSERT INTO meta (key, value) VALUES ('stadium_pins', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()",
    [JSON.stringify(clean)]
  );
  return clean;
}
async function setStadiumPin(pool, args) {
  const doorId = String(args.doorId || '').trim();
  if (!stadiumDoorIds().includes(doorId)) throw badRequest('Unknown stadium door.');
  const pin = String(args.pin || '').trim();
  if (!/^[0-9]{4,8}$/.test(pin)) throw badRequest('PIN must be 4-8 digits.');
  const cur = await getStadiumPins(pool);
  cur.pins[doorId] = pin;
  const clean = await saveStadiumPins(pool, cur);
  return { ok: true, pins: clean.pins };
}
async function resetStadiumPin(pool, args) {
  const doorId = String(args.doorId || '').trim();
  if (!stadiumDoorIds().includes(doorId)) throw badRequest('Unknown stadium door.');
  const cur = await getStadiumPins(pool);
  delete cur.pins[doorId];
  const clean = await saveStadiumPins(pool, cur);
  return { ok: true, pins: clean.pins };
}

/* ------------------------------------------------------------------ */
/* Burj Khalifa PINs (1,369 doors)                                     */
/* ------------------------------------------------------------------ */
// PIN state lives in the meta key-value table (no schema change):
//   meta['burj_pins'] = JSON { pins: {doorId: "1234"}, rooms: {roomId: {player, pin}} }
// Door IDs: 'entrance' + 'room:<roomId>' for every one of the 1,368 rooms.
// The room-ID set is REGENERATED here from the exact same ranges as the
// burj.js module's addRoom calls — validation checks membership in that
// set, never a loose regex, so a typo'd door can never store a PIN.
// Room ids: A-<floor>-<nn> apartments 19-108 (excl 38-39), H-... hotel
// suites (podium 1-3 + 38-39), R-... residences 9-16, C-... corporate
// 112-154 (excl 124, 148). Corporate 164 is ESTIMATED (exact count not
// published); the registry as built is the source of truth.
function burjRoomIds() {
  const ids = [];
  const pad = (n) => String(n).padStart(2, '0');
  const aptRanges = [[19, 37, 12], [40, 59, 11], [60, 79, 10], [80, 99, 9], [100, 108, 8]];
  for (const [lo, hi, per] of aptRanges) {
    for (let f = lo; f <= hi; f++) for (let i = 1; i <= per; i++) ids.push('A-' + f + '-' + pad(i));
  }
  [14, 13, 13].forEach((c, i) => { for (let j = 1; j <= c; j++) ids.push('H-' + (i + 1) + '-' + pad(j)); });
  for (let f = 38; f <= 39; f++) for (let j = 1; j <= 60; j++) ids.push('H-' + f + '-' + pad(j));
  for (let f = 9; f <= 16; f++) for (let j = 1; j <= 18; j++) ids.push('R-' + f + '-' + pad(j));
  for (let f = 112; f <= 154; f++) {
    if (f === 124 || f === 148) continue;
    for (let j = 1; j <= 4; j++) ids.push('C-' + f + '-' + pad(j));
  }
  return ids;
}
function burjDoorIds() {
  return ['entrance', ...burjRoomIds().map((id) => 'room:' + id)];
}
function cleanBurjState(raw) {
  const state = { pins: {}, rooms: {} };
  const doors = new Set(burjDoorIds());
  const rooms = new Set(burjRoomIds());
  if (!raw || typeof raw !== 'object') return state;
  if (raw.pins && typeof raw.pins === 'object') {
    for (const id of doors) {
      const pin = String(raw.pins[id] || '').trim();
      if (/^[0-9]{4,8}$/.test(pin)) state.pins[id] = pin;
    }
  }
  if (raw.rooms && typeof raw.rooms === 'object') {
    for (const id of rooms) {
      const r = raw.rooms[id];
      if (r && typeof r === 'object' && String(r.player || '').trim()) {
        const pin = String(r.pin || '').trim();
        state.rooms[id] = {
          player: String(r.player).trim(),
          pin: /^[0-9]{4,8}$/.test(pin) ? pin : (state.pins['room:' + id] || ''),
        };
      }
    }
  }
  return state;
}
async function getBurjPins(pool) {
  const r = await pool.query("SELECT value FROM meta WHERE key = 'burj_pins'");
  let state = { pins: {}, rooms: {} };
  if (r.rows[0]) {
    try { state = cleanBurjState(JSON.parse(r.rows[0].value)); } catch (e) { /* corrupt row -> empty state */ }
  }
  return { ok: true, pins: state.pins, rooms: state.rooms };
}
async function saveBurjPins(pool, state) {
  const clean = cleanBurjState(state);
  await pool.query(
    "INSERT INTO meta (key, value) VALUES ('burj_pins', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()",
    [JSON.stringify(clean)]
  );
  return clean;
}
async function setBurjPin(pool, args) {
  const doorId = String(args.doorId || '').trim();
  if (!burjDoorIds().includes(doorId)) throw badRequest('Unknown Burj door.');
  const pin = String(args.pin || '').trim();
  if (!/^[0-9]{4,8}$/.test(pin)) throw badRequest('PIN must be 4-8 digits.');
  const cur = await getBurjPins(pool);
  cur.pins[doorId] = pin;
  if (doorId.startsWith('room:')) {
    const rid = doorId.slice(5);
    if (cur.rooms[rid]) cur.rooms[rid].pin = pin;
  }
  const clean = await saveBurjPins(pool, cur);
  return { ok: true, pins: clean.pins, rooms: clean.rooms };
}
async function resetBurjPin(pool, args) {
  const doorId = String(args.doorId || '').trim();
  if (!burjDoorIds().includes(doorId)) throw badRequest('Unknown Burj door.');
  const cur = await getBurjPins(pool);
  delete cur.pins[doorId];
  if (doorId.startsWith('room:')) {
    const rid = doorId.slice(5);
    if (cur.rooms[rid]) delete cur.rooms[rid].pin;
  }
  const clean = await saveBurjPins(pool, cur);
  return { ok: true, pins: clean.pins, rooms: clean.rooms };
}
async function assignBurjRoom(pool, args) {
  const room = String(args.room || '').trim();
  if (!burjRoomIds().includes(room)) throw badRequest('Unknown Burj room.');
  const player = String(args.player || '').trim();
  if (!player) throw badRequest('Player name needed.');
  const pin = String(args.pin || '').trim();
  if (!/^[0-9]{4,8}$/.test(pin)) throw badRequest('PIN must be 4-8 digits.');
  const cur = await getBurjPins(pool);
  cur.pins['room:' + room] = pin;
  cur.rooms[room] = { player, pin };
  const clean = await saveBurjPins(pool, cur);
  return { ok: true, pins: clean.pins, rooms: clean.rooms };
}
async function unassignBurjRoom(pool, args) {
  const room = String(args.room || '').trim();
  if (!burjRoomIds().includes(room)) throw badRequest('Unknown Burj room.');
  const cur = await getBurjPins(pool);
  delete cur.rooms[room];
  delete cur.pins['room:' + room];
  const clean = await saveBurjPins(pool, cur);
  return { ok: true, pins: clean.pins, rooms: clean.rooms };
}

module.exports = {
  // helpers exported for routers / tests
  normalizeContact,
  findPlayerByRef,
  // accounts
  login,
  testLogin,
  getSession,
  logout,
  syncSave,
  heartbeat,
  syncPresence,
  // gifts
  pendingGifts,
  ackGifts,
  giveMoney,
  giveCar,
  recentGifts,
  // loans
  requestLoan,
  loanStatus,
  ackLoan,
  decideLoan,
  listLoanRequests,
  // entry
  requestEntry,
  entryStatus,
  ackEntry,
  decideEntry,
  listEntryRequests,
  // talk
  requestTalk,
  listTalkRequests,
  decideTalk,
  // friends
  searchPlayers,
  sendFriendRequest,
  decideFriendRequest,
  friendsState,
  blockPlayer,
  unblockPlayer,
  removeFriend,
  // voice
  startCall,
  answerCall,
  callState,
  sendSignal,
  endCall,
  adminStartCall,
  adminCallState,
  adminSendSignal,
  adminEndCall,
  // reports
  reportPlayer,
  listReports,
  // admin
  adminStatus,
  adminSetup,
  adminLogin,
  adminLogout,
  listPlayers,
  // admin entry (admin site -> game) + announcements
  createAdminEntryToken,
  redeemAdminEntry,
  adminAnnounce,
  announcements,
  // palace PINs (Taj Mahal "Admin House")
  getPalacePins,
  setPalacePin,
  resetPalacePin,
  assignPalaceRoom,
  unassignPalaceRoom,
  // stadium PINs (Haseeb Cricket Stadium, 13 doors)
  getStadiumPins,
  setStadiumPin,
  resetStadiumPin,
  // Burj Khalifa PINs (1,369 doors)
  getBurjPins,
  setBurjPin,
  resetBurjPin,
  assignBurjRoom,
  unassignBurjRoom,
};
