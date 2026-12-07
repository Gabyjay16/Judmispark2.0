CREATE TABLE IF NOT EXISTS fapshi_payouts (
  id TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL,
  app_user_id TEXT NOT NULL,
  wallet_id TEXT NOT NULL,
  client_request_id TEXT NOT NULL,
  external_id TEXT NOT NULL UNIQUE,
  trans_id TEXT UNIQUE,
  amount_cfa INTEGER NOT NULL CHECK (amount_cfa >= 550),
  fee_cfa INTEGER NOT NULL CHECK (fee_cfa >= 0),
  net_cfa INTEGER NOT NULL CHECK (net_cfa >= 100),
  phone TEXT NOT NULL,
  medium TEXT,
  recipient_name TEXT,
  status TEXT NOT NULL,
  provider_message TEXT,
  financial_trans_id TEXT,
  last_status_check_ms INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  confirmed_at TEXT,
  failed_at TEXT,
  UNIQUE (account_id, client_request_id)
);

CREATE INDEX IF NOT EXISTS fapshi_payouts_account_idx
  ON fapshi_payouts(account_id, created_at DESC);

CREATE INDEX IF NOT EXISTS fapshi_payouts_status_idx
  ON fapshi_payouts(account_id, status);

CREATE TABLE IF NOT EXISTS fapshi_payout_rate_limits (
  rate_key TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  attempts INTEGER NOT NULL CHECK (attempts > 0),
  PRIMARY KEY (rate_key, window_start)
);

CREATE INDEX IF NOT EXISTS fapshi_payout_rate_limits_window_idx
  ON fapshi_payout_rate_limits(window_start);
