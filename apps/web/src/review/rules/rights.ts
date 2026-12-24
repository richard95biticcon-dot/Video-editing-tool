/** May this media be used here, and does it have to be said where it comes from? */
import { brandStyle, clearPlace, clipEnd, DEFAULT_TEXT_STYLE, inTheWay, makeClip, mergeStyle, requiredLines, takenBy, titlePreset, wantsCredit, type Asset } from '@cutroom/core';
import { PLATFORMS } from '@cutroom/core/marketing';
import { appName, type Context, type Rule, type Use } from '../context';
import { creditedPosts, creditText, isCredited } from '../credits';
import type { Finding } from '../finding';
import { languageOf, openSentence, saysSo } from '../openness';
import { lasts, listed, quote } from '../say';
import { comesThrough } from './picture';
import { written } from './wording';

const DAY = 86_400_000;

/** Every media file that ends up in the video, with where it first appears. */
export function usedMedia(c: Context): { asset: Asset; uses: Use[] }[] {
  const found = new Map<string, { asset: Asset; uses: Use[] }>();
  for (const use of c.uses) {
    if (!use.asset || !(use.seen || use.heard)) continue;
    const entry = found.get(use.asset.id) ?? { asset: use.asset, uses: [] };
    entry.uses.push(use);
    found.set(use.asset.id, entry);
  }
  return [...found.values()];
}

const spot = (c: Context, uses: Use[]): Pick<Finding, 'at' | 'clipIds'> => ({ at: c.seconds(Math.min(...uses.map((u) => u.at))), clipIds: [...new Set(uses.map((u) => u.outer.id))] });

const NAMES: Record<string, RegExp> = {
  meta: /\b(?:meta|facebook|instagram|reels)\b/i, instagram: /\b(?:meta|instagram|reels)\b/i, tiktok: /\btik\s?tok\b/i, youtube: /\b(?:youtube|shorts)\b/i,
  snapchat: /\bsnap(?:chat)?\b/i, pinterest: /\bpinterest\b/i, linkedin: /\blinked\s?in\b/i,
};

/** Platforms that a note such as "TikTok only" or "not on YouTube" rules out. */
function ruledOut(limits: string, platforms: string[]): string[] {
  const named = platforms.filter((id) => NAMES[id]?.test(limits));
  if (/\b(?:not?|never|except|excluding|without)\b/i.test(limits)) return named;
  const mentions = Object.values(NAMES).some((name) => name.test(limits));
  return /\b(?:only|just|exclusively)\b/i.test(limits) && mentions ? platforms.filter((id) => !named.includes(id)) : [];
}

const notForAds = ({ rights }: Asset): boolean => /\bby-nc|\bnon-?commercial/i.test(rights?.license ?? '');

const terms: Rule = (c) => usedMedia(c).flatMap(({ asset, uses }): Finding[] => {
  const { rights } = asset;
  if (!rights) return [];
  const base = { area: 'rights' as const, ...spot(c, uses) };
  const name = quote(asset.name);
  const out: Finding[] = [];
  const days = rights.expires ? (Date.parse(rights.expires) - c.now) / DAY : Infinity;
  if (days < 0) out.push({ ...base, id: `expired:${asset.id}`, severity: 'problem', title: 'The rights have run out', detail: `${name} could be used until ${rights.expires}. Replace it, or renew the licence and change the date in the media details.` });
  else if (days < 14) out.push({ ...base, id: `expires:${asset.id}`, severity: 'tip', title: 'The rights run out soon', detail: `${name} may only be used until ${rights.expires}. The video has to be taken down by then.` });
  if (notForAds(asset) && c.ad) out.push({ ...base, id: `limited:${asset.id}`, severity: 'problem', title: 'Media that may not be used in ads', detail: `${name} has the licence ${quote(rights.license!)}, which does not allow ads. Replace it.` });
  return out;
});

/** What has the same note, such as every line of one voice, is one thing to look at. */
const limits: Rule = (c) => {
  const marked = new Map<string, ReturnType<typeof usedMedia>>();
  for (const media of usedMedia(c)) {
    const note = media.asset.rights?.limits?.trim();
    if (note) marked.set(note, [...(marked.get(note) ?? []), media]);
  }
  return [...marked].map(([note, media]): Finding => {
    const closed = ruledOut(note, c.platforms).map((id) => PLATFORMS.find((p) => p.id === id)!).map(appName);
    const unpaid = c.ad && /\b(?:non-?commercial|personal use|editorial|organic|no ads|not? (?:for |in )?(?:paid|ads?|advertising))\b/i.test(note);
    const [many, them] = [media.length > 1, media.length > 1 ? 'them' : 'it'];
    return {
      ...spot(c, media.flatMap((m) => m.uses)), id: `limited:${media[0]!.asset.id}`, area: 'rights', severity: closed.length || unpaid ? 'problem' : 'tip',
      title: closed.length ? 'Media that may not run everywhere' : unpaid ? 'Media that may not be used in ads' : 'Media with limits',
      detail: `${listed(media.map(({ asset }) => quote(asset.name)))} ${many ? 'are' : 'is'} marked ${quote(note, 90)}.${closed.length ? ` This video is also meant for ${listed(closed)}.` : unpaid ? ` Replace ${them} for this ad.` : ' Check that this video keeps to it.'}`,
    };
  });
};

