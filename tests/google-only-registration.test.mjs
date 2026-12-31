import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

test('simple registration is removed from every UI entry point', () => {
  const modal = read('../src/components/RegistrationModal.tsx');
  const landing = read('../src/components/LandingHomeView.tsx');
  const app = read('../src/App.tsx');
  const i18n = read('../src/utils/i18n.ts');

  assert.ok(!modal.includes('handleSimpleSubmit'), 'simple signup handler removed');
  assert.ok(!modal.includes('simpleForm'), 'simple form state removed');
  assert.ok(!modal.includes("mode === 'simple'"), 'simple mode switcher removed');
  assert.ok(!modal.includes('/api/auth/register'), 'no simple signup submit endpoint');
  assert.ok(!landing.includes("onOpenRegister('simple')"), 'landing has no simple signup CTA');
  assert.ok(!landing.includes('t.simpleRegisterTitle'), 'landing no longer shows Simple Registration title');
  assert.ok(!app.includes("mode: 'simple'"), 'app no longer opens simple registration mode');
  assert.ok(!/Simple Registration|Inscription Simple|Simple Sign Up|Inscription Simple/i.test(i18n),
    'no simple registration labels in translations');
});

test('registration is Google auth plus photo and town', () => {
  const googleModal = read('../src/components/GoogleRegistrationModal.tsx');
  const googleAction = read('../src/components/GoogleSignInAction.tsx');
  const gate = read('../src/components/ProfileCompletionGate.tsx');
  const complete = read('../functions/api/auth/complete-google-profile.js');
  const googleApi = read('../functions/api/auth/google.js');

  assert.ok(googleModal.includes('/api/auth/google'), 'guest signup calls Google auth');
  assert.ok(googleAction.includes('GoogleSignInButton'), 'Google button is the registration entry');
  assert.ok(gate.includes('Your town (required)') && gate.includes('profile photo'),
    'gate collects photo and location');
  assert.ok(complete.includes('isAcceptedProfilePicture(profilePicture)') && complete.includes('town.length < 2'),
    'server requires both a real photo and town to complete Google registration');
  assert.ok(googleApi.includes('profile.profileCompleted = false'), 'new Google accounts require onboarding');
});

test('full registration remains the Match unlock step and reuses the photo', () => {
  const match = read('../src/components/MatchView.tsx');
  const modal = read('../src/components/RegistrationModal.tsx');
  const app = read('../src/App.tsx');

  assert.ok(match.includes('Full registration required for Match'), 'Match still requires full registration');
  assert.ok(modal.includes('registrationVoiceUrl: voiceUrl') && modal.includes("registrationTier: 'full'"),
    'full registration collects the voice intro');
  assert.ok(modal.includes('existingRealPhoto') && modal.includes('no need to upload it again'),
    'full registration reuses the photo from Google onboarding');
  assert.ok(app.includes('onUpgradeFullRegistration={() => setRegistrationModal(true)}'),
    'Match/profile upgrade opens full registration');
});
