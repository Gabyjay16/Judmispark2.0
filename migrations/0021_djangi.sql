-- JudmiSpark Djangi: personal savings contracts and group savings (rotational
-- and target). All balances are accounting entries in D1 over confirmed
-- wallet top-ups; Fapshi is used only for real 1:1 payouts to MoMo.
-- Pages has no cron, so scheduled transitions are evaluated lazily on access.

CREATE TABLE IF NOT EXISTS djangi_contracts (
  id TEXT PRIMARY KEY NOT NULL,
  app_user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  contribution_cfa INTEGER NOT NULL CHECK (contribution_cfa >= 100),
  frequency TEXT NOT NULL CHECK (frequency IN ('daily', 'weekly', 'monthly')),
  total_intervals INTEGER NOT NULL CHECK (total_intervals > 0),
  completed_intervals INTEGER NOT NULL DEFAULT 0,
  start_date TEXT NOT NULL,
  maturity_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'completed', 'terminated', 'withdrawn')),
  saved_cfa INTEGER NOT NULL DEFAULT 0,
  penalty_cfa INTEGER NOT NULL DEFAULT 0,
  reimbursed_cfa INTEGER NOT NULL DEFAULT 0,
  missed_intervals INTEGER NOT NULL DEFAULT 0,
  client_request_id TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (app_user_id, client_request_id)
);
CREATE INDEX IF NOT EXISTS djangi_contracts_user_idx ON djangi_contracts(app_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS djangi_groups (
  id TEXT PRIMARY KEY NOT NULL,
  share_code TEXT UNIQUE NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('rotational', 'target')),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  image_url TEXT,
  admin_app_user_id TEXT NOT NULL,
  contribution_cfa INTEGER NOT NULL CHECK (contribution_cfa >= 100),
  frequency TEXT NOT NULL CHECK (frequency IN ('daily', 'weekly', 'monthly')),
  max_members INTEGER NOT NULL CHECK (max_members >= 2),
  start_date TEXT NOT NULL,
  maturity_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'recruiting', 'awaiting_approval', 'ready', 'active',
                      'payment_pending', 'payout_pending', 'completed', 'suspended', 'terminated')),
  target_cfa INTEGER,
  rounds INTEGER,
  payout_arrangement TEXT CHECK (payout_arrangement IN ('random', 'manual', 'agreed')),
  distribution TEXT CHECK (distribution IN ('equal', 'pro_rata', 'predetermined')),
  contribution_arrangement TEXT CHECK (contribution_arrangement IN ('equal', 'different')),
  rules TEXT NOT NULL DEFAULT '',
  penalty_conditions TEXT NOT NULL DEFAULT '',
  contract_version INTEGER NOT NULL DEFAULT 1,
  current_round INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS djangi_groups_status_idx ON djangi_groups(status, created_at DESC);
