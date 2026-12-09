import { getWalletSession, isSameOrigin, json, readJson } from '../wallet/auth/_shared.js';
import { notifyUser } from '../push/_webpush.js';

function text(value, max) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) return json({ error: 'Cross-origin request rejected.' }, 403);
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to publish job alerts.' }, 401);

  const parsed = await readJson(request, 16_384);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const body = parsed.value || {};
  const jobId = text(body.jobId, 200);
  const title = text(body.title, 300);
  const description = text(body.description, 2000);
  const category = text(body.category, 120);
  const town = text(body.town, 120);
  if (!jobId || !title) return json({ error: 'Job id and title are required.' }, 400);

  try {
    const inserted = await env.DB.prepare(
      `INSERT OR IGNORE INTO push_job_events
       (job_id, publisher_app_user_id, title, description, category, town, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).bind(jobId, session.app_user_id, title, description, category, town, new Date().toISOString()).run();
    if (Number(inserted?.meta?.changes || 0) === 0) {
      return json({ alreadyProcessed: true, matched: 0 });
    }

    const subs = await env.DB.prepare(
      'SELECT id, app_user_id, keywords FROM push_job_alert_subs WHERE active = 1 AND app_user_id <> ?'
    ).bind(session.app_user_id).all();

    const jobText = `${title} ${category} ${description}`.toLowerCase();
    let matched = 0;
    for (const sub of subs.results || []) {
      const terms = String(sub.keywords || '')
        .split(/[,;\n]+/)
        .map((term) => term.trim().toLowerCase())
        .filter(Boolean);
      const isMatch = terms.some(
        (term) => term === 'all' || term === 'all jobs' || jobText.includes(term)
      );
      if (!isMatch) continue;
      matched += 1;
      await notifyUser(env, sub.app_user_id, {
        title: '💼 New Job Alert',
        body: `"${title}" (${town}) matches your job alert.`,
        url: '/?view=jobs',
        type: 'job_alert'
      });
    }
    return json({ matched });
  } catch {
    return json({ error: 'Unable to publish job alerts.' }, 503);
  }
}
