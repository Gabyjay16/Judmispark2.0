import { getWalletSession, json } from '../wallet/auth/_shared.js';

export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to view your notifications.' }, 401);
  try {
    const result = await env.DB.prepare(
      `SELECT id, title, body, url, type, created_at AS createdAt, delivered, read_at AS readAt,
              sender_name AS senderName, full_body AS fullBody,
              conversation_id AS conversationId, tag, sender_app_user_id AS senderAppUserId
         FROM push_notifications
        WHERE app_user_id = ? AND type <> 'push_dedupe'
        ORDER BY created_at DESC
        LIMIT 100`
    ).bind(session.app_user_id).all();
    return json({ notifications: result.results || [] });
  } catch {
    return json({ error: 'Unable to load notifications.' }, 503);
  }
}
