import { Mic } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { clock } from '../../lib/format';
import { Progress, Spinner } from '../../ui';
import css from './chat.module.css';
import { dropSpeaking, finishSpeaking, loudness, useVoice } from './voice';

/** Stands in the field while somebody speaks instead of typing, and until it is written down. */
export function Speaking() {
  const { phase, message, share } = useVoice();
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => frame.current?.focus(), []);
  const press = (event: KeyboardEvent) => {
    event.stopPropagation();
    if (event.key === 'Escape') dropSpeaking();
    // The buttons have their own meaning for this key.
    else if (event.key === 'Enter' && event.target === frame.current) void finishSpeaking(true);
  };
  return (
    <div ref={frame} className={css.speaking} role="group" aria-label="Speaking to the copilot" tabIndex={-1} onKeyDown={press}>
      {phase === 'writing' ? <p role="status"><Spinner size={14} />{message || 'Writing down what you said'}</p> : <p role="status"><Mic size={14} />{phase === 'asking' ? 'Waiting for the microphone' : 'Listening'}{phase === 'listening' && <Time />}</p>}
      {phase === 'listening' && <Loudness />}
      {phase === 'writing' && share !== null && <Progress value={share} tone="ai" />}
      <small>{phase === 'writing' ? 'Nothing you say leaves this computer.' : 'Say it as you would to an editor: "cut the pause before this", "make this louder". "This" is what is selected.'}</small>
    </div>
  );
}

function Time() {
  const since = useVoice((s) => s.since);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setSeconds((Date.now() - since) / 1000), 200);
    return () => clearInterval(timer);
  }, [since]);
  return <time>{clock(Math.floor(seconds))}</time>;
}

/** Drawn straight to the page, because it changes with every frame. */
function Loudness() {
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    let held = 0;
    let raf = 0;
    const draw = () => {
      held = Math.max(loudness(), held * 0.92);
      // Quiet speech is meant to be seen too.
      bar.current?.style.setProperty('--loud', String(Math.min(1, Math.sqrt(held))));
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, []);
  return <span className={css.loudness} role="img" aria-label="Loudness of the microphone"><i ref={bar} /></span>;
}
