import { Camera, Circle, MonitorUp, Pause, Play, RotateCcw, Square } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { clock } from '../lib/format';
import { offOf } from '../editor/panels/audio/level';
import { Button, Kbd, Spinner } from '../ui';
import { heard, openPerson, openScreen } from './feeds';
import { Prompter } from './Prompter';
import css from './record.module.css';
import { choose, cutOff, elapsed, getRecord, setRecord, useChoices, useRecord, wanted, type Part, type RecordState } from './store';
import { begin, cancel, finish, goOn, hold } from './take';

export function Stage() {
  const { order, phase, count } = useRecord();
  const { source, prompter, corner } = useChoices();
  const [main, second] = wanted(order, source);
  return (
    <section className={css.stage} data-phase={phase} aria-label="Picture">
      <div className={css.picture} data-prompter={prompter || undefined}>
        <Preview what={main!} />
        {main === 'camera' && <Frame />}
        {second && <div className={css.inset} data-corner={corner}><Preview what={second} small /></div>}
        {prompter && <Prompter />}
        {phase === 'counting' && count > 0 && <b key={count} className={css.count} role="status">{count}</b>}
      </div>
      <Controls />
    </section>
  );
}

/** What an upright video keeps of the wide picture of a camera. */
function Frame() {
  const picture = useRecord(cutOff);
  const shape = useRecord((s) => s.order?.shape ?? 1);
  const on = useChoices((s) => s.frame);
  return on && picture !== null && <div className={css.frame} data-wide={shape > picture || undefined} style={{ '--picture': picture, '--shape': shape } as CSSProperties} />;
}

/** What the camera or the screen shows now, or what is missing for it. */
function Preview({ what, small }: { what: Part; small?: boolean }) {
  const { stream, state, trouble } = useRecord((s) => s.feeds[what]);
  const mirror = useChoices((s) => s.mirror);
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (video.current) video.current.srcObject = stream;
  }, [stream]);
  if (stream) return <video ref={video} className={css.live} data-mirror={(what === 'camera' && mirror) || undefined} autoPlay muted playsInline aria-label={what === 'camera' ? 'Your camera' : 'What is shared'} />;
  const open = () => void (what === 'camera' ? openPerson() : openScreen());
  if (state === 'asking') return <Missing icon={<Spinner size={18} />} title={what === 'camera' ? 'Waiting for the camera' : 'Waiting for your choice'} hint={what === 'camera' ? 'If the browser asks for it, press Allow.' : 'Pick a tab, a window or the whole screen in the window of the browser.'} small={small} />;
  if (trouble) {
    return (
      <Missing icon={what === 'camera' ? <Camera size={20} /> : <MonitorUp size={20} />} title={trouble.message} hint={trouble.hint} small={small} alert>
        <Button icon={<RotateCcw size={13} />} onClick={open}>{what === 'camera' ? 'Try again' : 'Choose again'}</Button>
        {what === 'camera' && !small && <Button variant="ghost" onClick={() => choose({ source: 'screen' })}>Record the screen instead</Button>}
      </Missing>
    );
  }
  if (what === 'camera') return null;
  return (
    <Missing icon={<MonitorUp size={20} />} title="What do you want to show?" hint="A tab, a window or the whole screen. A tab can bring its sound along." small={small}>
      <Button variant="primary" icon={<MonitorUp size={14} />} onClick={open}>Choose what to show</Button>
    </Missing>
  );
}

