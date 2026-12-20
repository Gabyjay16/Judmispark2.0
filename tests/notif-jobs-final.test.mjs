import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

test('read notifications are deleted server-side so they cannot resurrect', () => {
  const r = read('functions/api/push/read.js');
  assert.ok(r.includes('DELETE FROM push_notifications WHERE app_user_id = ? AND conversation_id = ?'), 'conversation read deletes rows');
  assert.ok(r.includes('DELETE FROM push_notifications WHERE app_user_id = ?'), 'mark-all deletes rows');
  assert.ok(!r.includes('UPDATE push_notifications SET read_at'), 'no more read_at flag');
  const app = read('src/App.tsx');
  assert.ok(app.includes('markReadReliable'), 'reliable read marking');
  assert.ok(app.includes('window.addEventListener(\'online\', flushReadMarks)'), 'retry on reconnect');
});

test('job type supports one-time gig and salary is required', () => {
  const t = read('src/types.ts');
  assert.ok(t.includes("'One-time gig'"), 'type includes one-time gig');
  const j = read('src/components/JobsServicesView.tsx');
  assert.ok(j.includes("['Full-time', 'Part-time', 'One-time gig'] as const"), '3-way selector');
  assert.ok(j.includes('grid-cols-3'), '3-column layout');
  assert.ok(j.includes('required'), 'salary input required');
  assert.ok(j.includes('Please enter the salary/budget'), 'salary validation');
});

test('jobs have an owner edit flow using the PUT endpoint', () => {
  const j = read('src/components/JobsServicesView.tsx');
  assert.ok(j.includes('editingJobId'), 'edit state');
  assert.ok(j.includes('handleOpenEditJob'), 'edit handler');
  assert.ok(j.includes("method: 'PUT'"), 'uses PUT for edits');
  assert.ok(j.includes('Edit Job / Gig'), 'edit modal title');
  assert.ok(j.includes('Pencil'), 'edit button');
});

test('shareable job link is ID-based and deep-links guests to a read-only card', () => {
  const j = read('src/components/JobsServicesView.tsx');
  assert.ok(j.includes('/?job=${encodeURIComponent(id)}'), 'ID-based share URL');
  assert.ok(j.includes('job.employmentType'), 'share text includes job type');
  const app = read('src/App.tsx');
  assert.ok(app.includes("params.get('job') || params.get('listing')"), 'parses job deep link');
  assert.ok(app.includes('setGuestBrowseView(\'jobs\')'), 'guest lands on jobs');
  assert.ok(app.includes('pendingSharedJobIdRef'), 'returns to job after registration');
  assert.ok(j.includes('isGuest ? <ShieldCheck'), 'guest sees Apply CTA');
});
