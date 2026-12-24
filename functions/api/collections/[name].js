import { getWalletSession, isSameOrigin, json, readJson } from '../wallet/auth/_shared.js';
import { parseJsonObject, validatePayloadObject } from '../community/_shared.js';
import { COLLECTIONS, ITEM_ID_PATTERN } from './_shared.js';
import { getRoommateAccessExpiry } from '../wallet/_roommate_access.js';

function collectionConfig(name) {
  return COLLECTIONS[name] || null;
}

async function loadItem(env, collection, id) {
  return env.DB.prepare(
    'SELECT collection, id, owner_app_user_id, payload_json FROM shared_collection_items WHERE collection = ? AND id = ? LIMIT 1'
  ).bind(collection, id).first();
}

async function saveItem(env, collection, id, ownerId, payload) {
  const now = new Date().toISOString();
  const expiresAt = typeof payload.expiresAt === 'string' ? payload.expiresAt : null;
  await env.DB.prepare(
    `INSERT INTO shared_collection_items (collection, id, owner_app_user_id, payload_json, expires_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(collection, id) DO UPDATE SET
       payload_json = excluded.payload_json,
       expires_at = excluded.expires_at,
       updated_at = excluded.updated_at`
  ).bind(collection, id, ownerId, JSON.stringify(payload), expiresAt, now, now).run();
}

async function isEventCreator(env, eventId, appUserId) {
  const row = await env.DB.prepare('SELECT payload_json FROM events WHERE id = ? LIMIT 1').bind(eventId).first().catch(() => null);
  if (!row) return false;
  return parseJsonObject(row.payload_json).creatorId === appUserId;
}

export async function onRequestGet({ request, env, params }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to view shared content.' }, 401);
  const name = params?.name || '';
  const config = collectionConfig(name);
  if (!config) return json({ error: 'Unknown collection.' }, 404);
  if (name === 'roommate_listings' && !(await getRoommateAccessExpiry(env, session.account_id))) {
    return json({ error: 'Roommate access requires a 500 CFA monthly pass.', code: 'ROOMMATE_PASS_REQUIRED' }, 402);
  }

  try {
    const url = new URL(request.url);
    const now = new Date().toISOString();
    let rows;

    if (name === 'event_tickets' && url.searchParams.get('eventId')) {
      const eventId = url.searchParams.get('eventId').slice(0, 160);
      if (!(await isEventCreator(env, eventId, session.app_user_id))) {
        return json({ error: 'Only the event creator can view its tickets.' }, 403);
      }
      const result = await env.DB.prepare(
        `SELECT payload_json FROM shared_collection_items
          WHERE collection = ? AND json_extract(payload_json, '$.eventId') = ?
          ORDER BY updated_at DESC LIMIT 500`
      ).bind(name, eventId).all();
      rows = result.results || [];
    } else if (name === 'joint_savings_vaults' || name === 'scheduled_allowances') {
      const result = await env.DB.prepare(
        `SELECT payload_json FROM shared_collection_items
          WHERE collection = ?
          ORDER BY updated_at DESC LIMIT 200`
      ).bind(name).all();
      rows = (result.results || []).filter((row) => {
        const payload = parseJsonObject(row.payload_json);
        if (name === 'joint_savings_vaults') {
          return payload.creatorId === session.app_user_id ||
            payload.partnerId === session.app_user_id ||
            (Array.isArray(payload.memberIds) && payload.memberIds.includes(session.app_user_id));
        }
        return payload.gifterId === session.app_user_id || payload.recipientId === session.app_user_id;
      });
    } else if (config.mineOnly) {
      const result = await env.DB.prepare(
        `SELECT payload_json FROM shared_collection_items
          WHERE collection = ? AND owner_app_user_id = ?
          ORDER BY updated_at DESC LIMIT 200`
      ).bind(name, session.app_user_id).all();
      rows = result.results || [];
    } else if (name === 'ride_bookings') {
      const result = await env.DB.prepare(
        `SELECT payload_json FROM shared_collection_items
          WHERE collection = ?
            AND (owner_app_user_id = ? OR json_extract(payload_json, '$.driverId') = ?)
          ORDER BY updated_at DESC LIMIT 200`
      ).bind(name, session.app_user_id, session.app_user_id).all();
      rows = result.results || [];
    } else if (name === 'linkups') {
      const result = await env.DB.prepare(
        `SELECT payload_json FROM shared_collection_items
          WHERE collection = ? AND (expires_at IS NULL OR expires_at > ?)
          ORDER BY updated_at DESC LIMIT 200`
      ).bind(name, now).all();
      rows = result.results || [];
    } else {
      const result = await env.DB.prepare(
        `SELECT payload_json FROM shared_collection_items
          WHERE collection = ?
          ORDER BY updated_at DESC LIMIT 200`
      ).bind(name).all();
      rows = result.results || [];
    }

    return json({ items: rows.map((row) => parseJsonObject(row.payload_json)) });
  } catch {
    return json({ error: 'Shared content is temporarily unavailable.' }, 503);
  }
}

