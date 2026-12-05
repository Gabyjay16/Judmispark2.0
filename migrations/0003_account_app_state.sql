CREATE TABLE IF NOT EXISTS account_app_state (
  account_id TEXT NOT NULL,
  storage_key TEXT NOT NULL,
  value_json TEXT NOT NULL CHECK (json_valid(value_json)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (account_id, storage_key)
);

CREATE INDEX IF NOT EXISTS account_app_state_updated_idx
  ON account_app_state(account_id, updated_at);
