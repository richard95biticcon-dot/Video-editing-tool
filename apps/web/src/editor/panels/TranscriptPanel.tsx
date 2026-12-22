import { audibleClips, clipEnd, exactFps, fillerRanges, pauseRanges, timelineWords, type Project, type Range } from '@cutroom/core';
import { Ellipsis, Eraser, Play, TextSelect, X } from 'lucide-react';
import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { plural } from '../../lib/format';
import { go, projectPath } from '../../lib/router';
import { toast } from '../../state/app';
import { getProject, getSequence, run, runTogether, select, undo, useProject, useProjectStore } from '../../state/project';
import { currentSeconds, getPlayer, seekSeconds, useTransport } from '../../state/transport';
import { askCopilot, openLeft } from '../../state/view';
import { mark } from '../../studios/clips/edits';
import { linesOf } from '../../studios/clips/moments';
import { Button, Empty, IconButton, Menu, NumberField, Popover, RightClick, Row, Tip, type MenuEntry } from '../../ui';
import { Panel } from './parts';
import { cutOf, pauseOf, secondsOf } from './transcript/cut';
import { FindBar, useFind } from './transcript/Find';
import { saveFix } from './transcript/fixes';
import { GetTimelineWords } from './transcript/GetTimelineWords';
import css from './transcript/script.module.css';
import { doubtsIn, fillersIn, placeText, sameElsewhere, textOf, type Span, type SpokenWord } from './transcript/text';
import { Words, type Clock, type WordsHandle } from './transcript/Words';
import wordsCss from './transcript/words.module.css';

const clock: Clock = { now: currentSeconds, playing: () => useTransport.getState().playing, subscribe: (listener) => useTransport.subscribe(listener) };
const seconds = (n: number): string => `${n.toFixed(1)} seconds`;
const undoing = { action: { label: 'Undo', run: undo } };

/** The same list for as long as nothing about it changed, so moving a title does not lay out thousands of words again. */
function useSteady(words: SpokenWord[]): SpokenWord[] {
  const kept = useRef(words);
  const same = kept.current.length === words.length && kept.current.every((w, i) => {
    const now = words[i]!;
    return w.clipId === now.clipId && w.index === now.index && w.start === now.start && w.end === now.end && w.text === now.text;
  });
  if (!same) kept.current = words;
  return kept.current;
}

/** Everything that is said on the timeline, as text. Cutting the text cuts the video. */
export function TranscriptPanel() {
  const project = useDeferredValue(useProject((p) => p));
  const transcripts = useProjectStore((s) => s.transcripts);
  const seq = project.sequences[project.activeSequenceId]!;
  const words = useSteady(useMemo(() => timelineWords(project, seq, transcripts), [project.assets, project.fixes, project.brand.spellings, seq, transcripts]));
  const heard = useMemo(() => [...new Map(audibleClips(project, seq).map((c) => [c.asset.id, c.asset])).values()], [project.assets, seq]);
  const missing = heard.filter((a) => !transcripts[a.id] && !a.hasTranscript);
  if (!words.length) {
    return (
      <Panel>
        {missing.length ? <div className={css.first}><h3>Edit the video by editing its text</h3><GetTimelineWords assets={missing} /></div>
          : heard.some((a) => !transcripts[a.id]) ? <Empty title="Loading the words…" />
          : <Empty icon={<TextSelect size={22} strokeWidth={1.6} />} title="Nobody speaks on the timeline yet." actions={<Button onClick={() => openLeft('media')}>Go to the media</Button>}>Put a video with speech on it. Its words appear here, and cutting a word cuts the video.</Empty>}
      </Panel>
    );
  }
  return <Script key={seq.id} project={project} words={words} missing={missing} />;
}

