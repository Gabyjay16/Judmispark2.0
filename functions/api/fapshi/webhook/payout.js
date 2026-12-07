import { constantTimeEqual, json, readJson } from '../../wallet/auth/_shared.js';
import { applyPayoutWebhook } from '../_reconcile.js';

export async function onRequestPost({ request, env }) {
  if (!env.FAPSHI_WEBHOOK_SECRET) {
    return json({ error: 'Webhook secret is not configured.' }, 503);
  }
  if (!constantTimeEqual(request.headers.get('x-wh-secret') || '', env.FAPSHI_WEBHOOK_SECRET)) {
    return json({ error: 'Invalid webhook secret.' }, 401);
  }

  const parsed = await readJson(request, 32_768);
  if (parsed.error) return json({ error: parsed.error }, 400);

  try {
    const result = await applyPayoutWebhook(env, parsed.value || {});
    return json({ received: true, ...result });
  } catch {
    return json({ error: 'Unable to record this payout update.' }, 503);
  }
}
