CREATE TABLE IF NOT EXISTS wallet_auth_users (
  account_id TEXT PRIMARY KEY NOT NULL,
  app_user_id TEXT NOT NULL,
  wallet_id TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  password_iterations INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS wallet_sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS wallet_sessions_account_idx ON wallet_sessions(account_id);
CREATE INDEX IF NOT EXISTS wallet_sessions_expiry_idx ON wallet_sessions(expires_at);

CREATE TABLE IF NOT EXISTS wallet_auth_rate_limits (
  rate_key TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  attempts INTEGER NOT NULL CHECK (attempts > 0),
  PRIMARY KEY (rate_key, window_start)
);

CREATE TABLE IF NOT EXISTS fapshi_topups (
  id TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL,
  app_user_id TEXT NOT NULL,
  wallet_id TEXT NOT NULL,
  client_request_id TEXT NOT NULL,
  external_id TEXT NOT NULL UNIQUE,
  trans_id TEXT UNIQUE,
  amount_cfa INTEGER NOT NULL CHECK (amount_cfa >= 500),
  sparks INTEGER NOT NULL CHECK (sparks > 0),
  status TEXT NOT NULL,
  payment_link TEXT,
  medium TEXT,
  financial_trans_id TEXT,
  last_status_check_ms INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  confirmed_at TEXT,
  credited_at TEXT,
  UNIQUE (account_id, client_request_id)
);

CREATE INDEX IF NOT EXISTS fapshi_topups_account_idx ON fapshi_topups(account_id, created_at);
CREATE INDEX IF NOT EXISTS fapshi_topups_user_idx ON fapshi_topups(app_user_id, created_at);
CREATE TABLE IF NOT EXISTS fapshi_topup_rate_limits (
  rate_key TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  attempts INTEGER NOT NULL CHECK (attempts > 0),
  PRIMARY KEY (rate_key, window_start)
);
CREATE INDEX IF NOT EXISTS fapshi_topup_rate_limits_window_idx ON fapshi_topup_rate_limits(window_start);
CREATE TABLE IF NOT EXISTS wallet_ledger (
  id TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL,
  app_user_id TEXT NOT NULL,
  wallet_id TEXT NOT NULL,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('TOPUP')),
  provider TEXT NOT NULL,
  provider_reference TEXT NOT NULL,
  amount_cfa INTEGER NOT NULL CHECK (amount_cfa >= 500),
  sparks INTEGER NOT NULL CHECK (sparks > 0),
  created_at TEXT NOT NULL,
  UNIQUE (provider, provider_reference)
);

CREATE INDEX IF NOT EXISTS wallet_ledger_account_idx ON wallet_ledger(account_id, created_at);
CREATE INDEX IF NOT EXISTS wallet_ledger_user_idx ON wallet_ledger(app_user_id, created_at);
