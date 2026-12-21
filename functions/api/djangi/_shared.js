// Shared helpers for Djangi endpoints: auth, membership, spendable balance,
// lazy evaluation of scheduled transitions, notifications and audit logging.
import { getWalletSession, json, readJson } from '../wallet/auth/_shared.js';
import { notifyUser } from '../push/_webpush.js';

export function djangiJson(body, status = 200) {
  return json(body, status);
}

export async function requireSession(request, env, needOrigin = false) {
  if (needOrigin && !request.headers.get('Origin')) return { error: json({ error: 'Origin required.' }, 403) };
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return { error: json({ error: 'Sign in to use Djangi.' }, 401) };
  return { session };
}

export async function getGroup(env, groupId) {
  return env.DB.prepare('SELECT * FROM djangi_groups WHERE id = ?').bind(groupId).first().catch(() => null);
}

export async function getMembership(env, groupId, appUserId) {
  return env.DB.prepare(
    'SELECT * FROM djangi_members WHERE group_id = ? AND app_user_id = ?'
  ).bind(groupId, appUserId).first().catch(() => null);
}

export async function isAdminOrMember(env, group, appUserId) {
  if (!group) return false;
  if (group.admin_app_user_id === appUserId) return true;
  const m = await getMembership(env, group.id, appUserId);
  return Boolean(m && (m.status === 'active' || m.status === 'pending_approval'));
}

export async function activeMembers(env, groupId) {
  const res = await env.DB.prepare(
    "SELECT * FROM djangi_members WHERE group_id = ? AND status = 'active' ORDER BY payout_position ASC, joined_at ASC"
  ).bind(groupId).all().catch(() => ({ results: [] }));
  return res.results || [];
}

// Spendable CFA using the same formula as wallet/transfer.js, minus all Djangi
// contribution holds for this member, so committed contributions can't be spent.
export async function djangiSpendableCfa(env, accountId) {
  const [ledger, transfers, payouts, escrowCredits, escrowHeld, djangiHeld] = await Promise.all([
    env.DB.prepare("SELECT COALESCE(SUM(amount_cfa),0) AS v FROM wallet_ledger WHERE account_id = ? AND entry_type='TOPUP'").bind(accountId).first().catch(() => null),
    env.DB.prepare(`SELECT COALESCE(SUM(CASE WHEN recipient_account_id=? THEN amount_cfa ELSE 0 END),0) AS received,
      COALESCE(SUM(CASE WHEN sender_account_id=? THEN amount_cfa ELSE 0 END),0) AS sent
      FROM wallet_transfers WHERE sender_account_id=? OR recipient_account_id=?`).bind(accountId, accountId, accountId, accountId).first().catch(() => null),
    env.DB.prepare("SELECT COALESCE(SUM(amount_cfa),0) AS v FROM fapshi_payouts WHERE account_id=? AND status NOT IN ('FAILED','CREATE_FAILED')").bind(accountId).first().catch(() => null),
    env.DB.prepare("SELECT COALESCE(SUM(amount_cfa),0) AS v FROM escrow_credits WHERE account_id=? AND kind='release'").bind(accountId).first().catch(() => null),
    env.DB.prepare("SELECT COALESCE(SUM(total_cfa-released_cfa),0) AS v FROM escrow_contracts WHERE client_account_id=? AND status IN ('active','partially_released')").bind(accountId).first().catch(() => null),
    env.DB.prepare("SELECT COALESCE(SUM(amount_cfa),0) AS v FROM djangi_transactions WHERE app_user_id=? AND direction='debit'").bind(accountId).first().catch(() => null)
  ]);
  const n = (x) => Number(x?.v || 0);
  return Math.max(0,
    n(ledger) + n(escrowCredits) + Number(transfers?.received || 0) - Number(transfers?.sent || 0)
    - n(payouts) - n(escrowHeld) - n(djangiHeld)
  );
}

export async function notifyMembers(env, group, userIds, { title, body, type = 'djangi', tag }) {
  const ids = [...new Set(userIds.filter(Boolean))];
  await Promise.all(ids.map((uid) => notifyUser(env, uid, {
    title,
    senderName: 'JudmiSpark Djangi',
    preview: body,
    body,
    fullBody: body,
    conversationId: `group_${group.id}`,
    tag: tag || `group-${group.id}`,
    type,
    source: 'Djangi',
    url: `/?group=${encodeURIComponent(group.share_code)}`
  }).catch(() => undefined)));
}

export async function audit(env, groupId, actorId, action, detail) {
  try {
    await env.DB.prepare(
      `INSERT INTO djangi_audit_logs (id, group_id, actor_app_user_id, action, detail, created_at)
       VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING`
    ).bind(crypto.randomUUID(), groupId, actorId, action, String(detail || '').slice(0, 1000), new Date().toISOString()).run();
  } catch { /* audit is best-effort but always attempted */ }
}

