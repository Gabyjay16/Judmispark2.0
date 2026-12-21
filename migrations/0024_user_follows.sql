CREATE TABLE IF NOT EXISTS user_follows (
  follower_app_user_id TEXT NOT NULL,
  followed_app_user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (follower_app_user_id, followed_app_user_id)
);

CREATE INDEX IF NOT EXISTS user_follows_followed_idx
  ON user_follows(followed_app_user_id, created_at DESC);