/** Seconds the names stand on the picture. */
const NAMED = 3;
/** So many places in time are tried, from the end of the video on. */
const TRIED = 8;

/** The latest moment at which a line of small print covers nothing, or else the one at which it covers least. In frames. */
function quietMoment(c: Context, line: string, seconds = NAMED): number {
  const { style, width, y } = titlePreset('disclaimer');
  const long = Math.min(c.end, Math.round(seconds * c.rate));
  const clip = makeClip('text', { id: '', start: 0, duration: long, text: { text: line, width, style: mergeStyle(DEFAULT_TEXT_STYLE, style) } });
  let best = { start: c.end - long, way: Infinity };
  // The first seconds belong to the hook.
  for (let start = c.end - long, i = 0; i < TRIED && (i === 0 || start >= long); start -= long, i++) {
    const taken = takenBy(c.project, c.seq, { ...clip, start });
    if (!taken) break;
    const way = inTheWay(c.project, c.seq, taken, clearPlace(c.project, c.seq, taken, y));
    if (way < best.way - 0.02) best = { start, way };
    if (way < 0.02) break;
  }
  return best.start;
}

const uncredited: Rule = (c) => {
  const onPicture = written(c).filter((t) => !t.caption).map((t) => t.text);
  const missing = usedMedia(c).filter(({ asset }) => wantsCredit(asset) && !(c.ad && notForAds(asset)) && !isCredited(asset, c.seq, onPicture));
  if (!missing.length) return [];
  const assets = missing.map(({ asset }) => asset);
  const posts = creditedPosts(c.seq, assets);
  const line = creditText(assets, { links: !!posts });
  return [{
    id: `credit:${assets[0]!.id}`, severity: 'tip', area: 'rights', title: assets.length > 1 ? 'Their makers have to be named' : 'Its maker has to be named', ...spot(c, missing.flatMap((m) => m.uses)),
    detail: `The licence of ${listed(assets.map((a) => quote(a.name)))} asks for this in the text of the post or on the picture: ${quote(line, 200)}`,
    ...(posts
      ? c.fix('Add it to the post texts', [{ name: 'set_sequence', input: { sequenceId: c.seq.id, posts } }])
      : c.fix('Put it on the picture', [{ name: 'add_text', input: { text: line, at: c.seconds(quietMoment(c, line)), duration: Math.min(NAMED, c.seconds(c.end)), preset: 'disclaimer' } }])),
  }];
};

/** "180mg" and "180 mg" are the same words. */
const wordsOf = (text: string): string[] => text.toLowerCase().match(/\p{L}+|\p{N}+/gu) ?? [];

/** For how many frames in a row all these words stand on the picture, in one title or in several together, and from where on. */
function longestSeen(c: Context, line: string): { start: number; length: number } {
  const wanted = wordsOf(line);
  const titles = written(c).filter((t) => !t.caption).map(({ clip, text }) => ({ start: clip.start, end: Math.min(c.end, clipEnd(clip)), says: new Set(wordsOf(text)) })).filter((t) => wanted.some((w) => t.says.has(w)));
  const edges = [...new Set(titles.flatMap((t) => [t.start, t.end]))].sort((a, b) => a - b);
  let best = { start: 0, length: 0 };
  let since: number | undefined;
  for (const [i, end] of edges.slice(1).entries()) {
    const there = titles.filter((t) => t.start <= edges[i]! && t.end >= end);
    since = wanted.every((w) => there.some((t) => t.says.has(w))) ? since ?? edges[i]! : undefined;
    if (since !== undefined && end - since > best.length) best = { start: since, length: end - since };
  }
  return best;
}

