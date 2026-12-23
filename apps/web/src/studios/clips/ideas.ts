/** Other headlines and other openings for one moment, from Claude or worked out from what is said. Kept until the page is closed. */
import type { ClipCandidate } from '@cutroom/core';
import { create } from 'zustand';
import { ask, askCost, material } from '../../ai/claude';
import { hasKey, showError } from '../../state/app';
import { perProject } from '../../state/perProject';
import { getProject } from '../../state/project';
import { headlinesFrom, openingsFrom } from './finder';
import { stretchOf, type Line, type Stretch } from './moments';
import { about, HEADLINE_SYSTEM, headlineSchema, numbered, OPENING_SYSTEM, openingSchema } from './prompts';

export interface Headline {
  text: string;
  /** How it works, in two or three words. */
  way: string;
}
export interface Opening {
  line: Pick<Line, 'text' | 'start' | 'end'>;
  why: string;
}

interface Ideas {
  headlines: Record<string, Headline[]>;
  openings: Record<string, Opening[]>;
  /** What is being thought about, as "headlines cnd_1". */
  busy: Record<string, boolean>;
}
export const useIdeas = create<Ideas>(() => ({ headlines: {}, openings: {}, busy: {} }));
perProject(useIdeas);

const brief = (moment: ClipCandidate, lines: Line[], inside: Stretch): string => {
  const { assets, brand, clip } = getProject();
  const before = { from: Math.max(0, inside.from - 4), to: inside.from - 1 };
  return [
    about({ name: assets[moment.assetId]?.name ?? '', topic: clip.topic, brand }),
    before.to >= before.from ? `Said just before the clip, which the viewer does not hear:\n${material('before', numbered(lines, before))}` : '',
    material('the clip', numbered(lines, inside)),
  ].filter(Boolean).join('\n\n');
};

function headlinesPrompt(moment: ClipCandidate, lines: Line[], inside: Stretch): string {
  const old = useIdeas.getState().headlines[moment.id] ?? [];
  return `${brief(moment, lines, inside)}\n\nThe headline now: "${moment.headline}". Write five others${old.length ? `, different from these too: ${old.map((h) => `"${h.text}"`).join(', ')}` : ''}.`;
}

/** What Claude costs for other headlines, or for other openings, roughly, in dollars. */
export function ideasPrice(what: 'headlines' | 'openings', moment: ClipCandidate, lines: Line[]): number {
  const inside = stretchOf(lines, moment);
  if (!inside) return 0;
  return what === 'headlines' ? askCost({ system: HEADLINE_SYSTEM, prompts: [headlinesPrompt(moment, lines, inside)], answer: 400 }) : askCost({ system: OPENING_SYSTEM, prompts: [brief(moment, lines, inside)], answer: 400 });
}

async function think(key: string, work: () => Promise<Partial<Ideas>>): Promise<void> {
  if (useIdeas.getState().busy[key]) return;
  useIdeas.setState((s) => ({ busy: { ...s.busy, [key]: true } }));
  try {
    useIdeas.setState(await work());
  } catch (error) {
    showError(error);
  } finally {
    useIdeas.setState((s) => ({ busy: { ...s.busy, [key]: false } }));
  }
}

export const otherHeadlines = (moment: ClipCandidate, lines: Line[]): Promise<void> => think(`headlines ${moment.id}`, async () => {
  const inside = stretchOf(lines, moment);
  if (!inside) return {};
  const found = hasKey('anthropic')
    ? (await ask({ purpose: 'clip-headlines', system: HEADLINE_SYSTEM, schema: headlineSchema, prompt: headlinesPrompt(moment, lines, inside) })).headlines
    : headlinesFrom(lines, inside, 7).filter((text) => text !== moment.headline).slice(0, 5).map((text) => ({ text, way: /\?$/.test(text) ? 'The question' : 'From the clip' }));
  return { headlines: { ...useIdeas.getState().headlines, [moment.id]: found.map((h) => ({ ...h, text: h.text.trim().slice(0, 120) })).filter((h) => h.text) } };
});

export const otherOpenings = (moment: ClipCandidate, lines: Line[]): Promise<void> => think(`openings ${moment.id}`, async () => {
  const inside = stretchOf(lines, moment);
  if (!inside) return {};
  const found: Opening[] = hasKey('anthropic')
    ? (await ask({ purpose: 'clip-openings', system: OPENING_SYSTEM, schema: openingSchema, prompt: brief(moment, lines, inside) })).openings.flatMap(({ line, why }) => {
      const at = Math.round(line) - 1;
      return at > inside.from && at <= inside.to ? [{ line: lines[at]!, why }] : [];
    })
    : openingsFrom(lines, inside, 3).map((line) => ({ line, why: 'Strong wording on its own.' }));
  return { openings: { ...useIdeas.getState().openings, [moment.id]: found } };
});
