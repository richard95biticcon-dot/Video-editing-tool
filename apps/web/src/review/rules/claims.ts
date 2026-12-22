/** Wording that platforms reject or that has to be true. */
import { cardFields, sentences, wordsText } from '@cutroom/core';
import { checkCompliance, type ComplianceFinding } from '@cutroom/core/marketing';
import { clock } from '../../lib/format';
import type { Context, Rule } from '../context';
import type { Finding } from '../finding';
import { listed, plain, quote } from '../say';
import { shownPeople } from './rights';
import { blankIn, onScreenText } from './titles';

interface Said {
  text: string;
  /** Null for the text beside the post. */
  at: number | null;
  clipId?: string;
  how: 'said' | 'on screen' | 'in the post text';
}

/** Captions repeat the voice, so they only count where the words are not known. */
export function copy(c: Context): Said[] {
  const spoken = sentences(c.words);
  const covered = (at: number) => spoken.some((s) => at < s.end + 0.5 && at > s.start - 0.5);
  return [
    ...spoken.map((s): Said => ({ text: s.text, at: s.start, clipId: s.words[0]!.clipId, how: 'said' })),
    ...onScreenText(c).map(({ clip, text }): Said => ({ text, at: c.seconds(clip.start), clipId: clip.id, how: 'on screen' })),
    ...c.shown.flatMap(({ clip }): Said[] => (clip.caption && !covered(c.seconds(clip.start)) ? [{ text: wordsText(clip.caption.words), at: c.seconds(clip.start), clipId: clip.id, how: 'on screen' }] : [])),
    ...Object.values(c.seq.posts ?? {}).map((post): Said => ({ text: `${post.title}\n${post.text}`.trim(), at: null, how: 'in the post text' })),
  ];
}

const TITLES: Record<ComplianceFinding['category'], string> = {
  health: 'A health claim that needs care',
  'personal-attributes': 'It speaks about the viewer personally',
  'before-after': 'A before and after that needs care',
  finance: 'A money claim that needs care',
  superlative: 'A claim that needs proof',
  urgency: 'A price or deadline that has to be true',
  testimonial: 'A testimonial that has to be real',
  'ai-disclosure': 'It says that no AI was used',
  'restricted-goods': 'A product with rules of its own',
  'platform-reference': 'It speaks about a platform',
};

/** Outside of ads, people may talk about anything. What is left is what gets a video taken down or shown to fewer people. */
const matters = (found: ComplianceFinding): boolean => found.category === 'platform-reference' || (found.severity === 'block' && (found.category === 'health' || found.category === 'finance'));

const claims: Rule = (c) => {
  const texts = copy(c);
  const ad = c.project.kind === 'ad';
  const made = shownPeople(c).length > 0;
  const groups = new Map<string, { found: ComplianceFinding; places: Said[] }>();
  for (const found of checkCompliance(texts.map(({ text }, i) => ({ text, where: String(i) })), c.platforms)) {
    if (!ad && !matters(found)) continue;
    const key = `${found.ruleId}:${found.match.toLowerCase()}`;
    const group = groups.get(key) ?? { found, places: [] };
    group.places.push(texts[Number(found.where)]!);
    groups.set(key, group);
  }
  return [...groups].map(([key, { found, places }]): Finding => {
    const first = places.find((p) => p.at !== null);
    // An invented person cannot have used anything, and footage of one is not a real customer.
    const invented = made && (found.ruleId === 'first-person-use' || found.ruleId === 'real-customers' || found.ruleId === 'no-ai-claim');
    const where = listed(places.map((p) => (p.at === null ? p.how : `${p.how} at ${clock(p.at)}`)));
    return {
      id: `claim:${key}`, severity: ad && (found.severity === 'block' || invented) ? 'problem' : 'tip', area: 'claims', title: TITLES[found.category],
      detail: `${quote(found.match)}, ${where}. ${invented ? 'A person made with AI cannot say this. ' : ''}${found.why} ${found.fix}`,
      ...(first ? { at: first.at! } : {}), ...(first?.clipId ? { clipIds: [...new Set(places.flatMap((p) => p.clipId ?? []))] } : {}),
    };
  });
};

/** Graphics that show what somebody else wrote. */
const QUOTED: Record<string, string> = { review: 'review', comment: 'comment' };

const unsourced: Rule = (c) => c.shown.flatMap(({ clip, track }): Finding[] => {
  const what = QUOTED[clip.card?.template ?? ''];
  if (!clip.card || !what) return [];
  const card = cardFields(clip.card);
  const said = card.text('text');
  if (!said || blankIn(said) || card.text('source')) return [];
  const known = c.project.ad.product.proof.find((p) => p.kind === 'testimonial' && p.source.trim() && plain(p.text) === plain(said))?.source;
  return [{
    id: `unsourced:${clip.id}`, severity: c.project.kind === 'ad' ? 'problem' : 'tip', area: 'claims', title: `A ${what} without a source`, at: c.seconds(clip.start), clipIds: [clip.id],
    detail: `${quote(said)} is shown as something a real person wrote. Note where it is from in the Inspector, for example a link or an order number. If nobody wrote it, take it out: the FTC and the EU ban invented reviews.`,
    ...(known ? c.fix('Fill in the source', [{ name: 'set_card', input: { clipIds: [clip.id], fields: { source: known } } }], [track]) : {}),
  }];
});

export const claimRules: Rule[] = [claims, unsourced];
