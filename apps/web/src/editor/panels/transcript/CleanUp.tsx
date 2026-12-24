/** Filler words, long pauses and lines said twice: how many, how much time they take, and buttons that cut them out. */
import { exactFps, fillerRanges, pausesOn, timelineReactions, type Project, type repeatsIn, type SpokenPause } from '@cutroom/core';
import { Eraser } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';
import { clock, plural } from '../../../lib/format';
import { toast } from '../../../state/app';
import { getSequence, run, runTogether, undo, useProjectStore } from '../../../state/project';
import { getPlayer } from '../../../state/transport';
import { Button, NumberField, Popover, Row, Toggle } from '../../../ui';
import { secondsOf } from './cut';
import css from './script.module.css';
import { textOf, type Span, type SpokenWord } from './text';

/** Seconds of the talk that are played along with a pause, which tell whether it is meant. */
const AROUND = 1.2;
const seconds = (n: number): string => `${n.toFixed(1)} seconds`;

function play({ start, end }: SpokenPause): void {
  const fps = exactFps(getSequence().fps);
  getPlayer()?.play({ from: Math.max(0, Math.round((start - AROUND) * fps)), to: Math.round((end + AROUND) * fps) });
}

/** Every pause with the words before and after it. Without its tick it is meant. */
function Pauses({ pauses, words }: { pauses: readonly SpokenPause[]; words: readonly SpokenWord[] }) {
  const rows = useMemo(() => {
    let next = 0;
    const some = (from: number, to: number) => words.slice(Math.max(0, from), to).map((w) => w.text.trim()).join(' ');
    return pauses.map((pause) => {
      while (next < words.length && words[next]!.start < pause.end) next++;
      const [before, after] = [some(next - 3, next), some(next, next + 3)];
      return { pause, text: !before ? `At the beginning, before "${after}"` : !after ? `At the end, after "${before}"` : `${before} … ${after}` };
    });
  }, [pauses, words]);
  return (
    <ul className={css.pauses}>
      {rows.map(({ pause, text }) => (
        <li key={pause.start} data-meant={pause.meant || undefined}>
          <input type="checkbox" checked={!pause.meant} aria-label={`Shorten the pause at ${clock(pause.start)}`} title={pause.meant ? 'It is meant and stays, also in clips made from this recording' : 'Take the tick away if this pause is meant'} onChange={() => run('keep_pauses', { at: [(pause.start + pause.end) / 2], keep: !pause.meant })} />
          <button type="button" title={`Listen to it, at ${clock(pause.start)}`} onClick={() => play(pause)}><span>{text}</span><small>{(pause.end - pause.start).toFixed(1)} s</small></button>
        </li>
      ))}
    </ul>
  );
}

/** Opened from outside as well, such as by the search. */
export const useCleanUp = create(() => ({ open: false }));

