import { ANGLES } from './angles';
import { COMPLIANCE } from './compliance';
import { CTAS } from './ctas';
import { HOOKS } from './hooks';
import { PLATFORMS } from './platforms';
import { SHOTS } from './shots';
import { STRUCTURES } from './structures';
import type {
  AdStructure, Angle, Awareness, Beat, ComplianceRule, CtaPattern, HookFamily, HookPattern, Placement, Platform, ShotType, StudioMode,
} from './types';

export interface Slot {
  /** How to fill it so the sentence still sounds spoken. */
  fill: string;
  sample: string;
}

/**
 * What goes in each `{slot}`. The templates are written around these grammatical shapes, so a value in another shape
 * ("your razor" for competitor, "tired" for pain) gives a broken sentence.
 */
export const SLOTS: Record<string, Slot> = {
  product: { fill: 'What you would call it in the middle of a sentence, brand or plain.', sample: 'the Halden pan' },
  audience: { fill: 'A plural noun for what they do, never a health, age or money label.', sample: 'home cooks' },
  pain: { fill: "A noun phrase in the customer's words, without \"your\".", sample: 'stuck eggs' },
  outcome: { fill: 'A noun phrase for what they get, something you could film.', sample: 'eggs that slide right off' },
  time: { fill: 'A span that fits this particular line: weeks of use, or minutes of work.', sample: 'two weeks' },
  number: { fill: 'A real figure you can prove, in digits.', sample: '41' },
  competitor: { fill: 'What they use today, starting with "the". A type of thing, not a brand.', sample: 'the nonstick pan' },
  ingredient: { fill: 'The material, ingredient or part that does the work.', sample: 'carbon steel' },
  objection: { fill: 'The doubt as a full sentence, the way a customer would type it.', sample: "it's just an expensive pan" },
  price: { fill: 'With the currency sign, exactly as at checkout.', sample: '$89' },
  setting: { fill: 'A place with its article, for picture prompts.', sample: 'a small apartment kitchen' },
  action: { fill: 'An -ing phrase, for picture prompts.', sample: 'sliding a fried egg onto a plate' },
  mood: { fill: 'One or two adjectives, for picture prompts.', sample: 'quiet, early-morning' },
};

/** Whether the words of an ad that is built like this are read instead of heard: on purpose, or because nobody speaks in the ad it was read from. */
export const nobodySpeaks = ({ silent, beats }: AdStructure): boolean => silent ?? beats.every((b) => b.counted?.words === 0);

export interface HookQuery {
  mode: StudioMode;
  awareness?: Awareness;
  family?: HookFamily;
  /** Angle id. */
  angle?: string;
  limit?: number;
}

/**
 * Hooks that fit every filter given. With a `limit` and no `family`, families take turns, so a short list is a set of
 * different mechanisms worth testing against each other instead of six versions of one idea.
 */
export function hooksFor({ mode, awareness, family, angle, limit }: HookQuery): HookPattern[] {
  const found = HOOKS.filter(
    (h) =>
      h.modes.includes(mode) &&
      (!awareness || h.awareness.includes(awareness)) &&
      (!family || h.family === family) &&
      (!angle || h.angles.includes(angle)),
  );
  if (limit === undefined) return found;
  const count = Math.max(0, Math.floor(limit));
  if (family) return found.slice(0, count);

  const queues = new Map<HookFamily, HookPattern[]>();
  for (const h of found) queues.set(h.family, [...(queues.get(h.family) ?? []), h]);
  const mixed: HookPattern[] = [];
  for (let round = 0; mixed.length < found.length; round++) {
    for (const queue of queues.values()) {
      const next = queue[round];
      if (next) mixed.push(next);
    }
  }
  return mixed.slice(0, count);
}

/** Angles that work at an awareness stage. */
export function anglesFor(awareness: Awareness): Angle[] {
  return ANGLES.filter((a) => a.awareness.includes(awareness));
}

