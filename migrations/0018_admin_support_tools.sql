CREATE TABLE IF NOT EXISTS support_messages (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT UNIQUE NOT NULL,
  thread_user_id TEXT NOT NULL,
  sender_app_user_id TEXT NOT NULL,
  sender_name TEXT NOT NULL DEFAULT '',
  sender_role TEXT NOT NULL CHECK (sender_role IN ('user', 'admin')),
  text TEXT,
  image_url TEXT,
  voice_url TEXT,
  voice_duration INTEGER,
  reply_to_json TEXT,
  read_by_admin_at TEXT,
  read_by_user_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS support_messages_thread_idx
  ON support_messages(thread_user_id, seq);

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY NOT NULL,
  reporter_app_user_id TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS reports_status_idx ON reports(status, created_at DESC);
CREATE INDEX IF NOT EXISTS reports_reporter_idx ON reports(reporter_app_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS broadcasts (
  id TEXT PRIMARY KEY NOT NULL,
  sender_app_user_id TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  expires_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS broadcasts_created_idx ON broadcasts(created_at DESC);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY NOT NULL,
  actor_app_user_id TEXT NOT NULL DEFAULT '',
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS audit_logs_created_idx ON audit_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS page_views (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  app_user_id TEXT,
  page TEXT NOT NULL,
  duration_seconds INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS page_views_page_idx ON page_views(page, created_at DESC);
CREATE INDEX IF NOT EXISTS page_views_created_idx ON page_views(created_at DESC);