export function CleanUp({ project, words, repeats, maxPause, setMaxPause, onShow }: { project: Project; words: SpokenWord[]; repeats: ReturnType<typeof repeatsIn>; maxPause: number; setMaxPause: (seconds: number) => void; onShow: (span: Span) => void }) {
  const { open } = useCleanUp();
  const setOpen = (now: boolean) => useCleanUp.setState({ open: now });
  useEffect(() => () => useCleanUp.setState({ open: false }), []);
  const transcripts = useProjectStore((s) => s.transcripts);
  const seq = project.sequences[project.activeSequenceId]!;
  const fillers = useMemo(() => fillerRanges(words as Parameters<typeof fillerRanges>[0]), [words]);
  const laughs = useMemo(() => timelineReactions(project, seq, transcripts).length, [project.assets, seq, transcripts]);
  const [reactions, setReactions] = useState(false);
  const pauses = useMemo(() => pausesOn(project, seq, transcripts, { minSeconds: maxPause, padding: Math.min(0.1, maxPause / 2), reactions }), [project.assets, project.pauses, seq, transcripts, maxPause, reactions]);
  const long = pauses.filter((p) => !p.meant);
  const meant = pauses.length - long.length;
  const stays = meant === 0 ? '' : meant === 1 ? 'One is meant and stays' : `${meant} are meant and stay`;
  const found = [repeats.length, fillers.length, long.length];
  /** Repeats go first, because what is left of the pauses depends on them. */
  const tidy = (input: { repeats?: boolean; fillers: boolean; maxPause: number | null }) => {
    let removed = 0;
    const cut: string[] = [];
    const done = runTogether('Clean up the speech', (o) => {
      if (input.repeats) {
        const { output } = run('cut_repeats', {}, o);
        removed += output.removedSeconds;
        cut.push(plural(output.cut.length, 'repeat'));
      }
      if (!input.fillers && input.maxPause === null) return;
      const { output } = run('tighten_speech', { fillers: input.fillers, maxPause: input.maxPause, keep: 0.1, reactions }, o);
      removed += output.removedSeconds;
      if (output.fillers) cut.push(plural(output.fillers, 'filler word'));
      if (output.pauses) cut.push(plural(output.pauses, 'pause'));
    });
    if (!done) return;
    setOpen(false);
    toast(`${seconds(removed)} shorter.`, { tone: 'ok', detail: `${cut.join(', ')} cut.`, action: { label: 'Undo', run: undo } });
  };
  return (
    <Popover open={open} onOpenChange={setOpen} align="end" width={320} trigger={<Button icon={<Eraser size={13} />} className={css.clean}>Clean up{found.some(Boolean) && <small>{found.reduce((a, b) => a + b, 0)}</small>}</Button>}>
      <div className={css.form}>
        <section>
          <div><b>{fillers.length ? plural(fillers.length, 'filler word') : 'No filler words'}</b><small>{fillers.length ? `Um, uh and the like: ${seconds(secondsOf(fillers))}` : 'The transcript has no um or uh. Some services leave them out.'}</small></div>
          <Button size="sm" disabled={!fillers.length} onClick={() => tidy({ fillers: true, maxPause: null })}>Cut out</Button>
        </section>
        <section>
          <div>
            <b>{long.length ? plural(long.length, 'long pause') : meant ? 'No other long pauses' : 'No long pauses'}</b>
            <small>{long.length ? `${seconds(secondsOf(long))} can go${stays && `. ${stays}`}` : stays || 'Lower the limit to find shorter ones.'}</small>
          </div>
          <Button size="sm" disabled={!long.length} onClick={() => tidy({ fillers: false, maxPause })}>Shorten</Button>
        </section>
        {pauses.length > 0 && <Pauses pauses={pauses} words={words} />}
        <Row label="Longer than"><NumberField label="Shortest pause to cut" value={maxPause} min={0.2} max={3} step={0.1} unit="s" onChange={setMaxPause} /></Row>
        {laughs > 0 && <Toggle checked={reactions} onChange={setReactions} label="Sounds without words as well" about={`${laughs === 1 ? 'One was' : `${laughs} were`} heard: a laugh, a clap, or a line that nobody wrote down. ${reactions ? 'They count as pauses now.' : 'They stay, with a breath around them.'}`} />}
        <section>
          <div><b>{repeats.length ? plural(repeats.length, 'repeat') : 'No repeats'}</b><small>{repeats.length ? 'The last good take stays. Click one to see it.' : 'No line was said twice or only begun.'}</small></div>
          <Button size="sm" disabled={!repeats.length} onClick={() => tidy({ repeats: true, fillers: false, maxPause: null })}>Cut out</Button>
        </section>
        {repeats.length > 0 && (
          <ul className={css.repeats}>
            {repeats.map((r) => <li key={r.from}><button type="button" onClick={() => { setOpen(false); onShow({ from: r.from, to: r.to }); }}><span>{textOf(words, r)}</span><small>{r.why}</small></button></li>)}
          </ul>
        )}
        <Button variant="primary" block disabled={found.filter(Boolean).length < 2} onClick={() => tidy({ repeats: repeats.length > 0, fillers: true, maxPause })}>Do all of it</Button>
      </div>
    </Popover>
  );
}
