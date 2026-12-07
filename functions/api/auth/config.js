import { json } from '../wallet/auth/_shared.js';

// Public configuration only. The client needs the OAuth client ID to load the
// Google Identity Services button; it is not a secret.
export async function onRequestGet({ env }) {
  return json({
    googleClientId: typeof env.GOOGLE_CLIENT_ID === 'string' ? env.GOOGLE_CLIENT_ID.trim() : ''
  });
}
