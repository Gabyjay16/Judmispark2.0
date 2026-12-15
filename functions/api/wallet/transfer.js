import { getWalletSession, isSameOrigin, json, readJson } from './auth/_shared.js';

const REQUEST_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MIN_TRANSFER_CFA = 100;
const MAX_TRANSFER_CFA = 5_000_000;

function parseProfile(raw) {
  try {
    return JSON.parse(raw || '{}');
  } catch {
    return {};
  }
}

async function resolveRecipient(env, recipientId, recipientQuery) {
  const cleanId = typeof recipientId === 'string' ? recipientId.trim() : '';
  if (cleanId) {
    const byId = await env.DB.prepare(
      `SELECT account_id, app_user_id, wallet_id, profile_json
         FROM wallet_auth_users
        WHERE app_user_id = ?
        LIMIT 1`
    ).bind(cleanId).first();
    if (byId) return byId;
  }

  const rawQuery = typeof recipientQuery === 'string' ? recipientQuery.trim() : '';
  if (!rawQuery) return null;

  const clean = rawQuery.replace(/^@/, '').trim();
  const digits = rawQuery.replace(/\D/g, '');

  const byDirectField = await env.DB.prepare(
    `SELECT account_id, app_user_id, wallet_id, profile_json
       FROM wallet_auth_users
      WHERE lower(wallet_id) = lower(?)
         OR lower(username) = lower(?)
         OR lower(email) = lower(?)
         OR (? <> '' AND phone_number = ?)
      LIMIT 1`
  ).bind(rawQuery, clean, clean, digits, digits).first();
  if (byDirectField) return byDirectField;

  const candidates = await env.DB.prepare(
    `SELECT account_id, app_user_id, wallet_id, profile_json
       FROM wallet_auth_users
      ORDER BY created_at DESC
      LIMIT 500`
  ).all();
  const needle = clean.toLowerCase();
  const matches = (candidates?.results || []).filter((row) => {
    const p = parseProfile(row.profile_json);
    const dname = String(p?.displayName || '').trim().toLowerCase();
    const fname = String(p?.fullName || '').trim().toLowerCase();
    return (dname && dname === needle) || (fname && fname === needle);
  });
  return matches.length === 1 ? matches[0] : null;
}

