'use strict';
/**
 * Smoke test: runs the server against an in-memory Postgres (pg-mem) and
 * exercises the full action surface over real HTTP.
 * Usage: npm test   (from server/)
 * Test accounts are fictional (test001 / test002) — never real player data.
 */
const fs = require('fs');
const path = require('path');
const { newDb } = require('pg-mem');
const { createApp } = require('../src/app');

let passed = 0;
let failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log(`  PASS ${name}`); }
  else { failed++; console.log(`  FAIL ${name}${extra !== undefined ? ' — ' + JSON.stringify(extra) : ''}`); }
}

async function main() {
  // --- in-memory database -------------------------------------------------
  const db = newDb();
  const { Pool } = db.adapters.createPg();
  const pool = new Pool();
  const schema = fs.readFileSync(path.join(__dirname, '..', '..', 'db', 'schema.sql'), 'utf8');
  for (const stmt of schema.split(/;\s*\n/).map((s) => s.trim()).filter(Boolean)) {
    await pool.query(stmt);
  }
  console.log('Schema applied to in-memory Postgres.');

  // --- start server ---------------------------------------------------------
  const app = createApp(pool);
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = async (p, body) => {
    const r = await fetch(base + p, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {}),
    });
    return { status: r.status, json: await r.json() };
  };
  const get = async (p) => {
    const r = await fetch(base + p);
    return { status: r.status, json: await r.json() };
  };

  try {
    // --- health + action list ---
    const health = await get('/health');
    check('GET /health returns ok', health.status === 200 && health.json.ok === true, health.json);
    const actions = await get('/api/actions');
    check('GET /api/actions lists 52 game actions', actions.json.game && actions.json.game.length === 52, actions.json.game && actions.json.game.length);
    check('GET /api/actions lists 33 admin actions', actions.json.admin && actions.json.admin.length === 33, actions.json.admin && actions.json.admin.length);

    // --- admin setup / login ---
    let r = await post('/api/game/adminstatus', {});
    check('adminstatus pinSet=false before setup', r.json.ok && r.json.pinSet === false, r.json);
    r = await post('/api/game/adminsetup', { pin: '2468' });
    check('adminsetup creates admin token', r.status === 200 && !!r.json.adminToken, r.json);
    const adminToken = r.json.adminToken;
    r = await post('/api/game/adminstatus', {});
    check('adminstatus pinSet=true after setup', r.json.pinSet === true, r.json);
    r = await post('/api/game/adminlogin', { pin: '0000' });
    check('adminlogin rejects wrong PIN', r.status === 401, r.status);
    r = await post('/api/admin/adminlogin', { pin: '2468' });
    check('admin website adminlogin works with same PIN', r.status === 200 && !!r.json.adminToken, r.json);
    const adminToken2 = r.json.adminToken;

    // --- player accounts ---
    r = await post('/api/game/login', { contact: '03000000001', password: 'secret1', name: 'Test One' });
    check('login creates player One', r.status === 200 && !!r.json.token && r.json.player.gameId === 100001, r.json);
    const token1 = r.json.token;
    const player1 = r.json.player;
    r = await post('/api/game/login', { contact: '03000000001', password: 'wrong' });
    check('login rejects wrong password', r.status === 401, r.status);
    r = await post('/api/game/login', { contact: 'test2@example.com', password: 'secret2', name: 'Test Two' });
    check('login creates player Two (Gmail)', r.status === 200 && !!r.json.token && r.json.player.gameId === 100002, r.json);
    const token2 = r.json.token;
    const player2 = r.json.player;

    r = await post('/api/game/getsession', { token: token1 });
    check('getsession returns player + starting save (bank 10000, cash 2000)', r.json.player && r.json.saveJson.bank === 10000 && r.json.saveJson.cash === 2000, r.json);
    r = await post('/api/game/getsession', { token: '' });
    check('getsession with empty token returns player null', r.json.player === null && r.json.saveJson === null, r.json);

    // --- saves + presence ---
    r = await post('/api/game/syncsave', { token: token1, saveJson: { bank: 12000, cash: 3000, garage: [], vehicle: 'stock' } });
    check('syncsave stores save', r.json.ok === true, r.json);
    r = await post('/api/game/syncpresence', { token: token1, mode: 'walk', x: 10, y: 20, heading: 90 });
    check('syncpresence for player One sees nobody yet', r.json.ok && r.json.players.length === 0, r.json);
    r = await post('/api/game/syncpresence', { token: token2, mode: 'car', vehicle: 'carsuv', x: 12, y: 22, heading: 180 });
    check('syncpresence for player Two sees player One with name', r.json.players.length === 1 && r.json.players[0].name === 'Test One', r.json.players);
    r = await post('/api/game/heartbeat', { token: token1 });
    check('heartbeat ok', r.json.ok === true, r.json);

    // --- gifts (money) ---
    r = await post('/api/game/admingivemoney', { adminToken, playerId: player1.id, amount: 25000 });
    check('admingivemoney creates gift', r.status === 200 && !!r.json.giftId, r.json);
    r = await post('/api/game/pendinggifts', { token: token1 });
    check('pendinggifts lists 1 money gift', r.json.gifts.length === 1 && r.json.gifts[0].amount === 25000, r.json);
    r = await post('/api/game/ackgifts', { token: token1 });
    check('ackgifts delivers gift and merges bank to 37000', r.json.ok && r.json.saveJson.bank === 37000, r.json.saveJson);
    r = await post('/api/game/pendinggifts', { token: token1 });
    check('pendinggifts empty after ack', r.json.gifts.length === 0, r.json);
    r = await post('/api/game/ackgifts', { token: token1 });
    check('ackgifts is idempotent (no double pay)', r.json.delivered.length === 0, r.json);

    // --- gifts (car) via admin website ---
    r = await post('/api/admin/givecar', { adminToken: adminToken2, playerId: player2.id, vehicle: 'carsuv' });
    check('admin website givecar creates gift', r.status === 200 && !!r.json.giftId, r.json);
    r = await post('/api/game/ackgifts', { token: token2 });
    check('car gift lands in garage + becomes vehicle', r.json.saveJson.garage.includes('carsuv') && r.json.saveJson.vehicle === 'carsuv', r.json.saveJson);

    // --- loans ---
    r = await post('/api/game/requestloan', { token: token2, amount: 5000 });
    check('requestloan creates request', r.status === 200 && r.json.request.amount === 5000 && r.json.request.status === 'pending', r.json);
    const loanId = r.json.request.id;
    r = await post('/api/game/loanstatus', { token: token2 });
    check('loanstatus reports pending', r.json.request && r.json.request.status === 'pending', r.json);
    r = await post('/api/admin/listloanrequests', { adminToken: adminToken2 });
    check('admin listloanrequests shows it', r.json.requests.length === 1, r.json);
    r = await post('/api/game/admindecideloan', { adminToken, requestId: loanId, approve: true });
    check('admindecideloan approves + creates money gift', r.json.status === 'approved' && !!r.json.giftId, r.json);
    r = await post('/api/game/ackloan', { token: token2 });
    check('ackloan marks decision delivered', r.json.ok === true, r.json);
    r = await post('/api/game/pendinggifts', { token: token2 });
    check('approved loan arrives as pending gift', r.json.gifts.length === 1 && r.json.gifts[0].amount === 5000, r.json);
    await post('/api/game/ackgifts', { token: token2 });

    // --- building entry ---
    r = await post('/api/game/requestentry', { token: token1, building: 'Pano Aqil Cantonment' });
    check('requestentry creates request', r.status === 200 && r.json.request.building === 'Pano Aqil Cantonment', r.json);
    const entryId = r.json.request.id;
    r = await post('/api/admin/listgaterequests', { adminToken: adminToken2 });
    check('admin listgaterequests shows it', r.json.requests.length === 1, r.json);
    r = await post('/api/game/admindecideentry', { adminToken, requestId: entryId, allow: true });
    check('admindecideentry allows', r.json.status === 'allowed', r.json);
    r = await post('/api/game/entrystatus', { token: token1 });
    check('entrystatus reports allowed', r.json.request.status === 'allowed', r.json);
    r = await post('/api/game/ackentry', { token: token1 });
    check('ackentry ok', r.json.ok === true, r.json);

    // --- friends ---
    r = await post('/api/game/searchplayers', { token: token1, query: 'Test Two' });
    check('searchplayers finds Two', r.json.players.length === 1 && r.json.players[0].relation === 'none', r.json);
    r = await post('/api/game/sendfriendrequest', { token: token1, gameId: player2.gameId });
    check('sendfriendrequest ok', r.json.ok === true, r.json);
    r = await post('/api/game/friendsstate', { token: token2 });
    check('friendsstate shows incoming request', r.json.incoming.length === 1, r.json);
    r = await post('/api/game/decidefriendrequest', { token: token2, playerId: player1.id, accept: true });
    check('decidefriendrequest accepts', r.json.accepted === true, r.json);
    r = await post('/api/game/friendsstate', { token: token1 });
    check('friendsstate shows accepted friend online', r.json.friends.length === 1 && r.json.friends[0].online === true, r.json);

    // --- voice calls (friends) ---
    r = await post('/api/game/startcall', { token: token1, gameId: player2.gameId });
    check('startcall creates ringing call', r.status === 200 && !!r.json.callId, r.json);
    const callId = r.json.callId;
    r = await post('/api/game/callstate', { token: token2 });
    check('callee callstate sees ringing call', r.json.call && r.json.call.status === 'ringing', r.json);
    r = await post('/api/game/sendsignal', { token: token1, callId, kind: 'offer', payload: { sdp: 'fake-offer' } });
    check('caller sendsignal ok', r.json.ok === true && !!r.json.signalId, r.json);
    r = await post('/api/game/callstate', { token: token2 });
    check('callee receives offer signal', r.json.signals.length === 1 && r.json.signals[0].kind === 'offer', r.json.signals);
    r = await post('/api/game/answercall', { token: token2, callId, accept: true });
    check('answercall connects', r.json.status === 'connected', r.json);
    r = await post('/api/game/sendsignal', { token: token2, callId, kind: 'answer', payload: { sdp: 'fake-answer' } });
    check('callee sendsignal answer ok', r.json.ok === true, r.json);
    r = await post('/api/game/callstate', { token: token1, sinceId: 0 });
    check('caller sees connected + answer signal', r.json.call.status === 'connected' && r.json.signals.some((s) => s.kind === 'answer'), r.json);
    r = await post('/api/game/endcall', { token: token1, callId });
    check('endcall ends the call', r.json.ok === true, r.json);

    // --- talk request + boss call ---
    r = await post('/api/game/requesttalk', { token: token1 });
    check('requesttalk creates request', r.status === 200 && r.json.request.status === 'pending', r.json);
    const talkId = r.json.request.id;
    r = await post('/api/admin/listtalkrequests', { adminToken: adminToken2 });
    check('admin listtalkrequests shows it', r.json.requests.length === 1, r.json);
    r = await post('/api/admin/decidetalkrequest', { adminToken: adminToken2, requestId: talkId, accept: true });
    check('decidetalkrequest accepts + returns callId', r.json.status === 'accepted' && !!r.json.callId, r.json);
    const bossCallId = r.json.callId;
    r = await post('/api/game/callstate', { token: token1 });
    check('player sees boss ringing call', r.json.call && r.json.call.status === 'ringing' && r.json.call.callerIsAdmin === true, r.json);
    r = await post('/api/admin/postcalloffer', { adminToken: adminToken2, callId: bossCallId, payload: { sdp: 'boss-offer' } });
    check('postcalloffer ok', r.json.ok === true, r.json);
    r = await post('/api/game/callstate', { token: token1 });
    check('player receives boss offer', r.json.signals.length === 1 && r.json.signals[0].kind === 'offer', r.json.signals);
    r = await post('/api/admin/pollvoicecall', { adminToken: adminToken2, callId: bossCallId, sinceId: 0 });
    check('pollvoicecall sees ringing call', r.json.call && r.json.call.status === 'ringing', r.json);
    r = await post('/api/admin/endvoicecall', { adminToken: adminToken2, callId: bossCallId });
    check('endvoicecall ends boss call', r.json.ok === true, r.json);

    // --- reports + admin lists ---
    r = await post('/api/game/reportplayer', { token: token1, gameId: player2.gameId, reason: 'test report' });
    check('reportplayer ok', r.json.ok === true, r.json);
    r = await post('/api/game/adminlistreports', { adminToken });
    check('adminlistreports shows it', r.json.reports.length === 1, r.json);
    r = await post('/api/game/adminlistplayers', { adminToken });
    check('adminlistplayers lists 2 players with money + online', r.json.players.length === 2 && r.json.players.every((p) => p.online === true), r.json.players);
    r = await post('/api/admin/listplayers', { adminToken: adminToken2 });
    check('admin website listplayers matches', r.json.players.length === 2, r.json);
    r = await post('/api/game/adminrecentgifts', { adminToken });
    check('adminrecentgifts lists gifts', r.json.gifts.length >= 3, r.json.gifts.length);
    r = await post('/api/admin/recentgifts', { adminToken: adminToken2 });
    check('admin website recentgifts matches', r.json.gifts.length >= 3, r.json.gifts.length);

    // --- palace PINs (Taj Mahal "Admin House") ---
    r = await post('/api/game/palacepinsget', { token: token1 });
    check('palacepinsget returns empty PIN state for a player', r.json.ok === true && Object.keys(r.json.pins).length === 0, r.json);
    r = await post('/api/admin/palacesetpin', { adminToken: adminToken2, doorId: 'gate-south', pin: '1234' });
    check('admin palacesetpin sets a gate PIN', r.json.ok === true && r.json.pins['gate-south'] === '1234', r.json);
    r = await post('/api/admin/palaceassignroom', { adminToken: adminToken2, room: 1, player: 'Sadat', pin: '7777' });
    check('admin palaceassignroom gifts Room 1 to Sadat', r.json.ok === true && r.json.rooms['1'].player === 'Sadat' && r.json.pins['room-1'] === '7777', r.json);
    r = await post('/api/game/palacepinsget', { token: token1 });
    check('player reads the palace PIN state set by the boss', r.json.pins['gate-south'] === '1234' && r.json.rooms['1'].player === 'Sadat', r.json);
    r = await post('/api/admin/palacesetpin', { adminToken: adminToken2, doorId: 'gate-south', pin: '12' });
    check('palacesetpin rejects a short PIN', r.status === 400, r.status);
    r = await post('/api/admin/palacesetpin', { adminToken: token1, doorId: 'gate-south', pin: '9999' });
    check('player token cannot set palace PINs on the admin site', r.status === 401, r.status);
    r = await post('/api/admin/palaceresetpin', { adminToken: adminToken2, doorId: 'gate-south' });
    check('admin palaceresetpin clears the gate PIN', r.json.ok === true && !r.json.pins['gate-south'], r.json);
    r = await post('/api/admin/palaceunassignroom', { adminToken: adminToken2, room: 1 });
    check('admin palaceunassignroom frees Room 1', r.json.ok === true && !r.json.rooms['1'] && !r.json.pins['room-1'], r.json);

    // --- stadium + Burj Khalifa PINs (mirror the palace checks) ---
    r = await post('/api/game/stadiumpinsget', { token: token1 });
    check('stadiumpinsget returns empty PIN state for a player', r.json.ok === true && Object.keys(r.json.pins).length === 0, r.json);
    r = await post('/api/game/burjpinsget', { token: token1 });
    check('burjpinsget returns empty PIN state for a player', r.json.ok === true && Object.keys(r.json.pins).length === 0, r.json);
    r = await post('/api/admin/stadiumsetpin', { adminToken: adminToken2, doorId: 'gate-1', pin: '1234' });
    check('admin stadiumsetpin sets a gate PIN', r.json.ok === true && r.json.pins['gate-1'] === '1234', r.json);
    r = await post('/api/admin/stadiumsetpin', { adminToken: adminToken2, doorId: 'gate-9', pin: '1234' });
    check('stadiumsetpin rejects an unknown door', r.status === 400, r.status);
    r = await post('/api/admin/burjsetpin', { adminToken: adminToken2, doorId: 'room:A-19-01', pin: '4321' });
    check('admin burjsetpin sets a room PIN', r.json.ok === true && r.json.pins['room:A-19-01'] === '4321', r.json);
    r = await post('/api/admin/burjassignroom', { adminToken: adminToken2, room: 'A-19-01', player: 'Sadat', pin: '7777' });
    check('admin burjassignroom gifts Room A-19-01 to Sadat', r.json.ok === true && r.json.rooms['A-19-01'].player === 'Sadat' && r.json.pins['room:A-19-01'] === '7777', r.json);
    r = await post('/api/game/burjpinsget', { token: token1 });
    check('player reads the Burj PIN state set by the boss', r.json.pins['room:A-19-01'] === '7777' && r.json.rooms['A-19-01'].player === 'Sadat', r.json);
    r = await post('/api/admin/burjsetpin', { adminToken: adminToken2, doorId: 'room:Z-99-99', pin: '9999' });
    check('burjsetpin rejects an unknown door (not a loose regex)', r.status === 400, r.status);
    r = await post('/api/admin/burjsetpin', { adminToken: adminToken2, doorId: 'room:A-38-01', pin: '9999' });
    check('burjsetpin rejects a hotel-level apartment id', r.status === 400, r.status);
    r = await post('/api/admin/burjsetpin', { adminToken: token1, doorId: 'room:A-19-01', pin: '9999' });
    check('player token cannot set Burj PINs on the admin site', r.status === 401, r.status);
    r = await post('/api/admin/stadiumresetpin', { adminToken: adminToken2, doorId: 'gate-1' });
    check('admin stadiumresetpin clears the gate PIN', r.json.ok === true && !r.json.pins['gate-1'], r.json);
    r = await post('/api/admin/burjunassignroom', { adminToken: adminToken2, room: 'A-19-01' });
    check('admin burjunassignroom frees Room A-19-01', r.json.ok === true && !r.json.rooms['A-19-01'] && !r.json.pins['room:A-19-01'], r.json);

    // --- block / unblock / remove friend ---
    r = await post('/api/game/blockplayer', { token: token1, gameId: player2.gameId });
    check('blockplayer ok', r.json.ok === true, r.json);
    r = await post('/api/game/friendsstate', { token: token1 });
    check('blocked player leaves friends list', r.json.friends.length === 0 && r.json.blocked.length === 1, r.json);
    r = await post('/api/game/startcall', { token: token1, gameId: player2.gameId });
    check('cannot call a blocked player', r.status === 403, r.status);
    r = await post('/api/game/unblockplayer', { token: token1, gameId: player2.gameId });
    check('unblockplayer ok', r.json.ok === true, r.json);

    // --- unknown action + auth failures ---
    r = await post('/api/game/nosuchaction', { token: token1 });
    check('unknown game action returns 404', r.status === 404, r.status);
    r = await post('/api/game/adminlistplayers', { token: token1 });
    check('player token cannot use admin actions', r.status === 401, r.status);
    r = await post('/api/game/logout', { token: token1 });
    check('logout ok', r.json.ok === true, r.json);
    r = await post('/api/game/getsession', { token: token1 });
    check('session invalid after logout', r.json.player === null, r.json);
  } finally {
    server.close();
    await pool.end();
  }

  console.log(`\nSmoke test: ${passed} passed, ${failed} failed.`);
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error('Smoke test crashed:', err);
  process.exit(1);
});
