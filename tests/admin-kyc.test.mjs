import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestGet as kycList } from '../functions/api/admin/kyc/index.js';
import { onRequestPost as kycReview } from '../functions/api/admin/kyc/[id].js';
import { onRequestGet as mediaGet } from '../functions/api/media/[id].js';

const ADMIN_TOKEN = 'admin-session-token';
const ADMIN_ACCOUNT = 'account-admin';
const SUBMISSION_ID = '995fc716-bd3e-4d5c-b626-a48626609ed1';

function sessionRow(role) {
  return {
    account_id: ADMIN_ACCOUNT,
    app_user_id: 'usr_admin',
    wallet_id: 'WLT-ADMIN01',
    email: 'gabyjay16@gmail.com',
    profile_json: JSON.stringify({ id: 'usr_admin', role, displayName: 'Admin' })
  };
}

function makeDb({ role = 'admin', submissions = [], submission = null } = {}) {
  const executed = [];
  return {
    executed,
    prepare(sql) {
      return {
        sql,
        values: [],
        bind(...values) { this.values = values; return this; },
        async first() {
          if (sql.includes('FROM wallet_sessions')) return sessionRow(role);
          if (sql.includes('FROM kyc_submissions') && sql.includes('WHERE id = ?')) return submission;
          if (sql.includes('FROM media')) {
            return {
              object_key: 'private/kyc/account-admin/test',
              content_type: 'image/jpeg',
              is_attachment: 1,
              owner_account_id: 'account-owner',
              purpose: 'kyc',
              visibility: 'private'
            };
          }
          return null;
        },
        async all() {
          if (sql.includes('FROM kyc_submissions')) return { results: submissions };
          if (sql.includes('FROM push_subscriptions')) return { results: [] };
          return { results: [] };
        },
        async run() {
          executed.push({ sql, values: this.values });
          return { success: true, meta: { changes: 1 } };
        }
      };
    }
  };
}

function listRequest() {
  return new Request('https://judmispark.example/api/admin/kyc', {
    headers: { Cookie: `__Host-judmi_wallet_session=${ADMIN_TOKEN}` }
  });
}

function reviewRequest(body) {
  return new Request(`https://judmispark.example/api/admin/kyc/${SUBMISSION_ID}`, {
    method: 'POST',
    headers: {
      Origin: 'https://judmispark.example',
      'Content-Type': 'application/json',
      Cookie: `__Host-judmi_wallet_session=${ADMIN_TOKEN}`
    },
    body: JSON.stringify(body)
  });
}

const submissionRow = {
  id: SUBMISSION_ID,
  app_user_id: 'usr_owner',
  document_type: 'national_id',
  status: 'pending',
  submitted_at: '2026-12-08T06:55:08.214Z',
  reviewed_at: null,
  reviewed_by_account_id: null,
  rejection_reason: null,
  front_media_id: '11111111-1111-4111-8111-111111111111',
  back_media_id: '22222222-2222-4222-8222-222222222222',
  selfie_media_id: '33333333-3333-4333-8333-333333333333',
  email: 'owner@example.test',
  profile_json: JSON.stringify({ displayName: 'Owner One' })
};

test('admin KYC list requires an admin session and maps media URLs', async () => {
  const denied = await kycList({ request: listRequest(), env: { DB: makeDb({ role: 'user' }) } });
  assert.equal(denied.status, 403);

  const response = await kycList({
    request: listRequest(),
    env: { DB: makeDb({ submissions: [submissionRow] }) }
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.submissions.length, 1);
  assert.equal(body.submissions[0].userName, 'Owner One');
  assert.equal(body.submissions[0].frontPhotoUrl, `/api/media/${submissionRow.front_media_id}`);
  assert.equal(body.submissions[0].status, 'pending');
});

test('admin KYC review approves a pending submission and verifies the profile', async () => {
  const db = makeDb({ submission: { ...submissionRow, profile_json: undefined } });
  const response = await kycReview({
    request: reviewRequest({ approved: true }),
    env: { DB: db },
    params: { id: SUBMISSION_ID }
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.submission.status, 'approved');
  assert.ok(db.executed.some(({ sql }) => sql.includes('UPDATE kyc_submissions')));
  assert.ok(db.executed.some(({ sql, values }) => sql.includes('UPDATE wallet_auth_users') && values.includes('approved')));
});

test('admin KYC review requires a reason to reject', async () => {
  const response = await kycReview({
    request: reviewRequest({ approved: false }),
    env: { DB: makeDb({}) },
    params: { id: SUBMISSION_ID }
  });
  assert.equal(response.status, 400);
});

test('admins can view private KYC evidence but other users cannot', async () => {
  const mediaId = '44444444-4444-4444-8444-444444444444';
  const envFor = (role) => ({
    DB: makeDb({ role }),
    MEDIA: {
      async get() { return { body: 'jpeg-bytes', httpEtag: null }; }
    }
  });
  const requestFor = () => new Request(`https://judmispark.example/api/media/${mediaId}`, {
    headers: { Cookie: `__Host-judmi_wallet_session=${ADMIN_TOKEN}` }
  });

  const denied = await mediaGet({ request: requestFor(), env: envFor('user'), params: { id: mediaId } });
  assert.equal(denied.status, 404);

  const allowed = await mediaGet({ request: requestFor(), env: envFor('admin'), params: { id: mediaId } });
  assert.equal(allowed.status, 200);
});
