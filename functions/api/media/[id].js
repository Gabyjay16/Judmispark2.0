const INLINE_MEDIA_TYPE = /^(image\/(jpeg|png|webp|gif|avif)|video\/(mp4|webm|quicktime|x-m4v)|audio\/(webm|wav|x-wav|mpeg|mp3|ogg|mp4))$/i;

export async function onRequestGet({ params, env }) {
  const id = typeof params.id === 'string' ? params.id : '';
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }

  let metadata;
  try {
    metadata = await env.DB.prepare(
      'SELECT object_key, content_type, is_attachment FROM media WHERE id = ?'
    ).bind(id).first();
  } catch {
    return new Response('Media storage is temporarily unavailable', { status: 503 });
  }
  if (!metadata) return new Response('Not found', { status: 404 });

  let object;
  try {
    object = await env.MEDIA.get(metadata.object_key);
  } catch {
    return new Response('Media storage is temporarily unavailable', { status: 503 });
  }
  if (!object) return new Response('Not found', { status: 404 });

  const contentType = metadata.content_type || 'application/octet-stream';
  const headers = new Headers({
    'Content-Type': contentType,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'public, max-age=31536000, immutable',
    'Content-Disposition': metadata.is_attachment || !INLINE_MEDIA_TYPE.test(contentType) ? 'attachment' : 'inline'
  });
  if (object.httpEtag) headers.set('ETag', object.httpEtag);
  return new Response(object.body, { headers });
}
