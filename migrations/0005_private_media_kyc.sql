ALTER TABLE media ADD COLUMN owner_account_id TEXT;
ALTER TABLE media ADD COLUMN purpose TEXT NOT NULL DEFAULT 'legacy' CHECK (purpose IN ('legacy', 'public_content', 'kyc'));
ALTER TABLE media ADD COLUMN visibility TEXT NOT NULL DEFAULT 'legacy_public' CHECK (visibility IN ('legacy_public', 'public', 'private'));

CREATE INDEX IF NOT EXISTS media_owner_purpose_idx
  ON media(owner_account_id, purpose, created_at);
CREATE INDEX IF NOT EXISTS media_visibility_idx
  ON media(visibility, created_at);

CREATE TABLE IF NOT EXISTS kyc_submissions (
  id TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL REFERENCES wallet_auth_users(account_id) ON DELETE CASCADE,
  app_user_id TEXT NOT NULL,
  document_type TEXT NOT NULL CHECK (document_type IN ('national_id', 'passport', 'drivers_license')),
  front_media_id TEXT NOT NULL REFERENCES media(id),
  back_media_id TEXT NOT NULL REFERENCES media(id),
  selfie_media_id TEXT NOT NULL REFERENCES media(id),
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
  submitted_at TEXT NOT NULL,
  reviewed_at TEXT,
  reviewed_by_account_id TEXT,
  rejection_reason TEXT
);

CREATE INDEX IF NOT EXISTS kyc_submissions_account_idx
  ON kyc_submissions(account_id, submitted_at DESC);
CREATE INDEX IF NOT EXISTS kyc_submissions_status_idx
  ON kyc_submissions(status, submitted_at);
CREATE UNIQUE INDEX IF NOT EXISTS kyc_one_active_submission_per_account
  ON kyc_submissions(account_id)
  WHERE status IN ('pending', 'approved');
