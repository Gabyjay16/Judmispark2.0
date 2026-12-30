// Server-side "notify me when a contact comes online" logic.
// Called from the presence heartbeat so alerts are delivered even when the
// watcher's app is closed (push) — and deduped so a heartbeat never spams.
import { notifyUser } from '../push/_webpush.js';

const ONLINE_WINDOW_MS = 90_000;
const EXPIRY_WARNING_MS = 6 * 60 * 60 * 1000;

function parseJson(raw, fallback) {
  try {
    const value = JSON.parse(raw || 'null');
    return value && typeof value === 'object' ? value : fallback;
  } catch {
    return fallback;
  }
}

function displayName(profile) {
  return profile?.displayName || profile?.fullName || profile?.username || 'Someone';
}

// Read every active online-alert access row (owner + payload) from the shared
// collection. Wrapped in try/catch so a not-yet-migrated DB never breaks the
// presence heartbeat.
async function loadActiveAccesses(env) {
  try {
    const result = await env.DB.prepare(
      `SELECT owner_app_user_id, payload_json, op.profile_json AS owner_profile_json
         FROM shared_collection_items sci
         LEFT JOIN wallet_auth_users op ON op.app_user_id = sci.owner_app_user_id
        WHERE sci.collection = 'online_alert_access'`
    ).all();
    const now = Date.now();
    return (result.results || [])
      .map((row) => {
        const payload = parseJson(row.payload_json, null);
        if (!payload || !Array.isArray(payload.watchedUserIds) || !payload.expiresAt) return null;
        if (new Date(payload.expiresAt).getTime() <= now) return null;
        return {
          ownerId: row.owner_app_user_id,
          ownerProfile: parseJson(row.owner_profile_json, {}),
          payload,
          id: payload.id
        };
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

function watcherIsOnline(profile) {
  const lastSeen = typeof profile?.lastSeenAt === 'string' ? Date.parse(profile.lastSeenAt) : NaN;
  return Number.isFinite(lastSeen) && Date.now() - lastSeen < ONLINE_WINDOW_MS;
}

// Fired on a presence heartbeat. If this is the user's transition to online
// (previous lastSeen was missing/old), notify every watcher who has this user
// in their bells. Watchers currently online get a tag-deduped push; the app
// itself shows an in-app popup via the realtime presence subscription.
export async function notifyOnlineWatchers(env, userId, previousLastSeenAt) {
  try {
    const previousMs = previousLastSeenAt ? Date.parse(previousLastSeenAt) : NaN;
    const wasOnline = Number.isFinite(previousMs) && Date.now() - previousMs < ONLINE_WINDOW_MS;
    if (wasOnline) return; // not a fresh "came online" event
    const actorRow = await env.DB.prepare(
      'SELECT profile_json FROM wallet_auth_users WHERE app_user_id = ? LIMIT 1'
    ).bind(userId).first();
    const actorName = displayName(parseJson(actorRow?.profile_json, {}));

    const accesses = await loadActiveAccesses(env);
    const today = new Date().toISOString().slice(0, 10);
    await Promise.all(
      accesses
        .filter((a) => a.ownerId !== userId && a.payload.watchedUserIds.includes(userId))
        .map((a) =>
          notifyUser(env, a.ownerId, {
            title: `${actorName} is online`,
            senderName: actorName,
            preview: `${actorName} came online on JudmiSpark. Tap to chat.`,
            body: `${actorName} came online on JudmiSpark. Tap to chat.`,
            tag: `online-alert-${a.ownerId}-${userId}-${today}`,
            dedupeKey: `online-alert-${a.ownerId}-${userId}-${today}`,
            type: 'online_alert',
            url: '/?tab=matches'
          }).catch(() => undefined)
        )
    );
  } catch {
    // Never let an alert break the heartbeat.
  }
}

// Called from the heartbeat for every member that is currently online. For a
// pass expiring within 6 hours, warn the owner once — a push if they are away,
// or a tag-deduped row the open app renders as a popup.
export async function notifyExpiringAccesses(env, onlineUserIds) {
  try {
    const now = Date.now();
    const accesses = await loadActiveAccesses(env);
    const expiring = accesses.filter((a) => {
      const ms = Date.parse(a.payload.expiresAt);
      return Number.isFinite(ms) && ms - now > 0 && ms - now <= EXPIRY_WARNING_MS && !a.payload.expiryWarnedAt;
    });
    if (expiring.length === 0) return;

    await Promise.all(
      expiring.map(async (a) => {
        const isAway = !onlineUserIds.includes(a.ownerId);
        if (isAway) {
          await notifyUser(env, a.ownerId, {
            title: 'Online alerts expiring soon',
            senderName: 'JudmiSpark',
            preview: 'Your 25 CFA online alerts expire in 6 hours. Renew to keep them on.',
            body: 'Your 25 CFA online alerts expire in 6 hours. Renew to keep them on.',
            tag: `online-alert-expiry-${a.ownerId}-${a.payload.weekStart || todayIso()}`,
            dedupeKey: `online-alert-expiry-${a.ownerId}-${a.payload.weekStart || todayIso()}`,
            type: 'online_alert_expiry',
            url: '/?tab=matches'
          }).catch(() => undefined);
        }
        // Mark warned in the stored payload so this never repeats.
        try {
          await env.DB.prepare(
            `UPDATE shared_collection_items
                SET payload_json = json_set(COALESCE(payload_json, '{}'), '$.expiryWarnedAt', ?)
              WHERE collection = 'online_alert_access' AND id = ? AND owner_app_user_id = ?`
          ).bind(new Date().toISOString(), a.id, a.ownerId).run();
        } catch {
          // best effort
        }
      })
    );
  } catch {
    // best effort
  }
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}