/** What a rule of the brand wants to see in every video, word for word. Nothing is forgotten as easily on the seventh of nine ads. */
const required: Rule = (c) => requiredLines(c.lessons).flatMap(({ id, text, seconds }): Finding[] => {
  const { start, length } = longestSeen(c, text);
  if (c.seconds(length) >= seconds) return [];
  const base = { id: `required:${id}`, severity: 'problem' as const, area: 'rights' as const };
  if (length) return [{ ...base, title: 'A line that every video needs is gone too soon', at: c.seconds(start), detail: `${quote(text, 90)} stays for ${lasts(c.seconds(length))}. This brand wants it there for ${lasts(seconds)}. Make it longer on the timeline.` }];
  const long = Math.min(Math.max(NAMED, seconds), c.seconds(c.end));
  return [{
    ...base, title: 'A line that every video needs is missing', detail: `${quote(text, 90)} has to stand on the picture of every video of this brand, for ${lasts(seconds)} at least.`,
    ...c.fix('Put it on the picture', [{ name: 'add_text', input: { text, at: c.seconds(quietMoment(c, text, long)), duration: long, preset: 'disclaimer', style: brandStyle('disclaimer', c.project.brand), readable: true } }]),
  }];
});

const unknownMusic: Rule = (c) => {
  if (!c.ad) return [];
  return usedMedia(c).filter(({ asset, uses }) => asset.kind === 'audio' && !asset.ai && !asset.rights?.source && (asset.role === 'music' || uses.some((u) => u.track.role === 'music'))).map(({ asset, uses }): Finding => ({
    id: `music-rights:${asset.id}`, severity: 'tip', area: 'rights', title: 'Where is this music from?', ...spot(c, uses),
    detail: `A song needs a licence for paid ads, also one that is free to use in the app. Once you know that ${quote(asset.name)} has one, note it in the media details.`,
  }));
};

// ---------------------------------------------------------------------------------------------------------------------
// People and voices that do not exist

const PEOPLE: ReadonlySet<string> = new Set(['avatar', 'lipsync']);
const VOICES: ReadonlySet<string> = new Set(['voiceover', 'clone-voice']);

type Used = ReturnType<typeof usedMedia>;

/** People that do not exist, with where they can be seen. Under other footage nobody sees them. */
export const shownPeople = (c: Context): Used => usedMedia(c).flatMap(({ asset, uses }) => {
  const seen = asset.syntheticPerson || PEOPLE.has(asset.ai?.capability ?? '') ? uses.filter((u) => u.seen && comesThrough(c, u.outer)) : [];
  return seen.length ? [{ asset, uses: seen }] : [];
});

/** Whether nobody has said this into a microphone. A presenter says what a voice was made for, unless somebody recorded it. */
const isMadeVoice = ({ ai }: Asset, { assets }: Context['project']): boolean =>
  VOICES.has(ai?.capability ?? '') || (ai?.capability === 'avatar' && (ai.sourceAssetIds ?? []).every((id) => assets[id]?.kind !== 'audio' || VOICES.has(assets[id].ai?.capability ?? '')));
const heardVoices = (c: Context): Used => usedMedia(c).flatMap(({ asset, uses }) => {
  const heard = isMadeVoice(asset, c.project) ? uses.filter((u) => u.heard) : [];
  return heard.length ? [{ asset, uses: heard }] : [];
});

/** The sentence that says openly what was made with AI, or null when nobody in the video was. */
export function disclosure(c: Context): string | null {
  const [person, voice] = [shownPeople(c).length > 0, heardVoices(c).length > 0];
  return person || voice ? openSentence(languageOf(c), { person, voice }) : null;
}

/** Letters of a sentence that people are meant to notice. Smaller ones would only hide it. */
const OPEN = 34;

const undisclosed: Rule = (c) => {
  const [sentence, language] = [disclosure(c), languageOf(c)];
  if (!sentence || written(c).some(({ text }) => saysSo(text, language)) || c.words.some((_, i) => saysSo(c.words.slice(i, i + 6).map((w) => w.text).join(' '), language))) return [];
  const people = shownPeople(c);
  const uses = (people.length ? people : heardVoices(c)).flatMap((x) => x.uses);
  const at = Math.min(...uses.map((u) => u.at));
  const until = Math.max(...uses.map((u) => Math.min(c.end, u.at + u.outer.duration)));
  return [{
    id: 'undisclosed-ai', severity: people.length && c.ad ? 'problem' : 'tip', area: 'rights', title: people.length ? 'Say that the person was made with AI' : 'Say that the voice was made with AI', ...spot(c, uses),
    detail: `${people.length ? 'TikTok, YouTube, Meta, New York and the EU want viewers to know' : 'Some platforms and countries want viewers to know'}. Show this sentence, and switch on the AI label when you post: "${sentence}"`,
    ...c.fix('Add the sentence', [{ name: 'add_text', input: { text: sentence, at: c.seconds(at), duration: Math.max(1, c.seconds(until - at)), preset: 'disclaimer', style: { size: OPEN } } }]),
  }];
};

export const rightsRules: Rule[] = [terms, limits, uncredited, required, unknownMusic, undisclosed];
