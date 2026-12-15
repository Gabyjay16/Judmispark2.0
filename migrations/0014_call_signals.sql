CREATE TABLE IF NOT EXISTS call_signals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  call_id TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('offer', 'answer', 'ice', 'end', 'reject')),
  from_app_user_id TEXT NOT NULL,
  to_app_user_id TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS call_signals_recipient_idx
  ON call_signals(to_app_user_id, id);
CREATE INDEX IF NOT EXISTS call_signals_call_idx
  ON call_signals(call_id, id);
CREATE INDEX IF NOT EXISTS call_signals_created_idx
  ON call_signals(created_at);