async function applyInteract(env, session, name, body, existing) {
  const payload = parseJsonObject(existing.payload_json);
  const me = session.app_user_id;
  const interaction = typeof body.interaction === 'string' ? body.interaction : '';

  if (name === 'lifestyle_posts') {
    if (interaction === 'like') payload.likedBy = Array.from(new Set([...(payload.likedBy || []), me]));
    else if (interaction === 'unlike') payload.likedBy = (payload.likedBy || []).filter((id) => id !== me);
    else if (interaction === 'share') payload.shareCount = Number(payload.shareCount || 0) + 1;
    else if (interaction === 'comment' && body.comment && typeof body.comment === 'object') {
      const comment = {
        ...body.comment,
        authorId: me,
        authorName: session.user?.displayName || 'Member',
        authorPhoto: session.user?.profilePicture || ''
      };
      if (!ITEM_ID_PATTERN.test(String(comment.id || '')) || typeof comment.text !== 'string') return { error: 'Invalid comment.' };
      comment.text = comment.text.slice(0, 2000);
      payload.comments = Array.isArray(payload.comments) ? payload.comments : [];
      if (!payload.comments.some((c) => c.id === comment.id)) payload.comments.push(comment);
    } else if (interaction === 'delete-comment') {
      payload.comments = (payload.comments || []).filter(
        (c) => !(c.id === body.commentId && c.authorId === me)
      );
    } else if (interaction === 'reply' && body.reply && typeof body.reply === 'object' && typeof body.commentId === 'string') {
      const reply = {
        ...body.reply,
        authorId: me,
        authorName: session.user?.displayName || 'Member',
        authorPhoto: session.user?.profilePicture || ''
      };
      if (!ITEM_ID_PATTERN.test(String(reply.id || ''))) return { error: 'Invalid reply.' };
      payload.comments = (payload.comments || []).map((c) =>
        c.id === body.commentId ? { ...c, replies: [...(c.replies || []), reply] } : c
      );
    } else if (interaction === 'delete-reply') {
      payload.comments = (payload.comments || []).map((c) =>
        c.id === body.commentId
          ? { ...c, replies: (c.replies || []).filter((r) => !(r.id === body.replyId && r.authorId === me)) }
          : c
      );
    } else {
      return { error: 'Invalid interaction.' };
    }
  } else if (name === 'social_pages') {
    if (interaction === 'follow') {
      payload.followerIds = Array.from(new Set([...(payload.followerIds || []), me]));
    } else if (interaction === 'unfollow') {
      payload.followerIds = (payload.followerIds || []).filter((id) => id !== me);
    } else {
      return { error: 'Invalid interaction.' };
    }
  } else if (name === 'talk_posts') {
    if (interaction === 'replies-delta') {
      const delta = Number(body.delta) === -1 ? -1 : 1;
      payload.repliesCount = Math.max(0, Number(payload.repliesCount || 0) + delta);
    } else if (interaction === 'like') {
      payload.likesCount = Number(payload.likesCount || 0) + 1;
    } else {
      return { error: 'Invalid interaction.' };
    }
  } else if (name === 'event_tickets') {
    if (interaction !== 'checkin') return { error: 'Invalid interaction.' };
    if (!(await isEventCreator(env, payload.eventId, me))) {
      return { status: 403, error: 'Only the event creator can check in tickets.' };
    }
    payload.status = 'checked_in';
    payload.checkedInAt = typeof body.checkedInAt === 'string' ? body.checkedInAt : new Date().toISOString();
  } else {
    return { error: 'Interactions are not supported for this collection.' };
  }

  await saveItem(env, name, payload.id, existing.owner_app_user_id, payload);
  return { payload };
}

