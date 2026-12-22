/** Finds the ads of a project in the table of an ad account. */
import type { Project } from './types';

/** "Pan · H1 · 9:16" and "pan_H1_9x16.mp4" are one name. */
const plain = (name: string): string =>
  name.normalize('NFC').toLowerCase().replace(/\.(?:mp4|mov|webm|gif|png|jpe?g)$/, '').replace(/(\d)[x×](?=\d)/g, '$1 ').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
const holds = (text: string, part: string): boolean => part !== '' && ` ${text} `.includes(` ${part} `);

/**
 * The ad that a row belongs to, or null when that is not certain. Accounts add dates and "Copy" to names, and people type only "H2",
 * so parts of a name count too. Ads that differ in nothing but their shape stand for each other: one row often covers all shapes.
 */
export function adNamed({ sequences, ad }: Pick<Project, 'sequences' | 'ad'>, name: string): string | null {
  const row = plain(name);
  const ads = Object.values(sequences).filter((s) => s.variant).map((s) => ({ id: s.id, key: plain(s.name), parts: s.name.split(' · ').map(plain), same: JSON.stringify([s.variant!.hookId, s.variant!.scriptId, s.row]), hook: ad.hooks.find((h) => h.id === s.variant!.hookId) }));
  const exact = ads.find((a) => a.key === row) ?? ads.filter((a) => holds(row, a.key)).sort((a, b) => b.key.length - a.key.length)[0];
  if (exact) return exact.id;
  // What every ad is called by says nothing about this one.
  const telling = (part: string) => !ads.every((a) => a.parts.includes(part));
  const best = (score: (a: (typeof ads)[number]) => number): string | null => {
    const scores = ads.map(score);
    const top = Math.max(0, ...scores);
    const found = ads.filter((_, i) => top > 0 && scores[i] === top);
    // "H1 9:16 v2" also holds all of "H1 9:16".
    const words = (a: (typeof ads)[number]) => a.parts.filter((part) => holds(row, part)).join(' ').length;
    return found.length && found.every((a) => a.same === found[0]!.same) ? found.reduce((a, b) => (words(b) > words(a) ? b : a)).id : null;
  };
  return best((a) => a.parts.filter((part) => telling(part) && holds(row, part)).length) ?? best((a) => Number([a.hook?.verbal, a.hook?.onScreen].some((line) => line && holds(row, plain(line)))));
}