function Missing({ icon, title, hint, small, alert, children }: { icon: ReactNode; title: string; hint: string; small?: boolean | undefined; alert?: boolean; children?: ReactNode }) {
  return (
    <div className={css.missing} data-small={small || undefined} role={alert ? 'alert' : undefined}>
      {icon}
      <h3>{title}</h3>
      <p>{hint}</p>
      {children && <div>{children}</div>}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Under the picture

/** Why recording cannot begin yet. */
function why({ feeds, order }: RecordState, source: ReturnType<typeof useChoices.getState>['source']): string | null {
  const missing = wanted(order, source).find((what) => feeds[what].state !== 'on');
  if (missing) return missing === 'screen' ? 'Choose what to show first' : 'The camera is not on yet';
  return feeds.microphone.state === 'on' || feeds.microphone.state === 'off' ? null : feeds.microphone.state === 'asking' ? 'Waiting for the microphone' : 'The microphone does not work. Choose another one, or "No microphone"';
}

function Controls() {
  const state = useRecord();
  const { phase, trouble, take, safe } = state;
  const source = useChoices((s) => s.source);
  const reason = why(state, source);
  const main = useRef<HTMLButtonElement>(null);
  // Enter always presses the button that comes next.
  useEffect(() => main.current?.focus({ preventScroll: true }), [phase, reason]);
  return (
    <footer className={css.controls}>
      <Now />
      <div>
        {phase === 'setup' && <Button ref={main} variant="primary" size="lg" title={reason ?? undefined} icon={<Circle size={12} fill="currentColor" />} disabled={reason !== null} onClick={() => void begin()}>Record</Button>}
        {phase === 'counting' && <Button ref={main} size="lg" onClick={cancel}>Cancel</Button>}
        {(phase === 'recording' || phase === 'paused') && (
          <>
            <Button size="lg" icon={phase === 'paused' ? <Play size={13} fill="currentColor" /> : <Pause size={13} fill="currentColor" />} onClick={phase === 'paused' ? goOn : hold}>{phase === 'paused' ? 'Go on' : 'Pause'}</Button>
            <Button ref={main} variant="danger" size="lg" icon={<Square size={12} fill="currentColor" />} onClick={() => void finish()}>Stop</Button>
          </>
        )}
        {phase === 'finishing' && <span className={css.wait}><Spinner size={14} /> Finishing the file</span>}
      </div>
      <div className={css.note}>
        {trouble ? <p data-bad role="alert"><b>{trouble.message}</b> {trouble.hint}</p>
          : phase === 'setup' && take ? <p>The last take, {clock(take.seconds)}, is not kept. <button type="button" onClick={() => setRecord({ phase: 'review' })}>Look at it</button></p>
          : phase === 'setup' ? (reason ? <p>{reason}</p> : <Facts />)
          : safe ? <Facts /> : <p data-bad role="alert">This browser does not let the page write to disk. Leave the page open until the take is in your library.</p>}
      </div>
    </footer>
  );
}

/** The time while it runs, and how loud it is. */
function Now() {
  const phase = useRecord((s) => s.phase);
  const [seconds, setSeconds] = useState(0);
  const running = phase === 'recording' || phase === 'paused' || phase === 'finishing';
  useEffect(() => {
    if (!running) return;
    const tell = () => setSeconds(elapsed(getRecord()));
    tell();
    const timer = setInterval(tell, 200);
    return () => clearInterval(timer);
  }, [running, phase]);
  return (
    <div className={css.now}>
      {running ? <><b data-phase={phase}><i />{clock(Math.floor(seconds))}</b><Level /></> : <small><Kbd>R</Kbd> records and stops, <Kbd>P</Kbd> pauses</small>}
    </div>
  );
}

/** Drawn straight to the page, because it changes with every frame. */
export function Level() {
  const on = useRecord((s) => s.feeds.microphone.state === 'on');
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!on) return;
    let raf = 0;
    let held = 0;
    const draw = () => {
      held = Math.max(heard(), held * 0.9);
      bar.current?.style.setProperty('--off', `${offOf(held)}%`);
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [on]);
  return on && <span className={css.level} role="img" aria-label="Loudness of the microphone"><i ref={bar} /></span>;
}

const SHARED: Record<string, string> = { browser: 'a tab', window: 'a window', monitor: 'the whole screen' };

/** What will be written, so that nobody finds out afterwards that the camera was set to something small. */
function Facts() {
  const { order, feeds } = useRecord();
  const source = useChoices((s) => s.source);
  const facts = wanted(order, source).flatMap((what) => {
    const settings = feeds[what].stream?.getVideoTracks()[0]?.getSettings();
    if (!settings?.width) return [];
    const name = what === 'camera' ? 'Camera' : `Showing ${SHARED[(settings as { displaySurface?: string }).displaySurface ?? ''] ?? 'the screen'}`;
    return `${name}, ${settings.width}×${settings.height}${what === 'screen' ? `, ${feeds.screen.stream!.getAudioTracks().length ? 'with its sound' : 'without its sound'}` : ''}`;
  });
  return <p>{facts.join(' · ')}</p>;
}
