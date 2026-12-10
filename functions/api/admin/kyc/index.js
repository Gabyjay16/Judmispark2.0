import { getWalletSession, json } from '../../wallet/auth/_shared.js';

function parseProfile(raw) {
  try {
    const parsed = JSON.parse(raw || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to review KYC submissions.' }, 401);
  const canReview = session.user?.role === 'admin' || session.user?.canReviewKyc === true || session.user?.canReviewKyc === 1;
  if (!canReview) return json({ error: 'KYC reviewer access is required.' }, 403);

  try {
    const result = await env.DB.prepare(
      `SELECT k.id, k.app_user_id, k.document_type, k.status, k.submitted_at,
              k.reviewed_at, k.reviewed_by_account_id, k.rejection_reason,
              k.front_media_id, k.back_media_id, k.selfie_media_id,
              u.email, u.profile_json
         FROM kyc_submissions k
         LEFT JOIN wallet_auth_users u ON u.account_id = k.account_id
        ORDER BY k.submitted_at DESC
        LIMIT 100`
    ).all();

    const submissions = (result.results || []).map((row) => {
      const profile = parseProfile(row.profile_json);
      return {
        id: row.id,
        userId: row.app_user_id,
        userName: profile.displayName || profile.fullName || row.email || 'Member',
        userEmail: row.email || '',
        documentType: row.document_type,
        frontPhotoUrl: row.front_media_id ? `/api/media/${row.front_media_id}` : '',
        backPhotoUrl: row.back_media_id ? `/api/media/${row.back_media_id}` : '',
        selfieWithDocUrl: row.selfie_media_id ? `/api/media/${row.selfie_media_id}` : '',
        status: row.status,
        submittedAt: row.submitted_at,
        reviewedAt: row.reviewed_at || undefined,
        reviewedBy: row.reviewed_by_account_id || undefined,
        rejectionReason: row.rejection_reason || undefined
      };
    });

    return json({ submissions });
  } catch {
    return json({ error: 'KYC submissions are temporarily unavailable.' }, 503);
  }
}
