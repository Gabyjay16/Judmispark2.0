import { getWalletSession, isSameOrigin, json, readJson } from './wallet/auth/_shared.js';

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);

  const parsed = await readJson(request, 4_096);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const page = typeof parsed.value?.page === 'string' ? parsed.value.page.trim().slice(0, 100) : '';
  if (!page) return json({ error: 'Missing page.' }, 400);
  const durationSeconds = Number.isFinite(Number(parsed.value?.durationSeconds))
    ? Math.min(86400, Math.max(1, Math.round(Number(parsed.value.durationSeconds))))
    : 1;

  try {
    await env.DB.prepare(
      'INSERT INTO page_views (app_user_id, page, duration_seconds, created_at) VALUES (?, ?, ?, ?)'
    ).bind(session?.app_user_id || null, page, durationSeconds, new Date().toISOString()).run();
    return json({ ok: true }, 201);
  } catch {
    return json({ error: 'Could not record this page view.' }, 503);
  }
}
