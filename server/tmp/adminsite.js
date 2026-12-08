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
  adminentrytoken: async (req) => { await needAdmin(req); return S.createAdminEntryToken(req.app.locals.pool, extractToken(req)); },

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

  // --- stadium PINs (Haseeb Cricket Stadium: 13 doors, no gifted rooms) ---
  stadiumpinsget: async (req) => { await needAdmin(req); return S.getStadiumPins(req.app.locals.pool); },
  stadiumsetpin: async (req) => { await needAdmin(req); return S.setStadiumPin(req.app.locals.pool, req.body); },
  stadiumresetpin: async (req) => { await needAdmin(req); return S.resetStadiumPin(req.app.locals.pool, req.body); },

  // --- Burj Khalifa PINs (1,369 doors, gifted rooms like the palace) ---
  burjpinsget: async (req) => { await needAdmin(req); return S.getBurjPins(req.app.locals.pool); },
  burjsetpin: async (req) => { await needAdmin(req); return S.setBurjPin(req.app.locals.pool, req.body); },
  burjresetpin: async (req) => { await needAdmin(req); return S.resetBurjPin(req.app.locals.pool, req.body); },
  burjassignroom: async (req) => { await needAdmin(req); return S.assignBurjRoom(req.app.locals.pool, req.body); },
  burjunassignroom: async (req) => { await needAdmin(req); return S.unassignBurjRoom(req.app.locals.pool, req.body); },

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
