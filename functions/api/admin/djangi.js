// Super-admin oversight for all Djangi groups and personal contracts.
import { getWalletSession, json } from '../wallet/auth/_shared.js';

export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in.' }, 401);
  if (session.user?.role !== 'admin') return json({ error: 'Super admin access is required.' }, 403);
  try {
    const [groups, contracts, failed, audit] = await Promise.all([
      env.DB.prepare('SELECT id, share_code, type, name, status, contribution_cfa, total_collected_cfa, admin_app_user_id, created_at FROM djangi_groups ORDER BY created_at DESC LIMIT 200').all().catch(() => ({ results: [] })),
      env.DB.prepare('SELECT id, app_user_id, title, status, saved_cfa, penalty_cfa FROM djangi_contracts ORDER BY created_at DESC LIMIT 200').all().catch(() => ({ results: [] })),
      env.DB.prepare("SELECT id, group_id, app_user_id, amount_cfa, status, created_at FROM djangi_payouts WHERE status='failed' ORDER BY created_at DESC LIMIT 100").all().catch(() => ({ results: [] })),
      env.DB.prepare('SELECT * FROM djangi_audit_logs ORDER BY created_at DESC LIMIT 200').all().catch(() => ({ results: [] }))
    ]);
    const statuses = {};
    for (const g of groups.results || []) statuses[g.status] = (statuses[g.status] || 0) + 1;
    return json({
      groups: (groups.results || []).map((g) => ({
        id: g.id, shareCode: g.share_code, type: g.type, name: g.name, status: g.status,
        contributionCfa: g.contribution_cfa, totalCollectedCfa: g.total_collected_cfa,
        adminId: g.admin_app_user_id, createdAt: g.created_at
      })),
      contracts: contracts.results || [], failedPayouts: failed.results || [],
      audit: audit.results || [], statuses
    });
  } catch {
    return json({ error: 'Djangi admin data is temporarily unavailable.' }, 503);
  }
}
