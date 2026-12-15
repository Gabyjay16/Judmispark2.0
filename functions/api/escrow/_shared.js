export const PLANS = new Set(['full_hold', 'split_30_70', 'upfront_locked']);
export const MIN_ESCROW_CFA = 500;
export const MAX_ESCROW_CFA = 5_000_000;
export const REQUEST_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function spendableSql() {
  return `(
    COALESCE((SELECT SUM(amount_cfa) FROM wallet_ledger WHERE account_id = ? AND entry_type = 'TOPUP'), 0)
    + COALESCE((SELECT SUM(amount_cfa) FROM escrow_credits WHERE account_id = ? AND kind = 'release'), 0)
    + COALESCE((SELECT SUM(amount_cfa) FROM wallet_transfers WHERE recipient_account_id = ?), 0)
    - COALESCE((SELECT SUM(amount_cfa) FROM wallet_transfers WHERE sender_account_id = ?), 0)
    - COALESCE((SELECT SUM(amount_cfa) FROM fapshi_payouts WHERE account_id = ? AND status NOT IN ('FAILED', 'CREATE_FAILED')), 0)
    - COALESCE((SELECT SUM(total_cfa - released_cfa) FROM escrow_contracts WHERE client_account_id = ? AND status IN ('active', 'partially_released')), 0)
  )`;
}

export const AUTO_RELEASE_AFTER_MS = 72 * 60 * 60 * 1000;
export const AUTO_REFUND_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