CREATE INDEX IF NOT EXISTS djangi_groups_admin_idx ON djangi_groups(admin_app_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS djangi_members (
  id TEXT PRIMARY KEY NOT NULL,
  group_id TEXT NOT NULL REFERENCES djangi_groups(id) ON DELETE CASCADE,
  app_user_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'invited'
    CHECK (status IN ('invited', 'pending_approval', 'active', 'declined', 'removed', 'defaulted')),
  payout_position INTEGER NOT NULL DEFAULT 0,
  contract_accepted INTEGER NOT NULL DEFAULT 0,
  contract_version INTEGER NOT NULL DEFAULT 0,
  accepted_at TEXT,
  joined_at TEXT NOT NULL,
  UNIQUE (group_id, app_user_id)
);
CREATE INDEX IF NOT EXISTS djangi_members_user_idx ON djangi_members(app_user_id);
CREATE INDEX IF NOT EXISTS djangi_members_group_idx ON djangi_members(group_id, status);

CREATE TABLE IF NOT EXISTS djangi_invitations (
  id TEXT PRIMARY KEY NOT NULL,
  group_id TEXT NOT NULL REFERENCES djangi_groups(id) ON DELETE CASCADE,
  token TEXT UNIQUE NOT NULL,
  inviter_app_user_id TEXT NOT NULL,
  invitee_username TEXT,
  invitee_phone TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS djangi_invitations_group_idx ON djangi_invitations(group_id, status);

CREATE TABLE IF NOT EXISTS djangi_contributions (
  id TEXT PRIMARY KEY NOT NULL,
  group_id TEXT NOT NULL REFERENCES djangi_groups(id) ON DELETE CASCADE,
  app_user_id TEXT NOT NULL,
  amount_cfa INTEGER NOT NULL CHECK (amount_cfa > 0),
  interval INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'verified' CHECK (status IN ('verified', 'pending')),
  client_request_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (app_user_id, client_request_id)
);
CREATE INDEX IF NOT EXISTS djangi_contributions_group_idx ON djangi_contributions(group_id, created_at DESC);

CREATE TABLE IF NOT EXISTS djangi_penalties (
  id TEXT PRIMARY KEY NOT NULL,
  group_id TEXT NOT NULL REFERENCES djangi_groups(id) ON DELETE CASCADE,
  app_user_id TEXT NOT NULL,
  amount_cfa INTEGER NOT NULL CHECK (amount_cfa >= 0),
  kind TEXT NOT NULL CHECK (kind IN ('personal_missed', 'personal_termination', 'group_default')),
  reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS djangi_penalties_group_idx ON djangi_penalties(group_id, created_at DESC);

CREATE TABLE IF NOT EXISTS djangi_reimbursements (
  id TEXT PRIMARY KEY NOT NULL,
  group_id TEXT REFERENCES djangi_groups(id) ON DELETE CASCADE,
  contract_id TEXT,
  app_user_id TEXT NOT NULL,
  amount_cfa INTEGER NOT NULL CHECK (amount_cfa > 0),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS djangi_schedules (
  id TEXT PRIMARY KEY NOT NULL,
  group_id TEXT NOT NULL REFERENCES djangi_groups(id) ON DELETE CASCADE,
  round INTEGER NOT NULL,
  due_date TEXT NOT NULL,
  beneficiary_app_user_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'collecting', 'verified', 'paid', 'failed')),
  created_at TEXT NOT NULL,
  UNIQUE (group_id, round)
);

CREATE TABLE IF NOT EXISTS djangi_payouts (
  id TEXT PRIMARY KEY NOT NULL,
  group_id TEXT NOT NULL REFERENCES djangi_groups(id) ON DELETE CASCADE,
  app_user_id TEXT NOT NULL,
  amount_cfa INTEGER NOT NULL CHECK (amount_cfa > 0),
  round INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'sent', 'failed')),
  payout_reference TEXT,
  client_request_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (app_user_id, client_request_id)
);
CREATE INDEX IF NOT EXISTS djangi_payouts_group_idx ON djangi_payouts(group_id, created_at DESC);

CREATE TABLE IF NOT EXISTS djangi_transactions (
  id TEXT PRIMARY KEY NOT NULL,
  group_id TEXT NOT NULL REFERENCES djangi_groups(id) ON DELETE CASCADE,
  app_user_id TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('debit', 'credit')),
  amount_cfa INTEGER NOT NULL CHECK (amount_cfa > 0),
  reason TEXT NOT NULL,
  reference TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS djangi_transactions_group_idx ON djangi_transactions(group_id, created_at DESC);

CREATE TABLE IF NOT EXISTS djangi_audit_logs (
  id TEXT PRIMARY KEY NOT NULL,
  group_id TEXT NOT NULL REFERENCES djangi_groups(id) ON DELETE CASCADE,
  actor_app_user_id TEXT NOT NULL,
  action TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS djangi_audit_logs_group_idx ON djangi_audit_logs(group_id, created_at DESC);