export async function onRequestPost({ request, env, params }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to save shared content.' }, 401);
  const name = params?.name || '';
  const config = collectionConfig(name);
  if (!config) return json({ error: 'Unknown collection.' }, 404);
  if (name === 'roommate_listings' && !(await getRoommateAccessExpiry(env, session.account_id))) {
    return json({ error: 'Roommate access requires a 500 CFA monthly pass.', code: 'ROOMMATE_PASS_REQUIRED' }, 402);
  }

  const parsed = await readJson(request, 65_536);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const body = parsed.value || {};
  const isAdmin = session.user?.role === 'admin';

  try {
    if (body.action === 'interact') {
      const id = typeof body.id === 'string' ? body.id.trim() : '';
      if (!ITEM_ID_PATTERN.test(id)) return json({ error: 'Invalid item reference.' }, 400);
      const existing = await loadItem(env, name, id);
      if (!existing) return json({ error: 'Item not found.' }, 404);
      const result = await applyInteract(env, session, name, body, existing);
      if (result.error) return json({ error: result.error }, result.status || 400);
      return json({ ok: true, item: result.payload });
    }

    const item = body.item;
    if (!validatePayloadObject(item)) return json({ error: 'Invalid item.' }, 400);
    if (!ITEM_ID_PATTERN.test(String(item.id || ''))) return json({ error: 'Invalid item reference.' }, 400);

    const existing = await loadItem(env, name, item.id);
    let itemToSave = item;
    if (name === 'ads') {
      if (!existing) {
        if (!isAdmin) return json({ error: 'Only admins can create ads.' }, 403);
      } else if (!isAdmin) {
        const existingPayload = parseJsonObject(existing.payload_json);
        const strip = (value) => {
          const copy = { ...value };
          delete copy.impressions;
          delete copy.clicks;
          return JSON.stringify(copy);
        };
        if (strip(existingPayload) !== strip(item)) {
          return json({ error: 'Only admins can update this ad.' }, 403);
        }
        itemToSave = {
          ...item,
          impressions: Math.max(Number(existingPayload.impressions || 0), Number(item.impressions || 0)),
          clicks: Math.max(Number(existingPayload.clicks || 0), Number(item.clicks || 0))
        };
      }
    } else if (!existing) {
      if (item[config.ownerField] !== session.app_user_id) {
        return json({ error: 'Items can only be created as yourself.' }, 403);
      }
    } else {
      const existingPayload = parseJsonObject(existing.payload_json);
      const isDriverUpdate = name === 'ride_bookings' && existingPayload.driverId === session.app_user_id;
      const isAdminPageUpdate = name === 'social_pages' && isAdmin;
      const isTicketCheckin = name === 'event_tickets' && (await isEventCreator(env, existingPayload.eventId, session.app_user_id));
      const isJointParticipant = name === 'joint_savings_vaults' && (
        existingPayload.creatorId === session.app_user_id ||
        existingPayload.partnerId === session.app_user_id ||
        (Array.isArray(existingPayload.memberIds) && existingPayload.memberIds.includes(session.app_user_id))
      );
      const isAllowanceParty = name === 'scheduled_allowances' && (
        existingPayload.gifterId === session.app_user_id || existingPayload.recipientId === session.app_user_id
      );
      if (
        existing.owner_app_user_id !== session.app_user_id &&
        !isDriverUpdate && !isAdminPageUpdate && !isTicketCheckin && !isJointParticipant && !isAllowanceParty
      ) {
        return json({ error: 'Only the owner can update this item.' }, 403);
      }
    }

    await saveItem(env, name, item.id, existing?.owner_app_user_id || session.app_user_id, itemToSave);

    // Booking a ride takes seats on the shared ride record.
    if (name === 'ride_bookings' && !existing && item.rideId) {
      const ride = await loadItem(env, 'travel_rides', item.rideId).catch(() => null);
      if (ride) {
        const ridePayload = parseJsonObject(ride.payload_json);
        const seats = Number(item.seatsBooked || 1);
        if (Number.isFinite(ridePayload.availableSeats)) {
          ridePayload.availableSeats = Math.max(0, ridePayload.availableSeats - seats);
          await saveItem(env, 'travel_rides', ride.id, ride.owner_app_user_id, ridePayload);
        }
      }
    }

    return json({ ok: true, item: itemToSave }, 201);
  } catch {
    return json({ error: 'Could not save this item.' }, 503);
  }
}

export async function onRequestDelete({ request, env, params }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to delete shared content.' }, 401);
  const name = params?.name || '';
  const config = collectionConfig(name);
  if (!config) return json({ error: 'Unknown collection.' }, 404);
  if (name === 'roommate_listings' && !(await getRoommateAccessExpiry(env, session.account_id))) {
    return json({ error: 'Roommate access requires a 500 CFA monthly pass.', code: 'ROOMMATE_PASS_REQUIRED' }, 402);
  }

  const parsed = await readJson(request, 8_192);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const id = typeof parsed.value?.id === 'string' ? parsed.value.id.trim() : '';
  if (!ITEM_ID_PATTERN.test(id)) return json({ error: 'Invalid item reference.' }, 400);

  try {
    const isAdmin = session.user?.role === 'admin';
    let deleted;
    if ((name === 'social_pages' || name === 'ads') && isAdmin) {
      deleted = await env.DB.prepare('DELETE FROM shared_collection_items WHERE collection = ? AND id = ?')
        .bind(name, id).run();
    } else {
      deleted = await env.DB.prepare(
        'DELETE FROM shared_collection_items WHERE collection = ? AND id = ? AND owner_app_user_id = ?'
      ).bind(name, id, session.app_user_id).run();
    }
    if (!Number(deleted?.meta?.changes || 0)) return json({ error: 'Item not found.' }, 404);
    return json({ ok: true });
  } catch {
    return json({ error: 'Could not delete this item.' }, 503);
  }
}
