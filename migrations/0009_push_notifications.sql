CREATE TABLE IF NOT EXISTS push_subscriptions (
  id TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL,
  app_user_id TEXT NOT NULL,
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (app_user_id, endpoint)
);

CREATE INDEX IF NOT EXISTS push_subscriptions_user_idx
  ON push_subscriptions(app_user_id);

CREATE TABLE IF NOT EXISTS push_job_alert_subs (
  id TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL,
  app_user_id TEXT NOT NULL,
  keywords TEXT NOT NULL,
  fee_cfa INTEGER NOT NULL DEFAULT 500,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS push_job_alert_user_idx
  ON push_job_alert_subs(app_user_id, active);

CREATE TABLE IF NOT EXISTS push_job_events (
  job_id TEXT PRIMARY KEY NOT NULL,
  publisher_app_user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  town TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS push_notifications (
  id TEXT PRIMARY KEY NOT NULL,
  app_user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  url TEXT NOT NULL,
  type TEXT NOT NULL,
  created_at TEXT NOT NULL,
  delivered INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS push_notifications_user_idx
  ON push_notifications(app_user_id, created_at DESC);
