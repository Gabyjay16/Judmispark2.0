import { json } from '../wallet/auth/_shared.js';

const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/;

export async function onRequestGet({ request, env }) {
  const raw = new URL(request.url).searchParams.get('username') || '';
  const username = raw.trim().toLowerCase().replace(/^@/, '');
  if (!USERNAME_PATTERN.test(username)) {
    return json({ available: false, error: 'Choose 3–24 letters, numbers, or underscores.' }, 400);
  }

  const taken = await env.DB.prepare(
    'SELECT 1 FROM wallet_auth_users WHERE lower(username) = ? LIMIT 1'
  ).bind(username).first();
  if (!taken) return json({ available: true, suggestions: [] });

  const suggestions = [];
  const candidates = [
    `${username}${Math.floor(10 + Math.random() * 89)}`,
    `${username}_${Math.floor(10 + Math.random() * 89)}`,
    `${username}${Math.floor(100 + Math.random() * 899)}`
  ];
  for (const candidate of candidates) {
    if (!USERNAME_PATTERN.test(candidate)) continue;
    const used = await env.DB.prepare(
      'SELECT 1 FROM wallet_auth_users WHERE lower(username) = ? LIMIT 1'
    ).bind(candidate).first();
    if (!used) suggestions.push(candidate);
    if (suggestions.length >= 2) break;
  }

  return json({ available: false, suggestions });
}
