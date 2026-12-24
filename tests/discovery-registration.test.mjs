import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

test('discovery changes profile only by manual browsing, not by hydration', () => {
  const d = read('src/components/DiscoverView.tsx');
  assert.ok(d.includes("addEventListener('judmispark_storage_hydrated', onHydrated)"),
    'list still refreshes when members arrive from the server');
  assert.ok(d.includes('const wantedId = displayedProfileIdRef.current'),
    'current profile is pinned by id across refreshes');
  assert.ok(d.includes('const idx = ranked.findIndex((r) => r.profile.id === wantedId)'),
    'pinned profile keeps its (possibly re-ranked) position');
  assert.ok(!d.includes('setCurrentIndex(0);\n  };'),
    'loadProfiles must not reset the index to 0');
  assert.ok(d.includes('goToProfileIndex(safeIndex + 1)') && d.includes('goToProfileIndex(safeIndex - 1)'),
    'next/loop navigation remains manual and wraps around');
});

test('discovery never excludes swiped users and loops forever without an empty page', () => {
  const d = read('src/components/DiscoverView.tsx');
  assert.ok(d.includes('filterAndRankProfiles(allUsers, currentUser, filters, new Set(), blocked)'),
    'swiped IDs must not be passed to the filter');
  assert.ok(d.includes('ranked = filterAndRankProfiles(allUsers, currentUser, DEFAULT_DISCOVER_FILTERS, new Set(), new Set())'),
    'last-resort fallback guarantees a member is always shown');
  assert.ok(!d.includes('No Matching Profiles Right Now'),
    'the no-matching-profile message must be gone');
  assert.ok(d.includes('Finding members for you'), 'friendly refresh state replaces the empty page');
  assert.ok(d.includes('safeIndex'), 'out-of-range index is guarded');
  assert.ok(d.includes('type === \'pass\''));
  // pass must not remove cards from the list
  assert.ok(!d.includes('setRankedProfiles(nextRanked)'), 'passing must not empty the feed');
});

test('single-profile discovery explains why Next/Pass/arrows show the same person', () => {
  const d = read('src/components/DiscoverView.tsx');
  assert.ok(d.includes('showNoMoreProfilesToast'), 'explicit feedback replaces silent no-op wraps');
  assert.ok(d.includes('if (rankedProfiles.length === 1)'),
    'single-profile navigation must not wrap back to the same card silently');
  assert.ok(d.includes('verified photo member online'),
    'card states how many members currently qualify for Discovery');
});

test('super like button and handler are removed from discovery', () => {
  const d = read('src/components/DiscoverView.tsx');
  assert.ok(!d.includes('handleSuperLike'));
  assert.ok(!d.includes('Super Like'));
  assert.ok(!d.includes('fill-sky-500'));
  assert.ok(d.includes('handleHeartClick'), 'normal like button logic stays');
});

test('all mutual interests are visible on the discovery card and ribbon', () => {
  const d = read('src/components/DiscoverView.tsx');
  const c = read('src/components/DiscoverMediaCarousel.tsx');
  const a = read('src/utils/matchingAlgorithm.ts');
  assert.ok(!d.includes('currentProfile.interests.slice(0, 3)'), 'no truncation of interests');
  assert.ok(!d.includes('currentProfile.interests.length > 3'), 'no +N hidden interests');
  assert.ok(d.includes('const ordered = [...(currentProfile.interests || [])].sort'),
    'mutual interests are surfaced first');
  assert.ok(c.includes('{matchReasons.map((reason, rIdx) =>'), 'all match reasons shown');
  assert.ok(!c.includes('matchReasons.slice(0, 2)'));
  assert.ok(a.includes('const highlightInterests = sharedInterests.join(\', \')'), 'all shared hobbies listed');
  assert.ok(!a.includes('sharedInterests.slice(0, 2)'));
});

test('voice note is centered on profile views and discovery card', () => {
  const pv = read('src/components/ProfileView.tsx');
  const pd = read('src/components/ProfileDetailModal.tsx');
  const d = read('src/components/DiscoverView.tsx');
  assert.ok(pv.includes('flex flex-col items-center text-center'), 'own profile centers voice');
  assert.ok(pd.includes('justify-center flex-wrap'), 'profile detail centers voice header');
  assert.ok(
    d.includes('embedded={true}'),
    'discovery uses the integrated voice intro player'
  );
  assert.ok(
    d.includes('{renderFollowPill(currentProfile)}'),
    'follow pill shares the voice line, pinned right'
  );
  assert.ok(
    d.indexOf('renderFollowPill(currentProfile)') < d.indexOf('{/* Action Buttons:'),
    'follow pill sits above the action row, on the voice line'
  );
});

test('simple and Google users must upload a profile photo to complete full registration', () => {
  const r = read('src/components/RegistrationModal.tsx');
  assert.ok(r.includes('profilePhotoUploaded'), 'upload is tracked explicitly');
  assert.ok(r.includes("existingUser.registrationTier !== 'full'"),
    'only simple/Google (non-full) accounts are forced to upload');
  assert.ok(r.includes('You must upload a profile photo to complete full registration.'),
    'hard error when photo was not uploaded');
  assert.ok(r.includes('setProfilePhotoUploaded(true)'), 'flag set only after successful upload');
  assert.ok(r.includes("profilePhotoUrl: existingUser.registrationTier === 'full'"),
    'no default/Google avatar prefill for simple/Google users');
});

test('voice introduction and Follow share one polished bar', () => {
  const d = read('src/components/DiscoverView.tsx');
  const a = read('src/components/AudioPlayer.tsx');
  assert.ok(d.includes('Unified classy Voice Intro + Follow bar'), 'integrated voice bar');
  assert.ok(a.includes('embedded?: boolean') && a.includes('audio-player-embedded'),
    'embedded voice player variant');
  assert.ok(d.includes('discover-follow-btn') && d.includes('h-6 w-px bg-[#E5D9D1]'),
    'Follow pill sits on the right with a hairline divider');
  assert.ok(d.includes('Not fully registered yet'),
    'simple members carry a clear not-fully-registered hint');
});
