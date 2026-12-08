'use strict';
/**
 * Admin-website router: the 19 actions of `game-admin-website`.
 * Endpoint shape: POST /api/admin/:action  with a JSON body.
 * All actions except adminstatus/adminsetup/adminlogin need `adminToken`.
 * The admin website reads the SAME database as the game (shared tables).
 */
const express = require('express');
const S = require('./services');
const { extractToken, unauthorized, rateLimit } = require('./helpers');
const { isAdminToken } = require('./auth');

const router = express.Router();
const loginLimiter = rateLimit({ limit: 10, windowMs: 5 * 60 * 1000 });

async function needAdmin(req) {
  const token = extractToken(req);
  if (!(await isAdminToken(req.app.locals.pool, token))) throw unauthorized('Admin login required.');
  return token;
}

const handlers = {
  adminstatus: async (req) => S.adminStatus(req.app.locals.pool),
  adminsetup: async (req) => S.adminSetup(req.app.locals.pool, req.body),
  adminlogin: async (req) => {
    if (!loginLimiter(req.ip || 'unknown')) {
      const e = new Error('Too many login attempts. Wait a few minutes and try again.');
      e.status = 429; throw e;
    }
    return S.adminLogin(req.app.locals.pool, req.body);
  },
  adminlogout: async (req) => S.adminLogout(req.app.locals.pool, extractToken(req)),

  listplayers: async (req) => { await needAdmin(req); return S.listPlayers(req.app.locals.pool); },
  recentgifts: async (req) => { await needAdmin(req); return S.recentGifts(req.app.locals.pool); },

  givemoney: async (req) => { await needAdmin(req); return S.giveMoney(req.app.locals.pool, req.body); },
  givecar: async (req) => { await needAdmin(req); return S.giveCar(req.app.locals.pool, req.body); },

  listgaterequests: async (req) => { await needAdmin(req); return S.listEntryRequests(req.app.locals.pool); },
  decidegaterequest: async (req) => { await needAdmin(req); return S.decideEntry(req.app.locals.pool, req.body); },

  listloanrequests: async (req) => { await needAdmin(req); return S.listLoanRequests(req.app.locals.pool); },
  decideloanrequest: async (req) => { await needAdmin(req); return S.decideLoan(req.app.locals.pool, req.body); },

  listtalkrequests: async (req) => { await needAdmin(req); return S.listTalkRequests(req.app.locals.pool); },
  decidetalkrequest: async (req) => { await needAdmin(req); return S.decideTalk(req.app.locals.pool, req.body); },

  // --- palace PINs (Taj Mahal "Admin House": 4 gates + 20 guest rooms) ---
  palacepinsget: async (req) => { await needAdmin(req); return S.getPalacePins(req.app.locals.pool); },
  palacesetpin: async (req) => { await needAdmin(req); return S.setPalacePin(req.app.locals.pool, req.body); },
  palaceresetpin: async (req) => { await needAdmin(req); return S.resetPalacePin(req.app.locals.pool, req.body); },
  palaceassignroom: async (req) => { await needAdmin(req); return S.assignPalaceRoom(req.app.locals.pool, req.body); },
  palaceunassignroom: async (req) => { await needAdmin(req); return S.unassignPalaceRoom(req.app.locals.pool, req.body); },

  startvoicecall: async (req) => { await needAdmin(req); return S.adminStartCall(req.app.locals.pool, req.body); },
  postcalloffer: async (req) => {
    await needAdmin(req);
    return S.adminSendSignal(req.app.locals.pool, { ...req.body, kind: 'offer' });
  },
  postcallsignal: async (req) => {
    await needAdmin(req);
    return S.adminSendSignal(req.app.locals.pool, { ...req.body, kind: req.body.kind || 'ice' });
  },
  pollvoicecall: async (req) => { await needAdmin(req); return S.adminCallState(req.app.locals.pool, req.body); },
  endvoicecall: async (req) => { await needAdmin(req); return S.adminEndCall(req.app.locals.pool, req.body); },
};

router.post('/:action', async (req, res, next) => {
  try {
    const fn = handlers[req.params.action];
    if (!fn) {
      const e = new Error(`Unknown admin action: ${req.params.action}`);
      e.status = 404; throw e;
    }
    const out = await fn(req);
    res.json(out);
  } catch (e) { next(e); }
});

module.exports = router;
