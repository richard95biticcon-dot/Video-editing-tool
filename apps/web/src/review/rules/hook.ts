/** The first two seconds decide whether anybody sees the rest. Only for videos that are swiped past. */
import { clipEnd, isLogo, motionState } from '@cutroom/core';
import { PLATFORMS } from '@cutroom/core/marketing';
import type { Edit } from '../../state/project';
import { appName, isVoice, speaks, type Context, type Placed, type Rule } from '../context';
import type { Finding } from '../finding';
import { lasts, listed, quote } from '../say';
import { STILL, moves, visible } from './picture';
import { onScreenText } from './titles';

/** Words start this long after the cut, so their first sound is not clipped. */
const BREATH = 0.08;

const firstWord = (c: Context): number => c.words[0]?.start ?? Infinity;

/** Cuts the opening down to the first word, when nothing else happens before it. */
const startAtWord = (c: Context): Pick<Finding, 'fix'> => {
  const at = firstWord(c) - BREATH;
  if (!Number.isFinite(at) || at < 0.2 || onScreenText(c).some(({ clip }) => clip.start < at * c.rate)) return {};
  return c.fix('Start at the first word', [{ name: 'delete_ranges', input: { ranges: [{ start: 0, end: Math.round(at * 1000) / 1000 }] } }], c.seq.tracks.filter((t) => t.clips.length > 0));
};

/** The line that was written for this opening, in the ad's hook or in the suggestion the clip was made from. */
function plannedLine(c: Context): string {
  const { ad, clip } = c.project;
  const hook = ad.hooks.find((h) => h.id === c.seq.variant?.hookId);
  return (hook?.onScreen || clip.candidates.find((x) => x.sequenceId === c.seq.id)?.headline || '').trim();
}

const opening: Rule = (c) => {
  const text = onScreenText(c).find(({ clip }) => clip.start < c.rate);
  // Speech nobody has transcribed might start right away.
  const maybe = c.heard.some((p) => isVoice(p) && p.clip.start < c.rate && !c.transcripts[p.asset.id]);
  if (text) {
    // A comment or a chat is as long as it is, and is recognised before it is read.
    if (text.words <= 12 || text.clip.card) return [];
    return [{ id: 'long-hook', severity: 'tip', area: 'hook', title: 'The opening text is long', at: c.seconds(text.clip.start), clipIds: [text.clip.id], detail: `${text.words} words take longer to read than people take to decide. Say it in nine or fewer.` }];
  }
  if (maybe || firstWord(c) < 1) return [];
  const line = plannedLine(c);
  const late = startAtWord(c);
  const spoken = Number.isFinite(firstWord(c)) ? ` The first word comes after ${lasts(firstWord(c))}.` : '';
  const add: Edit = { name: 'add_text', input: { text: line, at: 0, duration: Math.min(3, c.seconds(c.end)), preset: 'headline', beat: 'hook' } };
  return [{
    id: 'no-hook', severity: 'problem', area: 'hook', title: 'Nothing gives people a reason to stay', at: 0,
    detail: `In the first second nothing is said and nothing is written.${spoken} Open on your strongest line, spoken or on screen.`,
    ...(late.fix ? late : line ? c.fix(`Write ${quote(line, 28)}`, [add]) : {}),
  }];
};

const quietStart: Rule = (c) => {
  if (!c.heard.length) return [];
  const loud = PLATFORMS.filter((p) => p.sound === 'on' && c.platforms.includes(p.id)).map(appName);
  const start = Math.min(...c.heard.map((p) => (c.transcripts[p.asset.id] && isVoice(p) ? (c.words.find((w) => w.clipId === p.clip.id)?.start ?? Infinity) : c.seconds(p.clip.start))));
  if (!loud.length || start < 0.5 || !Number.isFinite(start)) return [];
  return [{ id: 'quiet-start', severity: 'tip', area: 'hook', title: 'It starts in silence', at: 0, detail: `The first sound comes after ${lasts(start)}. On ${listed(loud)} people hear that nothing is happening, and swipe on.`, ...startAtWord(c) }];
};

