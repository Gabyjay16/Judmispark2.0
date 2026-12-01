CREATE TABLE IF NOT EXISTS media (
  id TEXT PRIMARY KEY NOT NULL,
  object_key TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL,
  is_attachment INTEGER NOT NULL DEFAULT 0 CHECK (is_attachment IN (0, 1)),
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS media_created_at_idx ON media(created_at);

CREATE TABLE IF NOT EXISTS media_upload_limits (
  rate_key TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  uploads INTEGER NOT NULL CHECK (uploads > 0),
  bytes_uploaded INTEGER NOT NULL CHECK (bytes_uploaded > 0),
  PRIMARY KEY (rate_key, window_start)
);