function Script({ project, words, missing }: { project: Project; words: SpokenWord[]; missing: Parameters<typeof GetTimelineWords>[0]['assets'] }) {
  const seq = project.sequences[project.activeSequenceId]!;
  const [selection, setSelection] = useState<Span | null>(null);
  /** Read by the right-click menu, which opens before the new selection has been drawn. */
  const chosen = useRef<Span | null>(null);
  const [maxPause, setMaxPause] = useState(0.8);
  const view = useRef<WordsHandle>(null);
  const find = useFind(words, (span) => view.current?.reveal(span.from));
  const clips = useMemo(() => {
    const fps = exactFps(seq.fps);
    return new Map(seq.tracks.flatMap((t) => t.clips).map((c): [string, Range] => [c.id, { start: c.start / fps, end: clipEnd(c) / fps }]));
  }, [seq]);
  const fillers = useMemo(() => fillersIn(words), [words]);
  const doubt = useMemo(() => doubtsIn(words), [words]);
  const marks = useMemo(() => ({ filler: fillers, doubt, found: find.found, 'now-found': find.found[find.at] ? [find.found[find.at]!] : [] }), [fillers, doubt, find.found, find.at]);

  const pick = (span: Span | null) => {
    chosen.current = span;
    setSelection(span);
  };
  const cut = (span: Span) => {
    const range = cutOf(words, span, clips);
    if (!runTogether(span.from === span.to ? 'Cut out a word' : `Cut out ${span.to - span.from + 1} words`, (o) => run('delete_ranges', { ranges: [range] }, o))) return;
    pick(null);
    if (!useTransport.getState().playing) seekSeconds(range.start);
  };
  const shorten = (after: number) => {
    const range = pauseOf(words, after);
    if (range.end > range.start && runTogether('Shorten a pause', (o) => run('delete_ranges', { ranges: [range] }, o))) toast(`Pause shortened by ${seconds(range.end - range.start)}.`, { tone: 'ok', ...undoing });
  };
  const shown = selection && selection.to < words.length ? selection : null;

  const entries = (): MenuEntry[] => {
    const span = chosen.current;
    if (!span || span.to >= words.length) return [];
    const text = textOf(words, span);
    const { start, end } = { start: words[span.from]!.start, end: words[span.to]!.end };
    const short = span.to - span.from < 20;
    return [
      { label: 'Cut out', shortcut: 'del', tone: 'danger', run: () => cut(span) },
      { label: 'Keep only this', run: () => keepOnly(words, span, clips) && pick(null) },
      'line',
      { label: 'Split into its own clip', run: () => splitOut(start, end) },
      { label: 'Add a marker', run: () => void run('add_marker', { at: start, name: text.slice(0, 120), duration: end - start }) },
      { label: 'Show as text on screen', disabled: !short, run: () => void run('add_text', { text: text.replace(/[.,;:]+$/, ''), at: start, duration: Math.max(1, end - start), preset: 'headline' }) },
      { label: 'Keep as a clip idea', disabled: !sourceOf(words, span), run: () => clipIdea(words, span) },
      'line',
      { label: 'Ask the copilot for b-roll here', tone: 'ai', run: () => askCopilot(`Put b-roll over ${placeText(start)} to ${placeText(end)} (${start.toFixed(1)} to ${end.toFixed(1)} seconds), where this is said: "${text.slice(0, 300)}". Look in the library first. If nothing fits, suggest what to make and what it costs.`) },
      { label: 'Copy the text', shortcut: 'mod+c', run: () => void navigator.clipboard.writeText(text) },
    ];
  };

  return (
    <Panel>
      <div className={css.head}>
        <FindBar {...find} placeholder="Find in the script" />
        <CleanUp project={project} words={words} maxPause={maxPause} setMaxPause={setMaxPause} />
      </div>
      {missing.length > 0 && <details className={css.missing}><summary>{plural(missing.length, 'file')} without words</summary><GetTimelineWords assets={missing} /></details>}
      <RightClick entries={entries}>
        <div className={css.words}>
          <Words
            ref={view}
            words={words}
            label="Script. Click a word to go there, select words and press Delete to cut them out"
            clock={clock}
            selection={shown}
            onSelect={pick}
            onWord={(at) => words[at] && seekSeconds(words[at].start)}
            onDelete={cut}
            marks={marks}
            minPause={maxPause}
            onPause={shorten}
            fix={{ others: (span) => sameElsewhere(words, span).length, save: (span, text, everywhere) => saveFix(words, span, text, everywhere) }}
          />
        </div>
      </RightClick>
      {shown ? (
        <div className={wordsCss.actions} role="toolbar" aria-label="With the selected words">
          <small>{plural(shown.to - shown.from + 1, 'word')}, {seconds(secondsOf([cutOf(words, shown, clips)]))} <IconButton size="sm" label="Clear the selection" shortcut="esc" icon={<X size={12} />} onClick={() => pick(null)} /></small>
          <Tip label="Cuts these words out of the video and closes the gap" shortcut="del"><Button size="sm" variant="primary" onClick={() => cut(shown)}>Cut out</Button></Tip>
          <Button size="sm" icon={<Play size={11} fill="currentColor" />} onClick={() => play(words, shown)}>Play</Button>
          <Menu align="end" trigger={<Button size="sm" icon={<Ellipsis size={13} />}>More</Button>} entries={() => entries().slice(1)} />
        </div>
      ) : <p className={css.tip}>Select words and press Delete to cut the video. Double-click a word to correct it.</p>}
    </Panel>
  );
}

function play(words: SpokenWord[], { from, to }: Span): void {
  const fps = exactFps(getSequence().fps);
  getPlayer()?.play({ from: Math.round(words[from]!.start * fps), to: Math.round(words[to]!.end * fps) });
}

