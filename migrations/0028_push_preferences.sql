-- Server-anchored notification preferences so Firefox and Chrome honour the
-- same choices, plus an index for permanent push dedupe by (app_user_id, tag).
CREATE TABLE IF NOT EXISTS push_preferences (
  app_user_id TEXT PRIMARY KEY,
  enabled INTEGER NOT NULL DEFAULT 1,
  notify_on_matches INTEGER NOT NULL DEFAULT 1,
  notify_on_messages INTEGER NOT NULL DEFAULT 1,
  notify_on_gifts INTEGER NOT NULL DEFAULT 1,
  notify_on_referrals INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_push_notifications_dedupe
  ON push_notifications(app_user_id, tag);
