import { getWalletSession, isSameOrigin, json, readJson } from '../../wallet/auth/_shared.js';
import { notifyUser } from '../../push/_webpush.js';

const SUBMISSION_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function onRequestPost({ request, env, params }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to review KYC submissions.' }, 401);
  const canReview = session.user?.role === 'admin' || session.user?.canReviewKyc === true || session.user?.canReviewKyc === 1;
  if (!canReview) return json({ error: 'KYC reviewer access is required.' }, 403);

  const submissionId = typeof params?.id === 'string' ? params.id : '';
  if (!SUBMISSION_ID_PATTERN.test(submissionId)) return json({ error: 'Invalid submission reference.' }, 400);

  const parsed = await readJson(request, 8_192);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const approved = parsed.value?.approved === true;
  const rejectionReason = typeof parsed.value?.rejectionReason === 'string'
    ? parsed.value.rejectionReason.trim().slice(0, 500)
    : '';
  if (!approved && !rejectionReason) {
    return json({ error: 'Give a reason when rejecting a KYC submission.' }, 400);
  }

  try {
    const submission = await env.DB.prepare(
      'SELECT id, account_id, app_user_id, status FROM kyc_submissions WHERE id = ? LIMIT 1'
    ).bind(submissionId).first();
    if (!submission) return json({ error: 'KYC submission not found.' }, 404);
    if (submission.status !== 'pending') {
      return json({ error: 'This submission has already been reviewed.' }, 409);
    }

    const nextStatus = approved ? 'approved' : 'rejected';
    const now = new Date().toISOString();

    const updated = await env.DB.prepare(
      `UPDATE kyc_submissions
          SET status = ?, reviewed_at = ?, reviewed_by_account_id = ?, rejection_reason = ?
        WHERE id = ? AND status = 'pending'`
    ).bind(nextStatus, now, session.account_id, approved ? null : rejectionReason, submissionId).run();
    if (Number(updated?.meta?.changes || 0) === 0) {
      return json({ error: 'This submission has already been reviewed.' }, 409);
    }

    await env.DB.prepare(
      `UPDATE wallet_auth_users
          SET profile_json = json_set(
                COALESCE(profile_json, '{}'),
                '$.kycStatus', ?,
                '$.isVerified', ?
              ),
              updated_at = ?
        WHERE account_id = ?`
    ).bind(nextStatus, approved ? 1 : 0, now, submission.account_id).run();

    await notifyUser(env, submission.app_user_id, {
      title: 'JudmiSpark Admin',
      senderName: 'JudmiSpark Admin',
      preview: approved
        ? 'Your identity verification was approved. You are now verified.'
        : `Your identity verification was rejected. Reason: ${rejectionReason}`,
      body: approved
        ? 'Your identity verification was approved. You are now verified.'
        : `Your identity verification was rejected. Reason: ${rejectionReason}`,
      fullBody: approved
        ? 'Your identity verification was approved. You are now verified on JudmiSpark.'
        : `Your identity verification was rejected. Reason: ${rejectionReason}. Please submit again with clearer documents.`,
      tag: 'judmi-kyc',
      type: 'kyc',
      url: '/'
    }).catch(() => undefined);

    return json({ ok: true, submission: { id: submissionId, status: nextStatus, reviewedAt: now } });
  } catch {
    return json({ error: 'Unable to save this KYC review.' }, 503);
  }
}
