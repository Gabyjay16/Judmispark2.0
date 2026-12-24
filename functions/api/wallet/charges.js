import { getWalletSession, json, readJson } from './auth/_shared.js';
import { ROOMMATE_PASS_CFA } from './_roommate_access.js';

const KNOWN_KINDS = new Set(['travel_request_access', 'online_alert', 'job_alert', 'roommate_access']);

// Records a device-initiated in-app purchase in D1 so every device sees the
// same wallet balance. Idempotent by (account_id, reference) — a retry or a
// catch-up sync from another device never double-charges the member.
export async function onRequestPost({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to record this purchase.' }, 401);

  const parsed = await readJson(request, 16_384);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const body = parsed.value || {};
  const kind = String(body.kind || '');
  const reference = String(body.reference || '').trim();
  const amountCfa = Math.round(Number(body.amountCfa));

  if (!KNOWN_KINDS.has(kind)) return json({ error: 'Unknown purchase type.' }, 400);
  if (!reference || reference.length > 120) return json({ error: 'A purchase reference is required.' }, 400);
  if (!Number.isFinite(amountCfa) || amountCfa <= 0 || amountCfa > 100_000) {
    return json({ error: 'Invalid purchase amount.' }, 400);
  }
  // Fixed-price passes cannot be spoofed with a smaller amount.
  if (kind === 'travel_request_access' && amountCfa !== 500) {
    return json({ error: 'Travel request access costs 500 CFA.' }, 400);
  }
  if (kind === 'online_alert' && amountCfa !== 25) {
    return json({ error: 'Online alerts cost 25 CFA.' }, 400);
  }
  if (kind === 'roommate_access' && amountCfa !== ROOMMATE_PASS_CFA) {
    return json({ error: 'Roommate access costs 500 CFA per month.' }, 400);
  }

  try {
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT OR IGNORE INTO wallet_charges
       (id, account_id, app_user_id, kind, amount_cfa, reference, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      crypto.randomUUID(), session.account_id, session.app_user_id,
      kind, amountCfa, reference, now
    ).run();

    const total = await env.DB.prepare(
      'SELECT COALESCE(SUM(amount_cfa), 0) AS charges_cfa FROM wallet_charges WHERE account_id = ?'
    ).bind(session.account_id).first();
    return json({ ok: true, chargesCfa: Number(total?.charges_cfa || 0) });
  } catch {
    return json({ error: 'Could not record this purchase right now.' }, 503);
  }
}
