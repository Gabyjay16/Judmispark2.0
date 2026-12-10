import { getWalletSession } from '../wallet/auth/_shared.js';

const INLINE_MEDIA_TYPE = /^(image\/(jpeg|png|webp|gif|avif)|video\/(mp4|webm|quicktime|x-m4v)|audio\/(webm|wav|x-wav|mpeg|mp3|ogg|mp4))$/i;

function notFound() {
  return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
}

export async function onRequestGet({ request, params, env }) {
  const id = typeof params.id === 'string' ? params.id : '';
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return notFound();

  let metadata;
  try {
    metadata = await env.DB.prepare(
      `SELECT object_key, content_type, is_attachment, owner_account_id, purpose, visibility
         FROM media WHERE id = ?`
    ).bind(id).first();
  } catch {
    return new Response('Media storage is temporarily unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!metadata) return notFound();

  const visibility = metadata.visibility || 'legacy_public';
  if (visibility === 'private') {
    const session = await getWalletSession(request, env).catch(() => null);
    const isOwner = session && metadata.owner_account_id && session.account_id === metadata.owner_account_id;
    const isAdminReviewingKyc =
      metadata.purpose === 'kyc' &&
      (session?.user?.role === 'admin' || session?.user?.canReviewKyc === true || session?.user?.canReviewKyc === 1);
    if (!session || (!isOwner && !isAdminReviewingKyc)) return notFound();
  } else if (visibility !== 'public' && visibility !== 'legacy_public') {
    return notFound();
  }

  let object;
  try {
    object = await env.MEDIA.get(metadata.object_key);
  } catch {
    return new Response('Media storage is temporarily unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!object) return notFound();

  const contentType = metadata.content_type || 'application/octet-stream';
  const isPrivate = visibility === 'private';
  const headers = new Headers({
    'Content-Type': contentType,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': isPrivate ? 'private, no-store' : 'public, max-age=31536000, immutable',
    'Content-Disposition': metadata.is_attachment || !INLINE_MEDIA_TYPE.test(contentType) ? 'attachment' : 'inline'
  });
  if (object.httpEtag) headers.set('ETag', object.httpEtag);
  return new Response(object.body, { headers });
}
