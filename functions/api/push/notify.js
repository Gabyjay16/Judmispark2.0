import { checkRateLimit, getWalletSession, isSameOrigin, json, readJson } from '../wallet/auth/_shared.js';
import { notifyUser } from './_webpush.js';

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) return json({ error: 'Cross-origin request rejected.' }, 403);
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to send notifications.' }, 401);

  const parsed = await readJson(request, 16_384);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const body = parsed.value || {};
  const appUserId = typeof body.userId === 'string' ? body.userId.trim().slice(0, 200) : '';
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 200) : '';
  const message = typeof body.body === 'string' ? body.body.trim().slice(0, 500) : '';
  if (!appUserId || !title || !message) return json({ error: 'Recipient, title and message are required.' }, 400);

  try {
    if (!(await checkRateLimit(env, request, `push-notify:${session.account_id}`, 30, 3600))) {
      return json({ error: 'Too many notifications. Try again later.' }, 429);
    }
    const result = await notifyUser(env, appUserId, {
      title,
      body: message,
      senderName: typeof body.senderName === 'string' ? body.senderName.slice(0, 200) : '',
      preview: typeof body.preview === 'string' ? body.preview.slice(0, 200) : message,
      fullBody: typeof body.fullBody === 'string' ? body.fullBody.slice(0, 2000) : '',
      conversationId: typeof body.conversationId === 'string' ? body.conversationId.slice(0, 200) : '',
      tag: typeof body.tag === 'string' ? body.tag.slice(0, 200) : '',
      url: typeof body.url === 'string' ? body.url.slice(0, 500) : '/',
      type: typeof body.type === 'string' ? body.type.slice(0, 60) : 'general',
      senderUserId: typeof body.senderUserId === 'string' ? body.senderUserId.slice(0, 200) : '',
      dedupeKey: typeof body.dedupeKey === 'string' ? body.dedupeKey.slice(0, 240) : ''
    });
    return json({ sent: true, delivered: result.delivered });
  } catch {
    return json({ error: 'Unable to send this notification.' }, 503);
  }
}
