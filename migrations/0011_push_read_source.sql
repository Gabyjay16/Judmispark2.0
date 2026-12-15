ALTER TABLE push_notifications ADD COLUMN read_at TEXT;
ALTER TABLE push_notifications ADD COLUMN source TEXT;

CREATE INDEX IF NOT EXISTS push_notifications_unread_idx
  ON push_notifications(app_user_id, conversation_id, read_at);
