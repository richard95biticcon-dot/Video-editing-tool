/** Captions are drawn without the transcripts, so each carries what it has to know about its words: who says them, and which are hidden. */
import { isBleeped } from './bleep';
import type { Transcripts } from './commands/define';
import { personNamed, whoSpeaks } from './speakers';
import type { CaptionContent, CaptionWord, Person, Project, Track, TranscriptWord } from './types';

type Known = Pick<Project, 'people' | 'voices' | 'bleep'>;

/** Brings captions up to date with the names and the bleeped words of the project. Words that were typed keep what somebody chose for them. */
export function dresser(project: Known, transcripts: Transcripts): (caption: CaptionContent) => void {
  const scripts = new Map<string, { words: TranscriptWord[]; person: (word: TranscriptWord) => Person | undefined }>();
  const scriptOf = (assetId: string) => {
    let script = scripts.get(assetId);
    if (!script) {
      const who = whoSpeaks(project, assetId);
      script = { words: transcripts[assetId]?.words ?? [], person: (word) => who?.(word) ?? (word.speaker ? personNamed(project, word.speaker) : undefined) };
      scripts.set(assetId, script);
    }
    return script;
  };
  return (caption) => {
    const votes = new Map<string, number>();
    let heard = 0;
    for (const word of caption.words) {
      const cut = word.ref?.lastIndexOf(':') ?? -1;
      if (cut < 0) continue;
      const assetId = word.ref!.slice(0, cut);
      const script = scriptOf(assetId);
      const source = script.words[Number(word.ref!.slice(cut + 1))];
      if (!source) continue;
      heard++;
      if (isBleeped(project.bleep?.words ?? [], assetId, source)) word.bleep = true;
      else delete word.bleep;
      const person = script.person(source);
      if (person) votes.set(person.id, (votes.get(person.id) ?? 0) + 1);
    }
    if (!heard) return;
    // A caption has one colour, so it goes to whoever says most of it.
    const [most] = [...votes].sort((a, b) => b[1] - a[1]);
    if (most) caption.speaker = most[0];
    else delete caption.speaker;
  };
}

/** What somebody decided about single words of captions that are about to be made again: their emoji, their accent, and when they come. */
export function keepWords(track: Track) {
  const wordsOf = (): CaptionWord[] => track.clips.flatMap((c) => c.caption?.words ?? []);
  const kept = new Map(wordsOf().flatMap((w) => (w.ref && (w.emoji || w.emphasis || w.moved) ? [[w.ref, w] as const] : [])));
  return {
    /** The words as they are heard, each at the time somebody gave it. */
    timed: <W extends TranscriptWord & { assetId: string; index: number }>(words: W[]): W[] => words.map((w) => {
      const by = kept.get(`${w.assetId}:${w.index}`)?.moved;
      return by ? { ...w, start: w.start + by, end: w.end + by } : w;
    }),
    giveBack: (): void => {
      for (const word of kept.size ? wordsOf() : []) {
        const old = word.ref && kept.get(word.ref);
        if (old) Object.assign(word, old.emoji && { emoji: old.emoji }, old.emphasis && { emphasis: true }, old.moved && { moved: old.moved });
      }
    },
  };
}
