import { json } from '../wallet/auth/_shared.js';

export async function onRequestGet({ env }) {
  return json({
    enabled: Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY),
    publicKey: env.VAPID_PUBLIC_KEY || ''
  });
}
