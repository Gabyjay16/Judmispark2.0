ALTER TABLE wallet_auth_users ADD COLUMN profile_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE wallet_auth_users ADD COLUMN phone_number TEXT;
ALTER TABLE wallet_auth_users ADD COLUMN username TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS wallet_auth_users_phone_idx
  ON wallet_auth_users(phone_number)
  WHERE phone_number IS NOT NULL AND phone_number <> '';

CREATE UNIQUE INDEX IF NOT EXISTS wallet_auth_users_username_idx
  ON wallet_auth_users(username COLLATE NOCASE)
  WHERE username IS NOT NULL AND username <> '';

CREATE TRIGGER IF NOT EXISTS fapshi_topups_minimum_550_insert
BEFORE INSERT ON fapshi_topups
WHEN NEW.amount_cfa < 550
BEGIN
  SELECT RAISE(ABORT, 'Fapshi top-up minimum is 550 CFA');
END;

CREATE TRIGGER IF NOT EXISTS fapshi_topups_minimum_550_update
BEFORE UPDATE OF amount_cfa ON fapshi_topups
WHEN NEW.amount_cfa < 550
BEGIN
  SELECT RAISE(ABORT, 'Fapshi top-up minimum is 550 CFA');
END;

CREATE TRIGGER IF NOT EXISTS wallet_ledger_minimum_550_insert
BEFORE INSERT ON wallet_ledger
WHEN NEW.entry_type = 'TOPUP' AND NEW.amount_cfa < 550
BEGIN
  SELECT RAISE(ABORT, 'Wallet top-up minimum is 550 CFA');
END;
