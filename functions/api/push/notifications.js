import { getWalletSession, json } from '../wallet/auth/_shared.js';

function isMissingSenderCol(err) {
  return /no such column:\s*sender_app_user_id/i.test(String(err?.message || err || ''));
}

function deriveSenderId(row) {
  const direct = String(row?.senderAppUserId || '').trim();
  if (direct) return direct;
  const tag = String(row?.tag || '');
  const match = tag.match(/^(?:follow|like)-([A-Za-z0-9_-]+)-/);
  return match ? match[1] : '';
}

export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to view your notifications.' }, 401);
  try {
    let result;
    try {
      result = await env.DB.prepare(
        `SELECT id, title, body, url, type, created_at AS createdAt, delivered, read_at AS readAt,
                sender_name AS senderName, full_body AS fullBody,
                conversation_id AS conversationId, tag, sender_app_user_id AS senderAppUserId
           FROM push_notifications
          WHERE app_user_id = ? AND type <> 'push_dedupe'
          ORDER BY created_at DESC
          LIMIT 100`
      ).bind(session.app_user_id).all();
    } catch (err) {
      if (!isMissingSenderCol(err)) throw err;
      result = await env.DB.prepare(
        `SELECT id, title, body, url, type, created_at AS createdAt, delivered, read_at AS readAt,
                sender_name AS senderName, full_body AS fullBody,
                conversation_id AS conversationId, tag
           FROM push_notifications
          WHERE app_user_id = ? AND type <> 'push_dedupe'
          ORDER BY created_at DESC
          LIMIT 100`
      ).bind(session.app_user_id).all();
    }

    const rows = Array.isArray(result?.results) ? result.results : [];
    const senderIds = Array.from(
      new Set(rows.map(deriveSenderId).filter(Boolean))
    ).slice(0, 60);

    const photosBySenderId = new Map();
    if (senderIds.length > 0) {
      try {
        const placeholders = senderIds.map(() => '?').join(', ');
        const profiles = await env.DB.prepare(
          `SELECT app_user_id, profile_json
             FROM wallet_auth_users
            WHERE app_user_id IN (${placeholders})`
        ).bind(...senderIds).all();
        for (const p of profiles?.results || []) {
          try {
            const parsed = typeof p.profile_json === 'string' ? JSON.parse(p.profile_json) : p.profile_json;
            const photo = typeof parsed?.profilePicture === 'string' ? parsed.profilePicture.slice(0, 500) : '';
            if (p.app_user_id && photo) photosBySenderId.set(p.app_user_id, photo);
          } catch {
            // Ignore malformed profile JSON.
          }
        }
      } catch {
        // Minimal DB stubs or missing table simply omit senderPhoto.
      }
    }

    const notifications = rows.map((row) => {
      const senderId = deriveSenderId(row);
      const senderPhoto = senderId ? photosBySenderId.get(senderId) || '' : '';
      return senderPhoto ? { ...row, senderPhoto } : row;
    });

    return json({ notifications });
  } catch {
    return json({ error: 'Unable to load notifications.' }, 503);
  }
}
