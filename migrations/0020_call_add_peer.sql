-- Allow the mid-call 'add-peer' signal type (mesh conference invites).
-- SQLite cannot alter a CHECK constraint in place, so recreate the table
-- (rows are short-lived signaling data; 10-minute retention applies anyway).
CREATE TABLE IF NOT EXISTS call_signals_v2 (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  call_id TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('offer', 'answer', 'ice', 'end', 'reject', 'add-peer')),
  from_app_user_id TEXT NOT NULL,
  to_app_user_id TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

INSERT OR IGNORE INTO call_signals_v2 (id, call_id, type, from_app_user_id, to_app_user_id, payload_json, created_at)
  SELECT id, call_id, type, from_app_user_id, to_app_user_id, payload_json, created_at FROM call_signals;

DROP TABLE call_signals;
ALTER TABLE call_signals_v2 RENAME TO call_signals;

CREATE INDEX IF NOT EXISTS call_signals_recipient_idx
  ON call_signals(to_app_user_id, id);
CREATE INDEX IF NOT EXISTS call_signals_call_idx
  ON call_signals(call_id, id);
CREATE INDEX IF NOT EXISTS call_signals_created_idx
  ON call_signals(created_at);
