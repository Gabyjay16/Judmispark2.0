ALTER TABLE push_notifications ADD COLUMN sender_app_user_id TEXT;

CREATE INDEX IF NOT EXISTS push_notifications_sender_idx
  ON push_notifications(app_user_id, sender_app_user_id, read_at);
