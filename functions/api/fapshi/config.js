import { fapshiBaseUrl, fapshiCollectionEnabled, fapshiReady, fapshiJson } from './_shared.js';

export async function onRequestGet({ env }) {
  const baseUrl = fapshiBaseUrl(env);
  return fapshiJson({
    configured: fapshiReady(env),
    collectionEnabled: fapshiCollectionEnabled(env),
    environment: baseUrl === 'https://live.fapshi.com' ? 'live' : baseUrl ? 'sandbox' : 'invalid'
  });
}