async function computeBalanceCfa(env, accountId) {
  const [ledgerTotals, transferTotals] = await Promise.all([
    env.DB.prepare(
      `SELECT COALESCE(SUM(amount_cfa), 0) AS topups_cfa
         FROM wallet_ledger
        WHERE account_id = ? AND entry_type = 'TOPUP'`
    ).bind(accountId).first(),
    env.DB.prepare(
      `SELECT COALESCE(SUM(CASE WHEN recipient_account_id = ? THEN amount_cfa ELSE 0 END), 0) AS received_cfa,
              COALESCE(SUM(CASE WHEN sender_account_id = ? THEN amount_cfa ELSE 0 END), 0) AS sent_cfa
         FROM wallet_transfers
        WHERE sender_account_id = ? OR recipient_account_id = ?`
    ).bind(accountId, accountId, accountId, accountId).first()
  ]);

  let payoutHeld = 0;
  try {
    const payoutTotals = await env.DB.prepare(
      `SELECT COALESCE(SUM(amount_cfa), 0) AS payout_held_cfa
         FROM fapshi_payouts
        WHERE account_id = ? AND status NOT IN ('FAILED', 'CREATE_FAILED')`
    ).bind(accountId).first();
    payoutHeld = Number(payoutTotals?.payout_held_cfa || 0);
  } catch {
    // Keep transfers working when the payouts table has not been migrated yet.
  }

  let escrowCredits = 0;
  let escrowHeld = 0;
  try {
    const [creditTotals, heldTotals] = await Promise.all([
      env.DB.prepare(
        `SELECT COALESCE(SUM(amount_cfa), 0) AS credits_cfa
           FROM escrow_credits WHERE account_id = ? AND kind = 'release'`
      ).bind(accountId).first(),
      env.DB.prepare(
        `SELECT COALESCE(SUM(total_cfa - released_cfa), 0) AS held_cfa
           FROM escrow_contracts
          WHERE client_account_id = ? AND status IN ('active', 'partially_released')`
      ).bind(accountId).first()
    ]);
    escrowCredits = Number(creditTotals?.credits_cfa || 0);
    escrowHeld = Number(heldTotals?.held_cfa || 0);
  } catch {
    // Keep transfers working when escrow tables have not been migrated yet.
  }

  const topups = Number(ledgerTotals?.topups_cfa || 0);
  const received = Number(transferTotals?.received_cfa || 0);
  const sent = Number(transferTotals?.sent_cfa || 0);
  return Math.max(0, topups + escrowCredits + received - sent - payoutHeld - escrowHeld);
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }

  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Please sign in to send money or gifts.' }, 401);

  const parsed = await readJson(request);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const body = parsed.value || {};

  const amountCfa = Number(body.amountCfa);
  const kind = body.kind === 'GIFT' ? 'GIFT' : 'TRANSFER';
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 240) : '';
  const requestId = typeof body.requestId === 'string' ? body.requestId.trim() : '';

  if (!Number.isSafeInteger(amountCfa) || amountCfa < MIN_TRANSFER_CFA || amountCfa > MAX_TRANSFER_CFA) {
    return json({ error: `Amount must be between ${MIN_TRANSFER_CFA} and ${MAX_TRANSFER_CFA.toLocaleString()} CFA.` }, 400);
  }
  if (!REQUEST_ID_PATTERN.test(requestId)) {
    return json({ error: 'Invalid transfer request reference.' }, 400);
  }

  try {
    const existing = await env.DB.prepare(
      `SELECT id, kind, amount_cfa, recipient_app_user_id, recipient_wallet_id, note, created_at
         FROM wallet_transfers
        WHERE sender_account_id = ? AND client_request_id = ?
        LIMIT 1`
    ).bind(session.account_id, requestId).first();

    if (existing) {
      const balanceCfa = await computeBalanceCfa(env, session.account_id);
      return json({
        alreadyProcessed: true,
        balanceCfa,
        transfer: {
          id: existing.id,
          kind: existing.kind,
          amountCfa: Number(existing.amount_cfa),
          recipientId: existing.recipient_app_user_id,
          recipientWalletId: existing.recipient_wallet_id,
          note: existing.note || '',
          createdAt: existing.created_at
        }
      });
    }

    const recipient = await resolveRecipient(env, body.recipientId, body.recipientQuery);
    if (!recipient) {
      return json({ error: 'Recipient not found. Check their @username, Wallet ID, email, or phone.' }, 404);
    }
    if (recipient.account_id === session.account_id) {
      return json({ error: 'You cannot send money or gifts to yourself.' }, 400);
    }

    const transferId = `tx_${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    const insertResult = await env.DB.prepare(
      `INSERT INTO wallet_transfers (
         id, sender_account_id, sender_app_user_id, sender_wallet_id,
         recipient_account_id, recipient_app_user_id, recipient_wallet_id,
         kind, amount_cfa, client_request_id, note, created_at
       )
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
       WHERE (
         COALESCE((SELECT SUM(amount_cfa) FROM wallet_ledger WHERE account_id = ? AND entry_type = 'TOPUP'), 0)
         + COALESCE((SELECT SUM(amount_cfa) FROM escrow_credits WHERE account_id = ? AND kind = 'release'), 0)
         + COALESCE((SELECT SUM(amount_cfa) FROM wallet_transfers WHERE recipient_account_id = ?), 0)
         - COALESCE((SELECT SUM(amount_cfa) FROM wallet_transfers WHERE sender_account_id = ?), 0)
         - COALESCE((SELECT SUM(amount_cfa) FROM fapshi_payouts WHERE account_id = ? AND status NOT IN ('FAILED', 'CREATE_FAILED')), 0)
         - COALESCE((SELECT SUM(total_cfa - released_cfa) FROM escrow_contracts WHERE client_account_id = ? AND status IN ('active', 'partially_released')), 0)
       ) >= ?`
    ).bind(
      transferId,
      session.account_id,
      session.app_user_id,
      session.wallet_id,
      recipient.account_id,
      recipient.app_user_id,
      recipient.wallet_id,
      kind,
      amountCfa,
      requestId,
      note,
      now,
      session.account_id,
      session.account_id,
      session.account_id,
      session.account_id,
      session.account_id,
      session.account_id,
      amountCfa
    ).run();

    if (Number(insertResult?.meta?.changes || 0) === 0) {
      return json({ error: 'Insufficient wallet balance.' }, 400);
    }

    const recipientProfile = parseProfile(recipient.profile_json);
    const balanceCfa = await computeBalanceCfa(env, session.account_id);

    return json({
      balanceCfa,
      transfer: {
        id: transferId,
        kind,
        direction: 'out',
        amountCfa,
        senderId: session.app_user_id,
        senderWalletId: session.wallet_id,
        recipientId: recipient.app_user_id,
        recipientWalletId: recipient.wallet_id,
        recipientName: recipientProfile?.displayName || recipientProfile?.fullName || recipient.wallet_id,
        note,
        createdAt: now
      }
    }, 201);
  } catch {
    return json({ error: 'Unable to complete transfer right now. Please try again.' }, 503);
  }
}
