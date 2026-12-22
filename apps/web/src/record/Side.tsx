import { Check, MonitorUp } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { clock, cx, plural } from '../lib/format';
import { Button, Row, Segmented, Select, SliderNumber, Spinner, TextArea, Toggle } from '../ui';
import { openCamera, openMicrophone, openScreen } from './feeds';
import { closeRecorder } from './open';
import { secondsToSay } from './prompt';
import { PACES } from './Prompter';
import css from './record.module.css';
import { Level } from './Stage';
import { choose, cutOff, lineOf, nextLine, setRecord, useChoices, useRecord, wanted, type Choices, type Source } from './store';

export function Side() {
  const { order, phase } = useRecord();
  const idle = phase === 'setup' || phase === 'review';
  return (
    <aside className={css.side}>
      {order?.lines && <Lines />}
      {idle && <Sources />}
      <Prompting />
      {idle && order?.timeline && <Afterwards />}
    </aside>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section><h3>{title}</h3>{children}</section>;
}

// ---------------------------------------------------------------------------------------------------------------------
// Camera, microphone, screen

type Device = { value: string; label: string };

/** The browser tells their names only once it has been allowed to use one, so the list is read again whenever that changes. */
function useDevices(kind: 'videoinput' | 'audioinput', name: string): Device[] {
  const [found, setFound] = useState<Device[]>([]);
  const on = useRecord((s) => `${s.feeds.camera.state} ${s.feeds.microphone.state}`);
  useEffect(() => {
    const { mediaDevices } = navigator;
    if (!mediaDevices) return;
    let current = true;
    const read = () => void mediaDevices.enumerateDevices().then((all) => {
      // Chrome lists the one in use twice, once as "default".
      if (current) setFound(all.filter((d) => d.kind === kind && d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications').map((d, i) => ({ value: d.deviceId, label: d.label.replace(/ \([\da-f]{4}:[\da-f]{4}\)$/, '') || `${name} ${i + 1}` })));
    }, () => {});
    read();
    mediaDevices.addEventListener('devicechange', read);
    return () => {
      current = false;
      mediaDevices.removeEventListener('devicechange', read);
    };
  }, [kind, name, on]);
  return found;
}

const SIZES = [{ value: '720', label: 'HD, 1280×720', about: 'For a slow computer' }, { value: '1080', label: 'Full HD, 1920×1080' }, { value: '2160', label: '4K, 3840×2160', about: 'Leaves room to zoom in or to cut an upright video out of it. Needs a camera that can do it and a fast computer' }];
const COUNTS = [{ value: '0', label: 'At once' }, { value: '3', label: 'After 3 seconds' }, { value: '5', label: 'After 5 seconds' }, { value: '10', label: 'After 10 seconds' }];
const SOURCES: { value: Source; label: string }[] = [{ value: 'camera', label: 'Camera' }, { value: 'screen', label: 'Screen' }, { value: 'both', label: 'Both' }];

function Sources() {
  const { order, feeds } = useRecord();
  const choices = useChoices();
  const { source, camera, microphone, size, mirror, frame, countdown } = choices;
  const cut = useRecord(cutOff) !== null;
  const parts = wanted(order, source);
  const cameras = useDevices('videoinput', 'Camera');
  const microphones = useDevices('audioinput', 'Microphone');
  const own = (name: string) => ({ value: 'own', label: `Standard ${name}` });
  const pick = (list: Device[], id: string) => (list.some((d) => d.value === id) ? id : 'own');
  const shared = feeds.screen.stream;
  return (
    <Section title="What to record">
      <Segmented label="What to record" value={source} onChange={(value) => choose({ source: value })} options={order?.both ? SOURCES : SOURCES.slice(0, 2)} />
      {parts.includes('screen') && (
        <Row label="Screen"><Button size="sm" block icon={<MonitorUp size={13} />} busy={feeds.screen.state === 'asking'} onClick={() => void openScreen()}>{shared ? 'Show something else' : 'Choose what to show'}</Button></Row>
      )}
      {parts.includes('camera') && (
        <>
          <Row label="Camera"><Select label="Camera" value={pick(cameras, camera)} options={[own('camera'), ...cameras]} onChange={(id) => { choose({ camera: id === 'own' ? '' : id }); void openCamera(); }} /></Row>
          <Row label="Picture"><Select label="Size of the picture" value={String(size)} options={SIZES} onChange={(value) => { choose({ size: Number(value) }); void openCamera(); }} /></Row>
        </>
      )}
      <Row label="Microphone"><Select label="Microphone" value={microphone === 'none' ? 'none' : pick(microphones, microphone)} options={[own('microphone'), ...microphones, { value: 'none', label: 'No microphone' }]} onChange={(id) => { choose({ microphone: id === 'own' ? '' : id }); void openMicrophone(); }} /></Row>
      <Level />
      {feeds.microphone.trouble && <p className={css.bad} role="alert"><b>{feeds.microphone.trouble.message}</b> {feeds.microphone.trouble.hint} <button type="button" onClick={() => void openMicrophone()}>Try again</button></p>}
      {shared && shared.getAudioTracks().length > 0 && feeds.microphone.state === 'on' && <p>Wear headphones. Otherwise the microphone hears the sound of the tab as well.</p>}
      <Row label="Begins"><Select label="When it begins" value={String(countdown)} options={COUNTS} onChange={(value) => choose({ countdown: Number(value) })} /></Row>
      {parts.includes('camera') && <Toggle label="See yourself as in a mirror" about="Only here. The recording shows you as others see you." checked={mirror} onChange={(on) => choose({ mirror: on })} />}
      {source === 'camera' && cut && <Toggle label="Dim what will be cut off" about="Your video has another shape than the picture of the camera. The file keeps all of it." checked={frame} onChange={(on) => choose({ frame: on })} />}
    </Section>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Prompter

function Prompting() {
  const { prompter, text, textSize, pace, by, flipped } = useChoices();
  const line = useRecord(lineOf);
  const phase = useRecord((s) => s.phase);
  const words = line?.text ?? text;
  const set = (change: Partial<Choices>) => choose(change);
  return (
    <Section title="Prompter">
      <Toggle label="Show the words to say" about="At the top of the window, so that you look into the camera while you read." checked={prompter} onChange={(on) => set({ prompter: on })} />
      {prompter && (
        <>
          {!line && phase !== 'recording' && <TextArea aria-label="What you want to say" placeholder="What you want to say" rows={5} value={text} onChange={(e) => set({ text: e.target.value })} onKeyDown={(e) => { if (e.key !== 'Escape') e.stopPropagation(); }} />}
          <Segmented label="How the text moves" value={by} onChange={(value) => set({ by: value })} options={[{ value: 'speed', label: 'By itself', title: 'The text moves at the speed you set' }, { value: 'line', label: 'Line by line', title: 'The text moves when you press a key' }]} />
          <Row label="Text size"><SliderNumber label="Text size" min={18} max={72} step={1} unit="px" value={textSize} onChange={(value) => set({ textSize: value })} /></Row>
          {by === 'speed' && <Row label="Speed" title="Words a minute. Most people speak 130 to 170."><SliderNumber label="Words a minute" min={PACES.min} max={PACES.max} step={5} value={pace} onChange={(value) => set({ pace: value })} /></Row>}
          <Toggle label="Turn the text around" about="For the glass of a real prompter." checked={flipped} onChange={(on) => set({ flipped: on })} />
          <p>{by === 'speed' ? 'While you record, the space bar holds the text. Up and down move it by a line, left and right change the speed.' : 'While you record, the space bar or the down key brings the next line. Remote controls for presentations work too.'}{by === 'speed' && words.trim() ? ` These words take about ${clock(Math.max(1, secondsToSay(words, pace)))}.` : ''}</p>
        </>
      )}
    </Section>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// The lines of a script, and where a recording goes

function Lines() {
  const state = useRecord();
  const { order, kept, lineId, phase } = state;
  const lines = order?.lines ?? [];
  const now = lineOf(state);
  const all = lines.length > 1 && !nextLine(state) && Boolean(now && (now.filmed || kept[now.id]?.takes || kept[now.id]?.saving));
  return (
    <Section title={lines.length > 1 ? 'Lines to film' : 'The line'}>
      {all && phase === 'setup' && <div className={css.all}><p>Every line is filmed.</p><Button variant="primary" size="sm" icon={<Check size={13} />} onClick={closeRecorder}>Done</Button></div>}
      <ol className={css.list}>
        {lines.map((line) => {
          const { takes = 0, saving = 0 } = kept[line.id] ?? {};
          return (
            <li key={line.id}>
              <button type="button" aria-current={line.id === lineId || undefined} disabled={phase !== 'setup'} onClick={() => setRecord({ lineId: line.id })}>
                <span className={cx((takes > 0 || line.filmed) && css.ticked)}>{saving > 0 ? <Spinner size={11} /> : takes > 0 || line.filmed ? <Check size={12} /> : null}</span>
                <b>{line.name}</b>
                <span>{line.text || 'Nothing is said'}</span>
                {takes > 0 && <small>{plural(takes, 'take')}</small>}
              </button>
            </li>
          );
        })}
      </ol>
      {now?.scene && <p><b>What we see:</b> {now.scene}</p>}
    </Section>
  );
}

const CORNERS = [{ value: 'bottom-right', label: 'Bottom right' }, { value: 'bottom-left', label: 'Bottom left' }, { value: 'top-right', label: 'Top right' }, { value: 'top-left', label: 'Top left' }] as const;

function Afterwards() {
  const { place, corner, source } = useChoices();
  const order = useRecord((s) => s.order);
  const upright = (order?.shape ?? 1) < 1;
  return (
    <Section title="Afterwards">
      <Toggle label="Put it on the timeline" about="At the playhead. It is in your library either way." checked={place} onChange={(on) => choose({ place: on })} />
      {place && wanted(order, source).length > 1 && (upright ? <p>Your video is upright, so the screen goes on top and the camera below it.</p> : <Row label="Camera goes"><Select label="Where the camera goes" value={corner} options={CORNERS.map((c) => ({ ...c }))} onChange={(value) => choose({ corner: value as Choices['corner'] })} /></Row>)}
    </Section>
  );
}
