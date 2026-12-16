import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as submitKyc } from '../functions/api/kyc/submissions.js';
import { onRequestPost as uploadMedia } from '../functions/api/media/index.js';
import { onRequestGet as getMedia } from '../functions/api/media/[id].js';

const OWNER_ACCOUNT = 'account-owner';
const USER_ID = 'app-user-owner';
const TOKEN = 'test-session-token';
const MEDIA_ID = '123e4567-e89b-42d3-a456-426614174000';
const JPEG_DATA_URL = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString('base64')}`;

function sessionCookie() {
  return `__Host-judmi_wallet_session=${TOKEN}`;
}

function makeDb({ activeStatus = null, media = null, batchError = false } = {}) {
  const db = {
    statements: [],
    async batch(statements) {
      if (batchError) throw new Error('simulated D1 batch failure');
      return statements.map(() => ({ success: true }));
    },
    prepare(sql) {
      const statement = {
        sql,
        values: [],
        bind(...values) { this.values = values; return this; },
        async first() {
          if (sql.includes('FROM wallet_sessions')) {
            return { account_id: OWNER_ACCOUNT, app_user_id: USER_ID, wallet_id: 'wallet-owner', email: 'owner@example.test', profile_json: JSON.stringify({ id: USER_ID }) };
          }
          if (sql.includes('FROM kyc_submissions')) return activeStatus ? { status: activeStatus } : null;
          if (sql.includes('FROM media WHERE id')) return media;
          return null;
        },
        async run() { return { success: true }; }
      };
      db.statements.push(statement);
      return statement;
    }
  };
  return db;
}

function makeEnv(options = {}) {
  const deleted = [];
  const stored = [];
  let putCount = 0;
  const env = {
    DB: makeDb(options),
    MEDIA: {
      async put(key, bytes, metadata) {
        putCount += 1;
        if (options.failPutAt === putCount) throw new Error('simulated R2 put failure');
        stored.push({ key, bytes, metadata });
      },
      async delete(key) { deleted.push(key); },
      async get(key) {
        if (options.failGet) throw new Error('simulated R2 read failure');
        return options.object || { body: new Uint8Array([1, 2, 3]) };
      }
    }
  };
  return { env, deleted, stored };
}

function kycRequest({ images = [JPEG_DATA_URL, JPEG_DATA_URL, JPEG_DATA_URL], cookie = sessionCookie() } = {}) {
  return new Request('https://judmispark.example/api/kyc/submissions', {
    method: 'POST',
    headers: {
      Origin: 'https://judmispark.example',
      'Content-Type': 'application/json',
      Cookie: cookie
    },
    body: JSON.stringify({
      documentType: 'national_id',
      frontPhotoDataUrl: images[0],
      backPhotoDataUrl: images[1],
      selfiePhotoDataUrl: images[2]
    })
  });
}

test('KYC submission rejects unauthenticated requests before storing evidence', async () => {
  const { env, stored } = makeEnv();
  const response = await submitKyc({ request: kycRequest({ cookie: '' }), env });
  assert.equal(response.status, 401);
  assert.equal(stored.length, 0);
});

test('KYC submission rejects MIME/signature mismatch before storing evidence', async () => {
  const { env, stored } = makeEnv();
  const invalidPng = `data:image/png;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString('base64')}`;
  const response = await submitKyc({ request: kycRequest({ images: [invalidPng, JPEG_DATA_URL, JPEG_DATA_URL] }), env });
  assert.equal(response.status, 400);
  assert.equal(stored.length, 0);
});

test('KYC submission binds its D1 record and private R2 objects to the authenticated owner', async () => {
  const { env, stored } = makeEnv();
  const response = await submitKyc({ request: kycRequest(), env });
  const body = await response.json();
  assert.equal(response.status, 201);
  assert.equal(body.submission.status, 'pending');
  assert.equal(stored.length, 3);
  assert.ok(stored.every((item) => item.key.startsWith(`private/kyc/${OWNER_ACCOUNT}/`)));
  assert.ok(stored.every((item) => item.metadata.customMetadata.accountId === OWNER_ACCOUNT));
  const inserts = env.DB.statements.filter((statement) => statement.sql.includes('INSERT INTO media'));
  assert.equal(inserts.length, 3);
  assert.ok(inserts.every((statement) => statement.values.includes(OWNER_ACCOUNT)));
  const submissionInsert = env.DB.statements.find((statement) => statement.sql.includes('INSERT INTO kyc_submissions'));
  assert.ok(submissionInsert);
  assert.equal(submissionInsert.values[1], OWNER_ACCOUNT);
  assert.equal(submissionInsert.values[2], USER_ID);
});

test('KYC submission rejects an existing pending request before writing files', async () => {
  const { env, stored } = makeEnv({ activeStatus: 'pending' });
  const response = await submitKyc({ request: kycRequest(), env });
  assert.equal(response.status, 409);
  assert.equal(stored.length, 0);
});

test('KYC submission cleans up already-uploaded R2 objects if a later upload fails', async () => {
  const { env, deleted } = makeEnv({ failPutAt: 3 });
  const response = await submitKyc({ request: kycRequest(), env });
  assert.equal(response.status, 503);
  assert.equal(deleted.length, 2);
});

test('KYC submission cleans up all private R2 objects if the D1 batch fails', async () => {
  const { env, deleted } = makeEnv({ batchError: true });
  const response = await submitKyc({ request: kycRequest(), env });
  assert.equal(response.status, 503);
  assert.equal(deleted.length, 3);
});

test('private media is not found for anonymous or non-owner requests', async (t) => {
  const metadata = {
    object_key: 'private/kyc/account-owner/evidence',
    content_type: 'image/jpeg',
    is_attachment: 1,
    owner_account_id: OWNER_ACCOUNT,
    purpose: 'kyc',
    visibility: 'private'
  };
  const { env } = makeEnv({ media: metadata });
  const anonymous = await getMedia({
    request: new Request(`https://judmispark.example/api/media/${MEDIA_ID}`),
    params: { id: MEDIA_ID },
    env
  });
  assert.equal(anonymous.status, 404);

  const nonOwnerEnv = makeEnv({ media: metadata }).env;
  nonOwnerEnv.DB.prepare = (sql) => ({
    bind() { return this; },
    async first() {
      if (sql.includes('FROM wallet_sessions')) return {
        account_id: 'different-account', app_user_id: 'different-user', profile_json: JSON.stringify({ id: 'different-user' })
      };
      if (sql.includes('FROM media WHERE id')) return metadata;
      return null;
    }
  });
  const nonOwner = await getMedia({
    request: new Request(`https://judmispark.example/api/media/${MEDIA_ID}`, { headers: { Cookie: sessionCookie() } }),
    params: { id: MEDIA_ID },
    env: nonOwnerEnv
  });
  assert.equal(nonOwner.status, 404);
  t.diagnostic('Private evidence remains unreadable without a matching session account.');
});

