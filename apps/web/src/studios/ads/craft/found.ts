/** Facts on their way into the product: found on a page or by the AI, waiting for a person to say yes. */
import type { Audience, Product, ProofPoint } from '@cutroom/core';
import type { Awareness } from '@cutroom/core/marketing';
import type { Found } from './page';
import { overlap, sameLine } from './wording';

/** Fields with one value, then lists, then what belongs to the audience. */
export const SINGLE = ['name', 'callIt', 'category', 'price', 'offer', 'occasion', 'description'] as const;
export const LISTS = ['benefits', 'features', 'objections', 'competitors'] as const;
export const ABOUT_PEOPLE = ['pains', 'desires', 'language'] as const;
export type FactField = (typeof SINGLE)[number] | (typeof LISTS)[number] | (typeof ABOUT_PEOPLE)[number] | 'proof';

export interface FoundFact {
  /** Stays the same while more facts come in. */
  id: string;
  field: FactField;
  text: string;
  kind?: ProofPoint['kind'];
  /** Where a proof can be checked. */
  source?: string;
  /** The words it was read from, or null when they are the text itself. */
  evidence: string | null;
  by: 'page' | 'claude';
  on: boolean;
  /** Which paper says it, when several were read. */
  paper?: string;
}

export interface FoundPeople extends Omit<Audience, 'id'> {
  on: boolean;
  why: string;
}

const single = new Set<string>(SINGLE);

export function factsFrom(found: Found): FoundFact[] {
  const fact = (field: FactField, text: string, over: Partial<FoundFact> = {}): FoundFact[] => (text.trim() ? [{ id: `${field}:${sameLine(text)}`, field, text: text.trim(), evidence: null, by: 'page', on: true, ...over }] : []);
  return [
    ...fact('name', found.name), ...fact('callIt', found.callIt), ...fact('price', found.price), ...fact('offer', found.offer), ...fact('occasion', found.occasion), ...fact('description', found.description),
    ...found.benefits.flatMap((t) => fact('benefits', t)), ...found.features.flatMap((t) => fact('features', t)), ...found.competitors.flatMap((t) => fact('competitors', t)),
    ...found.proof.flatMap((p) => fact('proof', p.text, { kind: p.kind, source: p.source })),
    ...found.pains.flatMap((t) => fact('pains', t)), ...found.desires.flatMap((t) => fact('desires', t)),
  ];
}

/** The value a fact would replace or repeat, for telling the person before they say yes. */
export function alreadyThere(product: Product, fact: FoundFact): { same: boolean; replaces: string | null } {
  if (single.has(fact.field)) {
    const now = product[fact.field as (typeof SINGLE)[number]] ?? '';
    return { same: sameLine(now) === sameLine(fact.text), replaces: now.trim() && sameLine(now) !== sameLine(fact.text) ? now : null };
  }
  // "No paraffin" says nothing new next to "Soy wax, no paraffin", in whichever of the two lists that stands.
  if (fact.field === 'benefits' || fact.field === 'features') return { same: [...product.benefits, ...product.features].some((t) => ` ${sameLine(t)} `.includes(` ${sameLine(fact.text)} `)), replaces: null };
  const now = fact.field === 'proof' ? product.proof.map((p) => p.text) : (LISTS as readonly string[]).includes(fact.field) ? product[fact.field as (typeof LISTS)[number]] : product.audiences.flatMap((a) => a[fact.field as (typeof ABOUT_PEOPLE)[number]]);
  return { same: now.some((t) => sameLine(t) === sameLine(fact.text)), replaces: null };
}

const merged = (now: string[], extra: string[]): string[] => [...now, ...extra.filter((t, i) => ![...now, ...extra.slice(0, i)].some((n) => sameLine(n) === sameLine(t)))];

export interface Answers {
  who: string;
  bothers: string;
  awareness: Awareness;
}

/** The product with everything that was agreed to. Nothing that is there gets lost, except single values the person chose to replace. */
export function withFacts(product: Product, facts: FoundFact[], people: FoundPeople[], { who, bothers, awareness }: Answers): Partial<Product> {
  const yes = facts.filter((f) => f.on);
  const of = (field: FactField) => yes.filter((f) => f.field === field).map((f) => f.text);
  const next: Partial<Product> = {};
  for (const field of SINGLE) {
    const [text] = of(field);
    if (text) next[field] = text;
  }
  for (const field of LISTS) if (of(field).length) next[field] = merged(product[field], of(field));
  const proof = yes.filter((f) => f.field === 'proof' && !product.proof.some((p) => sameLine(p.text) === sameLine(f.text)));
  if (proof.length) next.proof = [...product.proof, ...proof.map((f): ProofPoint => ({ id: '', kind: f.kind ?? 'testimonial', text: f.text, source: f.source ?? '' }))];

  const answers = bothers.split(/[\n;]+/).map((t) => t.trim()).filter(Boolean);
  const loose = { pains: [...answers, ...of('pains')], desires: of('desires'), language: of('language') };
  const audiences = product.audiences.map((a) => ({ ...a }));
  const add = ({ name, ...rest }: Omit<Audience, 'id'>) => {
    const known = audiences.find((a) => sameLine(a.name) === sameLine(name));
    if (known) Object.assign(known, { pains: merged(known.pains, rest.pains), desires: merged(known.desires, rest.desires), language: merged(known.language, rest.language) });
    else audiences.push({ id: '', name, ...rest });
  };
  for (const { on, why: _why, ...person } of people) if (on) add(person);
  if (who.trim() || ((loose.pains.length || loose.desires.length || loose.language.length) && !audiences.length)) add({ name: who.trim() || 'Everyone who needs one', ...loose, awareness });
  else if (audiences[0]) add({ ...audiences[0], ...loose });
  if (JSON.stringify(audiences) !== JSON.stringify(product.audiences)) next.audiences = audiences;
  return next;
}

/** Whether the quoted words are really in what was read. Quotes come back with small changes in spelling and punctuation. */
export const isIn = (evidence: string, text: string): boolean => {
  const [part, whole] = [sameLine(evidence), sameLine(text)];
  return !!part && (whole.includes(part) || text.split(/(?<=[.!?\n])\s+/).some((sentence) => overlap(evidence, sentence) >= 0.8));
};
