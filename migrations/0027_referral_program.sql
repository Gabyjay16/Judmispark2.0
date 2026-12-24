-- Server-anchored referral reward program: 150 CFA per referred member in a
-- separate balance, withdrawable at 5000 CFA via Fapshi once fully registered
-- and KYC approved.
CREATE TABLE IF NOT EXISTS referral_earnings (
  id TEXT PRIMARY KEY,
  referrer_account_id TEXT NOT NULL,
  referrer_app_user_id TEXT NOT NULL,
  referred_app_user_id TEXT NOT NULL UNIQUE,
  referral_code TEXT NOT NULL,
  amount_cfa INTEGER NOT NULL DEFAULT 150,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_referral_earnings_referrer ON referral_earnings(referrer_account_id);

CREATE TABLE IF NOT EXISTS admin_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Distinguish main-wallet payouts from referral-balance payouts in the shared
-- Fapshi payout ledger (and float/reconciliation pipeline).
ALTER TABLE fapshi_payouts ADD COLUMN source TEXT NOT NULL DEFAULT 'wallet';
