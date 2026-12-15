import { getWalletSession, isSameOrigin, json, readJson } from '../../wallet/auth/_shared.js';
import { notifyUser } from '../../push/_webpush.js';

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to resolve escrow disputes.' }, 401);
  if (session.user?.role !== 'admin') return json({ error: 'Super admin access is required.' }, 403);

  const parsed = await readJson(request, 8_192);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const disputeId = typeof parsed.value?.disputeId === 'string' ? parsed.value.disputeId.trim().slice(0, 200) : '';
  const releaseCfa = Number(parsed.value?.releaseCfa);
  if (!disputeId) return json({ error: 'Missing dispute reference.' }, 400);
  if (!Number.isSafeInteger(releaseCfa) || releaseCfa < 0) {
    return json({ error: 'Enter the amount to release to the provider (0 or more).' }, 400);
  }

  try {
    const dispute = await env.DB.prepare(
      `SELECT d.id, d.contract_id, d.status,
              c.client_account_id, c.client_app_user_id, c.worker_account_id, c.worker_app_user_id,
              c.title, c.plan, c.total_cfa, c.released_cfa, c.status AS contract_status
         FROM escrow_disputes d
         JOIN escrow_contracts c ON c.id = d.contract_id
        WHERE d.id = ? LIMIT 1`
    ).bind(disputeId).first();
    if (!dispute) return json({ error: 'Dispute not found.' }, 404);
    if (dispute.status !== 'open') return json({ error: 'This dispute has already been resolved.' }, 409);

    const remaining = Number(dispute.total_cfa) - Number(dispute.released_cfa || 0);
    if (releaseCfa > remaining) {
      return json({ error: `Release amount cannot exceed the remaining ${remaining.toLocaleString('en-US')} CFA.` }, 400);
    }

    const now = new Date().toISOString();
    const fullyReleased = releaseCfa >= remaining;
    const statements = [];

    if (releaseCfa > 0) {
      const releaseId = crypto.randomUUID();
      statements.push(env.DB.prepare(
        `INSERT INTO escrow_releases
         (id, contract_id, worker_account_id, released_by_account_id, amount_cfa, kind, client_request_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        releaseId,
        dispute.contract_id,
        dispute.worker_account_id,
        session.account_id,
        releaseCfa,
        fullyReleased ? 'final' : 'partial',
        `dispute:${disputeId}`,
        now
      ));

      if (dispute.plan === 'upfront_locked') {
        // Split the locked credit: released part becomes spendable, rest is refunded.
        const locked = await env.DB.prepare(
          `SELECT id, amount_cfa FROM escrow_credits
            WHERE contract_id = ? AND account_id = ? AND kind = 'locked' LIMIT 1`
        ).bind(dispute.contract_id, dispute.worker_account_id).first();
        if (locked) {
          const lockedLeft = Number(locked.amount_cfa) - releaseCfa;
          if (lockedLeft <= 0) {
            statements.push(env.DB.prepare(
              `UPDATE escrow_credits SET kind = 'release', released_at = ? WHERE id = ?`
            ).bind(now, locked.id));
          } else {
            statements.push(env.DB.prepare(
              `UPDATE escrow_credits SET amount_cfa = ? WHERE id = ?`
            ).bind(lockedLeft, locked.id));
            statements.push(env.DB.prepare(
              `INSERT INTO escrow_credits (id, account_id, contract_id, release_id, amount_cfa, kind, created_at, released_at)
               VALUES (?, ?, ?, ?, ?, 'release', ?, ?)`
            ).bind(crypto.randomUUID(), dispute.worker_account_id, dispute.contract_id, releaseId, releaseCfa, now, now));
          }
        } else {
          statements.push(env.DB.prepare(
            `INSERT INTO escrow_credits (id, account_id, contract_id, release_id, amount_cfa, kind, created_at, released_at)
             VALUES (?, ?, ?, ?, ?, 'release', ?, ?)`
          ).bind(crypto.randomUUID(), dispute.worker_account_id, dispute.contract_id, releaseId, releaseCfa, now, now));
        }
      } else {
        statements.push(env.DB.prepare(
          `INSERT INTO escrow_credits (id, account_id, contract_id, release_id, amount_cfa, kind, created_at, released_at)
           VALUES (?, ?, ?, ?, ?, 'release', ?, ?)`
        ).bind(crypto.randomUUID(), dispute.worker_account_id, dispute.contract_id, releaseId, releaseCfa, now, now));
      }
    } else if (dispute.plan === 'upfront_locked') {
      statements.push(env.DB.prepare(
        `DELETE FROM escrow_credits WHERE contract_id = ? AND account_id = ? AND kind = 'locked'`
      ).bind(dispute.contract_id, dispute.worker_account_id));
    }

    statements.push(env.DB.prepare(
      `UPDATE escrow_contracts
          SET released_cfa = released_cfa + ?, status = ?, updated_at = ?
        WHERE id = ?`
    ).bind(releaseCfa, fullyReleased ? 'released' : 'cancelled', now, dispute.contract_id));

    statements.push(env.DB.prepare(
      `UPDATE escrow_disputes
          SET status = 'resolved', release_cfa = ?, resolved_at = ?, resolved_by_account_id = ?
        WHERE id = ? AND status = 'open'`
    ).bind(releaseCfa, now, session.account_id, disputeId));

    await env.DB.batch(statements);

    const refundedCfa = remaining - releaseCfa;
    for (const target of [
      { id: dispute.worker_app_user_id, text: releaseCfa > 0 ? `released ${releaseCfa.toLocaleString()} CFA to you from disputed escrow "${dispute.title}".` : `refunded the full disputed escrow "${dispute.title}" to the client.` },
      { id: dispute.client_app_user_id, text: `resolved dispute on escrow "${dispute.title}": ${releaseCfa.toLocaleString()} CFA to the provider, ${refundedCfa.toLocaleString()} CFA refunded to you.` }
    ]) {
      await notifyUser(env, target.id, {
        title: 'JudmiSpark Admin',
        senderName: 'JudmiSpark Admin',
        preview: target.text,
        body: target.text,
        fullBody: `Admin dispute resolution for "${dispute.title}": ${target.text}`,
        conversationId: dispute.contract_id,
        tag: `escrow-${dispute.contract_id}`,
        type: 'escrow_update',
        url: '/?tab=wallet'
      }).catch(() => undefined);
    }

    return json({ ok: true, releaseCfa, refundedCfa });
  } catch {
    return json({ error: 'Unable to resolve this dispute.' }, 503);
  }
}
