/** Does the file suit the places it is meant for? */
import { ASPECTS, aspectOf, clipEnd, placementsFor, timelinesOf } from '@cutroom/core';
import { PLATFORMS, type Placement, type Platform } from '@cutroom/core/marketing';
import { claimsIn, numberIn } from '../../lib/amounts';
import { clock } from '../../lib/format';
import type { Edit } from '../../state/project';
import { appName, type Context, type Rule } from '../context';
import type { Finding } from '../finding';
import { lasts, listed, quote } from '../say';
import { onScreenText } from './titles';

/** Instagram takes longer Reels, but does not show them to people who do not follow the account yet. */
const REEL_SECONDS = 180;
const limitOf = (p: Placement): number => (p.id === 'ig-reels' ? REEL_SECONDS : (p.maxSeconds ?? Infinity));

interface Destination {
  platform: Platform;
  slots: Placement[];
}

/** The platforms this video is for, with the slots that take its shape. A normal post only goes where such posts are shown. */
function destinations(c: Context): Destination[] {
  const fitting = placementsFor(c.seq, c.platforms).filter((p) => c.ad || p.posts || p.id === c.seq.placement);
  const chosen = fitting.find((p) => p.id === c.seq.placement);
  return PLATFORMS.filter((p) => (chosen ? p.placements.includes(chosen) : c.platforms.includes(p.id))).map((platform) => ({ platform, slots: chosen ? [chosen] : platform.placements.filter((p) => fitting.includes(p)) }));
}

const length: Rule = (c) => {
  if (!c.short) return [];
  const seconds = c.seconds(c.end);
  const places = destinations(c).filter((d) => d.slots.length);
  const over = places.map((d) => ({ ...d, limit: Math.max(...d.slots.map(limitOf)) })).filter((d) => seconds > d.limit + 0.05);
  if (over.length) {
    const limit = Math.min(...over.map((d) => d.limit));
    const names = over.map(({ platform, slots }) => (platform.id === 'youtube' && slots.length === 1 ? `YouTube ${slots[0]!.name}` : appName(platform)));
    return [{
      id: 'too-long', severity: 'problem', area: 'platform', title: 'The video is too long', at: limit,
      detail: `${listed(names)} ${over.length > 1 ? 'take' : 'takes'} up to ${lasts(limit)}, and this runs ${clock(seconds)}.`,
    }];
  }
  if (!places.length) return [];
  const sweet = places.flatMap((d) => d.slots.map((p) => p.sweetSpot));
  const [low, high] = [Math.min(...sweet.map((s) => s[0])), Math.max(...sweet.map((s) => s[1]))];
  const base = { id: 'length', severity: 'tip' as const, area: 'platform' as const };
  if (seconds > high * 1.75) return [{ ...base, title: 'Longer than what usually works', at: high, detail: `It runs ${clock(seconds)}. On ${listed(places.map((d) => appName(d.platform)))}, videos of ${low} to ${high} seconds usually do best. Keep it if every part earns its place.` }];
  if (seconds < Math.max(3, low * 0.4)) return [{ ...base, title: 'Very short', at: 0, detail: `It runs only ${lasts(seconds)}. ${low} to ${high} seconds is usual on ${listed(places.map((d) => appName(d.platform)))}.` }];
  return [];
};

const shape: Rule = (c) => {
  if (!c.short) return [];
  const { seq, project, platforms } = c;
  const named = aspectOf(seq.width, seq.height);
  const { width, height } = ASPECTS[named]!;
  if (Math.abs(Math.log(seq.width / seq.height / (width / height))) > 0.02) {
    return [{
      id: 'odd-shape', severity: 'tip', area: 'platform', title: 'An unusual shape', detail: `${seq.width} x ${seq.height} is between the shapes that platforms use, so they add bars or cut the edges off.`,
      ...c.fix(`Change it to ${named}`, [{ name: 'set_sequence', input: { sequenceId: seq.id, aspect: named as '9:16' } }]),
    }];
  }
  const others = timelinesOf(project).filter((s) => s.id !== seq.id).map((s) => aspectOf(s.width, s.height));
  const homeless = PLATFORMS.filter((p) => platforms.includes(p.id) && !p.placements.some((slot) => slot.aspect === null || slot.aspect === named || others.includes(slot.aspect)));
  if (!homeless.length || c.seq.placement) return [];
  const wanted = homeless[0]!.placements.find((p) => p.aspect)?.aspect;
  const names = listed(homeless.map(appName));
  const some = homeless.length > 1;
  // An ad of another shape is turned down. A normal post is only shown smaller than the others.
  const title = c.ad ? `${names} ${some ? 'do' : 'does'} not take this shape` : `${names} ${some ? 'show' : 'shows'} bars around this shape`;
  return [{
    id: 'no-slot', severity: 'tip', area: 'platform', title, detail: `This video is ${named}. ${wanted ? `Make a ${wanted} version for ${names} as well.` : ''}`.trim(),
    ...(wanted ? { fix: { label: `Make a ${wanted} version`, edits: [{ name: 'duplicate_sequence', input: { sequenceId: seq.id, aspect: wanted as '9:16', activate: false } }] } } : {}),
  }];
};

