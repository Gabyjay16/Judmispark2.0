import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('Profile has a dedicated Referrals button and hides own posted services', () => {
  const profile = read('src/components/ProfileView.tsx');
  const detail = read('src/components/ProfileDetailModal.tsx');
  assert.ok(profile.includes('Earn 150 CFA for each friend who joins') && profile.includes('onOpenReferralPromo'),
    'dedicated Referrals button in own Profile');
  assert.ok(profile.includes('https://judmispark.com/?ref='), 'canonical referral link');
  assert.ok(!profile.includes('MY SERVICES') && !profile.includes('getWorkerServices'),
    'own Profile does not show services posted on the Jobs page');
  assert.ok(detail.includes("txText('Services'") && detail.includes('getWorkerServices'),
    'visitors to their profile still see their services');
});

test('Lifestyle top quick pills are centered', () => {
  const lifestyle = read('src/components/LifestylePagesView.tsx');
  assert.ok(lifestyle.includes('flex items-center justify-center gap-1 flex-wrap'),
    'Link Up / Roommate / Travel / Talk pills are centered at the top');
});

test('Shared-link destination cards breathe with a glow until tapped', () => {
  const css = read('src/index.css');
  const glow = read('src/utils/deepLinkGlow.ts');
  assert.ok(css.includes('@keyframes jp-breathe-glow') && css.includes('.jp-link-highlight'),
    'breathing glow animation');
  assert.ok(glow.includes('readDeepLinkTarget') && glow.includes('onClickCapture'),
    'deep-link target detection and click-to-stop');
  for (const file of [
    'JobsServicesView.tsx', 'EventsView.tsx', 'TravelView.tsx',
    'TalkView.tsx', 'DjangiView.tsx', 'LifestylePagesView.tsx'
  ]) {
    const src = read(`src/components/${file}`);
    assert.ok(src.includes('useDeepLinkGlow') && src.includes('glowProps'),
      `${file} highlights its shared card and clears on tap`);
  }
});
