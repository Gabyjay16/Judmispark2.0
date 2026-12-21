// Personal Djangi contracts. Contribution, penalty, reimbursement and
// termination rules are enforced server-side on write and lazily on read.
import {
  djangiJson, requireSession, djangiSpendableCfa, evaluatePersonalContract,
  audit, parseBody, readJson
} from './_shared.js';

function intervalDate(start, frequency, index) {
  const d = new Date(start);
  if (frequency === 'daily') d.setDate(d.getDate() + index);
  else if (frequency === 'weekly') d.setDate(d.getDate() + index * 7);
  else d.setMonth(d.getMonth() + index);
  return d.toISOString();
}

export async function onRequestGet({ request, env }) {
  const { error, session } = await requireSession(request, env);
  if (error) return error;
  try {
    const res = await env.DB.prepare(
      'SELECT * FROM djangi_contracts WHERE app_user_id=? ORDER BY created_at DESC LIMIT 100'
    ).bind(session.app_user_id).all().catch(() => ({ results: [] }));
    const contracts = [];
    for (const row of res.results || []) {
      const c = await evaluatePersonalContract(env, row);
      contracts.push({
        ...c,
        contributionCfa: c.contribution_cfa, frequency: c.frequency,
        completedIntervals: c.completed_intervals, totalIntervals: c.total_intervals,
        maturityDate: c.maturity_date, startDate: c.start_date,
        savedCfa: c.saved_cfa, penaltyCfa: c.penalty_cfa,
        reimbursedCfa: c.reimbursed_cfa, missedIntervals: c.missed_intervals,
        nextDueDate: c.status === 'active' ? intervalDate(c.start_date, c.frequency, c.completed_intervals) : null
      });
    }
    return djangiJson({ contracts });
  } catch {
    return djangiJson({ error: 'Djangi contracts are temporarily unavailable.' }, 503);
  }
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin')) return djangiJson({ error: 'Origin required.' }, 403);
  const { error, session } = await requireSession(request, env);
  if (error) return error;
  const parsed = await readJson(request, 16_384);
  const p = parseBody(parsed);
  if (p.error) return p.error;
  const body = p.body;
  const action = String(body.action || 'create');
  const me = session.app_user_id;

  try {
    if (action === 'create') {
      const title = String(body.title || '').trim().slice(0, 120);
      const contribution = Math.round(Number(body.contributionCfa) || 0);
      const frequency = ['daily','weekly','monthly'].includes(body.frequency) ? body.frequency : 'monthly';
      const intervals = Math.min(730, Math.max(1, Math.round(Number(body.totalIntervals) || 30)));
      const startDate = typeof body.startDate === 'string' ? body.startDate : new Date().toISOString();
      const maturityDate = intervalDate(startDate, frequency, intervals);
      if (!title || contribution < 100) return djangiJson({ error: 'Provide a title and a contribution of at least 100 CFA.' }, 400);
      const requestId = String(body.requestId || '');
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) {
        return djangiJson({ error: 'Valid requestId required.' }, 400);
      }
      const existing = await env.DB.prepare('SELECT id FROM djangi_contracts WHERE app_user_id=? AND client_request_id=?').bind(me, requestId).first().catch(() => null);
      if (existing) return djangiJson({ ok: true, contractId: existing.id, alreadyProcessed: true });
      const id = `djpc_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
      await env.DB.prepare(
        `INSERT INTO djangi_contracts (id, app_user_id, title, contribution_cfa, frequency, total_intervals,
          start_date, maturity_date, status, client_request_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`
      ).bind(id, me, title, contribution, frequency, intervals, startDate, maturityDate, requestId, new Date().toISOString()).run();
      return djangiJson({ ok: true, contractId: id }, 201);
    }

    const contractId = String(body.contractId || '');
    const c = await env.DB.prepare('SELECT * FROM djangi_contracts WHERE id=? AND app_user_id=?').bind(contractId, me).first().catch(() => null);
    if (!c) return djangiJson({ error: 'Contract not found.' }, 404);

    if (action === 'contribute') {
      const evaluated = await evaluatePersonalContract(env, c);
      if (evaluated.status !== 'active') return djangiJson({ error: 'This contract is no longer active.' }, 400);
      const amount = Math.round(Number(body.amountCfa) || c.contribution_cfa);
      if (amount < 100) return djangiJson({ error: 'Minimum contribution is 100 CFA.' }, 400);
      const requestId = String(body.requestId || '');
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) {
        return djangiJson({ error: 'Valid requestId required.' }, 400);
      }
      const spendable = await djangiSpendableCfa(env, session.account_id);
      if (spendable < amount) return djangiJson({ error: 'Insufficient available wallet balance.' }, 400);

      const now = new Date().toISOString();
      const shortfall = Math.max(0, c.contribution_cfa - amount);
      const missedBefore = Number(c.missed_intervals || 0);
      // Reimbursement: if paying the stipulated amount after a missed interval.
      let reimbursement = 0;
      if (missedBefore > 0 && amount >= c.contribution_cfa && c.penalty_cfa > 0) {
        const penaltyForMiss = Math.round(c.contribution_cfa * 0.25);
        reimbursement = Math.min(penaltyForMiss, Number(c.penalty_cfa));
      }
      // If below the stipulated amount, apply 25% penalty on the shortfall.
      const penalty = shortfall > 0 ? Math.round(shortfall * 0.25) : 0;
      const completed = shortfall > 0 ? Number(c.completed_intervals) : Number(c.completed_intervals) + 1;
      const terminated = (missedBefore + (shortfall > 0 ? 1 : 0)) >= 2;
      const terminationPenalty = terminated ? Math.round(Number(c.saved_cfa) * 0.30) : 0;

      await env.DB.prepare(
        `UPDATE djangi_contracts SET saved_cfa=saved_cfa+?, completed_intervals=?, missed_intervals=?,
          penalty_cfa=penalty_cfa+?-?, reimbursed_cfa=reimbursed_cfa+?,
          status=CASE WHEN ? THEN 'terminated' WHEN completed_intervals+1>=total_intervals THEN 'completed' ELSE status END
         WHERE id=?`
      ).bind(
        amount, Math.min(completed, Number(c.total_intervals)), shortfall > 0 ? 1 : 0,
        penalty, reimbursement, reimbursement, terminated ? 1 : 0, contractId
      ).run();
      return djangiJson({ ok: true, penaltyCfa: penalty, reimbursedCfa: reimbursement, terminated }, 201);
    }

    if (action === 'withdraw') {
      const evaluated = await evaluatePersonalContract(env, c);
      if (evaluated.status === 'active') return djangiJson({ error: 'You cannot withdraw before the maturity date.' }, 400);
      if (evaluated.status === 'withdrawn' || Number(evaluated.saved_cfa) <= 0) return djangiJson({ error: 'Nothing to withdraw.' }, 400);
      const net = Math.max(0, Number(evaluated.saved_cfa) - Number(evaluated.penalty_cfa));
      await env.DB.prepare("UPDATE djangi_contracts SET status='withdrawn', saved_cfa=0 WHERE id=?").bind(contractId).run();
      return djangiJson({ ok: true, netCfa: net, message: `${net} CFA released to wallet (accounting credit).` });
    }

    return djangiJson({ error: 'Unknown action.' }, 400);
  } catch {
    return djangiJson({ error: 'Could not complete this Djangi operation.' }, 503);
  }
}
