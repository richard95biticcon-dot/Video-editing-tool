/** May this media be used here, and does it have to be said where it comes from? */
import type { Asset } from '@cutroom/core';
import { PLATFORMS } from '@cutroom/core/marketing';
import { appName, type Context, type Rule, type Use } from '../context';
import type { Finding } from '../finding';
import { listed, quote } from '../say';
import { freeSpot } from './titles';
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

const limits: Rule = (c) => usedMedia(c).flatMap(({ asset, uses }): Finding[] => {
  const { rights } = asset;
  if (!rights) return [];
  const base = { area: 'rights' as const, ...spot(c, uses) };
  const name = quote(asset.name);
  const out: Finding[] = [];
  const days = rights.expires ? (Date.parse(rights.expires) - c.now) / DAY : Infinity;
  if (days < 0) out.push({ ...base, id: `expired:${asset.id}`, severity: 'problem', title: 'The rights have run out', detail: `${name} could be used until ${rights.expires}. Replace it, or renew the licence and change the date in the media details.` });
  else if (days < 14) out.push({ ...base, id: `expires:${asset.id}`, severity: 'tip', title: 'The rights run out soon', detail: `${name} may only be used until ${rights.expires}. The video has to be taken down by then.` });
  if (rights.limits) {
    const closed = ruledOut(rights.limits, c.platforms).map((id) => PLATFORMS.find((p) => p.id === id)!).map(appName);
    const unpaid = c.project.kind === 'ad' && /\b(?:non-?commercial|personal use|editorial|organic|no ads|not? (?:for |in )?(?:paid|ads?|advertising))\b/i.test(rights.limits);
    out.push({
      ...base, id: `limited:${asset.id}`, severity: closed.length || unpaid ? 'problem' : 'tip', title: closed.length ? 'Media that may not run everywhere' : unpaid ? 'Media that may not be used in ads' : 'Media with limits',
      detail: `${name} is marked ${quote(rights.limits, 90)}.${closed.length ? ` This video is also meant for ${listed(closed)}.` : unpaid ? ' Replace it for this ad.' : ' Check that this video keeps to it.'}`,
    });
  }
  const nonCommercial = /\bby-nc|\bnon-?commercial/i.test(rights.license ?? '');
  if (nonCommercial && c.project.kind === 'ad') out.push({ ...base, id: `limited:${asset.id}`, severity: 'problem', title: 'Media that may not be used in ads', detail: `${name} has the licence ${quote(rights.license!)}, which does not allow ads. Replace it.` });
  else if (/\bcc[ -]by|\battribution\b/i.test(rights.license ?? '')) out.push({ ...base, id: `credit:${asset.id}`, severity: 'tip', title: 'Its maker has to be named', detail: `Put this next to the video: ${quote(creditOf(asset), 120)}` });
  return out;
});

/** How to name the source of licensed media. */
export function creditOf(asset: Asset): string {
  const { rights } = asset;
  return [asset.name, rights?.author && `by ${rights.author}`, rights?.source && `(${rights.source}${rights.license ? `, ${rights.license}` : ''})`, rights?.url].filter(Boolean).join(' ');
}

const unknownMusic: Rule = (c) => {
  if (c.project.kind !== 'ad') return [];
  return usedMedia(c).filter(({ asset, uses }) => asset.kind === 'audio' && !asset.ai && !asset.rights?.source && (asset.role === 'music' || uses.some((u) => u.track.role === 'music'))).map(({ asset, uses }): Finding => ({
    id: `music-rights:${asset.id}`, severity: 'tip', area: 'rights', title: 'Where is this music from?', ...spot(c, uses),
    detail: `A song needs a licence for paid ads, also one that is free to use in the app. Once you know that ${quote(asset.name)} has one, note it in the media details.`,
  }));
};

// ---------------------------------------------------------------------------------------------------------------------
// People and voices that do not exist

const PEOPLE: ReadonlySet<string> = new Set(['avatar', 'lipsync']);
const VOICES: ReadonlySet<string> = new Set(['voiceover', 'clone-voice']);

export const shownPeople = (c: Context): { asset: Asset; uses: Use[] }[] => usedMedia(c).filter(({ asset, uses }) => uses.some((u) => u.seen) && (asset.syntheticPerson || PEOPLE.has(asset.ai?.capability ?? '')));
const heardVoices = (c: Context): { asset: Asset; uses: Use[] }[] => usedMedia(c).filter(({ asset, uses }) => uses.some((u) => u.heard) && VOICES.has(asset.ai?.capability ?? ''));

const SAYS_SO = /\b(?:made|created|generated|voiced|produced)\s+(?:with|by|using)\s+(?:ai|artificial intelligence)\b|\bai[- ](?:generated|made|created|voice|actor|actress|presenter|person|avatar|model|video)\b|\b(?:virtual|digital|synthetic)\s+(?:presenter|person|human|actor|model|voice)\b/i;

/** The sentence that says openly what was made with AI, or null when nobody in the video was. */
export function disclosure(c: Context): string | null {
  const [people, voices] = [shownPeople(c).length > 0, heardVoices(c).length > 0];
  if (!people && !voices) return null;
  return people ? `The person in this video was made with AI${voices ? ', and so was the voice' : ''}.` : 'The voice in this video was made with AI.';
}

const undisclosed: Rule = (c) => {
  const sentence = disclosure(c);
  if (!sentence || written(c).some(({ text }) => SAYS_SO.test(text)) || c.words.some((_, i) => SAYS_SO.test(c.words.slice(i, i + 6).map((w) => w.text).join(' ')))) return [];
  const people = shownPeople(c);
  const uses = (people.length ? people : heardVoices(c)).flatMap((x) => x.uses);
  const at = Math.min(...uses.map((u) => u.at));
  const until = Math.max(...uses.map((u) => Math.min(c.end, u.at + u.outer.duration)));
  const y = freeSpot(c, 0.04, at, until, [0.33, -0.36]);
  return [{
    id: 'undisclosed-ai', severity: people.length && c.project.kind === 'ad' ? 'problem' : 'tip', area: 'rights', title: people.length ? 'Say that the person was made with AI' : 'Say that the voice was made with AI', ...spot(c, uses),
    detail: `${people.length ? 'TikTok, YouTube, Meta, New York and the EU want viewers to know' : 'Some platforms and countries want viewers to know'}. Show this sentence, and switch on the AI label when you post: "${sentence}"`,
    ...c.fix('Add the sentence', [{ name: 'add_text', input: { text: sentence, at: c.seconds(at), duration: Math.max(1, c.seconds(until - at)), y, preset: 'disclaimer' } }]),
  }];
};

export const rightsRules: Rule[] = [limits, unknownMusic, undisclosed];
