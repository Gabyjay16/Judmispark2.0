CREATE TABLE IF NOT EXISTS escrow_proofs (
  id TEXT PRIMARY KEY NOT NULL,
  contract_id TEXT NOT NULL REFERENCES escrow_contracts(id) ON DELETE CASCADE,
  uploader_account_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('delivery', 'changes_requested')),
  note TEXT,
  media_urls TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS escrow_proofs_contract_idx
  ON escrow_proofs(contract_id, created_at DESC);

CREATE TABLE IF NOT EXISTS escrow_disputes (
  id TEXT PRIMARY KEY NOT NULL,
  contract_id TEXT NOT NULL REFERENCES escrow_contracts(id) ON DELETE CASCADE,
  opened_by_account_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  release_cfa INTEGER,
  created_at TEXT NOT NULL,
  resolved_at TEXT,
  resolved_by_account_id TEXT
);

CREATE INDEX IF NOT EXISTS escrow_disputes_open_idx
  ON escrow_disputes(status, created_at DESC);
CREATE INDEX IF NOT EXISTS escrow_disputes_contract_idx
  ON escrow_disputes(contract_id, status);
