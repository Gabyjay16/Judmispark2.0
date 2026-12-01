export async function onRequestGet({ env }) {
  try {
    await env.DB.prepare('SELECT 1 AS ok').first();
    return Response.json({ ok: true, database: 'ready', storage: env.MEDIA ? 'ready' : 'unavailable', realtime: false }, {
      headers: { 'Cache-Control': 'no-store' }
    });
  } catch {
    return Response.json({ ok: false, database: 'unavailable', storage: 'unavailable', realtime: false }, {
      status: 503,
      headers: { 'Cache-Control': 'no-store' }
    });
  }
}