test('private media is served to its authenticated owner with no-store caching', async () => {
  const metadata = {
    object_key: 'private/kyc/account-owner/evidence',
    content_type: 'image/jpeg',
    is_attachment: 1,
    owner_account_id: OWNER_ACCOUNT,
    purpose: 'kyc',
    visibility: 'private'
  };
  const { env } = makeEnv({ media: metadata });
  const response = await getMedia({
    request: new Request(`https://judmispark.example/api/media/${MEDIA_ID}`, { headers: { Cookie: sessionCookie() } }),
    params: { id: MEDIA_ID },
    env
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(response.headers.get('Content-Disposition'), 'attachment');
});

test('public media upload accepts voice data URLs that carry codec parameters', async () => {
  const stored = [];
  const db = {
    prepare(sql) {
      return {
        bind() { return this; },
        async first() {
          if (sql.includes('FROM wallet_sessions')) {
            return {
              account_id: OWNER_ACCOUNT,
              app_user_id: USER_ID,
              wallet_id: 'wallet-owner',
              email: 'owner@example.test',
              profile_json: JSON.stringify({ id: USER_ID })
            };
          }
          if (sql.includes('media_upload_limits')) return { uploads: 1 };
          return null;
        },
        async run() { return { success: true }; }
      };
    }
  };
  const env = {
    DB: db,
    MEDIA: {
      async put(key, bytes, metadata) { stored.push({ key, bytes, metadata }); },
      async delete() {}
    }
  };
  const audioBytes = Buffer.from([0x1a, 0x45, 0xdf, 0xa3]);
  const response = await uploadMedia({
    request: new Request('https://judmispark.example/api/media', {
      method: 'POST',
      headers: {
        Origin: 'https://judmispark.example',
        'Content-Type': 'application/json',
        Cookie: sessionCookie()
      },
      body: JSON.stringify({
        dataUrl: `data:audio/webm;codecs=opus;base64,${audioBytes.toString('base64')}`,
        filename: 'voice-note.webm'
      })
    }),
    env
  });
  assert.equal(response.status, 201);
  const body = await response.json();
  assert.match(body.url, /^\/api\/media\//);
  assert.equal(stored.length, 1);
  assert.equal(stored[0].metadata.httpMetadata.contentType, 'audio/webm');
});
