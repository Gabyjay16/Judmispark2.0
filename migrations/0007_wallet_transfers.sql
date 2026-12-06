CREATE TABLE IF NOT EXISTS wallet_transfers (
  id TEXT PRIMARY KEY NOT NULL,
  sender_account_id TEXT NOT NULL,
  sender_app_user_id TEXT NOT NULL,
  sender_wallet_id TEXT NOT NULL,
  recipient_account_id TEXT NOT NULL,
  recipient_app_user_id TEXT NOT NULL,
  recipient_wallet_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('TRANSFER', 'GIFT')),
  amount_cfa INTEGER NOT NULL CHECK (amount_cfa >= 100),
  client_request_id TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  CHECK (sender_account_id <> recipient_account_id),
  UNIQUE (sender_account_id, client_request_id)
);

CREATE INDEX IF NOT EXISTS wallet_transfers_sender_idx
  ON wallet_transfers(sender_account_id, created_at DESC);

CREATE INDEX IF NOT EXISTS wallet_transfers_recipient_idx
  ON wallet_transfers(recipient_account_id, created_at DESC);
