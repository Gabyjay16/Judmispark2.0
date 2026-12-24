export const ROOMMATE_PASS_CFA = 500;
export const ROOMMATE_PASS_DAYS = 30;

// A manual 30-day pass, derived from the server's wallet_charges ledger so
// phone and PC always agree on whether access is active and when it expires.
export async function getRoommateAccessExpiry(env, accountId) {
  if (!accountId) return null;
  try {
    const row = await env.DB.prepare(
      `SELECT MAX(created_at) AS latest_at
         FROM wallet_charges
        WHERE account_id = ? AND kind = 'roommate_access'`
    ).bind(accountId).first();
    const latest = row?.latest_at;
    if (!latest) return null;
    const paidAt = new Date(latest).getTime();
    if (!Number.isFinite(paidAt)) return null;
    const expiresAt = new Date(paidAt + ROOMMATE_PASS_DAYS * 24 * 60 * 60 * 1000).toISOString();
    return expiresAt > new Date().toISOString() ? expiresAt : null;
  } catch {
    return null;
  }
}
