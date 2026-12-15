export const PLANS = new Set(['full_hold', 'split_30_70', 'upfront_locked']);
export const MIN_ESCROW_CFA = 500;
export const MAX_ESCROW_CFA = 5_000_000;
export const REQUEST_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function spendableSql() {
  return `(
    COALESCE((SELECT SUM(amount_cfa) FROM wallet_ledger WHERE account_id = ? AND entry_type = 'TOPUP'), 0)
    + COALESCE((SELECT SUM(amount_cfa) FROM escrow_credits WHERE account_id = ? AND kind = 'release'), 0)
    + COALESCE((SELECT SUM(amount_cfa) FROM wallet_transfers WHERE recipient_account_id = ?), 0)
    - COALESCE((SELECT SUM(amount_cfa) FROM wallet_transfers WHERE sender_account_id = ?), 0)
    - COALESCE((SELECT SUM(amount_cfa) FROM fapshi_payouts WHERE account_id = ? AND status NOT IN ('FAILED', 'CREATE_FAILED')), 0)
    - COALESCE((SELECT SUM(total_cfa - released_cfa) FROM escrow_contracts WHERE client_account_id = ? AND status IN ('active', 'partially_released')), 0)
  )`;
}

export function parseProfile(raw) {
  try {
    const parsed = JSON.parse(raw || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function contractReply(row, session) {
  const isClient = row.client_account_id === session.account_id;
  const otherProfile = parseProfile(isClient ? row.worker_profile_json : row.client_profile_json);
  const total = Number(row.total_cfa);
  const released = Number(row.released_cfa || 0);
  return {
    id: row.id,
    title: row.title,
    plan: row.plan,
    totalCfa: total,
    releasedCfa: released,
    lockedCfa: Math.max(0, total - released),
    status: row.status,
    role: isClient ? 'client' : 'worker',
    clientId: row.client_app_user_id,
    clientName: row.client_display_name || row.client_profile_name || 'Client',
    workerId: row.worker_app_user_id,
    workerName: row.worker_display_name || row.worker_profile_name || 'Worker',
    workerWalletId: row.worker_wallet_id,
    otherParty: {
      appUserId: isClient ? row.worker_app_user_id : row.client_app_user_id,
      name: otherProfile.displayName || otherProfile.fullName || (isClient ? row.worker_display_name : row.client_display_name) || 'Member',
      photo: otherProfile.profilePicture || '',
      walletId: isClient ? row.worker_wallet_id : row.client_wallet_id
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}
