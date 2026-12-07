# Sindh Open World Game — External Hosting Package

Run the Sindh open-world multiplayer game **outside Muse**, on a real public
server, so friends can open it from a link, log in, play together live, and
appear on the boss's admin website.

## Status: CLIENT BUNDLED + PLAYTESTED — NOT DEPLOYED YET

The replacement server in this package is built and smoke-tested, **and the
game client is now bundled in `server/client/`** (rebuilt from the exported
static test game and rewired to this server's API — the old "no export path"
blocker is resolved by the rebuild, see `BLOCKER.md`). The game is **not
live anywhere** yet, because the public deploy still needs the boss's own
hosting accounts (evening step). Nothing here touches the live Muse game or
admin website — they keep working untouched.

## What is in this package

| Path | What it is |
|---|---|
| `server/src/` | Standalone Node/Express server. `app.js`, `server.js`, `db.js`, `auth.js`, `helpers.js`, `services.js` (all business logic), `game.js` (46 game actions), `adminsite.js` (19 admin-website actions), `game-actions.json`, `admin-actions.json`. |
| `server/test/smoke-test.js` | Full smoke test against an in-memory Postgres (pg-mem). Run with `npm test` from `server/`. |
| `server/client/index.html` | **The game client** (1.1 MB, self-contained): rebuilt from the exported static test game, rewired to `POST /api/game/<action>`. Login mandatory, real economy (Rs 2,000 cash + Rs 10,000 bank + Rs 25,000 first ATM withdrawal), 28 guns, missions, levels, PUBG-style rank, live multiplayer, friends, businesses, showroom, police, fighting. No unlimited money. |
| `server/client/admin.html` | **The separate PIN-protected admin website** (boss only): player list, gift PKR/car, loan/entry/talk requests, recent gifts. Calls `POST /api/admin/<action>`. |
| `server/client/README.md` | How the client talks to this server, and what is still not done. |
| `tests/` | Headless playtest (`playtest-headless.js`, `playtest-remainder.js`), local dev server (`dev-server.js`), and screenshots from the verified run (`playtest-shots-run3/`). |
| `server/public/index.html` | Honest status page served at `/` until the client is bundled. |
| `server/package.json` | Dependencies: `express`, `pg`, `bcryptjs`. Dev: `pg-mem`. Scripts: `start`, `migrate`, `test`. |
| `server/.env.example` | Environment variables (DATABASE_URL, PORT, SESSION_TTL_DAYS). No secrets inside. |
| `server/db/migrate.js` | Applies `db/schema.sql` to DATABASE_URL (`npm run migrate`). |
| `db/schema.sql` | Full Postgres schema: players, saves, presence, sessions, admin_settings, gifts, loan_requests, gate_requests, talk_requests, friendships, voice_calls, voice_call_signals, reports, businesses, meta. No extensions needed. |
| `db/import.js` | Imports a Muse data export (JSON) into this database. |
| `db/migrate-from-muse.md` | What can / cannot be migrated (admin PIN must be re-set by the boss). |
| `render.yaml` | Render blueprint: free Node web service + free Postgres. |
| `docs/SETUP-URDU.md` | Step-by-step setup guide in Urdu for the boss. |
| `BLOCKER.md` | Exactly what blocks a live public link, and what unblocks it. |

## Action surface (verified against the live artifacts)

- **Game — 46 actions** (`POST /api/game/:action`): login, getsession,
  logout, syncsave, heartbeat, syncpresence (live multiplayer), pendinggifts,
  ackgifts, admingivemoney, admingivecar, requestloan, loanstatus, ackloan,
  requestentry, entrystatus, ackentry, searchplayers, sendfriendrequest,
  decidefriendrequest, friendsstate, blockplayer, unblockplayer, removefriend,
  startcall, answercall, callstate, sendsignal, endcall, requesttalk,
  reportplayer, adminlistplayers, adminlistentryrequests, adminlistloanrequests,
  adminlisttalkrequests, adminlistreports, adminrecentgifts, admindecideentry,
  admindecideloan, admindecidetalk, adminstartcall, adminendcall,
  admincallstate, adminsendsignal, adminlogin, adminsetup, adminstatus.
- **Admin website — 19 actions** (`POST /api/admin/:action`): adminlogin,
  adminlogout, adminsetup, adminstatus, decidegaterequest, decideloanrequest,
  decidetalkrequest, endvoicecall, givecar, givemoney, listgaterequests,
  listloanrequests, listplayers, listtalkrequests, pollvoicecall,
  postcalloffer, postcallsignal, recentgifts, startvoicecall.
- Voice audio is peer-to-peer WebRTC; the server only relays signalling.
  (Note: the earlier brief said "50 game actions / 18 admin actions" — the
  live artifact lists show **46** and **19**. All listed actions are
  implemented.)

## Design decisions

- **One shared database** for game + admin website, exactly like the Muse
  version: whoever logs into the game appears in the admin player list.
- **Passwords and the admin PIN are bcrypt hashes only** — never plain text,
  never in any file here.
- **Gifts are delivered exactly once**: a gift is `pending` until the player's
  game calls `ackgifts`, which merges it into the stored save (money into
  `bank`, car into `garage` + current `vehicle`, with a `notices` entry) and
  marks it delivered. Re-acking never pays twice.
- **Presence expires**: a player who stops sending `syncpresence`/`heartbeat`
  disappears from other players' worlds within 90 seconds.
- **Save-JSON fields** (`bank`, `cash`, `garage`, `vehicle`, `notices`) are
  the documented contract; if the real client uses different field names,
  change them only in `applyGiftToSave()` in `server/src/services.js`.

## Quick start (local test)

```bash
cd server
npm install
npm test        # smoke test: schema + server + all flows, in-memory Postgres
```

## Deploy (boss's evening step — GitHub + Supabase + Render)

See `docs/SETUP-URDU.md` (Urdu, step by step) and `render.yaml`. The client
is already bundled, so the deploy can put the game live once his accounts
exist. After deploy, verify on his own phone: log in, check the starting
money, and confirm he appears on the admin website.

## Playtest (verified 2026-12-07, headless browser + local dev server)

Run it yourself any time (needs `puppeteer-core` + the system Chromium):

```bash
cd server && node /tmp/dev-server.js 3100   # or tests/dev-server.js
node tests/playtest-headless.js
```

Verified: login + new-player setup, server session restore on a second
device, real starting money, ATM first withdrawal (+Rs 25,000, synced to
server), admin gift of Rs 1,000,000 collected, Mehran showroom purchase,
two players seeing each other live, friend request + accept, loan request
→ admin approve → money in bank, entry request → admin allow, talk
request, admin page listing both players, mobile portrait rotation to
landscape, zero page errors. Money checks include the base game's
first-time mission rewards (+Rs 1,500 place discovery on Karachi spawn,
+Rs 2,000 first ATM, +Rs 3,000 first showroom purchase). Voice-call audio
was NOT verified with a real microphone — it needs a phone test.
