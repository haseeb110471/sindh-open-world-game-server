-- ============================================================================
-- Sindh Open World Game — external hosting database schema (PostgreSQL)
-- ----------------------------------------------------------------------------
-- Applies to: Render free Postgres (1 GB) or Supabase Free Postgres (500 MB).
-- No extensions required. Safe to run more than once (IF NOT EXISTS).
-- Apply with:  psql "$DATABASE_URL" -f db/schema.sql
--           or npm run migrate   (from server/)
-- ============================================================================

-- --- generic key/value store (counters etc.) ---------------------------------
CREATE TABLE IF NOT EXISTS meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO meta (key, value) VALUES ('next_game_id', '100001')
ON CONFLICT (key) DO NOTHING;

-- --- players ----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS players (
  id            SERIAL PRIMARY KEY,
  game_id       INTEGER NOT NULL UNIQUE,
  contact       TEXT NOT NULL UNIQUE,          -- mobile number OR Gmail (login id)
  password_hash TEXT NOT NULL,                 -- bcrypt hash, never plain text
  name          TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_players_contact ON players (contact);
CREATE INDEX IF NOT EXISTS idx_players_last_seen ON players (last_seen_at);

-- --- per-player game save (opaque JSON from the game client) -----------------
CREATE TABLE IF NOT EXISTS saves (
  player_id  INTEGER PRIMARY KEY REFERENCES players (id) ON DELETE CASCADE,
  save_json  JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- --- live multiplayer presence ----------------------------------------------
CREATE TABLE IF NOT EXISTS presence (
  player_id  INTEGER PRIMARY KEY REFERENCES players (id) ON DELETE CASCADE,
  mode       TEXT NOT NULL DEFAULT 'walk',     -- 'walk' | 'car'
  vehicle    TEXT,                             -- vehicle id when driving
  x          DOUBLE PRECISION NOT NULL DEFAULT 0,
  y          DOUBLE PRECISION NOT NULL DEFAULT 0,
  heading    DOUBLE PRECISION NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- is_admin: copied from the player's session flag so other players see the
-- gold ADMIN marker on the boss.
ALTER TABLE presence ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE;

-- --- one-time admin-entry tokens (admin site -> game) -------------------------
-- Issued only from a live admin (PIN) session; single-use, 5-minute expiry.
-- Redeemed together with the boss's normal player login; a stolen link alone
-- is useless without the player password, and the token dies on first use.
CREATE TABLE IF NOT EXISTS admin_entry_tokens (
  token      TEXT PRIMARY KEY,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_admin_entry_tokens_expires ON admin_entry_tokens (expires_at);

-- --- sessions (player + admin tokens) ----------------------------------------
CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT PRIMARY KEY,
  player_id  INTEGER REFERENCES players (id) ON DELETE CASCADE,
  kind       TEXT NOT NULL DEFAULT 'player',   -- 'player' | 'admin'
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL
);
-- is_admin: TRUE only for a player session the server marked so via
-- admin-entry redemption. The admin WEBSITE still needs kind='admin'.
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX IF NOT EXISTS idx_sessions_player ON sessions (player_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions (expires_at);

-- --- admin settings (single row, id = 1) -------------------------------------
CREATE TABLE IF NOT EXISTS admin_settings (
  id         INTEGER PRIMARY KEY DEFAULT 1,
  pin_hash   TEXT,                             -- bcrypt hash of the boss PIN
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO admin_settings (id, pin_hash) VALUES (1, NULL)
ON CONFLICT (id) DO NOTHING;

-- --- gifts from the boss (money / car) ---------------------------------------
CREATE TABLE IF NOT EXISTS gifts (
  id         SERIAL PRIMARY KEY,
  player_id  INTEGER NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  kind       TEXT NOT NULL,                    -- 'money' | 'car'
  amount     INTEGER,                          -- PKR, for money gifts
  vehicle    TEXT,                             -- vehicle id, for car gifts
  status     TEXT NOT NULL DEFAULT 'pending',  -- 'pending' | 'delivered'
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  applied_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_gifts_player_status ON gifts (player_id, status);
CREATE INDEX IF NOT EXISTS idx_gifts_created ON gifts (created_at DESC);

-- --- loan / money requests made at an ATM ------------------------------------
CREATE TABLE IF NOT EXISTS loan_requests (
  id         SERIAL PRIMARY KEY,
  player_id  INTEGER NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  kind       TEXT NOT NULL DEFAULT 'loan',     -- 'loan' | 'request'
  amount     INTEGER NOT NULL,                 -- PKR asked for
  status     TEXT NOT NULL DEFAULT 'pending',  -- 'pending' | 'approved' | 'denied'
  delivered  BOOLEAN NOT NULL DEFAULT FALSE,   -- player has seen the decision
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_loans_player ON loan_requests (player_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_loans_status ON loan_requests (status, created_at DESC);

-- --- building entry requests (famous / government buildings, cantonment) -----
CREATE TABLE IF NOT EXISTS gate_requests (
  id         SERIAL PRIMARY KEY,
  player_id  INTEGER NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  building   TEXT NOT NULL,                    -- building name, e.g. Pano Aqil Cantonment
  status     TEXT NOT NULL DEFAULT 'pending',  -- 'pending' | 'allowed' | 'denied'
  delivered  BOOLEAN NOT NULL DEFAULT FALSE,   -- player has seen the decision
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_gate_player ON gate_requests (player_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_gate_status ON gate_requests (status, created_at DESC);

-- --- voice-talk requests to the boss -----------------------------------------
CREATE TABLE IF NOT EXISTS talk_requests (
  id         SERIAL PRIMARY KEY,
  player_id  INTEGER NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  status     TEXT NOT NULL DEFAULT 'pending',  -- 'pending' | 'accepted' | 'declined'
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_talk_player ON talk_requests (player_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_talk_status ON talk_requests (status, created_at DESC);

-- --- friendships --------------------------------------------------------------
CREATE TABLE IF NOT EXISTS friendships (
  id           SERIAL PRIMARY KEY,
  requester_id INTEGER NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  addressee_id INTEGER NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  status       TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'accepted' | 'declined' | 'blocked'
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (requester_id, addressee_id)
);
CREATE INDEX IF NOT EXISTS idx_friends_requester ON friendships (requester_id, status);
CREATE INDEX IF NOT EXISTS idx_friends_addressee ON friendships (addressee_id, status);

-- --- private voice calls (friends + boss) -------------------------------------
CREATE TABLE IF NOT EXISTS voice_calls (
  id              SERIAL PRIMARY KEY,
  caller_id       INTEGER REFERENCES players (id) ON DELETE CASCADE,
  caller_is_admin BOOLEAN NOT NULL DEFAULT FALSE,
  callee_id       INTEGER NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  status          TEXT NOT NULL DEFAULT 'ringing', -- 'ringing' | 'connected' | 'declined' | 'ended'
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at        TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_calls_caller ON voice_calls (caller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_calls_callee ON voice_calls (callee_id, created_at DESC);

-- --- WebRTC signalling for voice calls (server only relays, never audio) ------
CREATE TABLE IF NOT EXISTS voice_call_signals (
  id               SERIAL PRIMARY KEY,
  call_id          INTEGER NOT NULL REFERENCES voice_calls (id) ON DELETE CASCADE,
  sender           TEXT NOT NULL,                    -- 'player' | 'admin'
  sender_player_id INTEGER REFERENCES players (id) ON DELETE CASCADE,
  kind             TEXT NOT NULL,                    -- 'offer' | 'answer' | 'ice'
  payload          JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_signals_call ON voice_call_signals (call_id, id);

-- --- player reports ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reports (
  id          SERIAL PRIMARY KEY,
  reporter_id INTEGER NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  reported_id INTEGER NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  reason      TEXT NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_reports_created ON reports (created_at DESC);

-- --- player-owned businesses (shops / factories) -------------------------------
CREATE TABLE IF NOT EXISTS businesses (
  id         SERIAL PRIMARY KEY,
  player_id  INTEGER NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  type       TEXT NOT NULL,                    -- 'shop' | 'factory'
  name       TEXT NOT NULL,
  place      TEXT NOT NULL DEFAULT '',
  earned     BIGINT NOT NULL DEFAULT 0,        -- PKR earned so far
  open       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_business_player ON businesses (player_id);
