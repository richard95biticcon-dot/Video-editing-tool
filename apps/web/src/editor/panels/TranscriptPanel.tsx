import { chapterTitle, clipEnd, coveredWords, cutOf, cutsOf, exactFps, mayTalk, pausesOn, repeatsIn, type Project, type Range } from '@cutroom/core';
import { Ellipsis, ListOrdered, Play, TextSelect, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cleanly, useShots } from '../../ai/shots';
import { allOf, plural } from '../../lib/format';
import { go, projectPath } from '../../lib/router';
import { toast } from '../../state/app';
import { getProject, getSequence, run, runTogether, select, undo, useProjectStore } from '../../state/project';
import { getPlayer, seekSeconds } from '../../state/transport';
import { askCopilot, openLeft } from '../../state/view';
import { mark } from '../../studios/clips/edits';
import { linesOf } from '../../studios/clips/moments';
import { Button, Empty, IconButton, Menu, RightClick, Tip, type MenuEntry } from '../../ui';
import { addChapter } from '../actions';
import { openPaper } from '../paper/PaperDialog';
import { ownVideoEntries } from '../passage';
import { Panel } from './parts';
import { Bleep } from './transcript/Bleep';
import { CleanUp } from './transcript/CleanUp';
import { pauseOf, secondsOf } from './transcript/cut';
import { Differently, Respoken, reword, useRewording, WaitForWords } from './transcript/Differently';
import { cutEverywhere, videosSaying } from './transcript/elsewhere';
import { FindBar, useFind } from './transcript/Find';
import { GetTimelineWords } from './transcript/GetTimelineWords';
import { useHeard } from './transcript/heard';
import css from './transcript/script.module.css';
import { AskWho, saysThis, Speakers, useNames } from './transcript/Speakers';
import { doubtsIn, fillersIn, lastAtOrBelow, placeText, textOf, type Pause, type Span, type SpokenWord } from './transcript/text';
import { cutWords, placesOf, timelineClock, useTimelineWords } from './transcript/timeline';
import { refsOf } from './transcript/voices';
import { playGap, Wordless } from './transcript/Wordless';
import { Words, type WordsHandle } from './transcript/Words';
import wordsCss from './transcript/words.module.css';

const seconds = (n: number): string => `${n.toFixed(1)} seconds`;
const undoing = { action: { label: 'Undo', run: undo } };

/** Everything that is said on the timeline, as text. Cutting the text cuts the video. */
export function TranscriptPanel() {
  const { project, words } = useTimelineWords();
  const { missing, loading } = useHeard();
  if (!words.length) {
    const recordings = Object.values(project.assets).some(mayTalk);
    return (
      <Panel>
        {missing.length ? <div className={css.first}><h3>Edit the video by editing its text</h3><GetTimelineWords assets={missing} /></div>
          : loading ? <Empty title="Loading the words…" />
          : (
            <Empty
              icon={<TextSelect size={22} strokeWidth={1.6} />} title="Nobody speaks on the timeline yet."
              actions={<><Button onClick={() => openLeft('media')}>Go to the media</Button>{recordings && <Button icon={<ListOrdered size={13} />} onClick={() => openPaper()}>Cut on paper</Button>}</>}
            >
              Put a video with speech on it. Its words appear here, and cutting a word cuts the video.{recordings && ' Or choose lines from your recordings first.'}
            </Empty>
          )}
      </Panel>
    );
  }
  return <Script key={project.activeSequenceId} project={project} words={words} missing={missing} />;
}