const byId = <T extends { id: string }>(list: T[], id: string): T | undefined => list.find((x) => x.id === id);

export const getHook = (id: string): HookPattern | undefined => byId(HOOKS, id);
export const getAngle = (id: string): Angle | undefined => byId(ANGLES, id);
export const getStructure = (id: string): AdStructure | undefined => byId(STRUCTURES, id);
export const getShot = (id: string): ShotType | undefined => byId(SHOTS, id);
export const getCta = (id: string): CtaPattern | undefined => byId(CTAS, id);
export const getPlatform = (id: string): Platform | undefined => byId(PLATFORMS, id);

/** Finds a placement by its own id, across all platforms. */
export function getPlacement(id: string): Placement | undefined {
  return byId(PLATFORMS.flatMap((p) => p.placements), id);
}

const SLOT = /\{\s*([a-z][\w-]*)\s*\}/gi;
/** Start of the text or of a sentence, looking past an opening quote. */
const SENTENCE_START = /(?:^|[.!?]["”’']?\s+)["“‘']?$/;

/** "home cooks" becomes "Home cooks", but "iPhone" stays as the brand writes it. */
function capitalize(text: string): string {
  const firstWord = text.split(/\s/, 1)[0] ?? '';
  return /^[^A-Z]+[A-Z]/.test(firstWord) ? text : text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Fills `{slots}` in a template. A slot with no value stays readable as `[slot]`, and braces never reach the viewer.
 * A value that starts a sentence is capitalized, unless the template is written in lowercase like most on-screen text.
 */
export function fillSlots(template: string, values: Readonly<Record<string, string | number | null | undefined>>): string {
  const sentenceCase = /[A-Z]/.test(template.replace(SLOT, '')) || /[.!?]["”’']?$/.test(template.trim());
  let out = '';
  let from = 0;
  for (const m of template.matchAll(SLOT)) {
    out += template.slice(from, m.index);
    from = m.index + m[0].length;
    const name = m[1]!.toLowerCase();
    let value = String(values[name] ?? '').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
    if (!value) value = `[${name}]`;
    else if (sentenceCase && SENTENCE_START.test(out)) value = capitalize(value);
    // The template owns the punctuation, except that a question or a shout replaces its full stop.
    if (/^[.,!?;:]/.test(template.slice(from))) {
      value = value.replace(/[.,;:]+$/, '');
      if (/[!?]$/.test(value) && template[from] === '.') from++;
    }
    out += value;
  }
  return (out + template.slice(from)).replace(/[{}]/g, '');
}

export interface TimedBeat extends Beat {
  /** Seconds from the start of the ad. */
  start: number;
  /** Seconds. */
  duration: number;
}

/** Steps of 1/1024 s add up without floating-point error, which milliseconds do not. */
const STEPS = 1024;

/**
 * Lays a structure out over a runtime. Each beat starts where the last one ends, and the durations add up to
 * `totalSeconds` exactly. A runtime that is not a positive number gives zero-length beats.
 */
export function beatsToTimeline(structure: Pick<AdStructure, 'beats'>, totalSeconds: number): TimedBeat[] {
  const { beats } = structure;
  const total = Number.isFinite(totalSeconds) && totalSeconds > 0 ? totalSeconds : 0;
  const shares = beats.reduce((sum, b) => sum + b.share, 0) || 1;
  let share = 0;
  let start = 0;
  return beats.map((beat, i) => {
    share += beat.share;
    const end = i === beats.length - 1 ? total : Math.min(total, Math.round((share / shares) * total * STEPS) / STEPS);
    const timed = { ...beat, start, duration: end - start };
    start = end;
    return timed;
  });
}

export interface ComplianceText {
  text: string;
  /** Where the copy sits, in words a person can find it by: "Hook 3, on screen". */
  where: string;
}

export interface ComplianceFinding {
  ruleId: string;
  category: ComplianceRule['category'];
  severity: ComplianceRule['severity'];
  where: string;
  /** The words that triggered the rule, as written. */
  match: string;
  /** Position of `match` in the text. */
  index: number;
  why: string;
  fix: string;
  /** The rule's platform ids, or ['all']. */
  platforms: string[];
}

const compiled = new Map<string, RegExp>();

function regexOf(pattern: string): RegExp {
  let regex = compiled.get(pattern);
  if (!regex) compiled.set(pattern, (regex = new RegExp(pattern, 'gi')));
  return regex;
}

/** Swaps one character for one character, so positions still point into the original text. */
const plain = (text: string) => text.replace(/[‘’ʼ]/g, "'").replace(/[“”]/g, '"').replace(/[‐‑]/g, '-').replace(/\s/g, ' ');

/**
 * Checks copy against the rules for the chosen platforms, plus those that apply everywhere. Blocking findings come
 * first. This reads words only, so a clean result does not mean an ad will be approved.
 */
export function checkCompliance(texts: readonly ComplianceText[], platformIds: readonly string[]): ComplianceFinding[] {
  const rules = COMPLIANCE.filter((r) => r.platforms.includes('all') || r.platforms.some((p) => platformIds.includes(p)));
  const findings = texts.flatMap(({ text, where }) => {
    const readable = plain(text);
    return rules.flatMap((rule) => {
      const seen = new Set<string>();
      return [...readable.matchAll(regexOf(rule.pattern))].flatMap((m): ComplianceFinding[] => {
        const key = m[0].toLowerCase();
        if (!key || seen.has(key)) return [];
        seen.add(key);
        return [{
          ruleId: rule.id, category: rule.category, severity: rule.severity, where,
          match: text.slice(m.index, m.index + m[0].length), index: m.index,
          why: rule.why, fix: rule.fix, platforms: rule.platforms,
        }];
      });
    });
  });
  return findings.sort((a, b) => Number(a.severity === 'warn') - Number(b.severity === 'warn'));
}

export interface VariantNameParts {
  product: string;
  /** Angle id. */
  angle: string;
  /** Hook id, with its number in the test if it has one: `{ n: 3, id: 'price-reveal' }` or `'H03-price-reveal'`. */
  hook: string | { n: number; id: string };
  body?: number | string;
  cta?: number | string;
  aspect: string;
  version: number;
}

/** Keeps letters and digits of any alphabet. Underscores separate fields, so they never appear inside one. */
const slug = (text: string) => text.normalize('NFC').toLowerCase().replace(/['’]/g, '').replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-|-$/g, '');

/** Cuts a long product title at a word, so the rest of the name still shows in a narrow ad-manager column. */
const shorten = (id: string, max = 32) => (id.length > max ? id.slice(0, max + 1).replace(/-[^-]*$/, '').slice(0, max) : id);

/** 2 becomes B2, 'true-date' becomes C-true-date, and a value that already carries its letter, like 'H03-x', keeps it. */
function coded(letter: string, value: number | string): string {
  const id = slug(String(value)).replace(new RegExp(`^${letter}(?=\\d)`, 'i'), '');
  return /^\d/.test(id) ? letter + id : `${letter}-${id || 'none'}`;
}

/**
 * A name that survives ad-account exports and can be split on underscores:
 * `SERUM_us-vs-them_H03-price-reveal_B1_C2_9x16_v1`.
 */
export function variantName({ product, angle, hook, body, cta, aspect, version }: VariantNameParts): string {
  return [
    shorten(slug(product)).toUpperCase() || 'PRODUCT',
    slug(angle) || 'no-angle',
    coded('H', typeof hook === 'string' ? hook : `${String(hook.n).padStart(2, '0')}-${hook.id}`),
    ...(body === undefined ? [] : [coded('B', body)]),
    ...(cta === undefined ? [] : [coded('C', cta)]),
    slug(aspect.replace(/[:/]/g, 'x')),
    `v${version}`,
  ].join('_');
}
