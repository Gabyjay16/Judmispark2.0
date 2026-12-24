import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onRequestPost as completeGoogleProfile } from '../functions/api/auth/complete-google-profile.js';
import { onRequestPost as communityPost } from '../functions/api/community/messages.js';
import { onRequestPost as inquiryPost } from '../functions/api/job-inquiry-messages.js';
import { messageReply } from '../functions/api/community/_shared.js';

const ACCOUNT_ID = 'account-google';
const APP_USER_ID = 'usr_google';
const TOKEN = 'shared-test-token';
const SESSION_ROW = {
  account_id: ACCOUNT_ID,
  app_user_id: APP_USER_ID,
  wallet_id: 'WLT-GOOGLE',
  email: 'member@gmail.com',
  profile_json: JSON.stringify({ id: APP_USER_ID, displayName: 'Google Member', googleSub: 'sub-1', profileCompleted: false })
};

function makeEnv(rows = [], profileRow = SESSION_ROW) {
  const updates = [];
  return {
    updates,
    DB: {
      prepare(sql) {
        return {
          sql,
          values: [],
          bind(...values) { this.values = values; return this; },
          async first() {
            if (sql.includes('FROM wallet_sessions')) return SESSION_ROW;
            if (sql.includes('FROM wallet_auth_users')) return profileRow;
            if (sql.includes('FROM page_chat_threads')) return { id: 'thread-1', visitor_app_user_id: APP_USER_ID, owner_app_user_id: 'usr_owner' };
            if (sql.includes('FROM job_inquiry_threads')) return { id: 'inq-1', applicant_app_user_id: APP_USER_ID, owner_app_user_id: 'usr_owner' };
            return rows[0] || null;
          },
          async all() { return { results: rows }; },
          async run() { updates.push({ sql, values: this.values }); return { success: true }; }
        };
      }
    }
  };
}

function post(url, body) {
  return new Request(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://judmispark.example',
      Cookie: `__Host-judmi_wallet_session=${TOKEN}`
    },
    body: JSON.stringify(body)
  });
}

test('Google onboarding endpoint demands a real uploaded photo and town before continuing', async () => {
  const env = makeEnv([], { ...SESSION_ROW, profile_json: JSON.stringify({ id: APP_USER_ID, displayName: 'G', googleSub: 'sub-1', profileCompleted: false }) });
  const badPhoto = await completeGoogleProfile({
    request: post('https://judmispark.example/api/auth/complete-google-profile', {
      profilePicture: 'https://lh3.googleusercontent.com/a/abc', town: 'Bamenda'
    }),
    env
  });
  assert.equal(badPhoto.status, 400);

  const noTown = await completeGoogleProfile({
    request: post('https://judmispark.example/api/auth/complete-google-profile', {
      profilePicture: '/api/media/selfie-1', town: ''
    }),
    env
  });
  assert.equal(noTown.status, 400);

  const ok = await completeGoogleProfile({
    request: post('https://judmispark.example/api/auth/complete-google-profile', {
      profilePicture: '/api/media/selfie-1', town: 'Bamenda'
    }),
    env
  });
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.equal(body.user.profileCompleted, true);
  assert.equal(body.user.profilePicture, '/api/media/selfie-1');
  assert.equal(body.user.town, 'Bamenda');
});

test('Google sign-in creates incomplete profiles that appear on Discover only after upload', () => {
  const google = readFileSync(new URL('../functions/api/auth/google.js', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const gate = readFileSync(new URL('../src/components/ProfileCompletionGate.tsx', import.meta.url), 'utf8');
  assert.ok(google.includes('profile.profileCompleted = false') && google.includes('needsProfileCompletion: true'),
    'new Google accounts are marked incomplete');
  assert.ok(google.includes('profilePicture: \'\'') && google.includes("town: ''"),
    'Google avatar and default town are not pre-filled');
  assert.ok(app.includes('needsProfileCompletion &&') && app.includes('<ProfileCompletionGate'),
    'the app blocks navigation until onboarding is finished');
  assert.ok(gate.includes('fixed inset-0 z-[200]') && gate.includes('CAMEROON_TOWN_NAMES'),
    'mandatory full-screen photo + town gate');
});

test('shared deep links require Google auth before revealing the target', () => {
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const gate = readFileSync(new URL('../src/components/SharedLinkAuthGate.tsx', import.meta.url), 'utf8');
  assert.ok(app.includes('detectSharedLink()') && app.includes('params.has(\'job\')'),
    'job/service links are detected as shared links');
  assert.ok(app.includes("'/event|ticket'") === false && app.includes('/^\\/(event|ticket)\\/'),
    'event links are detected as shared links');
  assert.ok(app.includes('if (sharedLinkGate)') && app.includes('<SharedLinkAuthGate'),
    'non-members see the Google gate instead of the shared page');
  assert.ok(app.includes('window.location.replace(pendingShareHrefRef.current)'),
    'members are returned to the original shared link after sign-up');
  assert.ok(gate.includes('GoogleSignInButton'), 'Google sign-up is the primary action');
});

test('community and job inquiry chats expose double-tick read receipts', async () => {
  assert.equal(messageReply({ id: 'm1', seq: 1, kind: 'page', room_id: 'r1', sender_app_user_id: 'u1', created_at: 'now', read_at: '2026-12-25T00:00:00Z' }).read, true);
  assert.equal(messageReply({ id: 'm2', seq: 2, kind: 'page', room_id: 'r1', sender_app_user_id: 'u1', created_at: 'now', read_at: null }).read, false);

  const env = makeEnv([]);
  const communityRead = await communityPost({
    request: post('https://judmispark.example/api/community/messages', {
      action: 'read', kind: 'page', roomId: 'thread-1'
    }),
    env
  });
  assert.equal(communityRead.status, 200);
  assert.ok(env.updates.some((u) => u.sql.includes('SET read_at = ?') && u.sql.includes('community_messages')));

  const inquiryRead = await inquiryPost({
    request: post('https://judmispark.example/api/job-inquiry-messages', {
      action: 'read', threadId: 'inq-1'
    }),
    env
  });
  assert.equal(inquiryRead.status, 200);
  assert.ok(env.updates.some((u) => u.sql.includes('SET read_at = ?') && u.sql.includes('job_inquiry_messages')));

  for (const file of ['LifestylePagesView', 'JobsServicesView', 'EventsView', 'TravelView', 'PlatformSupportChatModal']) {
    const src = readFileSync(new URL(`../src/components/${file}.tsx`, import.meta.url), 'utf8');
    assert.ok(src.includes('MessageTicks'), `${file} renders single/double ticks`);
  }
});
