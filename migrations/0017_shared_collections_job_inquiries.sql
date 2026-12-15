CREATE TABLE IF NOT EXISTS shared_collection_items (
  collection TEXT NOT NULL,
  id TEXT NOT NULL,
  owner_app_user_id TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  expires_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (collection, id)
);

CREATE INDEX IF NOT EXISTS shared_collection_items_list_idx
  ON shared_collection_items(collection, updated_at DESC);
CREATE INDEX IF NOT EXISTS shared_collection_items_owner_idx
  ON shared_collection_items(collection, owner_app_user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS job_inquiry_threads (
  id TEXT PRIMARY KEY NOT NULL,
  listing_type TEXT NOT NULL DEFAULT 'job',
  listing_id TEXT NOT NULL DEFAULT '',
  owner_app_user_id TEXT NOT NULL,
  applicant_app_user_id TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  last_message_text TEXT NOT NULL DEFAULT '',
  last_message_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS job_inquiry_threads_owner_idx
  ON job_inquiry_threads(owner_app_user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS job_inquiry_threads_applicant_idx
  ON job_inquiry_threads(applicant_app_user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS job_inquiry_messages (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT UNIQUE NOT NULL,
  thread_id TEXT NOT NULL REFERENCES job_inquiry_threads(id) ON DELETE CASCADE,
  sender_app_user_id TEXT NOT NULL,
  sender_name TEXT NOT NULL DEFAULT '',
  text TEXT,
  image_url TEXT,
  attachment_url TEXT,
  attachment_name TEXT,
  voice_url TEXT,
  voice_duration INTEGER,
  is_voice_note INTEGER NOT NULL DEFAULT 0,
  reply_to_json TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS job_inquiry_messages_thread_idx
  ON job_inquiry_messages(thread_id, seq);
