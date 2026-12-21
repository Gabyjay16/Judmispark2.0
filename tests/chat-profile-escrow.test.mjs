import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isAcceptedProfilePicture as serverAccepted } from '../functions/api/wallet/auth/_shared.js';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

test('default/stock/Google avatars are detected; uploads are accepted (server)', () => {
  assert.equal(serverAccepted(''), false);
  assert.equal(serverAccepted('https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500'), false);
  assert.equal(serverAccepted('https://lh3.googleusercontent.com/a/abc'), false);
  assert.equal(serverAccepted('/api/media/123e4567-e89b-42d3-a456-426614174000'), true);
  assert.equal(serverAccepted('https://cdn.example.com/my-real-selfie.jpg'), true);
  const util = read('src/utils/avatars.ts');
  assert.ok(util.includes('googleusercontent.com'), 'client util detects Google avatars');
  assert.ok(util.includes('photo-1534528741775-53994a69daeb'), 'client util detects stock avatars');
});

test('server enforces real photo for full registration', () => {
  const reg = read('functions/api/wallet/auth/register.js');
  assert.ok(reg.includes('isAcceptedProfilePicture(input.profilePicture)'), 'register checks photo');
  assert.ok(reg.includes('Boolean(safeHttpsUrl(input.registrationVoiceUrl))'), 'register checks voice too');
  const profile = read('functions/api/auth/profile.js');
  assert.ok(profile.includes('isAcceptedProfilePicture(input.profilePicture)'), 'profile PUT checks photo');
});

test('discovery filters out default-avatar members', () => {
  const m = read('src/utils/matchingAlgorithm.ts');
  assert.ok(m.includes("if (isDefaultAvatar(p.profilePicture)) return false"), 'eligibility guard');
  const reg = read('src/components/RegistrationModal.tsx');
  assert.ok(reg.includes('isDefaultAvatar(formData.profilePhotoUrl)'), 'no default fallback for full');
});

test('job inquiry sends use server-accepted msg_ ids (no duplicate)', () => {
  const j = read('src/components/JobsServicesView.tsx');
  assert.ok(j.includes("id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`"), 'accepted id format');
  assert.ok(!j.includes("id: `inq_msg_${Date.now()}`"), 'old duplicate-causing id gone');
});

test('all chat hydrations dedupe by fingerprint via mergeIntoKey', () => {
  const s = read('src/utils/storage.ts');
  assert.ok(s.includes('messageFingerprint'), 'fingerprint helper exists');
  assert.ok(s.includes('isMessageKey'), 'dedupe limited to message keys');
  assert.ok(s.includes('mergeIntoKey(STORAGE_KEYS.JOB_INQUIRY_MESSAGES'), 'job chat merged');
  assert.ok(s.includes('mergeIntoKey(STORAGE_KEYS.EVENT_MESSAGES'), 'event chat merged');
  assert.ok(s.includes('mergeIntoKey(STORAGE_KEYS.PAGE_CHAT_MESSAGES'), 'page chat merged');
  assert.ok(s.includes('mergeIntoKey(STORAGE_KEYS.TRIP_CHAT_MESSAGES'), 'trip chat merged');
  assert.ok(s.includes('mergeIntoKey(STORAGE_KEYS.ADMIN_SUPPORT_MESSAGES'), 'support chat merged');
});

test('jobs support creator and applicant escrow choices', () => {
  const t = read('src/types.ts');
  assert.ok(t.includes('escrowPlan?: EscrowPlan | null;'), 'job escrow field');
  assert.ok(t.includes('applicantEscrowPlans?: Record<string, EscrowPlan>;'), 'per-applicant plans');
  const j = read('src/components/JobsServicesView.tsx');
  assert.ok(j.includes('escrowPlan: newJob.escrowPlan || undefined'), 'creator saves plan');
  assert.ok(j.includes("newJob.employmentType === 'One-time gig'"), 'picker gated to one-time gig');
  assert.ok(j.includes('handleSetApplicantEscrow'), 'applicant choice handler');
  assert.ok(j.includes('escrowPlan: (() => {'), 'plan carried into inquiry');
});
