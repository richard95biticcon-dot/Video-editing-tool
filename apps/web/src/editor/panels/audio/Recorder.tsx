import { exactFps } from '@cutroom/core';
import { Mic, Square, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { clock } from '../../../lib/format';
import { useProject, useSequence } from '../../../state/project';
import { useTransport } from '../../../state/transport';
import { Button, Row, Select, Toggle } from '../../../ui';
import { PanelBody, Section } from '../parts';
import css from './audio.module.css';
import { offOf } from './level';
import { SoundRow } from './SoundRow';
import { soundsOf } from './adding';
import { setAudio, useAudio } from './store';
import { heard, record, stop, throwAway, useTake } from './take';

const OWN = { value: 'default', label: "This computer's microphone" };

/** Their names are only known once the browser has been allowed to listen, so the list is read again after each take. */
function useMicrophones(phase: string): { value: string; label: string }[] {
  const [found, setFound] = useState([OWN]);
  useEffect(() => {
    const read = () => void navigator.mediaDevices?.enumerateDevices().then((all) => setFound([OWN, ...all.filter((d) => d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default').map((d, i) => ({ value: d.deviceId, label: d.label || `Microphone ${i + 1}` }))]));
    read();
    navigator.mediaDevices?.addEventListener('devicechange', read);
    return () => navigator.mediaDevices?.removeEventListener('devicechange', read);
  }, [phase]);
  return found;
}

export function Recorder() {
  const { microphone, hear } = useAudio();
  const { phase, count, since } = useTake();
  const microphones = useMicrophones(phase);
  const assets = useProject((p) => p.assets);
  const takes = soundsOf(assets, 'voiceover');
  const idle = phase === 'idle';
  return (
    <PanelBody>
      <Section title="Record your voice" about="Counts to three, then plays the video while you talk. The take lands at the playhead.">
        <div className={css.booth} data-phase={phase}>
          {phase === 'counting' ? <b className={css.count} key={count}>{count}</b> : phase === 'recording' ? <Elapsed since={since} /> : phase === 'saving' ? <span>Saving the take</span> : phase === 'asking' ? <span>Waiting for the microphone</span> : <Start />}
          <Level live={phase === 'counting' || phase === 'recording'} />
          <div className={css.buttons}>
            {idle || phase === 'asking' || phase === 'saving' ? <Button variant="primary" icon={<Mic size={14} />} busy={!idle} onClick={() => void record()}>Record</Button> : (
              <>
                <Button variant={phase === 'recording' ? 'danger' : 'secondary'} icon={<Square size={12} fill="currentColor" />} onClick={stop}>{phase === 'recording' ? 'Stop and keep' : 'Cancel'}</Button>
                {phase === 'recording' && <Button variant="ghost" icon={<Trash2 size={13} />} onClick={throwAway}>Throw away</Button>}
              </>
            )}
          </div>
        </div>
        <Row label="Listen to"><Select label="Microphone" value={microphones.some((m) => m.value === microphone) ? microphone : 'default'} options={microphones} onChange={(id) => setAudio({ microphone: id })} /></Row>
        <Toggle checked={hear} onChange={(on) => setAudio({ hear: on })} label="Hear the video meanwhile" about="Use headphones, or the video ends up in your recording." />
      </Section>
      {takes.length > 0 && <Section title="Voices in this project" count={takes.length}><ul className={css.sounds}>{takes.map((asset) => <SoundRow key={asset.id} asset={asset} />)}</ul></Section>}
    </PanelBody>
  );
}

function Start() {
  const at = useTransport((s) => s.frame);
  const fps = useSequence((s) => exactFps(s.fps));
  return <span>Starts at <b>{clock(at / fps)}</b></span>;
}

function Elapsed({ since }: { since: number }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setSeconds((performance.now() - since) / 1000), 200);
    return () => clearInterval(timer);
  }, [since]);
  return <b className={css.elapsed}>{clock(seconds)}</b>;
}

/** Drawn straight to the page, because it changes with every frame. */
function Level({ live }: { live: boolean }) {
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!live) return;
    let raf = 0;
    let held = 0;
    const draw = () => {
      held = Math.max(heard(), held * 0.9);
      bar.current?.style.setProperty('--off', `${offOf(held)}%`);
      raf = requestAnimationFrame(draw);
    };
    draw();
    const element = bar.current;
    return () => {
      cancelAnimationFrame(raf);
      element?.style.setProperty('--off', '100%');
    };
  }, [live]);
  return <span className={css.level} role="img" aria-label="Microphone level"><i ref={bar} /></span>;
}