const ASKS = /\b(?:shop|buy|order|get (?:yours|it|one|started|my|the)|grab|try (?:it|one|this|them|yours)|start (?:your|here|now|today|free)|join|sign up|subscribe|follow|book|download|install|learn more|find out|see (?:more|how|it|for yourself)|tap|click|swipe|link|visit|claim|discover|apply|use (?:the )?code|call us|head (?:over )?to|go (?:to|have a look))\b|\b[\w-]{2,}\.(?:com|co|io|net|org|shop|store|app|de|fr|co\.uk)\b/i;
/** Seconds at the end in which an ad has to ask for something. */
const CLOSING = 6;

const callToAction: Rule = (c) => {
  if (!c.ad) return [];
  const from = c.seconds(c.end) - CLOSING;
  const said = c.words.filter((w) => w.end > from).map((w) => w.text).join(' ');
  const asks = c.shown.some(({ clip }) => clip.beat === 'cta') || c.words.some((w) => c.seq.tracks.some((t) => t.clips.some((clip) => clip.id === w.clipId && clip.beat === 'cta')));
  if (asks || ASKS.test(said) || onScreenText(c).some(({ clip, text }) => c.seconds(clip.start + clip.duration) > from && ASKS.test(text))) return [];
  const script = c.project.ad.scripts.find((s) => s.id === c.seq.variant?.scriptId);
  const planned = script?.beats.find((b) => b.role === 'cta')?.overlay.trim();
  const text = planned || 'Shop now';
  const duration = Math.min(3, c.seconds(c.end));
  const at = Math.max(0, c.seconds(c.end) - duration);
  // On a closing card the button gets its place among the other things there.
  const card = c.shown.findLast(({ clip }) => clip.kind === 'solid' && clipEnd(clip) === c.end && c.seconds(clip.duration) >= duration);
  return [{
    id: 'no-cta', severity: 'problem', area: 'platform', title: 'The ad does not ask for anything', at: Math.max(0, from), detail: 'Nobody is told what to do next, neither in words nor on screen. End on one clear step.',
    ...c.fix(`Add ${quote(text, 28)}`, [
      { name: 'add_text', input: { text, at, duration, preset: 'button', beat: 'cta' } }, ...(card ? [{ name: 'arrange_shot', input: { at: c.seconds(card.clip.start) } } satisfies Edit] : []),
    ], card ? [card.track] : []),
  }];
};

const prices: Rule = (c) => {
  const { product } = c.project.ad;
  if (!c.ad || !claimsIn(product.price).length) return [];
  // A version from a table is about the product of its row, which can hold a bare "24".
  const row = Object.values(c.seq.row ?? {}).flatMap((value) => value.match(/\d[\d.,]*/g) ?? []);
  const known = [...[product.price, product.offer, product.description, ...product.proof.map((p) => p.text)].flatMap(claimsIn), ...row].map(numberIn);
  return onScreenText(c).flatMap(({ clip, text }): Finding[] => {
    const wrong = claimsIn(text).find((price) => !known.includes(numberIn(price)));
    return wrong ? [{ id: `price:${clip.id}`, severity: 'tip', area: 'claims', title: 'A price that is not in the product details', at: c.seconds(clip.start), clipIds: [clip.id], detail: `The screen says ${wrong}, the product details say ${product.price}${product.offer ? ` and "${product.offer}"` : ''}. Ads are rejected when the price differs from the page they lead to.` }] : [];
  });
};

export const platformRules: Rule[] = [length, shape, callToAction, prices];
