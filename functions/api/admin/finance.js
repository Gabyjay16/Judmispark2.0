import { getWalletSession, json } from '../wallet/auth/_shared.js';

// Admin Finance Desk: every payment that goes to the platform is labelled
// "revenue". Also reports total money held across all wallets and top-up
// totals for this week, last week, or a caller-supplied date range.
export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to view the finance desk.' }, 401);
  if (session.user?.role !== 'admin') return json({ error: 'Super admin access is required.' }, 403);

  const url = new URL(request.url);
  const from = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('from') || '') ? url.searchParams.get('from') : '';
  const to = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('to') || '') ? url.searchParams.get('to') : '';

  // Week boundaries in UTC (Monday 00:00).
  const now = new Date();
  const day = now.getUTCDay() || 7;
  const weekStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - day + 1));
  const lastWeekStart = new Date(weekStart.getTime() - 7 * 86400000);

  const iso = (d) => d.toISOString();
  const num = (v) => Number(v || 0);

  async function safeFirst(sql, binds = [], fallback = {}) {
    try {
      return (await env.DB.prepare(sql).bind(...binds).first()) || fallback;
    } catch {
      return fallback;
    }
  }
  async function safeAll(sql, binds = []) {
    try {
      return (await env.DB.prepare(sql).bind(...binds).all()).results || [];
    } catch {
      return [];
    }
  }

  try {
    // --- Revenue: payments that go to the platform ---
    const [payoutFees, jobAlertFees, routeAlerts, travelAccess, onlineAlerts] = await Promise.all([
      safeFirst(
        `SELECT COALESCE(SUM(fee_cfa), 0) AS total, COUNT(*) AS count
           FROM fapshi_payouts WHERE status NOT IN ('FAILED', 'CREATE_FAILED')`
      ),
      safeFirst(`SELECT COALESCE(SUM(fee_cfa), 0) AS total, COUNT(*) AS count FROM push_job_alert_subs`),
      safeFirst(`SELECT COUNT(*) AS count FROM shared_collection_items WHERE collection = 'travel_route_alerts'`),
      safeFirst(`SELECT COUNT(*) AS count FROM shared_collection_items WHERE collection = 'travel_request_access'`),
      safeFirst(`SELECT COUNT(*) AS count FROM shared_collection_items WHERE collection = 'online_alert_access'`)
    ]);

    const withdrawalFeesCfa = num(payoutFees.total);
    const jobAlertFeesCfa = num(jobAlertFees.total);
    const routeAlertFeesCfa = num(routeAlerts.count) * 500;
    const travelAccessFeesCfa = num(travelAccess.count) * 500;
    const onlineAlertFeesCfa = num(onlineAlerts.count) * 25;
    const totalRevenueCfa =
      withdrawalFeesCfa + jobAlertFeesCfa + routeAlertFeesCfa + travelAccessFeesCfa + onlineAlertFeesCfa;

    const revenue = [
      { source: 'withdrawal_fee', label: 'Withdrawal fees (5%)', count: num(payoutFees.count), amountCfa: withdrawalFeesCfa },
      { source: 'route_alert', label: 'Route alerts (500 CFA)', count: num(routeAlerts.count), amountCfa: routeAlertFeesCfa },
      { source: 'travel_access', label: 'Travel-request access (500 CFA / week)', count: num(travelAccess.count), amountCfa: travelAccessFeesCfa },
      { source: 'job_alert', label: 'Job alerts (500 CFA)', count: num(jobAlertFees.count), amountCfa: jobAlertFeesCfa },
      { source: 'online_alert', label: 'Online-contact alerts (25 CFA / week)', count: num(onlineAlerts.count), amountCfa: onlineAlertFeesCfa }
    ];

    // --- Money held across all wallets ---
    const [topups, escrowCredits, withdrawn, escrowHeld] = await Promise.all([
      safeFirst(`SELECT COALESCE(SUM(amount_cfa), 0) AS total FROM wallet_ledger WHERE entry_type = 'TOPUP'`),
      safeFirst(`SELECT COALESCE(SUM(CASE WHEN kind = 'release' THEN amount_cfa ELSE 0 END), 0) AS total FROM escrow_credits`),
      safeFirst(`SELECT COALESCE(SUM(amount_cfa), 0) AS total FROM fapshi_payouts WHERE status NOT IN ('FAILED', 'CREATE_FAILED')`),
      safeFirst(`SELECT COALESCE(SUM(total_cfa - released_cfa), 0) AS total FROM escrow_contracts WHERE status IN ('active', 'partially_released')`)
    ]);
    // Inter-user transfers net to zero across all wallets, so they cancel out.
    const totalWalletMoneyCfa = Math.max(
      0,
      num(topups.total) + num(escrowCredits.total) - num(withdrawn.total) - num(escrowHeld.total)
    );

    // --- Top-ups by period ---
    const [allTopups, weekTopups, lastWeekTopups, customTopups] = await Promise.all([
      safeFirst(`SELECT COALESCE(SUM(amount_cfa), 0) AS total, COUNT(*) AS count FROM wallet_ledger WHERE entry_type = 'TOPUP'`),
      safeFirst(
        `SELECT COALESCE(SUM(amount_cfa), 0) AS total FROM wallet_ledger WHERE entry_type = 'TOPUP' AND created_at >= ?`,
        [iso(weekStart)]
      ),
      safeFirst(
        `SELECT COALESCE(SUM(amount_cfa), 0) AS total FROM wallet_ledger WHERE entry_type = 'TOPUP' AND created_at >= ? AND created_at < ?`,
        [iso(lastWeekStart), iso(weekStart)]
      ),
      from || to
        ? safeFirst(
            `SELECT COALESCE(SUM(amount_cfa), 0) AS total FROM wallet_ledger WHERE entry_type = 'TOPUP' AND created_at >= ? AND created_at < ?`,
            [from ? `${from}T00:00:00.000Z` : '1970-01-01T00:00:00.000Z', to ? `${to}T23:59:59.999Z` : '9999-12-31T23:59:59.999Z']
          )
        : Promise.resolve({ total: 0 })
    ]);

    const recentTopups = await safeAll(
      `SELECT l.id, l.amount_cfa, l.provider, l.created_at, u.profile_json
         FROM wallet_ledger l
         LEFT JOIN wallet_auth_users u ON u.account_id = l.account_id
        WHERE l.entry_type = 'TOPUP'
        ORDER BY l.created_at DESC LIMIT 50`
    );

    return json({
      revenue,
      totalRevenueCfa,
      totalWalletMoneyCfa,
      topups: {
        totalCfa: num(allTopups.total),
        totalCount: num(allTopups.count),
        thisWeekCfa: num(weekTopups.total),
        lastWeekCfa: num(lastWeekTopups.total),
        customCfa: num(customTopups.total),
        from,
        to,
        recent: recentTopups.map((row) => {
          let profile = {};
          try { profile = JSON.parse(row.profile_json || '{}'); } catch { profile = {}; }
          return {
            id: row.id,
            amountCfa: num(row.amount_cfa),
            provider: row.provider || '',
            createdAt: row.created_at,
            userName: profile.displayName || profile.fullName || row.account_id || ''
          };
        })
      },
      generatedAt: now.toISOString()
    });
  } catch {
    return json({ error: 'Finance data is temporarily unavailable.' }, 503);
  }
}
