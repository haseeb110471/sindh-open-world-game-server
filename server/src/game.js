'use strict';
/**
 * Game router: the 46 actions of `sindh-open-world-game-server`.
 * Endpoint shape: POST /api/game/:action  with a JSON body.
 * Player actions need `token` in the body; admin actions need `adminToken`.
 */
const express = require('express');
const S = require('./services');
const { extractToken, unauthorized, rateLimit } = require('./helpers');
const { playerFromToken, playerSessionFromToken, isAdminSession } = require('./auth');

const router = express.Router();
const loginLimiter = rateLimit({ limit: 10, windowMs: 5 * 60 * 1000 });

async function playerOf(req) {
  return playerFromToken(req.app.locals.pool, extractToken(req));
}

async function needPlayer(req) {
  const p = await playerOf(req);
  if (!p) throw unauthorized();
  return p;
}

async function needAdmin(req) {
  // Game router: a live PIN admin session OR a player session the server
  // marked as admin via admin-entry redemption (in-game admin panel).
  const token = extractToken(req);
  if (!(await isAdminSession(req.app.locals.pool, token))) throw unauthorized('Admin login required.');
  return token;
}

const handlers = {
  // --- accounts / session ---
  login: async (req) => {
    if (!loginLimiter(req.ip || 'unknown')) {
      const e = new Error('Too many login attempts. Wait a few minutes and try again.');
      e.status = 429; throw e;
    }
    return S.login(req.app.locals.pool, req.body);
  },
  testlogin: async (req) => {
    if (!loginLimiter(req.ip || 'unknown')) { const e = new Error('Too many login attempts. Wait a few minutes and try again.'); e.status = 429; throw e; }
    return S.testLogin(req.app.locals.pool, req.body);
  },
  getsession: async (req) => S.getSession(req.app.locals.pool, extractToken(req)),
  logout: async (req) => S.logout(req.app.locals.pool, extractToken(req)),
  syncsave: async (req) => S.syncSave(req.app.locals.pool, await needPlayer(req), req.body),
  heartbeat: async (req) => S.heartbeat(req.app.locals.pool, await needPlayer(req)),
  syncpresence: async (req) => {
    const ps = await playerSessionFromToken(req.app.locals.pool, extractToken(req));
    if (!ps) throw unauthorized();
    return S.syncPresence(req.app.locals.pool, ps.player, req.body, ps.isAdmin);
  },

  // --- gifts ---
  pendinggifts: async (req) => S.pendingGifts(req.app.locals.pool, await needPlayer(req)),
  ackgifts: async (req) => S.ackGifts(req.app.locals.pool, await needPlayer(req), req.body),
  admingivemoney: async (req) => { await needAdmin(req); return S.giveMoney(req.app.locals.pool, req.body); },
  admingivecar: async (req) => { await needAdmin(req); return S.giveCar(req.app.locals.pool, req.body); },

  // --- loans ---
  requestloan: async (req) => S.requestLoan(req.app.locals.pool, await needPlayer(req), req.body),
  loanstatus: async (req) => S.loanStatus(req.app.locals.pool, await needPlayer(req)),
  ackloan: async (req) => S.ackLoan(req.app.locals.pool, await needPlayer(req)),
  admindecideloan: async (req) => { await needAdmin(req); return S.decideLoan(req.app.locals.pool, req.body); },
  adminlistloanrequests: async (req) => { await needAdmin(req); return S.listLoanRequests(req.app.locals.pool); },

  // --- building entry ---
  requestentry: async (req) => S.requestEntry(req.app.locals.pool, await needPlayer(req), req.body),
  entrystatus: async (req) => S.entryStatus(req.app.locals.pool, await needPlayer(req)),
  ackentry: async (req) => S.ackEntry(req.app.locals.pool, await needPlayer(req)),
  admindecideentry: async (req) => { await needAdmin(req); return S.decideEntry(req.app.locals.pool, req.body); },
  adminlistentryrequests: async (req) => { await needAdmin(req); return S.listEntryRequests(req.app.locals.pool); },

  // --- talk requests ---
  requesttalk: async (req) => S.requestTalk(req.app.locals.pool, await needPlayer(req)),
  adminlisttalkrequests: async (req) => { await needAdmin(req); return S.listTalkRequests(req.app.locals.pool); },
  admindecidetalk: async (req) => { await needAdmin(req); return S.decideTalk(req.app.locals.pool, req.body); },

  // --- friends ---
  searchplayers: async (req) => S.searchPlayers(req.app.locals.pool, await needPlayer(req), req.body),
  sendfriendrequest: async (req) => S.sendFriendRequest(req.app.locals.pool, await needPlayer(req), req.body),
  decidefriendrequest: async (req) => S.decideFriendRequest(req.app.locals.pool, await needPlayer(req), req.body),
  friendsstate: async (req) => S.friendsState(req.app.locals.pool, await needPlayer(req)),
  blockplayer: async (req) => S.blockPlayer(req.app.locals.pool, await needPlayer(req), req.body),
  unblockplayer: async (req) => S.unblockPlayer(req.app.locals.pool, await needPlayer(req), req.body),
  removefriend: async (req) => S.removeFriend(req.app.locals.pool, await needPlayer(req), req.body),

  // --- voice calls (player side) ---
  startcall: async (req) => S.startCall(req.app.locals.pool, await needPlayer(req), req.body),
  answercall: async (req) => S.answerCall(req.app.locals.pool, await needPlayer(req), req.body),
  callstate: async (req) => S.callState(req.app.locals.pool, await needPlayer(req), req.body),
  sendsignal: async (req) => S.sendSignal(req.app.locals.pool, await needPlayer(req), req.body),
  endcall: async (req) => S.endCall(req.app.locals.pool, await needPlayer(req), req.body),

  // --- voice calls (boss side, from the game dashboard) ---
  adminstartcall: async (req) => { await needAdmin(req); return S.adminStartCall(req.app.locals.pool, req.body); },
  admincallstate: async (req) => { await needAdmin(req); return S.adminCallState(req.app.locals.pool, req.body); },
  adminsendsignal: async (req) => { await needAdmin(req); return S.adminSendSignal(req.app.locals.pool, req.body); },
  adminendcall: async (req) => { await needAdmin(req); return S.adminEndCall(req.app.locals.pool, req.body); },

  // --- reports ---
  reportplayer: async (req) => S.reportPlayer(req.app.locals.pool, await needPlayer(req), req.body),
  adminlistreports: async (req) => { await needAdmin(req); return S.listReports(req.app.locals.pool); },

  // --- palace PINs (players read only; the boss sets them on the admin site) ---
  palacepinsget: async (req) => { await needPlayer(req); return S.getPalacePins(req.app.locals.pool); },

  // --- admin entry (admin site -> game) ---
  redeemadminentry: async (req) => S.redeemAdminEntry(req.app.locals.pool, req.body, extractToken(req)),
  adminannounce: async (req) => { await needAdmin(req); return S.adminAnnounce(req.app.locals.pool, req.body); },
  announcements: async (req) => S.announcements(req.app.locals.pool, await needPlayer(req)),

  // --- stadium + Burj PINs (players read only; the boss sets them on the admin site) ---
  stadiumpinsget: async (req) => { await needPlayer(req); return S.getStadiumPins(req.app.locals.pool); },
  burjpinsget: async (req) => { await needPlayer(req); return S.getBurjPins(req.app.locals.pool); },

  // --- admin ---
  adminstatus: async (req) => S.adminStatus(req.app.locals.pool),
  adminsetup: async (req) => S.adminSetup(req.app.locals.pool, req.body),
  adminlogin: async (req) => {
    if (!loginLimiter(req.ip || 'unknown')) {
      const e = new Error('Too many login attempts. Wait a few minutes and try again.');
      e.status = 429; throw e;
    }
    return S.adminLogin(req.app.locals.pool, req.body);
  },
  adminlistplayers: async (req) => { await needAdmin(req); return S.listPlayers(req.app.locals.pool); },
  adminrecentgifts: async (req) => { await needAdmin(req); return S.recentGifts(req.app.locals.pool); },
};

router.post('/:action', async (req, res, next) => {
  try {
    const fn = handlers[req.params.action];
    if (!fn) {
      const e = new Error(`Unknown game action: ${req.params.action}`);
      e.status = 404; throw e;
    }
    const out = await fn(req);
    res.json(out);
  } catch (e) { next(e); }
});

module.exports = router;
