import { getWalletSession, isSameOrigin, json, readJson } from '../wallet/auth/_shared.js';
import { notifyUser } from '../push/_webpush.js';

const FLAG_PATHS = {
  canReviewKyc: '$.canReviewKyc',
  canApproveWallets: '$.canApproveWallets',
  canSendBroadcasts: '$.canSendBroadcasts'
};

const FLAG_LABELS = {
  canReviewKyc: 'KYC verification reviews',
  canApproveWallets: 'wallet top-up and withdrawal approvals',
  canSendBroadcasts: 'broadcast announcements'
};

function parseProfile(raw) {
  try {
    const parsed = JSON.parse(raw || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to assign admin services.' }, 401);
  if (session.user?.role !== 'admin') return json({ error: 'Super admin access is required.' }, 403);

  const parsed = await readJson(request, 8_192);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const body = parsed.value || {};
  const targetAppUserId = typeof body.userId === 'string' ? body.userId.trim().slice(0, 200) : '';
  if (!targetAppUserId) return json({ error: 'Choose a user to assign.' }, 400);

  const updates = {};
  for (const flag of Object.keys(FLAG_PATHS)) {
    if (typeof body[flag] === 'boolean') updates[flag] = body[flag];
  }
  if (!Object.keys(updates).length) {
    return json({ error: 'No admin service assignment was provided.' }, 400);
  }

  try {
    const target = await env.DB.prepare(
      'SELECT account_id, app_user_id, profile_json FROM wallet_auth_users WHERE app_user_id = ? LIMIT 1'
    ).bind(targetAppUserId).first();
    if (!target) return json({ error: 'User not found.' }, 404);

    const pairs = [];
    for (const [flag, value] of Object.entries(updates)) {
      pairs.push(FLAG_PATHS[flag], value ? 1 : 0);
    }
    const placeholders = pairs.map(() => '?').join(', ');
    const now = new Date().toISOString();
    await env.DB.prepare(
      `UPDATE wallet_auth_users
          SET profile_json = json_set(COALESCE(profile_json, '{}'), ${placeholders}),
              updated_at = ?
        WHERE account_id = ?`
    ).bind(...pairs, now, target.account_id).run();

    const profile = parseProfile(target.profile_json);
    const flags = {
      canReviewKyc: Boolean(updates.canReviewKyc ?? profile.canReviewKyc),
      canApproveWallets: Boolean(updates.canApproveWallets ?? profile.canApproveWallets),
      canSendBroadcasts: Boolean(updates.canSendBroadcasts ?? profile.canSendBroadcasts)
    };

    const assigned = Object.entries(updates)
      .filter(([, value]) => value)
      .map(([flag]) => FLAG_LABELS[flag]);
    const revoked = Object.entries(updates)
      .filter(([, value]) => !value)
      .map(([flag]) => FLAG_LABELS[flag]);

    if (assigned.length || revoked.length) {
      const parts = [];
      if (assigned.length) parts.push(`You were assigned to handle: ${assigned.join(', ')}.`);
      if (revoked.length) parts.push(`Removed: ${revoked.join(', ')}.`);
      await notifyUser(env, target.app_user_id, {
        title: 'JudmiSpark Admin',
        senderName: 'JudmiSpark Admin',
        preview: parts.join(' '),
        body: parts.join(' '),
        fullBody: parts.join(' '),
        tag: 'judmi-admin-assignment',
        type: 'admin_alert',
        url: '/'
      }).catch(() => undefined);
    }

    return json({ ok: true, userId: target.app_user_id, flags });
  } catch {
    return json({ error: 'Unable to save this assignment.' }, 503);
  }
}
