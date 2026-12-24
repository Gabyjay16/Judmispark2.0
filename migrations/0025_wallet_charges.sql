-- In-app purchases (7-day travel-request access 500 CFA, 7-day online-alert
-- bell 25 CFA, job-alert subscriptions) were previously only written to the
-- device's localStorage. Persisting them server-side makes the wallet balance
-- identical on phone and PC.
CREATE TABLE IF NOT EXISTS wallet_charges (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  app_user_id TEXT,
  kind TEXT NOT NULL,
  amount_cfa INTEGER NOT NULL,
  reference TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_wallet_charges_account ON wallet_charges(account_id);
