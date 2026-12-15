CREATE TABLE IF NOT EXISTS match_conversations (
  id TEXT PRIMARY KEY NOT NULL,
  user_a_app_user_id TEXT NOT NULL,
  user_b_app_user_id TEXT NOT NULL,
  match_source TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'blocked')),
  blocked_by_app_user_id TEXT,
  identity_revealed_json TEXT NOT NULL DEFAULT '{}',
  identity_reveal_requested_by TEXT,
  last_message_at TEXT,
  last_message_text TEXT NOT NULL DEFAULT '',
  last_message_sender_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (user_a_app_user_id, user_b_app_user_id)
);

CREATE INDEX IF NOT EXISTS match_conversations_user_a_idx
  ON match_conversations(user_a_app_user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS match_conversations_user_b_idx
  ON match_conversations(user_b_app_user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS match_messages (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT UNIQUE NOT NULL,
  conversation_id TEXT NOT NULL REFERENCES match_conversations(id) ON DELETE CASCADE,
  sender_app_user_id TEXT NOT NULL,
  receiver_app_user_id TEXT NOT NULL,
  text TEXT,
  voice_url TEXT,
  voice_duration INTEGER,
  image_url TEXT,
  is_voice_note INTEGER NOT NULL DEFAULT 0,
  reply_to_json TEXT,
  is_system_message INTEGER NOT NULL DEFAULT 0,
  read_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS match_messages_conversation_idx
  ON match_messages(conversation_id, seq);
CREATE INDEX IF NOT EXISTS match_messages_receiver_unread_idx
  ON match_messages(receiver_app_user_id, read_at);

CREATE TABLE IF NOT EXISTS match_likes (
  id TEXT PRIMARY KEY NOT NULL,
  from_app_user_id TEXT NOT NULL,
  to_app_user_id TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('single_tap_like', 'greeting', 'super_like')),
  created_at TEXT NOT NULL,
  UNIQUE (from_app_user_id, to_app_user_id)
);

CREATE INDEX IF NOT EXISTS match_likes_to_idx
  ON match_likes(to_app_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS match_likes_from_idx
  ON match_likes(from_app_user_id, created_at DESC);
