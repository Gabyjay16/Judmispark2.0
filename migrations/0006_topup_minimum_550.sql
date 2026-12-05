CREATE TRIGGER IF NOT EXISTS wallet_ledger_topup_minimum_550_update
BEFORE UPDATE OF amount_cfa, entry_type ON wallet_ledger
WHEN NEW.entry_type = 'TOPUP' AND NEW.amount_cfa < 550
BEGIN
  SELECT RAISE(ABORT, 'Wallet top-ups must be at least 550 CFA');
END;
