import { Check, CircleAlert, Pause, Play, Plus, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { clock } from '../lib/format';
import { Button, IconButton, Slider } from '../ui';
import { keep } from './keep';
import { plain } from './keys';
import { closeRecorder } from './open';
import css from './record.module.css';
import { nextLine, setRecord, useChoices, useRecord, type Take } from './store';
import { QUIET } from './take';

/** Two files that began together may drift this far apart while they play, in seconds, before one is put right. */
const DRIFT = 0.1;

/** The take that was just made: watch it, keep it, or do it again. */
export function Review({ take }: { take: Take }) {
  const corner = useChoices((s) => s.corner);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const videos = useRef<(HTMLVideoElement | null)[]>([]);
  const sources = useUrls(take);
  // The one with the voice is the clock: a screen on which nothing moves has hardly any pictures.
  const lead = () => videos.current[take.parts.length - 1];
  const all = () => videos.current.filter((v) => v !== null);

  const seek = (to: number) => {
    setTime(to);
    for (const video of all()) video.currentTime = to;
  };
  const toggle = () => {
    if (playing) {
      setPlaying(false);
      for (const video of all()) video.pause();
      return;
    }
    if (time > take.seconds - 0.2) seek(0);
    setPlaying(true);
    void Promise.all(all().map((video) => video.play())).catch(() => setPlaying(false));
  };
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = () => {
      const now = lead()?.currentTime ?? 0;
      for (const video of all()) if (!video.ended && Math.abs(video.currentTime - now) > DRIFT) video.currentTime = now;
      setTime(now);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);
  const press = useRef(toggle);
  press.current = toggle;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== ' ' || event.repeat || !plain(event) || (event.target instanceof HTMLElement && event.target.closest('button'))) return;
      event.preventDefault();
      press.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <section className={css.stage} data-phase="review" aria-label="Your take">
      <div className={css.picture}>
        {sources.map((url, i) => (
          <div key={url} className={i ? css.inset : css.large} data-corner={corner}>
            <video ref={(element) => { videos.current[i] = element; }} src={url} preload="auto" playsInline onEnded={() => { if (videos.current[i] === lead()) setPlaying(false); }} onClick={toggle} />
          </div>
        ))}
      </div>
      <Doubts take={take} />
      <footer className={css.controls} data-review>
        <div className={css.player}>
          <IconButton label={playing ? 'Pause' : 'Watch it'} shortcut="space" side="top" variant="secondary" size="lg" icon={playing ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />} onClick={toggle} />
          <Slider label="Place in the take" min={0} max={Math.max(0.1, take.seconds)} step={0.05} value={Math.min(time, take.seconds)} onChange={seek} />
          <span>{clock(Math.floor(time))} / {clock(take.seconds)}</span>
        </div>
        <Verdict />
      </footer>
    </section>
  );
}

function useUrls(take: Take): string[] {
  const urls = useMemo(() => take.parts.map(({ file }) => URL.createObjectURL(file)), [take]);
  useEffect(() => () => urls.forEach((url) => URL.revokeObjectURL(url)), [urls]);
  return urls;
}

/** What the person should know before keeping it. */
function Doubts({ take: { why, peak } }: { take: Take }) {
  const quiet = peak !== null && peak < QUIET;
  if (!why && !quiet) return null;
  return (
    <div className={css.doubts} role="alert">
      <CircleAlert size={14} />
      <div>
        {why && <p><b>{why.message}</b> The take ends there, and everything before it is here. {why.hint}</p>}
        {quiet && <p><b>The microphone heard nothing.</b> Check on the right that it is the right one and that it is not muted, then do it again.</p>}
      </div>
    </div>
  );
}

function Verdict() {
  const state = useRecord();
  const lines = state.order?.lines ?? [];
  const next = nextLine(state);
  const main = useRef<HTMLButtonElement>(null);
  useEffect(() => main.current?.focus({ preventScroll: true }), []);
  const accept = (another: boolean) => {
    keep();
    if (another) setRecord({ phase: 'setup' });
    else if (next) setRecord({ phase: 'setup', lineId: next.id });
    else if (lines.length > 1) setRecord({ phase: 'setup' });
    else closeRecorder();
  };
  return (
    <div>
      <Button variant="ghost" size="lg" icon={<RotateCcw size={13} />} onClick={() => setRecord({ phase: 'setup' })}>Do it again</Button>
      {lines.length > 0 && <Button size="lg" icon={<Plus size={13} />} onClick={() => accept(true)}>Keep it, and one more take</Button>}
      <Button ref={main} variant="primary" size="lg" icon={<Check size={14} />} onClick={() => accept(false)}>{next ? `Keep it, then ${next.name}` : 'Keep it'}</Button>
    </div>
  );
}