export function parseProfile(raw) {
  try {
    const parsed = JSON.parse(raw || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function contractReply(row, session) {
  const isClient = row.client_account_id === session.account_id;
  const otherProfile = parseProfile(isClient ? row.worker_profile_json : row.client_profile_json);
  const total = Number(row.total_cfa);
  const released = Number(row.released_cfa || 0);
  return {
    id: row.id,
    title: row.title,
    plan: row.plan,
    totalCfa: total,
    releasedCfa: released,
    lockedCfa: Math.max(0, total - released),
    status: row.status,
    role: isClient ? 'client' : 'worker',
    clientId: row.client_app_user_id,
    clientName: row.client_display_name || row.client_profile_name || 'Client',
    workerId: row.worker_app_user_id,
    workerName: row.worker_display_name || row.worker_profile_name || 'Worker',
    workerWalletId: row.worker_wallet_id,
    otherParty: {
      appUserId: isClient ? row.worker_app_user_id : row.client_app_user_id,
      name: otherProfile.displayName || otherProfile.fullName || (isClient ? row.worker_display_name : row.client_display_name) || 'Member',
      photo: otherProfile.profilePicture || '',
      walletId: isClient ? row.worker_wallet_id : row.client_wallet_id
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function parseMediaUrls(raw) {
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed.filter((v) => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export function escrowDeadlines(row, latestProof) {
  const remaining = Number(row.total_cfa) - Number(row.released_cfa || 0);
  let autoReleaseAt = null;
  let autoRefundAt = null;
  if (remaining > 0 && ['active', 'partially_released'].includes(row.status)) {
    if (latestProof?.kind === 'delivery' && latestProof.created_at) {
      autoReleaseAt = new Date(new Date(latestProof.created_at).getTime() + AUTO_RELEASE_AFTER_MS).toISOString();
    } else if (!latestProof && Number(row.released_cfa || 0) === 0) {
      autoRefundAt = new Date(new Date(row.created_at).getTime() + AUTO_REFUND_AFTER_MS).toISOString();
    }
  }
  return { autoReleaseAt, autoRefundAt };
}

// Lazy timer enforcement (Pages has no cron): run at the start of list/create/
// release calls. Auto-releases contracts whose delivery proof is 72h old with
// no client response, and auto-cancels untouched contracts after 7 days with
// no proof. Open disputes block both.
export async function sweepAutoEscrow(env) {
  const { notifyUser } = await import('../push/_webpush.js');
  const now = new Date();
  const nowIso = now.toISOString();

  const candidates = await env.DB.prepare(
    `SELECT c.id, c.client_account_id, c.client_app_user_id, c.worker_account_id, c.worker_app_user_id,
            c.title, c.plan, c.total_cfa, c.released_cfa, c.status, c.created_at,
            (SELECT kind FROM escrow_proofs p WHERE p.contract_id = c.id ORDER BY p.created_at DESC LIMIT 1) AS proof_kind,
            (SELECT created_at FROM escrow_proofs p WHERE p.contract_id = c.id ORDER BY p.created_at DESC LIMIT 1) AS proof_at
       FROM escrow_contracts c
      WHERE c.status IN ('active', 'partially_released')
        AND NOT EXISTS (SELECT 1 FROM escrow_disputes d WHERE d.contract_id = c.id AND d.status = 'open')
      LIMIT 50`
  ).all();

  for (const contract of candidates.results || []) {
    const remaining = Number(contract.total_cfa) - Number(contract.released_cfa || 0);
    if (remaining <= 0) continue;
    const proofAtMs = contract.proof_at ? new Date(contract.proof_at).getTime() : NaN;

    const dueAutoRelease =
      contract.proof_kind === 'delivery' &&
      Number.isFinite(proofAtMs) &&
      now.getTime() - proofAtMs >= AUTO_RELEASE_AFTER_MS;
    const dueAutoRefund =
      !contract.proof_kind &&
      Number(contract.released_cfa || 0) === 0 &&
      now.getTime() - new Date(contract.created_at).getTime() >= AUTO_REFUND_AFTER_MS;

    if (dueAutoRelease) {
      const updated = await env.DB.prepare(
        `UPDATE escrow_contracts SET released_cfa = total_cfa, status = 'released', updated_at = ?
          WHERE id = ? AND status IN ('active', 'partially_released')`
      ).bind(nowIso, contract.id).run();
      if (Number(updated?.meta?.changes || 0) === 0) continue;

      const releaseId = crypto.randomUUID();
      if (contract.plan === 'upfront_locked') {
        await env.DB.batch([
          env.DB.prepare(
            `INSERT INTO escrow_releases
             (id, contract_id, worker_account_id, released_by_account_id, amount_cfa, kind, client_request_id, created_at)
             VALUES (?, ?, ?, ?, ?, 'final', ?, ?)`
          ).bind(releaseId, contract.id, contract.worker_account_id, contract.client_account_id, remaining, `auto:${contract.id}`, nowIso),
          env.DB.prepare(
            `UPDATE escrow_credits SET kind = 'release', released_at = ?
              WHERE contract_id = ? AND account_id = ? AND kind = 'locked'`
          ).bind(nowIso, contract.id, contract.worker_account_id)
        ]);
      } else {
        await env.DB.batch([
          env.DB.prepare(
            `INSERT INTO escrow_releases
             (id, contract_id, worker_account_id, released_by_account_id, amount_cfa, kind, client_request_id, created_at)
             VALUES (?, ?, ?, ?, ?, 'final', ?, ?)`
          ).bind(releaseId, contract.id, contract.worker_account_id, contract.client_account_id, remaining, `auto:${contract.id}`, nowIso),
          env.DB.prepare(
            `INSERT INTO escrow_credits (id, account_id, contract_id, release_id, amount_cfa, kind, created_at, released_at)
             VALUES (?, ?, ?, ?, ?, 'release', ?, ?)`
          ).bind(crypto.randomUUID(), contract.worker_account_id, contract.id, releaseId, remaining, nowIso, nowIso)
        ]);
      }

      await notifyUser(env, contract.worker_app_user_id, {
        title: 'JudmiSpark Escrow',
        senderName: 'JudmiSpark Escrow',
        preview: `released ${remaining.toLocaleString()} CFA to you — the client did not respond within 72 hours of your delivery proof for "${contract.title}".`,
        body: `released ${remaining.toLocaleString()} CFA to you — the client did not respond within 72 hours of your delivery proof for "${contract.title}".`,
        fullBody: `Auto-release: ${remaining.toLocaleString()} CFA from escrow "${contract.title}".`,
        conversationId: contract.id,
        tag: `escrow-${contract.id}`,
        type: 'escrow_update',
        url: '/?tab=wallet'
      }).catch(() => undefined);
    } else if (dueAutoRefund) {
      const updated = await env.DB.prepare(
        `UPDATE escrow_contracts SET status = 'cancelled', updated_at = ?
          WHERE id = ? AND status IN ('active', 'partially_released') AND released_cfa = 0`
      ).bind(nowIso, contract.id).run();
      if (Number(updated?.meta?.changes || 0) === 0) continue;
      await env.DB.prepare(
        `DELETE FROM escrow_credits WHERE contract_id = ? AND kind = 'locked'`
      ).bind(contract.id).run();

      await notifyUser(env, contract.worker_app_user_id, {
        title: 'JudmiSpark Escrow',
        senderName: 'JudmiSpark Escrow',
        preview: `was auto-refunded to the client — no delivery proof was submitted within 7 days for "${contract.title}".`,
        body: `was auto-refunded to the client — no delivery proof was submitted within 7 days for "${contract.title}".`,
        fullBody: `Auto-refund: escrow "${contract.title}" was canceled after 7 days without delivery proof.`,
        conversationId: contract.id,
        tag: `escrow-${contract.id}`,
        type: 'escrow_update',
        url: '/?tab=wallet'
      }).catch(() => undefined);
      await notifyUser(env, contract.client_app_user_id, {
        title: 'JudmiSpark Escrow',
        senderName: 'JudmiSpark Escrow',
        preview: `was auto-refunded to your wallet — no delivery proof was submitted within 7 days for "${contract.title}".`,
        body: `was auto-refunded to your wallet — no delivery proof was submitted within 7 days for "${contract.title}".`,
        fullBody: `Auto-refund: escrow "${contract.title}" canceled after 7 days without delivery proof.`,
        conversationId: contract.id,
        tag: `escrow-${contract.id}`,
        type: 'escrow_update',
        url: '/?tab=wallet'
      }).catch(() => undefined);
    }
  }
}
