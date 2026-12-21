// Djangi group management. All identity is derived from the wallet session;
// membership is verified from D1 on every operation.
import {
  djangiJson, requireSession, getGroup, getMembership, isAdminOrMember,
  activeMembers, djangiSpendableCfa, notifyMembers, audit, evaluateGroup,
  parseBody, readJson
} from './_shared.js';

const FREQ = new Set(['daily', 'weekly', 'monthly']);
const STATUSES = new Set(['draft','recruiting','awaiting_approval','ready','active','payment_pending','payout_pending','completed','suspended','terminated']);

function makeShareCode() {
  return `DJI-${crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()}`;
}

export async function onRequestGet({ request, env, params }) {
  const { error, session } = await requireSession(request, env);
  if (error) return error;
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const id = params?.id || '';

  try {
    // Public-ish read by share code for guests/invite preview (minimal fields).
    if (code) {
      const g = await env.DB.prepare('SELECT * FROM djangi_groups WHERE share_code = ?').bind(code.slice(0, 40)).first().catch(() => null);
      if (!g) return djangiJson({ error: 'Group not found.' }, 404);
      await evaluateGroup(env, g);
      const members = await env.DB.prepare(
        "SELECT app_user_id, status, payout_position, total_contributed_cfa FROM djangi_members WHERE group_id=? AND status IN ('active','pending_approval') ORDER BY payout_position ASC"
      ).bind(g.id).all().catch(() => ({ results: [] }));
      return djangiJson({
        group: {
          id: g.id, shareCode: g.share_code, type: g.type, name: g.name, description: g.description,
          imageUrl: g.image_url || '', adminName: g.admin_name || '', contributionCfa: g.contribution_cfa,
          frequency: g.frequency, maxMembers: g.max_members, startDate: g.start_date,
          maturityDate: g.maturity_date, status: g.status, targetCfa: g.target_cfa || 0,
          rounds: g.rounds || 0, rules: g.rules, currentRound: g.current_round,
          totalCollectedCfa: g.total_collected_cfa, members: members.results || []
        }
      });
    }

    if (id) {
      const g = await getGroup(env, id);
      if (!g) return djangiJson({ error: 'Group not found.' }, 404);
      if (!(await isAdminOrMember(env, g, session.app_user_id))) return djangiJson({ error: 'Not a member of this group.' }, 403);
      const evaluated = await evaluateGroup(env, g);
      const [members, contributions, schedules, payouts, ledger, approvals, auditRows] = await Promise.all([
        env.DB.prepare('SELECT * FROM djangi_members WHERE group_id=? ORDER BY payout_position ASC, joined_at ASC').bind(id).all().catch(() => ({ results: [] })),
        env.DB.prepare("SELECT * FROM djangi_contributions WHERE group_id=? AND status='verified' ORDER BY created_at DESC LIMIT 200").bind(id).all().catch(() => ({ results: [] })),
        env.DB.prepare('SELECT * FROM djangi_schedules WHERE group_id=? ORDER BY round ASC LIMIT 240').bind(id).all().catch(() => ({ results: [] })),
        env.DB.prepare('SELECT * FROM djangi_payouts WHERE group_id=? ORDER BY created_at DESC LIMIT 100').bind(id).all().catch(() => ({ results: [] })),
        env.DB.prepare('SELECT * FROM djangi_transactions WHERE group_id=? ORDER BY created_at DESC LIMIT 200').bind(id).all().catch(() => ({ results: [] })),
        env.DB.prepare('SELECT * FROM djangi_approvals WHERE group_id=? ORDER BY created_at DESC LIMIT 200').bind(id).all().catch(() => ({ results: [] })),
        env.DB.prepare('SELECT * FROM djangi_audit_logs WHERE group_id=? ORDER BY created_at DESC LIMIT 100').bind(id).all().catch(() => ({ results: [] }))
      ]);
      return djangiJson({
        group: {
          ...evaluated,
          contributionCfa: evaluated.contribution_cfa, frequency: evaluated.frequency,
          adminId: evaluated.admin_app_user_id, shareCode: evaluated.share_code,
          targetCfa: evaluated.target_cfa, payoutArrangement: evaluated.payout_arrangement,
          totalCollectedCfa: evaluated.total_collected_cfa, contractVersion: evaluated.contract_version,
          members: members.results || []
        },
        contributions: contributions.results || [], schedules: schedules.results || [],
        payouts: payouts.results || [], ledger: ledger.results || [],
        approvals: approvals.results || [], audit: auditRows.results || []
      });
    }

    const mine = await env.DB.prepare(
      `SELECT g.* FROM djangi_groups g
        WHERE g.admin_app_user_id = ?
           OR EXISTS (SELECT 1 FROM djangi_members m WHERE m.group_id=g.id AND m.app_user_id=?)
        ORDER BY g.created_at DESC LIMIT 100`
    ).bind(session.app_user_id, session.app_user_id).all().catch(() => ({ results: [] }));
    const groups = [];
    for (const g of mine.results || []) {
      const evaluated = await evaluateGroup(env, g);
      groups.push({
        ...evaluated, contributionCfa: evaluated.contribution_cfa, adminId: evaluated.admin_app_user_id,
        shareCode: evaluated.share_code, targetCfa: evaluated.target_cfa,
        totalCollectedCfa: evaluated.total_collected_cfa
      });
    }
    return djangiJson({ groups });
  } catch {
    return djangiJson({ error: 'Djangi data is temporarily unavailable.' }, 503);
  }
}