function Script({ project, words, missing }: { project: Project; words: SpokenWord[]; missing: Parameters<typeof GetTimelineWords>[0]['assets'] }) {
  const seq = project.sequences[project.activeSequenceId]!;
  const [selection, setSelection] = useState<Span | null>(null);
  /** Read by the right-click menu, which opens before the new selection has been drawn. */
  const chosen = useRef<Span | null>(null);
  const [maxPause, setMaxPause] = useState(0.8);
  const view = useRef<WordsHandle>(null);
  const find = useFind(words, (span) => view.current?.reveal(span.from));
  const clips = useMemo(() => placesOf(seq), [seq]);
  const fillers = useMemo(() => fillersIn(words), [words]);
  const doubt = useMemo(() => doubtsIn(words), [words]);
  const repeats = useMemo(() => repeatsIn(words), [words]);
  const transcripts = useProjectStore((s) => s.transcripts);
  const bleeped = useMemo(() => coveredWords(words, transcripts, project.bleep).map((i): Span => ({ from: i, to: i })), [words, transcripts, project.bleep]);
  const marks = useMemo(() => ({ filler: fillers, repeat: repeats, bleep: bleeped, doubt, found: find.found, 'now-found': find.found[find.at] ? [find.found[find.at]!] : [] }), [fillers, repeats, bleeped, doubt, find.found, find.at]);
  /** After which words a pause is meant. */
  const meant = useMemo(() => {
    const kept = project.pauses && Object.keys(project.pauses).length ? pausesOn(project, seq, transcripts, { minSeconds: 0.1, padding: 0, reactions: true }).filter((p) => p.meant) : [];
    return new Set(kept.map((p) => lastAtOrBelow(words, p.start, (w) => w.start)));
  }, [project.pauses, project.assets, seq, transcripts, words]);
  const { voices, names, form } = useNames(words);
  useShots(useMemo(() => [...new Set(words.map((w) => w.assetId))], [words]));
  const [asking, setAsking] = useState(false);
  const rewording = useRewording((s) => s.now);

  const pick = (span: Span | null) => {
    if (chosen.current && !span && rewording === 'yes') reword('no');
    chosen.current = span;
    setSelection(span);
    setAsking(false);
  };
  // When words come or go, the others move, and the selection would lie on the wrong ones.
  useEffect(() => pick(null), [words.length]);
  const cut = (span: Span) => {
    if (cutWords(words, span, clips)) pick(null);
  };
  const shorten = ({ after, reaction }: Pause) => {
    const range = cleanly([pauseOf(words, after)])[0]!;
    if (range.end <= range.start || !runTogether(reaction ? 'Cut out a sound' : 'Shorten a pause', (o) => run('delete_ranges', { ranges: [range] }, o))) return;
    toast(reaction ? `The sound and the silence around it are cut out, ${seconds(range.end - range.start)}.` : `Pause shortened by ${seconds(range.end - range.start)}.`, { tone: 'ok', ...undoing });
  };
  const keep = ({ after }: Pause, stays = true) => void run('keep_pauses', { at: [(words[after]!.end + words[after + 1]!.start) / 2], keep: stays });
  const write = ({ after }: Pause) => view.current?.correct({ from: after, to: after }, true);
  /** A gap that was clicked and is there for a reason, and where it stands on the page. */
  const [gap, setGap] = useState<{ pause: Pause; left: number; top: number } | null>(null);
  const onPause = (pause: Pause, chip: Element) => {
    if (!pause.reaction && !pause.meant) return shorten(pause);
    const { left, bottom } = chip.getBoundingClientRect();
    setGap({ pause, left, top: bottom });
  };
  const withGap = (then: (pause: Pause) => void) => () => {
    setGap(null);
    then(gap!.pause);
  };
  /** The pause under the right-click menu. */
  const right = useRef<Pause | null>(null);
  const pauseEntries = (pause: Pause): MenuEntry[] => [
    { label: pause.reaction ? 'Cut it out' : 'Shorten it', run: () => shorten(pause) },
    { label: 'Keep it as it is', ...(pause.meant ? { checked: true } : {}), run: () => keep(pause, !pause.meant) },
    'line',
    { label: 'Play it', run: () => playGap(words, pause.after) },
    pause.reaction && { label: 'Write it down…', run: () => write(pause) },
  ];
  const shown = selection && selection.to < words.length ? selection : null;

  const entries = (): MenuEntry[] => {
    const span = chosen.current;
    if (!span || span.to >= words.length) return [];
    const text = textOf(words, span);
    const { start, end } = { start: words[span.from]!.start, end: words[span.to]!.end };
    const short = span.to - span.from < 20;
    const said = words.slice(span.from, span.to + 1);
    const silenced = said.every((_, i) => bleeped.some((b) => b.from === span.from + i));
    const { names: everywhere, locked } = videosSaying(refsOf(words, span));
    const free = everywhere.length - locked;
    return [
      { label: 'Cut out', shortcut: 'del', tone: 'danger', run: () => cut(span) },
      free > 1 && { label: `Cut out of ${locked ? free : allOf(free)} videos`, tone: 'danger', run: () => cutEverywhere(refsOf(words, span)) && pick(null) },
      { label: 'Keep only this', run: () => keepOnly(words, span, clips) && pick(null) },
      { label: 'Make its own video', items: ownVideoEntries(() => [passageOf(words, span, clips)], () => chapterTitle(textOf(words, { from: span.from, to: Math.min(span.from + 24, span.to) })), () => pick(null)) },
      { label: 'Correct the text…', shortcut: 'enter', run: () => view.current?.correct(span) },
      { label: 'Add words after it…', run: () => view.current?.correct({ from: span.to, to: span.to }, true) },
      { label: 'Say it differently…', tone: 'ai', run: () => reword('yes') },
      { label: 'Put on the paper cut', run: () => toPaper(words, span) },
      'line',
      {
        label: 'Who says this', items: [
          ...voices.map((v): MenuEntry => ({ label: v.name, checked: said.every((w) => w.speaker === v.name), run: () => void saysThis(words, span, v.name) })),
          voices.length > 0 && 'line',
          { label: 'Somebody else…', run: () => setAsking(true) },
          said.some((w) => project.voices?.[w.assetId]) && { label: 'What the transcript says', run: () => void saysThis(words, span, '') },
        ],
      },
      { label: silenced ? 'Let it be heard again' : 'Bleep it', run: () => void run('bleep_words', { words: refsOf(words, span), hear: silenced }) },
      'line',
      { label: 'Split into its own clip', run: () => splitOut(start, end) },
      { label: 'Add a marker', run: () => void run('add_marker', { at: start, name: text.slice(0, 120), duration: end - start }) },
      { label: 'Begin a chapter here', run: () => addChapter(start, chapterTitle(textOf(words, { from: span.from, to: Math.min(span.from + 24, words.length - 1) }))) },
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
        {!find.query && <CleanUp project={project} words={words} repeats={repeats} maxPause={maxPause} setMaxPause={setMaxPause} onShow={(span) => { pick(span); view.current?.reveal(span.from); }} />}
      </div>
      <div className={css.tools}>
        <Speakers words={words} />
        <Bleep words={words} onShow={find.setQuery} />
        <Tip label="Choose lines from your recordings, put them in order, and get a timeline"><Button size="sm" variant="ghost" icon={<ListOrdered size={13} />} onClick={() => openPaper()}>Cut on paper</Button></Tip>
      </div>
      {missing.length > 0 && <details className={css.missing}><summary>{plural(missing.length, 'file')} without words</summary><GetTimelineWords assets={missing} /></details>}
      <RightClick entries={() => (right.current ? pauseEntries(right.current) : entries())}>
        <div className={css.words}>
          <Words
            ref={view}
            words={words}
            label="Script. Click a word to go there, select words and press Delete to cut them out"
            clock={timelineClock}
            selection={shown}
            onSelect={pick}
            onWord={(at) => words[at] && seekSeconds(words[at].start)}
            onDelete={cut}
            marks={marks}
            minPause={maxPause}
            meant={meant}
            onPause={onPause}
            onRight={(pause) => { right.current = pause; }}
            names={names}
          />
        </div>
      </RightClick>
      {rewording === 'waiting' ? <WaitForWords selected={shown !== null} /> : shown && rewording === 'yes' ? <Differently words={words} span={shown} onClose={() => reword('no')} onStarted={() => pick(null)} /> : shown ? (
        <div className={wordsCss.actions} role="toolbar" aria-label="With the selected words">
          <small>{plural(shown.to - shown.from + 1, 'word')}, {seconds(secondsOf([cutOf(words, shown, clips)]))} <IconButton size="sm" label="Clear the selection" shortcut="esc" icon={<X size={12} />} onClick={() => pick(null)} /></small>
          {asking ? <AskWho onName={(name) => saysThis(words, shown, name) && setAsking(false)} onClose={() => setAsking(false)} /> : (
            <>
              <Tip label="Cuts these words out of the video and closes the gap" shortcut="del"><Button size="sm" variant="primary" onClick={() => cut(shown)}>Cut out</Button></Tip>
              <IconButton size="sm" variant="secondary" label="Play these words" icon={<Play size={11} fill="currentColor" />} onClick={() => play(words, shown)} />
              <Tip label="Write it the way it was said. The video stays as it is" shortcut="enter"><Button size="sm" onClick={() => view.current?.correct(shown)}>Correct</Button></Tip>
              <Tip label="Type other words, and a voice says them in place of these"><Button size="sm" variant="aiSoft" onClick={() => reword('yes')}>Say it differently</Button></Tip>
              <Menu align="end" trigger={<IconButton size="sm" variant="secondary" label="More" icon={<Ellipsis size={13} />} />} entries={() => entries().slice(1)} />
            </>
          )}
        </div>
      ) : <Respoken><p className={css.tip}>Select words and press Delete to cut the video. Double-click a word to correct it.</p></Respoken>}
      {form}
      {gap && gap.pause.after < words.length - 1 && (
        <Wordless words={words} {...gap} onClose={() => setGap(null)} onCut={withGap(shorten)} onWrite={withGap(write)} onFree={withGap((pause) => keep(pause, false))} />
      )}
    </Panel>
  );
}

/** Takes words out of the finished cut and puts them on the list for the next one. */
function toPaper(words: SpokenWord[], span: Span): void {
  const lines = [...(getProject().paper ?? []).map(({ id }) => ({ id })), ...refsOf(words, span)];
  const done = run('set_paper_cut', { lines });
  if (done) toast('On the paper cut.', { tone: 'ok', detail: `It has ${plural(done.output.used, 'line')} now.`, action: { label: 'Open it', run: () => openPaper() } });
}

function play(words: SpokenWord[], { from, to }: Span): void {
  const fps = exactFps(getSequence().fps);
  getPlayer()?.play({ from: Math.round(words[from]!.start * fps), to: Math.round(words[to]!.end * fps) });
}

/** The time that these words take, with a breath around them, but nothing of another shot that would only flash up. */
function passageOf(words: SpokenWord[], { from, to }: Span, clips: ReadonlyMap<string, Range>): Range {
  const length = Math.max(...[...clips.values()].map((c) => c.end));
  const start = Math.max(0, words[from]!.start - 0.1, words[from - 1]?.end ?? 0);
  const end = Math.min(length, words[to]!.end + 0.25, words[to + 1]?.start ?? Infinity);
  const around = cleanly([{ start: 0, end: start }, { start: end, end: length }].filter((r) => r.end - r.start > 0.05));
  return { start: around.find((r) => r.start === 0)?.end ?? 0, end: around.findLast((r) => r.start > 0)?.start ?? length };
}

/** Cuts away everything except these words. False when it could not be done. */
function keepOnly(words: SpokenWord[], span: Span, clips: ReadonlyMap<string, Range>): boolean {
  if (!run('keep_ranges', { ranges: [passageOf(words, span, clips)] })) return false;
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
  const heard = source && useProjectStore.getState().transcripts[source.assetId];
  if (!source || !heard) return;
  const project = getProject();
  // Its clip looks like the video that the words were chosen in, if that is a whole cut and not a clip itself.
  const cut = cutsOf(project).find((c) => c.seq.id === project.activeSequenceId);
  mark(source.assetId, source.start, source.end, textOf(words, span), linesOf(project, heard));
  toast('Kept as an idea for a clip.', { tone: 'ok', action: { label: 'Open the Clips studio', run: () => {
    run('set_clip_settings', { step: 'moments', sourceAssetId: source.assetId, ...(cut ? { fromCut: cut.seq.id } : {}) });
    go(projectPath(getProject().id, 'clips'));
  } } });
}
