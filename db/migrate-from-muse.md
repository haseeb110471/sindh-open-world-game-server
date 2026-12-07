# Migrating the boss's existing data from Muse to this server

## What exists in Muse today (verified 2026-12-06)

| Data | State |
|---|---|
| Players | **1 real player**: Haseeb, contact `<boss's mobile number>`, game save with bank **10,000 PKR**, cash **2,000 PKR**, house + garage in South Karachi, vehicle `stock` |
| Gifts | **2 gift rows** in the game database |
| Loan / gate / talk requests | **0 rows** each (no player has asked yet) |
| Admin PIN | **Set** on the admin website (adminstatus: `pinSet: true`) |
| Presence | 1 presence row (the boss, when online) |

## What CAN be migrated (once a data export exists)

1. **Players**: contact, name, game ID, bcrypt password hash, last seen.
   The password hash can be re-used as-is — players keep their passwords.
2. **Saves**: the full `saveJson` blob per player (money, vehicles, house,
   garage, businesses). It is stored untouched.
3. **Gifts**: kind (money/car), amount/vehicle, status, created/ applied time.
   Pending gifts stay pending and are delivered by the game's normal
   pendinggifts/ackgifts flow after migration.
4. **Loan / gate / talk requests**: same fields, same statuses. Pending
   requests stay pending so the boss can still decide them.
5. **`next_game_id` counter**: set to (max migrated gameId + 1) so new
   players never collide with old game IDs.

## What CANNOT be migrated

- **The admin PIN**: the PIN itself is stored only as a bcrypt hash and the
  plain PIN is known only to the boss. The boss MUST set a new PIN the first
  time the external admin website opens (adminsetup). This is by design —
  nobody, including the developer, can read the old PIN out.
- **Player passwords without hashes**: if a password hash is missing for a
  player, `db/import.js` gives that account a random unusable password.
  There is no password-reset flow in this standalone server yet, so such a
  player would need a fresh password set by the boss and told to them
  directly. (In the current data the one real player has a proper login, so
  this should not happen.)

## How to export from Muse (needs platform help)

There is no self-service data export for a fullstack artifact. The export
must be produced with platform help, as a JSON file in the shape documented
in `db/import.js` (players / gifts / loanRequests / gateRequests /
talkRequests). Until that file exists, migration cannot run — and the live
Muse game keeps working untouched in the meantime.

## Import steps (after the export file exists)

```bash
cd sindh-external-hosting
npm install --prefix server
psql "$DATABASE_URL" -f db/schema.sql        # or: npm run migrate --prefix server
DATABASE_URL=postgres://... node db/import.js muse-export.json
```

Verify afterwards:

```bash
# The boss's account must log in with his SAME password:
curl -s -X POST $PUBLIC_URL/api/game/login \
  -H 'Content-Type: application/json' \
  -d '{"contact":"<boss mobile number>","password":"<his password>"}'
# Expect: ok:true, his name, saveJson with bank 10000 and cash 2000.
```

## Rollback

The Muse game is never touched by this package. If the external server has
a problem, players keep playing on the Muse version. Delete the external
database and re-import to start over — the export JSON is the source of truth.
