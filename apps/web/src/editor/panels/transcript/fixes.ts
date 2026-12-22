/** Correcting what the transcriber heard. The recording itself never changes. */
import { correctedWords } from '@cutroom/core';
import { getProject, run, runTogether, useProjectStore } from '../../../state/project';
import { corrections, sameElsewhere, textOf, type SpokenWord, type Span } from './text';

const PARTS = /^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/su;
const split = (text: string): [string, string, string] => {
  const [, lead = '', core = '', tail = ''] = PARTS.exec(text.trim()) ?? [];
  return [lead, core, tail];
};
/** Puts a new word where an old one stood, between the same quotes, commas and full stops. */
export function inPlaceOf(heard: string, word: string): string {
  const [lead, , tail] = split(heard);
  return lead + word + tail;
}
const AT_ONCE = 200;

type Fix = { assetId: string; index: number; text: string };

/**
 * A name that was heard as two words is one word on show, which leaves the second one without an entry of its own. When
 * the first gets a new text, the second must be told to stay away.
 */
function withHidden(fixes: Fix[]): Fix[] {
  const project = getProject();
  const { transcripts } = useProjectStore.getState();
  return fixes.flatMap((fix) => {
    const heard = transcripts[fix.assetId]?.words;
    if (!heard) return [fix];
    const shown = correctedWords(project, fix.assetId, heard);
    const next = shown.find((w) => w.index > fix.index)?.index ?? heard.length;
    return [fix, ...Array.from({ length: next - fix.index - 1 }, (_, i) => ({ assetId: fix.assetId, index: fix.index + 1 + i, text: '' }))];
  });
}

/**
 * `everywhere` also corrects the other places on show, and writes it this way in every transcript that comes later.
 * Saving what was heard unchanged with `everywhere` confirms that it is right.
 */
export function saveFix(words: SpokenWord[], span: Span, text: string, everywhere: boolean): void {
  const heard = textOf(words, span);
  const [, name] = split(text);
  const [, before] = split(heard);
  const teach = everywhere && name !== '' && before !== '';
  const others = teach ? sameElsewhere(words, span) : [];
  const fixes = withHidden([
    ...corrections(words, span, text),
    // Every place keeps the comma or full stop it has.
    ...others.flatMap((place) => corrections(words, place, inPlaceOf(textOf(words, place), name))),
  ]);
  if (!fixes.length && !teach) return;
  runTogether(`Correct "${heard.slice(0, 40)}"`, (o) => {
    for (let i = 0; i < fixes.length; i += AT_ONCE) run('fix_words', { words: fixes.slice(i, i + AT_ONCE) }, o);
    if (teach) run('replace_words', { find: before, replace: name, remember: true }, o);
  });
}
