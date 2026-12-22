import { Pause, Play } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../ui';
import { plain } from './keys';
import { lineAt, linesOf, offsetAt, startsOf, step } from './prompt';
import css from './record.module.css';
import { choose, lineOf, useChoices, useRecord } from './store';

/** What one press changes, in words per minute. */
const FASTER = 10;
export const PACES = { min: 80, max: 260 };

/** The words to be said, in a narrow column at the top of the screen, where the lens is. */
export function Prompter() {
  const phase = useRecord((s) => s.phase);
  const line = useRecord(lineOf);
  const { text: own, textSize, pace, by, flipped } = useChoices();
  const text = line?.text ?? own;
  const lines = useMemo(() => linesOf(text), [text]);
  const starts = useMemo(() => startsOf(lines), [lines]);
  const list = useRef<HTMLDivElement>(null);
  const tops = useRef<number[]>([0]);
  /** Words said so far. */
  const read = useRef(0);
  const [held, setHeld] = useState(false);
  const [trying, setTrying] = useState(false);
  const live = phase === 'recording' || phase === 'paused';
  const going = by === 'speed' && !held && (phase === 'recording' || (phase === 'setup' && trying));

  const draw = useCallback(() => {
    if (!list.current) return;
    list.current.style.transform = `translateY(${-offsetAt(starts, tops.current, read.current)}px)`;
    const now = lineAt(starts, read.current);
    [...list.current.children].forEach((row, i) => row.toggleAttribute('data-now', i === now));
  }, [starts]);
  const go = useCallback((to: number) => {
    read.current = Math.min(starts.at(-1)!, Math.max(0, to));
    draw();
  }, [starts, draw]);

  useLayoutEffect(() => {
    const element = list.current;
    if (!element) return;
    const measure = () => {
      tops.current = [...[...element.children].map((row) => (row as HTMLElement).offsetTop), element.offsetHeight];
      element.parentElement!.toggleAttribute('data-long', element.offsetHeight > element.parentElement!.clientHeight);
      draw();
    };
    const watch = new ResizeObserver(measure);
    watch.observe(element);
    measure();
    return () => watch.disconnect();
  }, [draw]);

  // Every take, and every other text, begins at the beginning.
  const fresh = phase === 'counting';
  useEffect(() => {
    setHeld(false);
    setTrying(false);
    go(0);
  }, [fresh, go]);

  useEffect(() => {
    if (!going) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      go(read.current + ((now - last) / 60_000) * pace);
      last = now;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [going, pace, go]);

  useEffect(() => {
    if (!live && !trying) return;
    const press = (event: KeyboardEvent) => {
      const { key } = event;
      if (!plain(event)) return;
      const further = key === 'ArrowDown' || key === 'PageDown';
      if (key === ' ' && by === 'speed') setHeld((now) => event.repeat ? now : !now);
      else if (further || key === ' ' || (by === 'line' && key === 'ArrowRight')) go(step(starts, read.current, 1));
      else if (key === 'ArrowUp' || key === 'PageUp' || (by === 'line' && key === 'ArrowLeft')) go(step(starts, read.current, -1));
      else if (key === 'ArrowRight' || key === 'ArrowLeft') choose((s) => ({ pace: Math.min(PACES.max, Math.max(PACES.min, s.pace + (key === 'ArrowRight' ? FASTER : -FASTER))) }));
      else return;
      event.preventDefault();
      event.stopPropagation();
    };
    // The space bar would also press the button that has the focus, once it is let go.
    const release = (event: KeyboardEvent) => { if (event.key === ' ' && plain(event)) event.preventDefault(); };
    window.addEventListener('keydown', press, true);
    window.addEventListener('keyup', release, true);
    return () => {
      window.removeEventListener('keydown', press, true);
      window.removeEventListener('keyup', release, true);
    };
  }, [live, trying, by, starts, go]);

  return (
    <div className={css.prompter} style={{ width: `min(94%, ${Math.round(textSize * 17)}px)` }} data-flipped={flipped || undefined} data-by={by} role="region" aria-label="Prompter">
      <div className={css.words} style={{ fontSize: textSize }}>
        {lines.length ? <div ref={list} className={css.lines}>{lines.map((words, i) => <p key={i}>{words}</p>)}</div> : <span className={css.empty}>{line ? 'Nothing is said in this shot.' : 'Write what you want to say on the right. It appears here, right below the camera.'}</span>}
      </div>
      {lines.length > 0 && phase === 'setup' && by === 'speed' && (
        <Button size="sm" icon={trying && !held ? <Pause size={11} fill="currentColor" /> : <Play size={11} fill="currentColor" />} onClick={() => { if (!trying) go(0); setHeld(false); setTrying(!trying); }}>{trying ? 'Stop' : 'Try the speed'}</Button>
      )}
      {held && live && <span className={css.held}>Held. Space goes on.</span>}
    </div>
  );
}
