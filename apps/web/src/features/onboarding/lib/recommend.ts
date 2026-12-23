import type { Catalog, CatalogTrack, UserSettings } from '@guild/shared';
import { ONBOARDING_GOALS, type OnboardingGoal } from '@guild/shared/onboarding';

/**
 * Picks the tracks a new member should start with, from what they told the wizard:
 * the tracks they chose, their goal and their experience. Pure and deterministic, so the
 * same answers always produce the same plan.
 */

export interface RecommendationInput {
  /** Track ids the member picked. */
  interests: ReadonlyArray<string>;
  /** Id of one of ONBOARDING_GOALS, or null. */
  goalId: string | null;
  experience: UserSettings['experience'];
}

export interface Recommendation {
  track: CatalogTrack;
  /** One short sentence that says why this track is on the list. */
  reason: string;
}

/** Tracks that teach the ground every other track stands on: a good first stop for a beginner. */
const FOUNDATION_TRACKS = ['marketing-strategy', 'customer-research', 'offers', 'copywriting', 'lead-generation', 'positioning'];

/** Categories that reward experience: synthesis, measurement and specialised playbooks. */
const ADVANCED_CATEGORIES = ['masters', 'retention-growth', 'modern-edge'];

const PICKED = 60;
const GOAL_TRACK = 50;
const GOAL_CATEGORY = 20;
const LEVEL_FIT = 10;

function scoreTrack(track: CatalogTrack, input: RecommendationInput, goal: OnboardingGoal | undefined): { score: number; reason: string } {
  let score = 0;
  const picked = input.interests.includes(track.id);
  if (picked) score += PICKED;

  let fitsGoal = false;
  if (goal) {
    const position = goal.tracks.indexOf(track.id);
    if (position !== -1) {
      score += GOAL_TRACK - position * 3;
      fitsGoal = true;
    } else {
      const categoryPosition = goal.categories.indexOf(track.category);
      if (categoryPosition !== -1) {
        score += GOAL_CATEGORY - categoryPosition * 2;
        fitsGoal = true;
      }
    }
  }

  const foundation = FOUNDATION_TRACKS.includes(track.id);
  if (input.experience === 'advanced') {
    if (ADVANCED_CATEGORIES.includes(track.category)) score += LEVEL_FIT;
  } else if (foundation) {
    score += input.experience === 'beginner' ? LEVEL_FIT + 5 : LEVEL_FIT;
  }

  let reason: string;
  if (picked && fitsGoal && goal) reason = `You picked it, and it fits your goal: ${goal.label.toLowerCase()}.`;
  else if (picked) reason = 'You picked this track.';
  else if (fitsGoal && goal) reason = `Fits your goal: ${goal.label.toLowerCase()}.`;
  else if (foundation) reason = 'A foundation the other tracks build on.';
  else reason = 'A solid place to start.';
  return { score, reason };
}

/**
 * The best tracks to start with, best first. Only tracks with at least one published lesson are
 * recommended (a member cannot start a track that has nothing in it yet), so the list is empty
 * while the library is.
 */
export function recommendTracks(catalog: Catalog, input: RecommendationInput, limit = 3): Recommendation[] {
  const goal = ONBOARDING_GOALS.find((candidate) => candidate.id === input.goalId);
  return catalog.tracks
    .filter((track) => track.lessons > 0)
    .map((track, index) => ({ track, index, ...scoreTrack(track, input, goal) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, Math.max(0, limit))
    .map(({ track, reason }) => ({ track, reason }));
}
