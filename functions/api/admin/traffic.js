import { getWalletSession, json } from '../wallet/auth/_shared.js';

export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to view traffic analytics.' }, 401);
  if (session.user?.role !== 'admin') return json({ error: 'Super admin access is required.' }, 403);

  try {
    const cutoffIso = new Date(Date.now() - 90_000).toISOString();
    const [pageRows, totals, activeRows] = await Promise.all([
      env.DB.prepare(
        `SELECT page, COUNT(*) AS visits, COALESCE(SUM(duration_seconds), 0) AS total_duration
           FROM page_views
          GROUP BY page
          ORDER BY visits DESC
          LIMIT 100`
      ).all(),
      env.DB.prepare(
        `SELECT COUNT(*) AS total,
                COALESCE(SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END), 0) AS today
           FROM page_views`
      ).bind(new Date(new Date().setHours(0, 0, 0, 0)).toISOString()).first(),
      env.DB.prepare(
        `SELECT app_user_id, profile_json FROM wallet_auth_users
          WHERE json_extract(profile_json, '$.lastSeenAt') >= ?
          ORDER BY json_extract(profile_json, '$.lastSeenAt') DESC
          LIMIT 200`
      ).bind(cutoffIso).all()
    ]);

    const activeUsers = (activeRows.results || []).map((row) => {
      let profile = {};
      try {
        profile = JSON.parse(row.profile_json || '{}');
      } catch {
        profile = {};
      }
      return {
        userId: row.app_user_id,
        currentPage: typeof profile.currentPage === 'string' ? profile.currentPage : 'unknown',
        lastBeatAt: profile.lastSeenAt || cutoffIso,
        sessionStartAt: profile.lastSeenAt || cutoffIso
      };
    });

    return json({
      stats: (pageRows.results || []).map((row) => ({
        page: row.page,
        visits: Number(row.visits || 0),
        totalDurationSeconds: Number(row.total_duration || 0)
      })),
      totalViews: Number(totals?.total || 0),
      viewsToday: Number(totals?.today || 0),
      activeUsers
    });
  } catch {
    return json({ error: 'Traffic analytics are temporarily unavailable.' }, 503);
  }
}
