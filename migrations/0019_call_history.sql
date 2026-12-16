-- Server-side call log so both devices see the same call/missed-call history
-- inside match chats. Rows are derived from call signals in
-- functions/api/calls/signals.js; they survive the 10-minute signal retention.
CREATE TABLE IF NOT EXISTS call_history (
  call_id TEXT PRIMARY KEY NOT NULL,
  conversation_id TEXT,
  caller_app_user_id TEXT NOT NULL,
  callee_app_user_id TEXT NOT NULL,
  call_type TEXT NOT NULL CHECK (call_type IN ('audio', 'video')),
  status TEXT NOT NULL DEFAULT 'ringing'
    CHECK (status IN ('ringing', 'answered', 'completed', 'missed', 'declined', 'cancelled', 'failed')),
  started_at TEXT NOT NULL,
  answered_at TEXT,
  ended_at TEXT,
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS call_history_conversation_idx
  ON call_history(conversation_id, started_at DESC);
CREATE INDEX IF NOT EXISTS call_history_caller_idx
  ON call_history(caller_app_user_id, started_at DESC);
CREATE INDEX IF NOT EXISTS call_history_callee_idx
  ON call_history(callee_app_user_id, started_at DESC);
