import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPut } from '../functions/api/auth/profile.js';

const OLD_VOICE = '/api/media/11111111-1111-4111-8111-111111111111';

function makeEnv() {
  const executed = [];
  return {
    executed,
    DB: {
      prepare(sql) {
        return {
          sql,
          values: [],
          bind(...values) { this.values = values; return this; },
          async first() {
            if (sql.includes('FROM wallet_sessions')) {
              return {
                account_id: 'account-1',
                app_user_id: 'usr_1',
                wallet_id: 'WLT-1',
                email: 'member@example.test',
                profile_json: JSON.stringify({
                  id: 'usr_1',
                  displayName: 'Member',
                  fullName: 'Member One',
                  username: 'member_one',
                  phoneNumber: '670000000',
                  registrationTier: 'simple',
                  registrationVoiceUrl: OLD_VOICE,
                  registrationVoiceDuration: 5
                })
              };
            }
            return null;
          },
          async run() {
            executed.push({ sql, values: this.values });
            return { success: true, meta: { changes: 1 } };
          }
        };
      }
    }
  };
}

function makeRequest(profile) {
  return new Request('https://judmispark.example/api/auth/profile', {
    method: 'PUT',
    headers: {
      Origin: 'https://judmispark.example',
      'Content-Type': 'application/json',
      Cookie: '__Host-judmi_wallet_session=test-token'
    },
    body: JSON.stringify({ profile })
  });
}

const baseProfile = {
  fullName: 'Member One',
  displayName: 'Member',
  username: 'member_one',
  email: 'member@example.test',
  phoneNumber: '670000000',
  dateOfBirth: '2000-01-01',
  gender: 'other',
  genderPreference: 'everyone',
  nationality: 'Cameroon',
  countryCode: 'CM',
  currency: 'XAF',
  preferredLanguage: 'en',
  town: 'Bamenda',
  neighborhood: '',
  profilePicture: 'https://example.test/photo.jpg',
  photos: ['https://example.test/photo.jpg'],
  bio: 'Hello',
  interests: ['Music'],
  relationshipIntention: 'Networking',
  relationshipIntentions: ['Networking']
};

test('profile upgrade persists the full registration tier and uploaded voice URL', async () => {
  const env = makeEnv();
  const response = await onRequestPut({
    request: makeRequest({
      ...baseProfile,
      registrationTier: 'full',
      registrationVoiceUrl: '/api/media/22222222-2222-4222-8222-222222222222',
      registrationVoiceDuration: 9
    }),
    env
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.user.registrationTier, 'full');
  assert.equal(body.user.registrationVoiceUrl, '/api/media/22222222-2222-4222-8222-222222222222');
  assert.equal(body.user.registrationVoiceDuration, 9);
});

test('profile update preserves the previous voice when only a local blob URL is sent', async () => {
  const env = makeEnv();
  const response = await onRequestPut({
    request: makeRequest({
      ...baseProfile,
      registrationTier: 'full',
      registrationVoiceUrl: 'blob:https://judmispark.example/abc-123',
      registrationVoiceDuration: 0
    }),
    env
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.user.registrationTier, 'full');
  assert.equal(body.user.registrationVoiceUrl, OLD_VOICE);
});
