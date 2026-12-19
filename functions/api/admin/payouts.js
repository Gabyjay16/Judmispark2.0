// Admin controls for the Fapshi payout float and the queued-withdrawal queue.
// Adding float automatically sends every PROCESSING payout whose funds are
// still verifiably held in the user's wallet — no manual per-payout action.
import { getWalletSession, isSameOrigin, json, readJson } from '../wallet/auth/_shared.js';
import { addFloat, getFloat, initiatePayout, notifyUserPayout } from '../fapshi/_payout_queue.js';

function isAdmin(session) {
  const u = session?.user || {};
  return u.role === 'admin' || u.canApproveWallets === true || u.canSendBroadcasts === true;
}

export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in.' }, 401);
  if (!isAdmin(session)) return json({ error: 'Admin access required.' }, 403);
  try {
    const [floatRow, queue] = await Promise.all([
      env.DB.prepare('SELECT balance_cfa, updated_at FROM payout_float WHERE id = ?').bind('primary').first().catch(() => null),
      env.DB.prepare(
        `SELECT id, app_user_id, net_cfa, phone, medium, recipient_name, external_id, status, created_at
           FROM fapshi_payouts WHERE status = 'PROCESSING' ORDER BY created_at ASC LIMIT 100`
      ).all().catch(() => ({ results: [] }))
    ]);
    return json({
      floatCfa: Math.max(0, Number(floatRow?.balance_cfa || 0)),
      updatedAt: floatRow?.updated_at || null,
      queued: (queue.results || []).map((r) => ({
        id: r.id, userId: r.app_user_id, netCfa: Number(r.net_cfa), phone: r.phone,
        medium: r.medium, recipientName: r.recipient_name, externalId: r.external_id,
        status: r.status, createdAt: r.created_at
      }))
    });
  } catch {
    return json({ error: 'Payout queue is temporarily unavailable.' }, 503);
  }
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in.' }, 401);
  if (!isAdmin(session)) return json({ error: 'Admin access required.' }, 403);

  const parsed = await readJson(request, 16_384);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const body = parsed.value || {};
  const amountCfa = Math.round(Number(body.amountCfa) || 0);

  try {
    if (amountCfa > 0) await addFloat(env, amountCfa);
    const float = await getFloat(env);

    const queued = await env.DB.prepare(
      `SELECT * FROM fapshi_payouts WHERE status = 'PROCESSING' ORDER BY created_at ASC LIMIT 100`
    ).all().catch(() => ({ results: [] }));

    let sent = 0;
    let remaining = float;
    for (const row of (queued.results || [])) {
      const netCfa = Math.max(0, Number(row.net_cfa || 0));
      if (remaining < netCfa) continue; // keep queued until float covers it

      // Re-verify the wallet balance at send time. The row is PROCESSING, so it
      // is already counted as held funds; exclude THIS row from the held sum so
      // we check the user still has the money.
      const bal = await env.DB.prepare(
        `SELECT
           COALESCE((SELECT SUM(amount_cfa) FROM wallet_ledger WHERE account_id = ? AND entry_type = 'TOPUP'), 0)
           + COALESCE((SELECT SUM(amount_cfa) FROM wallet_transfers WHERE recipient_account_id = ?), 0)
           - COALESCE((SELECT SUM(amount_cfa) FROM wallet_transfers WHERE sender_account_id = ?), 0)
           - COALESCE((SELECT SUM(amount_cfa) FROM fapshi_payouts
                        WHERE account_id = ? AND status NOT IN ('FAILED', 'CREATE_FAILED') AND id <> ?), 0)
           AS balance_cfa`
      ).bind(row.account_id, row.account_id, row.account_id, row.account_id, row.id).first().catch(() => null);
      if (Number(bal?.balance_cfa || 0) < netCfa) continue; // insufficient now; stay queued

      const result = await initiatePayout(env, {
        id: row.id, netCfa, phone: row.phone, medium: row.medium,
        recipientName: row.recipient_name, externalId: row.external_id
      });
      if (!result.ok) {
        await env.DB.prepare(
          `UPDATE fapshi_payouts SET provider_message = ?, updated_at = ? WHERE id = ?`
        ).bind(result.message?.slice(0, 500) || null, new Date().toISOString(), row.id).run().catch(() => undefined);
        continue;
      }
      await env.DB.prepare(
        `UPDATE fapshi_payouts SET trans_id = ?, status = 'PENDING', provider_message = ?, updated_at = ? WHERE id = ?`
      ).bind(result.transId, result.message?.slice(0, 500) || null, new Date().toISOString(), row.id).run();
      remaining -= netCfa;
      sent += 1;
      void notifyUserPayout(env, row.app_user_id,
        '✅ Withdrawal sent',
        `Your withdrawal of ${netCfa} CFA has been sent to ${row.phone}.`,
        `payout-done-${row.id}`);
    }

    // Persist the float actually consumed.
    await env.DB.prepare(
      `UPDATE payout_float SET balance_cfa = ?, updated_at = ? WHERE id = 'primary'`
    ).bind(remaining, new Date().toISOString()).run().catch(() => undefined);

    return json({ ok: true, floatCfa: remaining, sent });
  } catch {
    return json({ error: 'Could not process the payout queue.' }, 503);
  }
}