/** Cuts away everything except these words. False when it could not be done. */
function keepOnly(words: SpokenWord[], { from, to }: Span, clips: ReadonlyMap<string, Range>): boolean {
  const length = Math.max(...[...clips.values()].map((c) => c.end));
  const start = Math.max(0, words[from]!.start - 0.1, words[from - 1]?.end ?? 0);
  const end = Math.min(length, words[to]!.end + 0.25, words[to + 1]?.start ?? Infinity);
  const ranges = [{ start: 0, end: start }, { start: end, end: length }].filter((r) => r.end - r.start > 0.05);
  if (!ranges.length || !runTogether('Keep only the selected words', (o) => run('delete_ranges', { ranges }, o))) return false;
  seekSeconds(0);
  return true;
}

function splitOut(start: number, end: number): void {
  const done = runTogether('Split into its own clip', (o) => {
    run('split_clip', { at: start }, o);
    run('split_clip', { at: end }, o);
  });
  if (!done) return;
  const { fps, tracks } = getSequence();
  const at = Math.round(((start + end) / 2) * exactFps(fps));
  const inside = tracks.find((t) => t.role === 'main')?.clips.find((c) => c.start <= at && clipEnd(c) > at);
  if (inside) select([inside.id]);
}

/** The stretch of the recording these words come from, or null when they come from several, or not in order. */
function sourceOf(words: SpokenWord[], { from, to }: Span): (Range & { assetId: string }) | null {
  const first = words[from]!;
  const last = words[to]!;
  const heard = useProjectStore.getState().transcripts[first.assetId]?.words;
  if (!heard || first.assetId !== last.assetId || last.index < first.index) return null;
  const range = { start: heard[first.index]!.start, end: heard[last.index]!.end };
  return range.end - range.start >= 1 ? { ...range, assetId: first.assetId } : null;
}

function clipIdea(words: SpokenWord[], span: Span): void {
  const source = sourceOf(words, span);
  const heard = source && useProjectStore.getState().transcripts[source.assetId]?.words;
  if (!source || !heard) return;
  mark(source.assetId, source.start, source.end, textOf(words, span), linesOf(getProject(), source.assetId, heard));
  toast('Kept as an idea for a clip.', { tone: 'ok', action: { label: 'Open the Clips studio', run: () => {
    run('set_clip_settings', { step: 'moments', sourceAssetId: source.assetId });
    go(projectPath(getProject().id, 'clips'));
  } } });
}

/** Filler words and long pauses: how many, how much time they take, and a button that cuts them out. */
function CleanUp({ project, words, maxPause, setMaxPause }: { project: Project; words: SpokenWord[]; maxPause: number; setMaxPause: (seconds: number) => void }) {
  const [open, setOpen] = useState(false);
  const transcripts = useProjectStore((s) => s.transcripts);
  const seq = project.sequences[project.activeSequenceId]!;
  const fillers = useMemo(() => fillerRanges(words as Parameters<typeof fillerRanges>[0]), [words]);
  const pauses = useMemo(() => pauseRanges(project, seq, transcripts, { minSeconds: maxPause, padding: Math.min(0.1, maxPause / 2) }), [project.assets, seq, transcripts, maxPause]);
  const tidy = (input: { fillers: boolean; maxPause: number | null }) => {
    const done = run('tighten_speech', { ...input, keep: 0.1 });
    if (!done) return;
    setOpen(false);
    toast(`${seconds(done.output.removedSeconds)} shorter.`, { tone: 'ok', detail: [done.output.fillers && plural(done.output.fillers, 'filler word'), done.output.pauses && plural(done.output.pauses, 'pause')].filter(Boolean).join(' and ') + ' cut.', ...undoing });
  };
  return (
    <Popover open={open} onOpenChange={setOpen} align="end" width={290} trigger={<Button icon={<Eraser size={13} />} className={css.clean}>Clean up{fillers.length + pauses.length > 0 && <small>{fillers.length + pauses.length}</small>}</Button>}>
      <div className={css.form}>
        <section>
          <div><b>{fillers.length ? plural(fillers.length, 'filler word') : 'No filler words'}</b><small>{fillers.length ? `Um, uh and the like: ${seconds(secondsOf(fillers))}` : 'No um or uh was heard.'}</small></div>
          <Button size="sm" disabled={!fillers.length} onClick={() => tidy({ fillers: true, maxPause: null })}>Cut out</Button>
        </section>
        <section>
          <div><b>{pauses.length ? plural(pauses.length, 'long pause') : 'No long pauses'}</b><small>{pauses.length ? `${seconds(secondsOf(pauses))} can go` : 'Lower the limit to find shorter ones.'}</small></div>
          <Button size="sm" disabled={!pauses.length} onClick={() => tidy({ fillers: false, maxPause })}>Shorten</Button>
        </section>
        <Row label="Longer than"><NumberField label="Shortest pause to cut" value={maxPause} min={0.2} max={3} step={0.1} unit="s" onChange={setMaxPause} /></Row>
        <Button variant="primary" block disabled={!fillers.length || !pauses.length} onClick={() => tidy({ fillers: true, maxPause })}>Do both</Button>
      </div>
    </Popover>
  );
}
