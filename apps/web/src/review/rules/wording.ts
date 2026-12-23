/** Names written right, words the brand does not use, and swearing. */
import { basisOf, maskWord, mergeRanges, readyScene, sentences, swearingHeard, wordsText, type Clip, type Track } from '@cutroom/core';
import { clock, plural } from '../../lib/format';
import type { Edit } from '../../state/project';
import type { Context, Rule } from '../context';
import type { Finding } from '../finding';
import type { Layer } from '../layers';
import { listed, quote } from '../say';
import { onScreenText } from './titles';

interface Written {
  text: string;
  clip: Clip;
  track: Track;
  caption: boolean;
  layer?: Layer;
}

export const written = (c: Context): Written[] => [
  ...onScreenText(c).map((t) => ({ ...t, caption: false })),
  ...c.shown.filter(({ clip }) => clip.caption).map(({ clip, track }) => ({ clip, track, text: wordsText(clip.caption!.words), caption: true })),
];

/** Finds whole words only, whatever their case and spacing. */
export const phrase = (words: string, flags = 'iu'): RegExp => new RegExp(`(?<![\\p{L}\\p{N}])${words.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')}(?![\\p{L}\\p{N}])`, flags);

/** Letters to change to get from one word to the other. */
export function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)));
    row = next;
  }
  return row[b.length]!;
}

const WORD = /[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu;
/** Shorter names have too many everyday words next to them: "Apple" is one letter from "apply". */
const NAME_LENGTH = 6;

/** A name in a text that is nearly right: a typo, or split into two words. */
function nearMiss(text: string, name: string): string | null {
  const wanted = name.toLowerCase();
  const words = text.match(WORD) ?? [];
  for (const [i, word] of words.entries()) {
    const heard = word.toLowerCase().replace(/['’]s$/, '');
    if (heard === wanted || heard === `${wanted}s`) continue;
    if (heard[0] === wanted[0] && Math.abs(heard.length - wanted.length) <= 2 && editDistance(heard, wanted) <= (wanted.length >= 9 ? 2 : 1)) return word.replace(/['’]s$/, '');
    const next = words[i + 1];
    if (next && heard + next.toLowerCase() === wanted) return `${word} ${next}`;
  }
  return null;
}

/** Find and replace works on the timeline. What stands on a scene is written again there. */
function rewrite(c: Context, { clip, layer }: Written, find: string, write: string): Edit[] {
  const { scene, clip: piece } = layer!;
  const ready = readyScene(scene!.scene!.id);
  const text = ready ? basisOf(c.project, c.seq, clip, ready, scene!).words[piece.name] : piece.text?.text;
  return text ? [{ name: 'fill_scene', input: { clipId: clip.id, words: { [piece.name]: text.replace(phrase(find, 'giu'), () => write) } } }] : [];
}

const misspelled: Rule = (c) => {
  const { name, spellings } = c.project.brand;
  const names = [...new Set([name, ...spellings.map((s) => s.write)].flatMap((n) => (/^\S+$/.test(n.trim()) && n.trim().length >= NAME_LENGTH ? [n.trim()] : [])))];
  const found = new Map<string, { find: string; write: string; uses: Written[] }>();
  const add = (find: string, write: string, use: Written) => {
    const key = `${find.toLowerCase()}>${write}`;
    found.set(key, { find, write, uses: [...(found.get(key)?.uses ?? []), use] });
  };
  for (const use of written(c)) {
    for (const { heard, write } of spellings) {
      // "Halden" is not a mistake inside "Halden Pan".
      if (heard.trim() && write.trim() && heard.trim().toLowerCase() !== write.trim().toLowerCase() && phrase(heard).test(use.text.replace(phrase(write, 'giu'), ' '))) add(heard.trim(), write.trim(), use);
    }
    for (const right of names) {
      const wrong = nearMiss(use.text, right);
      if (wrong && !spellings.some((s) => s.heard.trim().toLowerCase() === wrong.toLowerCase())) add(wrong, right, use);
    }
  }
  return [...found].map(([key, { find, write, uses }]): Finding => {
    const onScenes = uses.filter((use) => use.layer?.scene);
    const edits: Edit[] = [
      ...(onScenes.length < uses.length ? [{ name: 'replace_words' as const, input: { find, replace: write, remember: uses.some((use) => use.caption) } }] : []),
      ...onScenes.flatMap((use) => rewrite(c, use, find, write)),
    ];
    return {
      id: `misspelled:${key}`, severity: 'problem', area: 'text', title: 'A name is misspelled', at: c.seconds(uses[0]!.clip.start), clipIds: [...new Set(uses.map(({ clip }) => clip.id))],
      detail: `${quote(find)} should be ${quote(write)}. It is written like this ${uses.length === 1 ? 'once' : `in ${plural(uses.length, 'place')}`}.`,
      ...c.fix(`Write ${quote(write, 24)}`, edits, uses.map(({ track }) => track)),
    };
  });
};

const avoided: Rule = (c) => {
  const lines = [...written(c).map(({ text, clip }) => ({ text, at: c.seconds(clip.start), clipId: clip.id })), ...sentences(c.words).map((s) => ({ text: s.text, at: s.start, clipId: s.words[0]!.clipId }))];
  return c.project.brand.avoid.filter((word) => word.trim()).flatMap((word): Finding[] => {
    const hits = lines.filter((line) => phrase(word).test(line.text)).sort((a, b) => a.at - b.at);
    if (!hits.length) return [];
    // The spoken word and its caption are one place, not two.
    const places = mergeRanges(hits.map(({ at }) => ({ start: at, end: at + 0.01 })), 1.5).map((r) => clock(r.start));
    return [{
      id: `avoided:${word.toLowerCase()}`, severity: 'problem', area: 'text', title: 'A word your brand avoids', at: hits[0]!.at, clipIds: [...new Set(hits.map((h) => h.clipId))],
      detail: `${quote(word)} is on the list in the brand kit, and is used at ${listed(places)}.`,
    }];
  });
};

const swearing: Rule = (c) => {
  const heard = swearingHeard(c.words, c.transcripts, c.project.bleep).map((i) => c.words[i]!);
  if (!heard.length) return [];
  const ad = c.project.kind === 'ad';
  const some = heard.length > 1;
  const masked = (text: string) => maskWord(text, 'letters').replace(/[.,!?;:…]+$/, '');
  return [{
    id: 'swearing', severity: ad ? 'problem' : 'tip', area: 'sound', title: some ? 'Swear words can be heard' : 'A swear word can be heard', at: heard[0]!.start, clipIds: [...new Set(heard.map((w) => w.clipId))],
    detail: `${listed(heard.map((w) => `"${masked(w.text)}" at ${clock(w.start)}`))}. ${ad ? 'Ad platforms turn down swearing.' : `Bleep ${some ? 'them' : 'it'} if this should also run as an ad.`}`,
    ...c.fix(some ? 'Bleep them' : 'Bleep it', [{ name: 'bleep_words', input: { words: heard.slice(0, 500).map(({ assetId, index }) => ({ assetId, from: index, to: index })) } }]),
  }];
};

export const wordingRules: Rule[] = [misspelled, avoided, swearing];
