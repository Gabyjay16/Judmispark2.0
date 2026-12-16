import { getWalletSession, isSameOrigin, json, readJson } from '../wallet/auth/_shared.js';

const MAX_BODY_BYTES = 32_768;
const VALID_STATUSES = new Set(['active', 'inactive', 'taken']);

function parseServiceRow(row) {
  try {
    const parsed = JSON.parse(row.data_json || '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return {
      ...parsed,
      id: row.id,
      workerId: row.owner_app_user_id,
      status: VALID_STATUSES.has(row.status) ? row.status : 'active',
      createdAt: parsed.createdAt || row.created_at
    };
  } catch {
    return null;
  }
}

export async function onRequestGet({ env }) {
  try {
    const res = await env.DB.prepare(
      `SELECT id, owner_app_user_id, status, data_json, created_at
         FROM marketplace_services
        ORDER BY created_at DESC
        LIMIT 200`
    ).all();
    const services = (res?.results || []).map(parseServiceRow).filter(Boolean);
    return json({ services });
  } catch {
    return json({ error: 'Unable to load services right now.' }, 503);
  }
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Please sign in to post a service.' }, 401);

  const parsed = await readJson(request, MAX_BODY_BYTES);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const input = parsed.value?.service;
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return json({ error: 'Service details are required.' }, 400);
  }

  const jobTitle = typeof input.jobTitle === 'string' ? input.jobTitle.trim().slice(0, 140) : '';
  const description = typeof input.description === 'string' ? input.description.trim().slice(0, 3000) : '';
  // Description is optional: an empty box stays empty (no generated filler).
  if (!jobTitle) {
    return json({ error: 'Service title is required.' }, 400);
  }

  const id = typeof input.id === 'string' && /^svc_[A-Za-z0-9_-]{4,80}$/.test(input.id)
    ? input.id
    : `svc_${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  const status = VALID_STATUSES.has(input.status) ? input.status : 'active';
  const service = {
    ...input,
    id,
    workerId: session.app_user_id,
    jobTitle,
    description,
    status,
    createdAt: typeof input.createdAt === 'string' ? input.createdAt : now
  };

  try {
    await env.DB.prepare(
      `INSERT INTO marketplace_services (id, owner_account_id, owner_app_user_id, status, data_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).bind(id, session.account_id, session.app_user_id, status, JSON.stringify(service), service.createdAt, now).run();
    return json({ service }, 201);
  } catch {
    return json({ error: 'Unable to save service.' }, 503);
  }
}

export async function onRequestPut({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Please sign in to update a service.' }, 401);

  const parsed = await readJson(request, MAX_BODY_BYTES);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const id = typeof parsed.value?.id === 'string' ? parsed.value.id.trim() : '';
  if (!id) return json({ error: 'Service ID is required.' }, 400);

  try {
    const existing = await env.DB.prepare(
      `SELECT id, owner_account_id, owner_app_user_id, status, data_json, created_at
         FROM marketplace_services
        WHERE id = ? AND owner_account_id = ?
        LIMIT 1`
    ).bind(id, session.account_id).first();
    if (!existing) return json({ error: 'Service not found.' }, 404);

    const current = parseServiceRow(existing) || {};
    const patch = parsed.value?.service && typeof parsed.value.service === 'object' ? parsed.value.service : {};
    const nextStatus = VALID_STATUSES.has(parsed.value?.status)
      ? parsed.value.status
      : VALID_STATUSES.has(patch.status)
        ? patch.status
        : current.status || 'active';

    const cleanDescription =
      typeof patch.description === 'string'
        ? patch.description.trim().slice(0, 3000)
        : (typeof current.description === 'string' ? current.description : '');

    const updated = {
      ...current,
      ...patch,
      id: existing.id,
      workerId: existing.owner_app_user_id,
      description: cleanDescription,
      status: nextStatus
    };
    const now = new Date().toISOString();
    await env.DB.prepare(
      `UPDATE marketplace_services
          SET status = ?, data_json = ?, updated_at = ?
        WHERE id = ? AND owner_account_id = ?`
    ).bind(nextStatus, JSON.stringify(updated), now, id, session.account_id).run();

    return json({ service: updated });
  } catch {
    return json({ error: 'Unable to update service.' }, 503);
  }
}

export async function onRequestDelete({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Please sign in to delete a service.' }, 401);

  const parsed = await readJson(request, 4096);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const id = typeof parsed.value?.id === 'string' ? parsed.value.id.trim() : '';
  if (!id) return json({ error: 'Service ID is required.' }, 400);

  try {
    const res = await env.DB.prepare(
      `DELETE FROM marketplace_services WHERE id = ? AND owner_account_id = ?`
    ).bind(id, session.account_id).run();
    if (Number(res?.meta?.changes || 0) === 0) {
      return json({ error: 'Service not found.' }, 404);
    }
    return json({ deleted: true, id });
  } catch {
    return json({ error: 'Unable to delete service.' }, 503);
  }
}
