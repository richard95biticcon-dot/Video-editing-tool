import type { ClipCriterion } from './types';

/**
 * What makes a moment from a long recording worth cutting. Weights sum to 1.
 * `high` is what earns a 9 or 10, `low` what earns a 1 to 3.
 */
export const CLIP_CRITERIA: ClipCriterion[] = [
  {
    id: 'hook',
    name: 'Opening line',
    weight: 0.2,
    question: 'Would a stranger stop on the first sentence alone?',
    high: 'The first line is a claim, a number, an admission or a disagreement, and it lands within two seconds.',
    low: 'It opens on a greeting, a setup or the tail of somebody else\'s question.',
  },
  {
    id: 'standalone',
    name: 'Stands alone',
    weight: 0.15,
    question: 'Does it make sense to someone who has never heard of the show?',
    high: 'Every name, place and "it" is clear from the clip itself or from one short headline.',
    low: 'It leans on something said earlier, or on already knowing who the guest is.',
  },
  {
    id: 'payoff',
    name: 'Payoff',
    weight: 0.15,
    question: 'Does it deliver what the opening promises?',
    high: 'An answer, a punchline or a turn arrives in the last third, and the clip ends right after it.',
    low: 'It trails off, or the good part comes after the clip has ended.',
  },
  {
    id: 'tension',
    name: 'Tension',
    weight: 0.12,
    question: 'Is something left unresolved for the viewer to wait for?',
    high: 'A disagreement, a risk, a secret or a question stays open until near the end.',
    low: 'Everyone agrees, and the whole point is made in the first five seconds.',
  },
  {
    id: 'emotion',
    name: 'Real feeling',
    weight: 0.1,
    question: 'Can you hear or see somebody feel something?',
    high: 'A laugh that takes over, a crack in the voice, anger or delight that was not planned.',
    low: 'An even tone and a rehearsed answer, with no change in the face.',
  },
  {
    id: 'specificity',
    name: 'Specific',
    weight: 0.08,
    question: 'Does it use names, numbers and scenes?',
    high: '"We had nine days of cash left", and the room it was said in.',
    low: 'General advice that would fit any guest on any show.',
  },
  {
    id: 'novelty',
    name: 'New to them',
    weight: 0.08,
    question: 'Would the right viewer learn something or see it differently?',
    high: 'A fact or a view most people who follow this subject have not heard.',
    low: 'Advice they have already saved three times.',
  },
  {
    id: 'shareability',
    name: 'Someone to send it to',
    weight: 0.07,
    question: 'Who would a viewer send this to, and what would they type?',
    high: 'You can name the person and the message: "this is so you".',
    low: 'Interesting, with nobody in particular to send it to.',
  },
  {
    id: 'delivery',
    name: 'Clean to watch',
    weight: 0.05,
    question: 'Is it easy to see and hear?',
    high: 'Clear sound, eyes visible, natural energy, few restarts.',
    low: 'Crosstalk, heavy echo, a face turned away or long stumbles.',
  },
];

/** 0..100 from the marks given, each 0..10, counting only criteria that were judged. */
export function totalScore(scores: Record<string, number>): number {
  let sum = 0;
  let weight = 0;
  for (const c of CLIP_CRITERIA) {
    const mark = scores[c.id];
    if (mark === undefined) continue;
    sum += mark * c.weight;
    weight += c.weight;
  }
  return weight ? Math.round((sum / weight) * 10) : 0;
}

/** What an editor does to turn a podcast, webinar or interview moment into a short. In working order. */
export const CLIP_EDITING_RULES: string[] = [
  // Choosing in and out
  'Keep one idea per clip. If the guest makes two points, cut two clips.',
  'Open cold on the payoff line: the number, the admission or the disagreement. Go back to how it started only if the clip makes no sense without it.',
  'Trim the head to the first strong word. Delete "so", "yeah", "I mean", "that\'s a great question" and the breath in front of them.',
  'Start the picture 2 to 4 frames before the first word, so the mouth is already moving.',
  "Put the host's question on screen as text instead of playing it, unless the way it is asked is the hook.",
  'End on the last strong word, within half a second. Cut before the "so yeah", the nod or the next question.',
  'If the last line leads back into the first, cut it so it loops. Otherwise end on the laugh or the reaction.',
  'Let the story set the length: 20 to 45 seconds for one point, up to 90 for a story with a turn. Past 3 minutes Instagram stops recommending a Reel to new people.',

  // Tightening
  'Cut silences longer than about 0.4 seconds, but keep the pause before a confession, a number or a punchline.',
  'Remove filler words only where the cut is clean. A jump in pitch is worse than an "um".',
  'Never cut so that someone says something they did not mean. Keep the "if", the "not" and the "for us".',

  // Picture
  'Punch in 10 to 20% on the word that matters, on a cut, and hold it until the thought ends.',
  'Hide each jump cut with a change of size or a change of speaker. Two cuts in a row at the same framing look like a mistake.',
  'Show the listener when their reaction says more than the speaker does: 1 to 2 seconds, then back before the next point.',
  'With two speakers, follow whoever is talking and switch on the breath, not in the middle of a word. Show both of them while they talk over each other or trade short lines.',
  'Put the eyes about a third of the way down the frame, and keep the whole face out of the area the app covers.',
  'Cut to B-roll only when it shows the thing being described. Stay for 1 to 3 seconds, and be back on the face for the emotional line.',

  // Words on screen
  'Give a stranger the missing context in one headline of 9 words or fewer: who is talking, or what is at stake. Hold it for 2 to 3 seconds.',
  'Caption every word, 2 to 5 at a time, just below the middle of the frame. The bottom third is under buttons and text on Reels, Shorts and TikTok.',
  'Highlight one word per caption at most, the one the speaker leans on. Check every name, number and brand by hand.',

  // Sound
  'Match the level of both speakers before anything else, then finish at about -14 LUFS.',
  'Leave music off unless the clip needs it. If it does, bring it in after the first line and drop it out for the payoff.',

  // Before publishing
  'Skip the logo intro, the "welcome back" and the episode number. The show name goes at the end or in the post caption.',
  'Watch the first 3 seconds on mute. If a stranger could not say what it is about, rewrite the headline.',
  'Export without another app\'s watermark. Instagram shows Reels with visible watermarks, borders or logos less.',
  'Cut two openings from the same moment, payoff first and question first, and post them on different days to learn which your viewers prefer.',
  'Only publish recordings you have the right to use. YouTube can remove monetization from a channel built on reused clips with little added.',
];

/** CtaPattern ids meant for organic clips rather than ads. */
export const CLIP_CTAS: string[] = ['save-this', 'part-two', 'full-episode', 'question-close', 'loop-back'];