const stillStart: Rule = (c) => {
  const end = Math.min(c.end, Math.round(2 * c.rate));
  const layers = visible(c, 0, end);
  const changes = c.shown.some(({ clip }) => clip.kind !== 'caption' && ((clip.start > 0 && clip.start < end) || clipEnd(clip) < end));
  const still = layers.filter(({ clip }) => clip.start === 0);
  if (!still.length || changes || still.some((p) => moves(p) || p.clip.kind === 'video' || p.clip.motionIn)) return [];
  // A picture that stands still for longer is reported as that.
  if (c.seconds(Math.min(...still.map(({ clip }) => clipEnd(clip)))) > STILL.tip) return [];
  const subject = still.findLast(({ clip }) => clip.kind === 'image') ?? still[0]!;
  return [{
    id: 'still-start', severity: 'tip', area: 'hook', title: 'Nothing moves at the start', at: 0, clipIds: [subject.clip.id], detail: 'A still opening looks like a picture, and people swipe past it. Movement makes them look.',
    ...c.fix('Add a slow zoom', [{ name: 'set_motion', input: { clipIds: [subject.clip.id], loop: { id: 'push-in' } } }], [subject.track]),
  }];
};

const logoIntro: Rule = (c) => {
  const first = c.shown.find(({ clip }) => clip.start < c.rate / 2 && isLogo(clip, c.project));
  if (!first) return [];
  const until = clipEnd(first.clip);
  const others = visible(c, first.clip.start, Math.min(until, first.clip.start + Math.round(c.rate))).filter((p) => p !== first && (p.clip.kind === 'video' || p.clip.kind === 'image' || p.clip.kind === 'sequence'));
  if (others.length || c.seconds(until) > 6) return [];
  return [{
    id: 'logo-intro', severity: 'problem', area: 'hook', title: 'It opens on a logo', at: 0, clipIds: [first.clip.id], detail: 'A logo tells people that this is advertising before they know why to care. Show it at the end.',
    ...(speaks(c, 0, until) || until >= c.end ? {} : c.fix('Cut the intro', [{ name: 'delete_ranges', input: { ranges: [{ start: 0, end: c.seconds(until) }] } }], c.seq.tracks.filter((t) => t.clips.length > 0))),
  }];
};

/** The very first frame is the cover in many feeds, so it should not be an empty one. */
const fadeIn: Rule = (c) => {
  const first = c.shown.filter((p: Placed) => p.clip.start === 0 && p.clip.kind !== 'caption' && p.clip.kind !== 'adjustment');
  if (!first.length) return [];
  const hidden = first.filter(({ clip }) => motionState(clip, 0).opacity < 0.2);
  const fades = first.filter(({ clip }) => clip.transitionIn);
  if (hidden.length + fades.length < first.length) return [];
  const edits: Edit[] = [
    ...(hidden.length ? [{ name: 'set_motion', input: { clipIds: hidden.map(({ clip }) => clip.id), in: null } } satisfies Edit] : []),
    ...(fades.length ? [{ name: 'set_transition', input: { clipIds: fades.map(({ clip }) => clip.id), type: null } } satisfies Edit] : []),
  ];
  return [{ id: 'fade-in', severity: 'tip', area: 'hook', title: 'The first frame is empty', at: 0, clipIds: first.map(({ clip }) => clip.id), detail: 'The picture fades in, so the very first frame shows nothing. Feeds use it as the cover.', ...c.fix('Start with the picture', edits, first.map(({ track }) => track)) }];
};

/** The line at the start is meant for people who have not decided yet, and many of them see the first frame as a still picture. */
const lateLine: Rule = (c) => {
  if (c.seq.cover) return [];
  const late = onScreenText(c).filter(({ clip }) => clip.start === 0 && motionState(clip, 0).opacity < 0.2);
  // An empty first frame is reported as that.
  if (!late.length || !c.shown.some(({ clip }) => clip.start === 0 && clip.kind !== 'caption' && clip.kind !== 'adjustment' && !clip.transitionIn && motionState(clip, 0).opacity >= 0.2)) return [];
  return [{
    id: 'late-line', severity: 'tip', area: 'hook', title: 'The first frame has no words yet', at: 0, clipIds: late.map(({ clip }) => clip.id),
    detail: `${quote(late[0]!.text)} comes in after the first frame, and that frame is the picture that stands for the video in many feeds.`,
    ...c.fix('Show it from the first frame', [{ name: 'set_motion', input: { clipIds: late.map(({ clip }) => clip.id), in: null } }], late.map(({ track }) => track)),
  }];
};

const all: Rule[] = [opening, quietStart, stillStart, logoIntro, fadeIn, lateLine];
export const hookRules: Rule[] = all.map((rule) => (c) => (c.short ? rule(c) : []));
