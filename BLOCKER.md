# BLOCKER — why there is no live public link yet

## Short version

The server, the database schema, the full action surface **and the game
client** are built and playtested in this package. **The game is still NOT
live.** There is no public URL because the public deploy has not been done
yet — it needs the boss's own hosting accounts (evening step).

## The old blocker — RESOLVED by the rebuild (2026-12-07)

The playable game client could not be taken out of Muse: `artifact.export`
refuses fullstack artifacts, and sharing the server game is not enabled.
The boss chose the rebuild route ("صحیح بناؤ", voice call 15:57 PKT,
2026-12-07) instead of waiting for a Muse export.

What was done:
1. The static offline test game (`gpa-sindh-offline-test`, after the
   graphics / traffic / NPC / sound repair) was exported as a standalone
   `.html` file.
2. It was rewired to this server's HTTP API (`POST /api/game/<action>` and
   `POST /api/admin/<action>`) — login, session restore, save sync, live
   presence, gifts, loans, entry requests, talk requests, friends, voice
   signalling.
3. The finished client is now in `server/client/index.html` (1.1 MB,
   self-contained) with the admin website at `server/client/admin.html`.
4. It was playtested end-to-end against the real server in a headless
   browser (see `tests/playtest-headless.js` and
   `tests/playtest-shots-run3/`): 22 of 23 checks passed; the one "fail"
   was a test expectation (an offline friend shown as offline), not a game
   bug. Login, real starting money, ATM first withdrawal (+Rs 25,000),
   showroom purchase, admin gifts, live multiplayer, friends, loan,
   entry and talk requests, admin page, and mobile portrait rotation all
   verified. No page errors. Screenshots in `tests/playtest-shots-run3/`.

## What was tried before the rebuild (2026-12-06)

| Avenue | Result |
|---|---|
| `artifact.export` on `sindh-open-world-game-server` | **Refused.** Error: "artifact `sindh-open-world-game-server` is not a web_static artifact (build format `bun-space-manifest-v1`); its behavior lives outside the page, so it cannot be exported to one .html file." |
| `artifact.share` on the server game | **Refused** (tried twice): "Sharing server-backed artifacts is not enabled." |
| `artifact.share` on the static game `sindh-open-world-game` | **Blocked by content review** (tried twice): "This content may contain personal details about other people and can't be shared." |
| Reading the artifact's source / logs / data directly | **Not allowed** — and not attempted. |
| Data export for the game database | **No self-service export exists** for a fullstack artifact. |

## What is actually missing now

Only the **public deploy**. It needs the boss, in the evening after duty:

1. GitHub account + repository `sindh-open-world-game-server`.
2. Supabase project `sindh-game` + run `db/schema.sql`.
3. Render deploy from the repo + `/health` check for `{"ok":true}`.
4. The boss chooses his own admin PIN himself (first time the admin page
   opens). Never share the password or PIN with anyone.

Full steps: `docs/SETUP-URDU.md`. Nothing here touches the live Muse game
or admin website — they keep working untouched.

## What is NOT a blocker

- Hosting: Render free web + free Postgres (or Supabase Free) needs no card.
- The action surface: all 46 game actions + 19 admin actions are implemented
  here and smoke-tested.
- The database: the schema is written and tested.
- The game client: bundled in `server/client/` and playtested (see above).
- Accounts: the boss creates the hosting accounts himself with his own email
  (see `docs/SETUP-URDU.md`); no password, card or API key is needed from him
  by anyone else.

## Honest status

The game is complete and tested locally, but it is **not live publicly**
until the evening deploy. Do not tell players the game is live elsewhere.
The final proof is always the boss's own phone on the real public link.

## Known limits of this build (honest)

- Voice-call **audio** (WebRTC mic) is implemented and its signalling API is
  smoke-tested, but live voice between two real phones was not verified in
  the sandbox — it needs a phone test.
- The full 4.8 GB building GLB tiles are not bundled; the client renders
  procedural buildings from footprints instead.
- Headless playtest ran at ~2 FPS (software rendering in the sandbox); on a
  real phone the game runs at normal speed. Movement was verified working
  (character walks forward; slow in the sandbox only because of the 2 FPS).
