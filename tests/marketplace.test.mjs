import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestGet as jobsGet, onRequestPost as jobsPost } from '../functions/api/marketplace/jobs.js';
import { onRequestGet as servicesGet, onRequestPost as servicesPost, onRequestDelete as servicesDelete } from '../functions/api/marketplace/services.js';

function makeMarketplaceEnv() {
  const jobs = [];
  const services = [];
  const sessions = new Map([
    ['tok-a', { account_id: 'acc-a', app_user_id: 'usr-a', wallet_id: 'WLT-A', email: 'a@example.test', profile_json: JSON.stringify({ id: 'usr-a' }) }],
    ['tok-b', { account_id: 'acc-b', app_user_id: 'usr-b', wallet_id: 'WLT-B', email: 'b@example.test', profile_json: JSON.stringify({ id: 'usr-b' }) }]
  ]);

  return {
    DB: {
      prepare(sql) {
        return {
          values: [],
          bind(...values) { this.values = values; return this; },
          async first() {
            const v = this.values;
            if (sql.includes('FROM wallet_sessions')) {
              return sessions.get('tok-a');
            }
            return null;
          },
          async all() {
            if (sql.includes('FROM marketplace_jobs')) return { results: jobs };
            if (sql.includes('FROM marketplace_services')) return { results: services };
            return { results: [] };
          },
          async run() {
            const v = this.values;
            if (sql.includes('INSERT INTO marketplace_jobs')) {
              jobs.unshift({ id: v[0], owner_account_id: v[1], owner_app_user_id: v[2], status: v[3], data_json: v[4], created_at: v[5] });
              return { success: true, meta: { changes: 1 } };
            }
            if (sql.includes('INSERT INTO marketplace_services')) {
              services.unshift({ id: v[0], owner_account_id: v[1], owner_app_user_id: v[2], status: v[3], data_json: v[4], created_at: v[5] });
              return { success: true, meta: { changes: 1 } };
            }
            if (sql.includes('DELETE FROM marketplace_services')) {
              const idx = services.findIndex((s) => s.id === v[0] && s.owner_account_id === v[1]);
              if (idx === -1) return { success: true, meta: { changes: 0 } };
              services.splice(idx, 1);
              return { success: true, meta: { changes: 1 } };
            }
            return { success: true, meta: { changes: 0 } };
          }
        };
      }
    }
  };
}

test('services and jobs created by one account are visible to all accounts and guests', async () => {
  const env = makeMarketplaceEnv();

  const createSvc = await servicesPost({
    request: new Request('https://judmispark.com/api/marketplace/services', {
      method: 'POST',
      headers: { Origin: 'https://judmispark.com', 'Content-Type': 'application/json', Cookie: '__Host-judmi_wallet_session=tok-a' },
      body: JSON.stringify({ service: { jobTitle: 'Plumber', description: 'Fast repairs', town: 'Douala' } })
    }),
    env
  });
  assert.equal(createSvc.status, 201);
  const createdSvc = await createSvc.json();
  assert.equal(createdSvc.service.jobTitle, 'Plumber');

  const createJob = await jobsPost({
    request: new Request('https://judmispark.com/api/marketplace/jobs', {
      method: 'POST',
      headers: { Origin: 'https://judmispark.com', 'Content-Type': 'application/json', Cookie: '__Host-judmi_wallet_session=tok-a' },
      body: JSON.stringify({ job: { title: 'Graphic Designer', description: 'Logo work', town: 'Bamenda' } })
    }),
    env
  });
  assert.equal(createJob.status, 201);

  // Guest / another account can read both
  const listSvc = await servicesGet({ env });
  assert.equal(listSvc.status, 200);
  const svcBody = await listSvc.json();
  assert.equal(svcBody.services.length, 1);
  assert.equal(svcBody.services[0].jobTitle, 'Plumber');

  const listJobs = await jobsGet({ env });
  assert.equal(listJobs.status, 200);
  const jobsBody = await listJobs.json();
  assert.equal(jobsBody.jobs.length, 1);
  assert.equal(jobsBody.jobs[0].title, 'Graphic Designer');

  // Owner can delete their own service
  const delRes = await servicesDelete({
    request: new Request('https://judmispark.com/api/marketplace/services', {
      method: 'DELETE',
      headers: { Origin: 'https://judmispark.com', 'Content-Type': 'application/json', Cookie: '__Host-judmi_wallet_session=tok-a' },
      body: JSON.stringify({ id: createdSvc.service.id })
    }),
    env
  });
  assert.equal(delRes.status, 200);
  assert.equal((await (await servicesGet({ env })).json()).services.length, 0);
});

test('service with empty description is accepted and stays empty (no generated text)', async () => {
  const env = makeMarketplaceEnv();
  const createSvc = await servicesPost({
    request: new Request('https://judmispark.com/api/marketplace/services', {
      method: 'POST',
      headers: { Origin: 'https://judmispark.com', 'Content-Type': 'application/json', Cookie: '__Host-judmi_wallet_session=tok-a' },
      body: JSON.stringify({ service: { jobTitle: 'Barber', description: '   ', town: 'Douala' } })
    }),
    env
  });
  assert.equal(createSvc.status, 201);
  const created = await createSvc.json();
  assert.equal(created.service.description, '');
});
