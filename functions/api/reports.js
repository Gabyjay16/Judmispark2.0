import { getWalletSession, isSameOrigin, json, readJson } from './wallet/auth/_shared.js';
import { parseJsonObject, validatePayloadObject } from './community/_shared.js';
import { ITEM_ID_PATTERN } from './collections/_shared.js';

const REPORT_STATUSES = new Set(['pending', 'reviewed', 'resolved']);

function isAdmin(session) {
  return session?.user?.role === 'admin';
}

export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to view reports.' }, 401);
  const mineOnly = new URL(request.url).searchParams.get('mine') === '1';

  try {
    if (!mineOnly && !isAdmin(session)) {
      return json({ error: 'Only admins can view the reports queue.' }, 403);
    }
    const result = mineOnly || !isAdmin(session)
      ? await env.DB.prepare(
          'SELECT payload_json FROM reports WHERE reporter_app_user_id = ? ORDER BY created_at DESC LIMIT 200'
        ).bind(session.app_user_id).all()
      : await env.DB.prepare(
          'SELECT payload_json FROM reports ORDER BY created_at DESC LIMIT 500'
        ).all();
    return json({ reports: (result.results || []).map((row) => parseJsonObject(row.payload_json)) });
  } catch {
    return json({ error: 'Reports are temporarily unavailable.' }, 503);
  }
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to submit a report.' }, 401);

  const parsed = await readJson(request, 32_768);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const body = parsed.value || {};
  const action = typeof body.action === 'string' ? body.action : 'create';

  try {
    if (action === 'resolve') {
      if (!isAdmin(session)) return json({ error: 'Only admins can resolve reports.' }, 403);
      const id = typeof body.id === 'string' ? body.id.trim() : '';
      const status = REPORT_STATUSES.has(body.status) ? body.status : 'resolved';
      if (!ITEM_ID_PATTERN.test(id)) return json({ error: 'Invalid report reference.' }, 400);
      const row = await env.DB.prepare('SELECT payload_json FROM reports WHERE id = ? LIMIT 1').bind(id).first();
      if (!row) return json({ error: 'Report not found.' }, 404);
      const report = parseJsonObject(row.payload_json);
      report.status = status;
      if (typeof body.outcome === 'string') report.outcome = body.outcome.slice(0, 100);
      if (typeof body.adminNotes === 'string') report.adminNotes = body.adminNotes.slice(0, 2000);
      report.reviewedBy = session.user?.displayName || session.app_user_id;
      if (status === 'resolved') report.resolvedAt = new Date().toISOString();
      const now = new Date().toISOString();
      await env.DB.prepare('UPDATE reports SET payload_json = ?, status = ?, updated_at = ? WHERE id = ?')
        .bind(JSON.stringify(report), status, now, id).run();
      return json({ ok: true, report });
    }

    const report = body.report;
    if (!validatePayloadObject(report)) return json({ error: 'Invalid report.' }, 400);
    if (!ITEM_ID_PATTERN.test(String(report.id || ''))) return json({ error: 'Invalid report reference.' }, 400);
    const stored = {
      ...report,
      reporterId: session.app_user_id,
      reporterName: session.user?.displayName || report.reporterName || 'Member',
      status: REPORT_STATUSES.has(report.status) ? report.status : 'pending'
    };
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO reports (id, reporter_app_user_id, payload_json, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO NOTHING`
    ).bind(
      stored.id,
      session.app_user_id,
      JSON.stringify(stored),
      stored.status,
      typeof stored.createdAt === 'string' ? stored.createdAt : now,
      now
    ).run();
    return json({ ok: true, report: stored }, 201);
  } catch {
    return json({ error: 'Could not save this report.' }, 503);
  }
}