function intervalDate(start, frequency, index) {
  const d = new Date(start);
  if (frequency === 'daily') d.setDate(d.getDate() + index);
  else if (frequency === 'weekly') d.setDate(d.getDate() + index * 7);
  else d.setMonth(d.getMonth() + index);
  return d.toISOString();
}

// Lazy evaluation: build/update schedules, mark missed intervals, apply
// penalties for personal contracts, detect target completion. Called on reads
// and writes so no cron is required (mirrors escrow sweepAutoEscrow).
export async function evaluateGroup(env, group) {
  if (!group || group.status === 'completed' || group.status === 'terminated') return group;
  const now = Date.now();
  const frequency = group.frequency;
  const startMs = new Date(group.start_date).getTime();
  if (!Number.isFinite(startMs) || now < startMs) return group;
  const elapsedIntervals = Math.max(0, Math.floor((now - startMs) / (
    frequency === 'daily' ? 86400000 : frequency === 'weekly' ? 7 * 86400000 : 30 * 86400000
  )));

  // Ensure schedule rows exist for each elapsed interval (cap at 240).
  const total = Math.min(elapsedIntervals, 240);
  for (let round = 1; round <= total; round++) {
    const due = intervalDate(group.start_date, frequency, round - 1);
    await env.DB.prepare(
      `INSERT INTO djangi_schedules (id, group_id, round, due_date, status, created_at)
       VALUES (?, ?, ?, ?, 'pending', ?) ON CONFLICT(group_id, round) DO NOTHING`
    ).bind(`sch_${group.id}_${round}`, group.id, round, due, due).run().catch(() => undefined);
  }

  if (group.type === 'rotational' && group.payout_arrangement === 'random' && group.current_round === 0 && activeMembers) {
    const members = await activeMembers(env, group.id);
    if (members.length >= 2) {
      const order = members.map((m) => m.app_user_id).sort(() => Math.random() - 0.5);
      for (let i = 0; i < order.length; i++) {
        await env.DB.prepare('UPDATE djangi_members SET payout_position=? WHERE group_id=? AND app_user_id=?')
          .bind(i + 1, group.id, order[i]).run().catch(() => undefined);
      }
    }
  }

  // Target savings: detect completion.
  if (group.type === 'target' && group.target_cfa) {
    const sum = await env.DB.prepare(
      "SELECT COALESCE(SUM(amount_cfa),0) AS v FROM djangi_contributions WHERE group_id=? AND status='verified'"
    ).bind(group.id).first().catch(() => null);
    if (Number(sum?.v || 0) >= group.target_cfa && group.status !== 'completed') {
      await env.DB.prepare("UPDATE djangi_groups SET status='completed', updated_at=? WHERE id=?")
        .bind(new Date().toISOString(), group.id).run().catch(() => undefined);
      group.status = 'completed';
      const members = await activeMembers(env, group.id);
      await notifyMembers(env, group, members.map((m) => m.app_user_id), {
        title: 'Djangi target reached', body: `Group "${group.name}" reached its savings target.`, type: 'djangi_payout'
      });
    }
  }
  return group;
}

export async function evaluatePersonalContract(env, c) {
  if (!c || c.status !== 'active') return c;
  const now = Date.now();
  const startMs = new Date(c.start_date).getTime();
  if (!Number.isFinite(startMs) || now < startMs) return c;
  const step = c.frequency === 'daily' ? 86400000 : c.frequency === 'weekly' ? 7 * 86400000 : 30 * 86400000;
  const elapsed = Math.floor((now - startMs) / step);
  if (elapsed <= c.completed_intervals) return c;
  // Mark missed intervals and apply 25% penalty for each missed one.
  const missed = elapsed - c.completed_intervals;
  const penalty = Math.round(c.contribution_cfa * 0.25) * missed;
  await env.DB.prepare(
    `UPDATE djangi_contracts SET missed_intervals=missed_intervals+?, penalty_cfa=penalty_cfa+? WHERE id=?`
  ).bind(missed, penalty, c.id).run().catch(() => undefined);
  // Two consecutive below-amount intervals => terminate with 30% penalty.
  if (c.missed_intervals + missed >= 2) {
    const termination = Math.round(c.saved_cfa * 0.30);
    await env.DB.prepare(
      `UPDATE djangi_contracts SET status='terminated', penalty_cfa=penalty_cfa+? WHERE id=?`
    ).bind(termination, c.id).run().catch(() => undefined);
    c.status = 'terminated';
  }
  return c;
}

export function parseBody(parsed) {
  if (parsed.error) return { error: json({ error: parsed.error }, 400) };
  return { body: parsed.value || {} };
}

export { readJson };
