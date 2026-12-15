import { getWalletSession, isSameOrigin, json, readJson } from './wallet/auth/_shared.js';
import { parseJsonObject, validatePayloadObject } from './community/_shared.js';
import { ITEM_ID_PATTERN } from './collections/_shared.js';

export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to view audit logs.' }, 401);
  if (session.user?.role !== 'admin') return json({ error: 'Super admin access is required.' }, 403);

  try {
    const result = await env.DB.prepare(
      'SELECT payload_json FROM audit_logs ORDER BY created_at DESC LIMIT 200'
    ).all();
    return json({ logs: (result.results || []).map((row) => parseJsonObject(row.payload_json)) });
  } catch {
    return json({ error: 'Audit logs are temporarily unavailable.' }, 503);
  }
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to record an audit log.' }, 401);

  const parsed = await readJson(request, 8_192);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const log = parsed.value?.log;
  if (!validatePayloadObject(log, 8_192)) return json({ error: 'Invalid audit log.' }, 400);
  if (!ITEM_ID_PATTERN.test(String(log.id || ''))) return json({ error: 'Invalid audit log reference.' }, 400);

  try {
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO audit_logs (id, actor_app_user_id, payload_json, created_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(id) DO NOTHING`
    ).bind(log.id, session.app_user_id, JSON.stringify(log), typeof log.createdAt === 'string' ? log.createdAt : now).run();
    return json({ ok: true }, 201);
  } catch {
    return json({ error: 'Could not record this audit log.' }, 503);
  }
}
