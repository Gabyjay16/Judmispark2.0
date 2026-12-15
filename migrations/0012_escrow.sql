CREATE TABLE IF NOT EXISTS escrow_contracts (
  id TEXT PRIMARY KEY NOT NULL,
  client_account_id TEXT NOT NULL,
  client_app_user_id TEXT NOT NULL,
  client_wallet_id TEXT NOT NULL,
  worker_account_id TEXT NOT NULL,
  worker_app_user_id TEXT NOT NULL,
  worker_wallet_id TEXT NOT NULL,
  title TEXT NOT NULL,
  plan TEXT NOT NULL CHECK (plan IN ('full_hold', 'split_30_70', 'upfront_locked')),
  total_cfa INTEGER NOT NULL CHECK (total_cfa >= 500),
  released_cfa INTEGER NOT NULL DEFAULT 0 CHECK (released_cfa >= 0),
  status TEXT NOT NULL CHECK (status IN ('active', 'partially_released', 'released', 'cancelled')),
  client_request_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (client_account_id, client_request_id)
);

CREATE INDEX IF NOT EXISTS escrow_client_idx
  ON escrow_contracts(client_account_id, created_at DESC);
CREATE INDEX IF NOT EXISTS escrow_worker_idx
  ON escrow_contracts(worker_account_id, created_at DESC);

CREATE TABLE IF NOT EXISTS escrow_releases (
  id TEXT PRIMARY KEY NOT NULL,
  contract_id TEXT NOT NULL REFERENCES escrow_contracts(id) ON DELETE CASCADE,
  worker_account_id TEXT NOT NULL,
  released_by_account_id TEXT NOT NULL,
  amount_cfa INTEGER NOT NULL CHECK (amount_cfa > 0),
  kind TEXT NOT NULL CHECK (kind IN ('upfront', 'partial', 'final', 'upfront_locked')),
  client_request_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (released_by_account_id, client_request_id)
);

CREATE INDEX IF NOT EXISTS escrow_releases_contract_idx
  ON escrow_releases(contract_id, created_at);

-- Spendable escrow money for the worker lives here (kind='release').
-- kind='locked' is upfront_locked money the worker can see but cannot spend
-- until the client approves, when the row flips to kind='release'.
CREATE TABLE IF NOT EXISTS escrow_credits (
  id TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL,
  contract_id TEXT NOT NULL REFERENCES escrow_contracts(id) ON DELETE CASCADE,
  release_id TEXT NOT NULL UNIQUE,
  amount_cfa INTEGER NOT NULL CHECK (amount_cfa > 0),
  kind TEXT NOT NULL CHECK (kind IN ('release', 'locked')),
  created_at TEXT NOT NULL,
  released_at TEXT
);

CREATE INDEX IF NOT EXISTS escrow_credits_account_idx
  ON escrow_credits(account_id, kind);