export async function onRequestPost({ request, env, params }) {
  if (!request.headers.get('Origin')) return djangiJson({ error: 'Origin required.' }, 403);
  const { error, session } = await requireSession(request, env);
  if (error) return error;
  const parsed = await readJson(request, 32_768);
  const p = parseBody(parsed);
  if (p.error) return p.error;
  const body = p.body;
  const action = String(body.action || '');
  const me = session.app_user_id;

  try {
    if (action === 'create') {
      const type = body.type === 'target' ? 'target' : 'rotational';
      const name = String(body.name || '').trim().slice(0, 120);
      const contribution = Math.round(Number(body.contributionCfa) || 0);
      const frequency = FREQ.has(body.frequency) ? body.frequency : 'monthly';
      const maxMembers = Math.min(100, Math.max(2, Math.round(Number(body.maxMembers) || 10)));
      const startDate = typeof body.startDate === 'string' ? body.startDate : new Date().toISOString();
      const maturityDate = typeof body.maturityDate === 'string' ? body.maturityDate : new Date(Date.now() + 90 * 86400000).toISOString();
      if (!name || contribution < 100) return djangiJson({ error: 'Provide a group name and a contribution of at least 100 CFA.' }, 400);
      const id = `djg_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
      const code = makeShareCode();
      const now = new Date().toISOString();
      await env.DB.prepare(
        `INSERT INTO djangi_groups (id, share_code, type, name, description, image_url, admin_app_user_id,
          contribution_cfa, frequency, max_members, start_date, maturity_date, status, target_cfa, rounds,
          payout_arrangement, distribution, contribution_arrangement, rules, penalty_conditions, contract_version, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'recruiting', ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
      ).bind(
        id, code, type, name, String(body.description || '').slice(0, 1000), typeof body.imageUrl === 'string' ? body.imageUrl.slice(0, 2048) : null,
        me, contribution, frequency, maxMembers, startDate, maturityDate,
        type === 'target' ? Math.round(Number(body.targetCfa) || 0) : null,
        type === 'rotational' ? Math.round(Number(body.rounds) || maxMembers) : null,
        type === 'rotational' ? (['random','manual','agreed'].includes(body.payoutArrangement) ? body.payoutArrangement : 'random') : null,
        type === 'target' ? (['equal','pro_rata','predetermined'].includes(body.distribution) ? body.distribution : 'equal') : null,
        ['equal','different'].includes(body.contributionArrangement) ? body.contributionArrangement : 'equal',
        String(body.rules || '').slice(0, 2000), String(body.penaltyConditions || '').slice(0, 2000), now, now
      ).run();
      await env.DB.prepare(
        `INSERT INTO djangi_members (id, group_id, app_user_id, status, payout_position, contract_accepted, joined_at)
         VALUES (?, ?, ?, 'active', 1, 1, ?)`
      ).bind(`djm_${crypto.randomUUID().replace(/-/g, '')}`, id, me, now).run();
      await audit(env, id, me, 'group_created', `${type} group "${name}" created`);
      return djangiJson({ ok: true, groupId: id, shareCode: code }, 201);
    }

    const groupId = String(body.groupId || params?.id || '');
    const group = await getGroup(env, groupId);
    if (!group) return djangiJson({ error: 'Group not found.' }, 404);
    const membership = await getMembership(env, groupId, me);

    if (action === 'invite') {
      if (group.admin_app_user_id !== me) return djangiJson({ error: 'Only the administrator can invite.' }, 403);
      const username = String(body.username || '').trim().slice(0, 60).replace(/^@/, '');
      const phone = String(body.phone || '').trim().slice(0, 30);
      if (!username && !phone) return djangiJson({ error: 'Provide a username or phone number.' }, 400);
      const token = crypto.randomUUID().replace(/-/g, '');
      await env.DB.prepare(
        `INSERT INTO djangi_invitations (id, group_id, token, inviter_app_user_id, invitee_username, invitee_phone, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`
      ).bind(`dji_${token.slice(0, 16)}`, groupId, token, me, username || null, phone || null, new Date().toISOString()).run();
      await audit(env, groupId, me, 'member_invited', username || phone);
      return djangiJson({ ok: true, token, link: `/?group=${group.share_code}&invite=${token}` });
    }

    if (action === 'accept_invite') {
      const token = String(body.token || '').slice(0, 80);
      const inv = await env.DB.prepare('SELECT * FROM djangi_invitations WHERE token = ?').bind(token).first().catch(() => null);
      if (!inv || inv.group_id !== groupId) return djangiJson({ error: 'Invitation not found.' }, 404);
      if (inv.status !== 'pending') return djangiJson({ error: 'Invitation already handled.' }, 400);
      if (!body.acceptContract) return djangiJson({ error: 'You must accept the group contract to join.' }, 400);
      const count = await env.DB.prepare("SELECT COUNT(*) AS c FROM djangi_members WHERE group_id=? AND status='active'").bind(groupId).first().catch(() => null);
      if (Number(count?.c || 0) >= group.max_members) return djangiJson({ error: 'Group is full.' }, 400);
      await env.DB.prepare("UPDATE djangi_invitations SET status='accepted' WHERE id=?").bind(inv.id).run();
      await env.DB.prepare(
        `INSERT INTO djangi_members (id, group_id, app_user_id, status, payout_position, contract_accepted, contract_version, accepted_at, joined_at)
         VALUES (?, ?, ?, 'active', 0, 1, ?, ?, ?)
         ON CONFLICT(group_id, app_user_id) DO UPDATE SET status='active', contract_accepted=1, contract_version=excluded.contract_version, accepted_at=excluded.accepted_at`
      ).bind(`djm_${crypto.randomUUID().replace(/-/g, '')}`, groupId, me, group.contract_version, new Date().toISOString(), new Date().toISOString()).run();
      await audit(env, groupId, me, 'member_joined', 'accepted contract');
      await notifyMembers(env, group, [group.admin_app_user_id], { title: 'New Djangi member', body: 'A member accepted your group invitation.', type: 'djangi' });
      return djangiJson({ ok: true });
    }

    if (action === 'decline_invite') {
      const token = String(body.token || '').slice(0, 80);
      await env.DB.prepare("UPDATE djangi_invitations SET status='declined' WHERE token=? AND status='pending'").bind(token).run();
      return djangiJson({ ok: true });
    }

    if (action === 'activate') {
      if (group.admin_app_user_id !== me) return djangiJson({ error: 'Only the administrator can activate.' }, 403);
      const members = await activeMembers(env, groupId);
      if (members.length < 2) return djangiJson({ error: 'At least two active members are required.' }, 400);
      const unaccepted = await env.DB.prepare(
        'SELECT COUNT(*) AS c FROM djangi_members WHERE group_id=? AND contract_accepted=0'
      ).bind(groupId).first().catch(() => null);
      if (Number(unaccepted?.c || 0) > 0) return djangiJson({ error: 'All members must accept the contract first.' }, 400);
      if (group.type === 'rotational') {
        const order = members.map((m) => m.app_user_id);
        if (group.payout_arrangement !== 'manual') order.sort(() => Math.random() - 0.5);
        for (let i = 0; i < order.length; i++) {
          await env.DB.prepare('UPDATE djangi_members SET payout_position=? WHERE group_id=? AND app_user_id=?').bind(i + 1, groupId, order[i]).run();
        }
      }
      await env.DB.prepare("UPDATE djangi_groups SET status='active', updated_at=? WHERE id=?").bind(new Date().toISOString(), groupId).run();
      await audit(env, groupId, me, 'group_activated', '');
      await notifyMembers(env, group, members.map((m) => m.app_user_id), { title: 'Djangi group active', body: `Group "${group.name}" is now active.`, type: 'djangi' });
      return djangiJson({ ok: true });
    }

    if (action === 'contribute') {
      if (!membership || membership.status !== 'active') return djangiJson({ error: 'You are not an active member.' }, 403);
      if (!['active','payment_pending'].includes(group.status)) return djangiJson({ error: 'Group is not accepting contributions.' }, 400);
      const amount = Math.round(Number(body.amountCfa) || group.contribution_cfa);
      if (amount < 100) return djangiJson({ error: 'Minimum contribution is 100 CFA.' }, 400);
      const requestId = String(body.requestId || '');
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) {
        return djangiJson({ error: 'Valid requestId required.' }, 400);
      }
      const existing = await env.DB.prepare('SELECT id FROM djangi_contributions WHERE app_user_id=? AND client_request_id=?').bind(me, requestId).first().catch(() => null);
      if (existing) return djangiJson({ ok: true, alreadyProcessed: true });
      const spendable = await djangiSpendableCfa(env, session.account_id);
      if (spendable < amount) return djangiJson({ error: 'Insufficient available wallet balance.' }, 400);
      const now = new Date().toISOString();
      const interval = Math.max(1, Number(body.interval) || 1);
      const id = `djc_${crypto.randomUUID().replace(/-/g, '')}`;
      const refs = [`djcontrib:${id}`, `djhold:${id}`];
      await env.DB.batch([
        env.DB.prepare("INSERT INTO djangi_contributions (id, group_id, app_user_id, amount_cfa, interval, status, client_request_id, created_at) VALUES (?,?,?,?,?,'verified',?,?)")
          .bind(id, groupId, me, amount, interval, requestId, now),
        env.DB.prepare("INSERT INTO djangi_transactions (id, group_id, app_user_id, direction, amount_cfa, reason, reference, created_at) VALUES (?,?,?,?,?,?,?,?)")
          .bind(`djt_d_${id}`, groupId, me, 'debit', amount, 'Djangi contribution', refs[0], now),
        env.DB.prepare("UPDATE djangi_groups SET total_collected_cfa = total_collected_cfa + ?, updated_at=? WHERE id=?").bind(amount, now, groupId)
      ]);
      await audit(env, groupId, me, 'contribution', `${amount} CFA interval ${interval}`);
      const memberIds = (await activeMembers(env, groupId)).map((m) => m.app_user_id);
      await notifyMembers(env, group, memberIds, { title: 'Djangi contribution received', body: `${session.user?.displayName || 'A member'} contributed ${amount} CFA to "${group.name}".`, type: 'djangi_contribution' });
      await evaluateGroup(env, group);
      return djangiJson({ ok: true, contributionId: id }, 201);
    }

    if (action === 'payout') {
      if (group.admin_app_user_id !== me) return djangiJson({ error: 'Only the administrator can initiate payouts.' }, 403);
      const round = Math.max(1, Math.round(Number(body.round) || group.current_round + 1));
      const schedule = await env.DB.prepare('SELECT * FROM djangi_schedules WHERE group_id=? AND round=?').bind(groupId, round).first().catch(() => null);
      const beneficiary = schedule?.beneficiary_app_user_id || String(body.beneficiaryId || '');
      if (!beneficiary) return djangiJson({ error: 'Select a beneficiary.' }, 400);
      const collected = Number(group.total_collected_cfa || 0);
      const amount = group.type === 'rotational'
        ? Math.round(collected / Math.max(1, (await activeMembers(env, groupId)).length))
        : Math.round(Number(body.amountCfa) || 0);
      if (amount < 100) return djangiJson({ error: 'No confirmed funds available for payout.' }, 400);
      const requestId = String(body.requestId || '');
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) {
        return djangiJson({ error: 'Valid requestId required.' }, 400);
      }
      const existing = await env.DB.prepare('SELECT id FROM djangi_payouts WHERE app_user_id=? AND client_request_id=?').bind(beneficiary, requestId).first().catch(() => null);
      if (existing) return djangiJson({ ok: true, alreadyProcessed: true });
      // Never pay out money that is not confirmed as collected.
      if (collected < amount) return djangiJson({ error: 'Contributions are not confirmed yet.' }, 400);
      const id = `djpo_${crypto.randomUUID().replace(/-/g, '')}`;
      const now = new Date().toISOString();
      await env.DB.batch([
        env.DB.prepare("INSERT INTO djangi_payouts (id, group_id, app_user_id, amount_cfa, round, status, client_request_id, created_at) VALUES (?,?,?,?,?,'processing',?,?)")
          .bind(id, groupId, beneficiary, amount, round, requestId, now),
        env.DB.prepare("INSERT INTO djangi_transactions (id, group_id, app_user_id, direction, amount_cfa, reason, reference, created_at) VALUES (?,?,?,?,?,?,?,?)")
          .bind(`djt_c_${id}`, groupId, beneficiary, 'credit', amount, 'Djangi payout', `djpayout:${id}`, now),
        env.DB.prepare("UPDATE djangi_groups SET total_collected_cfa = MAX(0, total_collected_cfa - ?), current_round=?, status='payout_pending', updated_at=? WHERE id=?")
          .bind(amount, round, now, groupId),
        env.DB.prepare("UPDATE djangi_schedules SET status='paid' WHERE group_id=? AND round=?").bind(groupId, round)
      ]);
      await audit(env, groupId, me, 'payout_initiated', `${amount} CFA to ${beneficiary} round ${round}`);
      await notifyMembers(env, group, [beneficiary], { title: 'Djangi payout sent', body: `Your payout of ${amount} CFA from "${group.name}" is being processed.`, type: 'djangi_payout' });
      await notifyMembers(env, group, (await activeMembers(env, groupId)).map((m) => m.app_user_id).filter((x) => x !== beneficiary), { title: 'Djangi payout round', body: `Round ${round} payout was initiated.`, type: 'djangi_payout' });
      return djangiJson({ ok: true, payoutId: id, amountCfa: amount, note: 'The money is sent to the beneficiary MoMo through the wallet payout flow; this records the allocation.' }, 201);
    }

    if (action === 'remind') {
      if (group.admin_app_user_id !== me) return djangiJson({ error: 'Only the administrator can send reminders.' }, 403);
      const members = await activeMembers(env, groupId);
      await notifyMembers(env, group, members.map((m) => m.app_user_id), { title: 'Djangi contribution reminder', body: `Please contribute ${group.contribution_cfa} CFA to "${group.name}".`, type: 'djangi' });
      await audit(env, groupId, me, 'reminder_sent', '');
      return djangiJson({ ok: true, sent: members.length });
    }

    if (action === 'suspend' || action === 'terminate') {
      const isAdminSession = session.user?.role === 'admin';
      if (!isAdminSession && group.admin_app_user_id !== me) return djangiJson({ error: 'Not authorized.' }, 403);
      const status = action === 'suspend' ? 'suspended' : 'terminated';
      await env.DB.prepare("UPDATE djangi_groups SET status=?, updated_at=? WHERE id=?").bind(status, new Date().toISOString(), groupId).run();
      await audit(env, groupId, me, action, String(body.reason || '').slice(0, 500));
      return djangiJson({ ok: true });
    }

    return djangiJson({ error: 'Unknown action.' }, 400);
  } catch {
    return djangiJson({ error: 'Could not complete this Djangi operation.' }, 503);
  }
}
