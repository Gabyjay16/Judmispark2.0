import { notifyUser } from '../push/_webpush.js';
import { getWelcomeConfig } from '../admin/welcome-message.js';

// Server-side first-time customer welcome: creates an in-app notification and
// sends Web Push (out-of-app) when the admin has the feature enabled.
export async function sendWelcomeMessageToNewUser(env, appUserId, preferredLanguage = 'en') {
  if (!appUserId) return { sent: false };
  const cfg = await getWelcomeConfig(env);
  if (!cfg.enabled) return { sent: false, disabled: true };
  const isFr = preferredLanguage === 'fr';
  const title = isFr ? cfg.titleFr : cfg.titleEn;
  const body = isFr ? cfg.messageFr : cfg.messageEn;
  await notifyUser(env, appUserId, {
    title,
    senderName: 'JudmiSpark',
    preview: body,
    body,
    fullBody: body,
    type: 'welcome',
    url: '/?tab=profile',
    tag: `welcome-${appUserId}`,
    dedupeKey: `welcome-${appUserId}`
  }).catch(() => undefined);
  return { sent: true };
}
