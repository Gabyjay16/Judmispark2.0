import { checkRateLimit, getWalletSession, isSameOrigin, json, readJson } from '../wallet/auth/_shared.js';

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) return json({ error: 'Cross-origin request rejected.' }, 403);
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to receive job alerts.' }, 401);

  const parsed = await readJson(request, 8_192);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const keywords = typeof parsed.value?.keywords === 'string' ? parsed.value.keywords.trim().slice(0, 240) : '';
  if (!keywords) return json({ error: 'Enter the job titles or skills you want alerts for.' }, 400);

  try {
    if (!(await checkRateLimit(env, request, `job-alert:${session.account_id}`, 10, 900))) {
      return json({ error: 'Too many alert changes. Try again in 15 minutes.' }, 429);
    }
    const existing = await env.DB.prepare(
      `SELECT id FROM push_job_alert_subs
        WHERE app_user_id = ? AND lower(keywords) = lower(?) AND active = 1 LIMIT 1`
    ).bind(session.app_user_id, keywords).first();
    if (existing) return json({ subscribed: true, alreadyActive: true });

    await env.DB.prepare(
      `INSERT INTO push_job_alert_subs
       (id, account_id, app_user_id, keywords, fee_cfa, active, created_at)
       VALUES (?, ?, ?, ?, 500, 1, ?)`
    ).bind(crypto.randomUUID(), session.account_id, session.app_user_id, keywords, new Date().toISOString()).run();
    return json({ subscribed: true });
  } catch {
    return json({ error: 'Unable to save this job alert.' }, 503);
  }
}
