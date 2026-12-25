import { getWalletSession, isSameOrigin, json, readJson } from '../wallet/auth/_shared.js';

const DEFAULT_CONFIG = {
  enabled: true,
  titleEn: 'Welcome to JudmiSpark! 👋',
  messageEn: 'Hi there! Thanks for joining our community. Complete your profile to post Jobs and Services.',
  titleFr: 'Bienvenue sur JudmiSpark ! 👋',
  messageFr: 'Bonjour ! Merci de rejoindre notre communauté. Complétez votre profil pour publier des emplois et des services.',
  updatedAt: '',
  updatedBy: 'system'
};

export async function getWelcomeConfig(env) {
  try {
    const row = await env.DB.prepare(
      "SELECT value FROM admin_settings WHERE key = 'welcome_message_config' LIMIT 1"
    ).first();
    if (!row?.value) return { ...DEFAULT_CONFIG };
    const parsed = JSON.parse(row.value);
    return { ...DEFAULT_CONFIG, ...parsed, enabled: parsed.enabled !== false };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

// Public GET so registration can honour the admin's on/off switch.
export async function onRequestGet({ env }) {
  return json(await getWelcomeConfig(env));
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session || (session.user?.role !== 'admin' && session.user?.canApproveWallets !== true)) {
    return json({ error: 'Admin access required.' }, 403);
  }
  const parsed = await readJson(request, 16_384);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const body = parsed.value || {};
  if (typeof body.enabled !== 'boolean') return json({ error: 'Specify enabled as true or false.' }, 400);
  const cfg = {
    enabled: body.enabled,
    titleEn: String(body.titleEn || DEFAULT_CONFIG.titleEn).slice(0, 160),
    messageEn: String(body.messageEn || DEFAULT_CONFIG.messageEn).slice(0, 1000),
    titleFr: String(body.titleFr || DEFAULT_CONFIG.titleFr).slice(0, 160),
    messageFr: String(body.messageFr || DEFAULT_CONFIG.messageFr).slice(0, 1000),
    updatedAt: new Date().toISOString(),
    updatedBy: session.user?.displayName || 'admin'
  };
  try {
    await env.DB.prepare(
      `INSERT INTO admin_settings (key, value, updated_at)
       VALUES ('welcome_message_config', ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    ).bind(JSON.stringify(cfg), cfg.updatedAt).run();
    return json({ ok: true, ...cfg });
  } catch {
    return json({ error: 'Could not save the welcome message.' }, 503);
  }
}
