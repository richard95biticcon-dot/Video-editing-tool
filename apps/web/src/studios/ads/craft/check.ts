/** What somebody has to look at before a script may run: rules of the platforms, claims without a source, words that do not fit. */
import { isSilent, type AdScript, type Product, type ScriptBeat } from '@cutroom/core';
import { checkCompliance } from '@cutroom/core/marketing';
import { ROLE_NAMES, timeFor } from './script';
import { keywords, sameLine } from './wording';

export interface Concern {
  beatId: string;
  field: 'vo' | 'overlay';
  /** Rejected by a platform, needs proof or a decision, or simply not finished. */
  tone: 'block' | 'warn' | 'open';
  title: string;
  why: string;
  fix: string;
}

const everything = (p: Product): string => [p.name, p.description, p.price, p.offer, ...p.benefits, ...p.features, ...p.objections, ...p.competitors, ...p.proof.flatMap((x) => [x.text, x.source]), ...p.audiences.flatMap((a) => [a.name, ...a.pains, ...a.desires, ...a.language])].join(' · ');

/** "2,140" and "2140" are the same number, "$79.00" and "79" the same price. */
const numbersIn = (text: string): string[] => [...text.matchAll(/\d[\d.,]*/g)].map((m) => m[0].replace(/[.,]+$/, '').replace(/,(?=\d{3}\b)/g, '').replace(/\.0+$/, ''));

/** A figure that sounds like evidence: a share, a multiple, a count of people or tests. A time of day or "three things" does not. */
const EVIDENCE = /\d[\d.,]*\s?(?:%|percent\b|x\b|×|times (?:more|less|faster|longer|better)|out of \d|(?:in|of) \d+ (?:people|users|women|men|customers)|(?:\w+ )?(?:people|users|customers|reviews?|ratings?|women|men|families|buyers|orders|stars?|dermatologists|doctors|vets|dentists|experts|tests?|studies|years? (?:warranty|guarantee))\b)/gi;

/** Figures nobody has given a source for. */
export function unsourced(text: string, product: Product): string[] {
  const known = new Set(numbersIn(everything(product)));
  return (text.match(EVIDENCE) ?? []).filter((claim) => numbersIn(claim).some((n) => !known.has(n))).map((claim) => claim.trim());
}

/** Quotes of a sentence or more that are not in the reviews or in what people were heard to say. */
export function unknownQuotes(text: string, product: Product): string[] {
  const said = [...product.proof.map((p) => p.text), ...product.audiences.flatMap((a) => a.language), ...product.objections];
  const inside = (quote: string) => said.some((s) => sameLine(s).includes(sameLine(quote)) || (keywords(quote).length > 0 && keywords(quote).every((k) => keywords(s).includes(k))));
  return [...text.matchAll(/["“]([^"”]{12,}?)["”]/g)].map((m) => m[1]!).filter((q) => q.trim().split(/\s+/).length >= 4 && !inside(q));
}

const REVIEWED = /\breviews?\b|\bcustomers?\b|\bwrote\b|\bword for word\b|\btestimonial\b/i;
const ORDER = { block: 0, warn: 1, open: 2 } as const;

/** `led`: hooks take the place of its first beat, so nobody sees that. */
export function concernsIn(script: Pick<AdScript, 'beats'>, product: Product, platforms: readonly string[], pace: number, led = false): Concern[] {
  const rules = checkCompliance(script.beats.flatMap((b) => [{ text: b.vo, where: `${b.id} vo` }, { text: b.overlay, where: `${b.id} overlay` }]), platforms).map((f): Concern => {
    const [beatId, field] = f.where.split(' ') as [string, Concern['field']];
    return { beatId, field, tone: f.severity, title: `"${f.match}"`, why: f.why, fix: f.fix };
  });
  const own = script.beats.flatMap((beat): Concern[] => (['vo', 'overlay'] as const).flatMap((field) => {
    const text = beat[field];
    const at = { beatId: beat.id, field };
    return [
      ...[...text.matchAll(/\[([^\]]+)\]/g)].map((m): Concern => ({ ...at, tone: 'open', title: `Fill in: ${m[1]}`, why: 'Nothing on the product page says this, so it was left open.', fix: 'Replace the brackets with your own fact, or choose another line.' })),
      ...unsourced(text, product).map((claim): Concern => ({ ...at, tone: 'warn', title: `Where does "${claim}" come from?`, why: 'This figure is not among the facts of the product. A number without a source is the claim regulators and platforms ask about first.', fix: 'Add it to the proof with its source, or take the number out.' })),
      ...(REVIEWED.test(`${beat.vo} ${beat.overlay}`) || beat.role === 'proof' ? unknownQuotes(text, product) : []).map((quote): Concern => ({ ...at, tone: 'warn', title: `Not one of your reviews: "${quote}"`, why: 'A made-up or reworded review is a fake one, and fake reviews are fined.', fix: 'Copy a real review into the proof and use it word for word.' })),
    ];
  }));
  const long = script.beats.flatMap((beat): Concern[] => {
    const [needs, said] = [timeFor(beat, pace), !!beat.vo.trim()];
    return !beat.voAssetId && needs > beat.seconds + 0.3 ? [{ beatId: beat.id, field: said ? 'vo' : 'overlay', tone: 'open', title: `${nameOf(beat)}: ${needs.toFixed(1)} s of words in ${beat.seconds.toFixed(1)} s`, why: said ? 'The voice would run into the next beat.' : 'Nobody says it, so it has to be read, and it is gone before that.', fix: 'Cut words, or give the beat more time.' }] : [];
  });
  const [first] = script.beats;
  const mute = !led && first && ![first.vo, first.overlay, first.voAssetId ?? ''].some((v) => v.trim());
  const opening: Concern[] = mute ? [{ beatId: first.id, field: isSilent(script) ? 'overlay' : 'vo', tone: 'open', title: 'The ad begins without a word', why: 'In the first seconds people decide whether they stay, and there is nothing to hear or to read.', fix: 'Write the first line here, or pick hooks for the test.' }] : [];
  const place = new Map(script.beats.map((b, i) => [b.id, i]));
  return [...rules, ...own, ...long, ...opening].sort((a, b) => ORDER[a.tone] - ORDER[b.tone] || place.get(a.beatId)! - place.get(b.beatId)!);
}

export const nameOf = (beat: Pick<ScriptBeat, 'name' | 'role'>): string => beat.name || ROLE_NAMES[beat.role];
