# Game client — BUNDLED (rebuilt 2026-12-07)

The playable game client now lives here, rebuilt from the exported
static test game (`gpa-sindh-offline-test`, after the graphics /
traffic / NPC / sound repair) and rewired to this server's HTTP API.

## What belongs here

- `index.html` — the game page (single self-contained file: the game
  code + inlined Three.js). It talks ONLY to this server:
  `POST /api/game/<action>` (login, getsession, syncsave, syncpresence,
  pendinggifts, ackgifts, requestloan, requestentry, requesttalk,
  searchplayers, sendfriendrequest, startcall, sendsignal, …).
  Player `token` goes in the JSON body. Base URL: same origin by
  default; override with `window.SINDH_SERVER_URL` or the saved
  `gpa_server_url` (Settings → Server URL in the game).
- `admin.html` — the separate PIN-protected admin website (boss only):
  `POST /api/admin/<action>` (adminstatus, adminsetup, adminlogin,
  listplayers, givemoney, givecar, listloanrequests, decideloanrequest,
  listgaterequests, decidegaterequest, listtalkrequests,
  decidetalkrequest, recentgifts). The boss sets his own PIN the first
  time it opens.
- `assets/` — reserved for future static assets. The building GLB tiles
  (~4.8 GB) are NOT bundled here; the client renders procedural
  buildings from footprints. Tiles can be added later (Cloudflare R2).

## How it differs from the test version it came from

- **Unlimited money is OFF.** Real start: Rs 2,000 cash + Rs 10,000
  Haseeb Bank; first ATM withdrawal adds Rs 25,000 (total Rs 35,000).
  Purchases deduct.
- **Login is mandatory** (mobile number OR Gmail + password, no guest).
  Accounts and saves live in the player's account on the server — the
  same login on another phone restores the same state. Local storage is
  only an offline cache; the game still opens offline and syncs when
  back online.
- **Multiplayer:** logged-in players see each other live (name labels,
  minimap + full-map dots) via `syncpresence`. Remote players can never
  be hit by melee or guns.
- **Boss gifts, loans, entry requests, talk requests** all go through
  the server to the admin website.
- **Friends + voice chat:** friends by Game ID / name search; voice is
  mic-only WebRTC, signalling relayed by the server.
- **28 guns, missions (daily/monthly/yearly), levels, PUBG-style rank**
  (rank resets each monthly season, level never resets), Stage 5
  fighting, businesses, showroom, travel fares, police arrest-to-thana
  — all kept from the test game.
- The name «مغیرہ» does not appear anywhere in this client (removed
  on the boss's order, 2026-12-07).

## How the client must talk to this server

- Base URL: the public URL of this server (e.g. `https://sindh-game.onrender.com`)
- Every action is a POST with a JSON body:
  - Game: `POST /api/game/<action>` — e.g. `login`, `getsession`, `syncsave`,
    `syncpresence`, `pendinggifts`, `ackgifts`, `requestloan`, `requestentry`,
    `searchplayers`, `sendfriendrequest`, `startcall`, `sendsignal`, …
  - Admin: `POST /api/admin/<action>` — e.g. `adminstatus`, `adminlogin`,
    `listplayers`, `givemoney`, `givecar`, `listgaterequests`, …
- Auth: the player `token` (from `login` / `getsession`) goes in the JSON
  body as `token`; the admin `adminToken` (from `adminlogin` / `adminsetup`)
  goes in the JSON body as `adminToken`. A `Bearer` header also works.
- Responses are always JSON: `{ ok: true, ... }` on success,
  `{ ok: false, error: "..." }` on failure.

## Local test (verified 2026-12-07)

```bash
cd server
npm test        # smoke test: 70 passed, 0 failed
node /tmp/dev-server.js 3100   # app + in-memory Postgres on :3100
# open http://127.0.0.1:3100/client/  — login, play, check admin at /client/admin.html
```

## What is still NOT done

- The game is NOT live publicly yet. Going live still needs the boss's
  evening step: GitHub + Supabase + Render accounts (see
  `docs/SETUP-URDU.md`), then deploy with `render.yaml`.
- Voice-call audio (WebRTC mic) is implemented but was NOT verified
  with a real microphone in the sandbox — the signalling API is verified
  by the smoke test; live voice needs a phone test.
- The full 4.8 GB building tiles are not bundled (procedural buildings
  render instead).
