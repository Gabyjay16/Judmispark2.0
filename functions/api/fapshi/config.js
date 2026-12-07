import {
  fapshiBaseUrl,
  fapshiCollectionEnabled,
  fapshiJson,
  fapshiPayoutBaseUrl,
  fapshiPayoutEnabled,
  fapshiPayoutReady,
  fapshiReady
} from './_shared.js';

export async function onRequestGet({ env }) {
  const baseUrl = fapshiBaseUrl(env);
  const payoutBaseUrl = fapshiPayoutBaseUrl(env);
  return fapshiJson({
    configured: fapshiReady(env),
    collectionEnabled: fapshiCollectionEnabled(env),
    environment: baseUrl === 'https://live.fapshi.com' ? 'live' : baseUrl ? 'sandbox' : 'invalid',
    payoutConfigured: fapshiPayoutReady(env),
    payoutEnabled: fapshiPayoutEnabled(env),
    payoutEnvironment: payoutBaseUrl === 'https://live.fapshi.com' ? 'live' : payoutBaseUrl ? 'sandbox' : 'invalid'
  });
}
