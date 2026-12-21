import { UserProfile, TownLocation, RelationshipIntention } from '../types';
import { calculateTownDistanceKm } from './cameroonTowns';
import { isDefaultAvatar } from './avatars';

export type MatchingSortMode = 'best_match' | 'same_town' | 'most_recent';

export interface DiscoverFilterOptions {
  sortMode: MatchingSortMode;
  town: TownLocation | 'All';
  country: string | 'All';
  maxDistanceKm: number; // 0 = Any distance, else 25..500 km
  minAge: number;
  maxAge: number;
  intention: RelationshipIntention | 'All';
}

export interface MatchScoreResult {
  score: number; // 0 - 100
  matchPercentage: number;
  reasons: string[];
  sharedInterests: string[];
  isSameTown: boolean;
  isSameIntention: boolean;
  isAgeCompatible: boolean;
  distanceKm: number | null;
}

export const DEFAULT_DISCOVER_FILTERS: DiscoverFilterOptions = {
  sortMode: 'best_match',
  town: 'All',
  country: 'All',
  maxDistanceKm: 0,
  minAge: 18,
  maxAge: 55,
  intention: 'All'
};

export function calculateMatchScore(currentUser: UserProfile, candidate: UserProfile): MatchScoreResult {
  let score = 42;
  const reasons: string[] = [];

  const isSameTown = candidate.town.toLowerCase() === currentUser.town.toLowerCase();
  const distanceKm = calculateTownDistanceKm(currentUser.town, candidate.town);

  if (isSameTown) {
    score += 30;
    reasons.push(`Same town (${candidate.town})`);
  } else if (distanceKm !== null && distanceKm <= 100) {
    score += 14;
    reasons.push(`${distanceKm} km away`);
  }

  const userInterestsLower = (currentUser.interests || []).map(i => i.toLowerCase().trim());
  const sharedInterests = (candidate.interests || []).filter(interest =>
    userInterestsLower.includes(interest.toLowerCase().trim())
  );

  if (sharedInterests.length > 0) {
    const interestPoints = Math.min(25, sharedInterests.length * 8);
    score += interestPoints;
    // Show every shared interest so mutual interests are fully visible on the card.
    const highlightInterests = sharedInterests.join(', ');
    reasons.push(`${sharedInterests.length} shared hobby${sharedInterests.length > 1 ? 's' : ''} (${highlightInterests})`);
  }

  const candidateIntents: string[] = candidate.relationshipIntentions || [candidate.relationshipIntention];
  const userIntents: string[] = currentUser.relationshipIntentions || [currentUser.relationshipIntention];
  const isSameIntention = candidateIntents.some(ci =>
    userIntents.some(ui => ui === ci || (typeof ui === 'string' && ui.includes(ci)) || (typeof ci === 'string' && ci.includes(ui)))
  );
  if (isSameIntention) {
    score += 20;
    reasons.push('Shared intention');
  } else {
    const compatiblePairs = [
      ['Relationship', 'Marriage'],
      ['Marriage', 'Relationship'],
      ['Friendship', 'Casual social connection'],
      ['Casual social connection', 'Just meeting people'],
      ['Networking', 'Just meeting people']
    ];
    const isCompatible = compatiblePairs.some(([a, b]) =>
      candidateIntents.some(ci => ci.includes(a)) && userIntents.some(ui => ui.includes(b))
    );
    if (isCompatible) {
      score += 10;
      reasons.push('Compatible goal');
    }
  }

  let isAgeCompatible = false;
  if (candidate.age && currentUser.age) {
    const ageDiff = Math.abs(candidate.age - currentUser.age);
    if (ageDiff <= 3) {
      score += 8;
      isAgeCompatible = true;
      reasons.push('Similar age');
    } else if (ageDiff <= 6) {
      score += 4;
      isAgeCompatible = true;
    }
  }

  if (candidate.isVerified) {
    score += 5;
  }

  const matchPercentage = Math.min(99, Math.max(45, Math.round(score)));

  return {
    score: matchPercentage,
    matchPercentage,
    reasons,
    sharedInterests,
    isSameTown,
    isSameIntention,
    isAgeCompatible,
    distanceKm
  };
}

export function filterAndRankProfiles(
  allProfiles: UserProfile[],
  currentUser: UserProfile,
  filters: DiscoverFilterOptions,
  swipedIds: Set<string>,
  blockedIds: Set<string>
): { profile: UserProfile; match: MatchScoreResult }[] {
  const eligible = allProfiles.filter(p => {
    if (p.id === currentUser.id) return false;
    // Only show members with a real uploaded profile picture — no stock/Google
    // avatars in Discovery.
    if (isDefaultAvatar(p.profilePicture)) return false;
    if (p.status === 'suspended' || p.status === 'banned') return false;
    if (blockedIds.has(p.id)) return false;
    if (swipedIds.has(p.id)) return false;

    if (filters.country && filters.country !== 'All') {
      const pCountry = (p.nationality || 'Cameroon').toLowerCase();
      if (pCountry !== filters.country.toLowerCase()) return false;
    }

    if (filters.town !== 'All' && String(p.town || '').toLowerCase() !== filters.town.toLowerCase()) {
      return false;
    }

    if (filters.maxDistanceKm > 0) {
      const dist = calculateTownDistanceKm(currentUser.town, p.town);
      if (dist !== null && dist > filters.maxDistanceKm) {
        return false;
      }
    }

    const age = p.age || 20;
    if (age < filters.minAge || age > filters.maxAge) {
      return false;
    }

    if (filters.intention !== 'All') {
      const pIntents: string[] = p.relationshipIntentions || [p.relationshipIntention];
      const matchIntent = pIntents.some(pi => pi === filters.intention || (typeof pi === 'string' && pi.includes(filters.intention)));
      if (!matchIntent) {
        return false;
      }
    }

    return true;
  });

  const scored = eligible.map(profile => ({
    profile,
    match: calculateMatchScore(currentUser, profile)
  }));

  if (filters.sortMode === 'best_match') {
    scored.sort((a, b) => b.match.matchPercentage - a.match.matchPercentage);
  } else if (filters.sortMode === 'same_town') {
    scored.sort((a, b) => {
      if (a.match.isSameTown && !b.match.isSameTown) return -1;
      if (!a.match.isSameTown && b.match.isSameTown) return 1;
      const distA = a.match.distanceKm ?? 9999;
      const distB = b.match.distanceKm ?? 9999;
      if (distA !== distB) return distA - distB;
      return b.match.matchPercentage - a.match.matchPercentage;
    });
  } else if (filters.sortMode === 'most_recent') {
    scored.sort((a, b) => {
      const dateA = new Date(a.profile.createdAt || 0).getTime();
      const dateB = new Date(b.profile.createdAt || 0).getTime();
      return dateB - dateA;
    });
  }

  return scored;
}
