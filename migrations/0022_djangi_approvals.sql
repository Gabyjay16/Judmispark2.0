-- Member contract approvals for Djangi groups (versioned, timestamped).
CREATE TABLE IF NOT EXISTS djangi_approvals (
  id TEXT PRIMARY KEY NOT NULL,
  group_id TEXT NOT NULL REFERENCES djangi_groups(id) ON DELETE CASCADE,
  app_user_id TEXT NOT NULL,
  contract_version INTEGER NOT NULL,
  accepted INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  UNIQUE (group_id, app_user_id, contract_version)
);
CREATE INDEX IF NOT EXISTS djangi_approvals_group_idx ON djangi_approvals(group_id, created_at DESC);
