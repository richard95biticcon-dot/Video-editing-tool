/** Correcting what the transcriber heard, and adding what it did not hear. The recording itself never changes. */
import { audibleClips, correctedWords, mergeRanges, sourceSpan, withTypedIn, type Range, type Transcript, type Typed } from '@cutroom/core';
import { api } from '../../../lib/api';
import { plural } from '../../../lib/format';
import { showError, toast } from '../../../state/app';
import { fetchTranscript, getProject, getSequence, oldWords, run, runTogether, undo, undoGroup, useProjectStore, type RunOptions } from '../../../state/project';
import { corrections, fixesIn, retyped, sameElsewhere, textOf, type Fix, type SpokenWord, type Span } from './text';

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

/** The number of the last word that goes with this one: a name that was heard as two words is one word on show, and the second has no entry of its own. */
function lastOf(assetId: string, index: number): number {
  const heard = useProjectStore.getState().transcripts[assetId]?.words;
  if (!heard) return index;
  return (correctedWords(getProject(), assetId, heard).find((w) => w.index > index)?.index ?? heard.length) - 1;
}

/** When the first of them gets a new text, the others must be told to stay away. */
const withHidden = (fixes: Fix[]): Fix[] => fixes.flatMap((fix) => [fix, ...Array.from({ length: lastOf(fix.assetId, fix.index) - fix.index }, (_, i) => ({ assetId: fix.assetId, index: fix.index + 1 + i, text: '' }))]);

/** The stretches of a recording that can be heard on the open timeline, in seconds of the file. */
function heardOf(assetId: string): Range[] {
  const seq = getSequence();
  return mergeRanges(audibleClips(getProject(), seq).filter(({ asset }) => asset.id === assetId).map(({ clip }) => ({ start: clip.sourceIn, end: clip.sourceIn + sourceSpan(clip, seq.fps) })));
}

/** A transcript with more words in it, and the numbers these have there. */
interface Late {
  transcript: Transcript;
  added: { from: number; to: number }[];
}

/** Words that were typed where the recording has time for them get times of their own. They are taken out of `typed`, and the others stay in it. */
function takeLate(words: readonly SpokenWord[], span: Span, { between }: Typed): Late[] {
  const { transcripts } = useProjectStore.getState();
  const files = new Map<string, { key: number; after: number; text: string }[]>();
  for (const [key, text] of between) {
    const { assetId, index } = words[span.from + Math.max(0, key)]!;
    files.set(assetId, [...(files.get(assetId) ?? []), { key, after: key < 0 ? index - 1 : lastOf(assetId, index), text }]);
  }
  return [...files].flatMap(([assetId, typed]) => {
    const transcript = transcripts[assetId];
    if (!transcript) return [];
    const { left, ...late } = withTypedIn(transcript, typed, words[span.from]!.clipId ? heardOf(assetId) : [{ start: 0, end: getProject().assets[assetId]!.duration }]);
    for (const one of typed) if (!left.includes(one)) between.delete(one.key);
    return late.added.length ? [late] : [];
  });
}

type Then = Pick<ReturnType<typeof useProjectStore.getState>, 'project' | 'transcripts'>;

/** Puts them into the transcripts, and on the captions that are there. Undo reaches the captions, but not a transcript, so the message takes back both. */
async function addLate(late: readonly Late[], how: RunOptions, then: Then): Promise<void> {
  const { id } = getProject();
  for (const { transcript } of late) {
    await api.saveTranscript(id, transcript.assetId, transcript);
    if (useProjectStore.getState().project?.id !== id) return;
    await fetchTranscript(transcript.assetId);
  }
  const added = late.flatMap(({ transcript: { assetId }, added: numbers }) => numbers.map((r) => ({ assetId, ...r })));
  const captions = run('caption_late_words', { words: added }, how)?.output.timelines;
  const back = oldWords(late.map((l) => l.transcript.assetId), then);
  toast(`${plural(added.reduce((sum, r) => sum + r.to - r.from + 1, 0), 'word')} added where none ${added.length === 1 && added[0]!.from === added[0]!.to ? 'was' : 'were'} written down.`, {
    tone: 'ok',
    ...(captions ? { detail: 'They are on the captions as well.' } : {}),
    action: { label: 'Undo', run: () => {
      undoGroup(how.group!);
      back?.run();
    } },
  });
}

/** Writes down words that are said after the one with this number, -1 for the first of all. Null where the recording has no time for them. */
export async function writeDown(assetId: string, after: number, text: string, how: RunOptions): Promise<{ from: number; to: number } | null> {
  const then: Then = useProjectStore.getState();
  const transcript = then.transcripts[assetId]!;
  const { added, ...late } = withTypedIn(transcript, [{ after, text }], [{ start: 0, end: getProject().assets[assetId]!.duration }]);
  if (!added[0]) return null;
  await addLate([{ ...late, added }], how, then);
  return added[0];
}

/**
 * `everywhere` also corrects the other places on show, and writes it this way in every transcript that comes later.
 * Saving what was heard unchanged with `everywhere` confirms that it is right.
 */
export function saveFix(words: SpokenWord[], span: Span, text: string, everywhere: boolean): void {
  if (!text.trim()) return;
  const { project, transcripts } = useProjectStore.getState();
  const heard = textOf(words, span);
  const [, name] = split(text);
  const [, before] = split(heard);
  const teach = everywhere && name !== '' && before !== '';
  const others = teach ? sameElsewhere(words, span) : [];
  const typed = retyped(words, span, text);
  const late = takeLate(words, span, typed);
  const fixes = withHidden([
    ...fixesIn(words, span, typed),
    // Every place keeps the comma or full stop it has.
    ...others.flatMap((place) => corrections(words, place, inPlaceOf(textOf(words, place), name))),
  ]);
  if (!fixes.length && !teach && !late.length) return;
  let how: RunOptions = {};
  const done = runTogether(`Correct "${heard.slice(0, 40)}"`, (o) => {
    how = { ...o, strict: false };
    for (let i = 0; i < fixes.length; i += AT_ONCE) run('fix_words', { words: fixes.slice(i, i + AT_ONCE) }, o);
    if (teach) run('replace_words', { find: before, replace: name, remember: true }, o);
  });
  if (!done) return;
  if (late.length) void addLate(late, how, { project, transcripts }).catch(showError);
  else if (others.length) toast(`Written as "${name}" in ${plural(others.length + 1, 'place')}.`, { tone: 'ok', action: { label: 'Undo', run: undo } });
}
