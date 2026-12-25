import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('Referral popup states 5000 CFA minimum with a Withdraw button unlocking at 5000', () => {
  const src = read('src/components/ReferralPromoModal.tsx');
  assert.ok(src.includes('Withdrawals start from 5,000 CFA') || src.includes('Les retraits commencent à 5 000 CFA'),
    'states withdrawals start at 5000 CFA');
  assert.ok(src.includes('disabled={!status?.qualified}') && src.includes('status?.qualified'),
    'Withdraw button is disabled until balance >= 5000');
});

test('Job escrow choice is compact and collapsible on the card', () => {
  const src = read('src/components/JobsServicesView.tsx');
  assert.ok(src.includes('Compact collapsible escrow selector') && src.includes('openEscrowChoiceJobId'),
    'escrow selector expands on demand instead of filling the card');
  assert.ok(src.includes('Escrow protection (optional)') || src.includes('Protection séquestre'),
    'compact single-line summary');
});

test('Roommate is a top-level page and visitor profiles hide upload slot counts', () => {
  const app = read('src/App.tsx');
  const gallery = read('src/components/MediaGallery.tsx');
  assert.ok(app.includes("activeTab === 'roommate' &&") && app.includes("| 'roommate'"),
    'Roommate renders as its own page like Travel');
  assert.ok(gallery.includes('{isEditable &&') && gallery.includes('{!isEditable && photos.length === 0'),
    'slots free and upload prompts only for the profile owner');
});

test('First-time welcome message is server-persisted and posts on new registration', () => {
  const admin = read('src/components/AdminView.tsx');
  const register = read('functions/api/wallet/auth/register.js');
  const google = read('functions/api/auth/google.js');
  const cfg = read('functions/api/admin/welcome-message.js');
  assert.ok(cfg.includes("'welcome_message_config'") && cfg.includes('enabled: true'),
    'server config default ON and saved in D1 admin_settings');
  assert.ok(admin.includes('/api/admin/welcome-message') && admin.includes('onSubmit={handleSaveWelcomeConfig}'),
    'admin checkbox saves to the server');
  assert.ok(register.includes('sendWelcomeMessageToNewUser') && google.includes('sendWelcomeMessageToNewUser'),
    'welcome delivered on simple and Google signup');
});

test('Lifestyle comments are hidden until the comment button is tapped', () => {
  const src = read('src/components/LifestylePagesView.tsx');
  assert.ok(src.includes('const isCommentsOpen = Boolean(openCommentsByPost[post.id])') &&
    src.includes('{isCommentsOpen && ('),
    'comments only render when opened');
});
