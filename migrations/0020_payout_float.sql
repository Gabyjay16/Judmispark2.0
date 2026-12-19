-- Admin-managed Fapshi payout float. When a withdrawal is requested and the
-- float cannot cover the net amount, the payout is queued as PROCESSING and an
-- admin is notified to top up the payout account. Once the float is restored,
-- queued payouts are sent automatically.
CREATE TABLE IF NOT EXISTS payout_float (
  id TEXT PRIMARY KEY,
  balance_cfa INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

INSERT OR IGNORE INTO payout_float (id, balance_cfa, updated_at)
VALUES ('primary', 0, '1970-01-01T00:00:00.000Z');
