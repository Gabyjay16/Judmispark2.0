CREATE TABLE IF NOT EXISTS marketplace_jobs (
  id TEXT PRIMARY KEY NOT NULL,
  owner_account_id TEXT NOT NULL,
  owner_app_user_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'taken')),
  data_json TEXT NOT NULL CHECK (json_valid(data_json)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS marketplace_jobs_created_idx
  ON marketplace_jobs(created_at DESC);

CREATE INDEX IF NOT EXISTS marketplace_jobs_owner_idx
  ON marketplace_jobs(owner_account_id, created_at DESC);

CREATE TABLE IF NOT EXISTS marketplace_services (
  id TEXT PRIMARY KEY NOT NULL,
  owner_account_id TEXT NOT NULL,
  owner_app_user_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'taken')),
  data_json TEXT NOT NULL CHECK (json_valid(data_json)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS marketplace_services_created_idx
  ON marketplace_services(created_at DESC);

CREATE INDEX IF NOT EXISTS marketplace_services_owner_idx
  ON marketplace_services(owner_account_id, created_at DESC);
