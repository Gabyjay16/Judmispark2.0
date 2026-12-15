CREATE TABLE IF NOT EXISTS page_chat_threads (
  id TEXT PRIMARY KEY NOT NULL,
  page_id TEXT NOT NULL,
  page_name TEXT NOT NULL DEFAULT '',
  page_avatar TEXT NOT NULL DEFAULT '',
  visitor_app_user_id TEXT NOT NULL,
  visitor_name TEXT NOT NULL DEFAULT '',
  owner_app_user_id TEXT NOT NULL,
  last_message_text TEXT NOT NULL DEFAULT '',
  last_message_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS page_chat_threads_visitor_idx
  ON page_chat_threads(visitor_app_user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS page_chat_threads_owner_idx
  ON page_chat_threads(owner_app_user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS community_messages (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT UNIQUE NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('event', 'page', 'trip')),
  room_id TEXT NOT NULL,
  sender_app_user_id TEXT NOT NULL,
  sender_name TEXT NOT NULL DEFAULT '',
  sender_photo TEXT NOT NULL DEFAULT '',
  receiver_app_user_id TEXT,
  channel TEXT,
  text TEXT,
  image_url TEXT,
  voice_url TEXT,
  voice_duration INTEGER,
  reply_to_json TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS community_messages_room_idx
  ON community_messages(kind, room_id, seq);

CREATE TABLE IF NOT EXISTS moments (
  id TEXT PRIMARY KEY NOT NULL,
  user_app_user_id TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS moments_expires_idx ON moments(expires_at);
CREATE INDEX IF NOT EXISTS moments_user_idx ON moments(user_app_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY NOT NULL,
  creator_app_user_id TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT
);

CREATE INDEX IF NOT EXISTS events_created_idx ON events(created_at DESC);
CREATE INDEX IF NOT EXISTS events_creator_idx ON events(creator_app_user_id, created_at DESC);
