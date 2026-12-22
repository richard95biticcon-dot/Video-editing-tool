/** Choosing the frame for a still picture, with a look at what will be in the file. */
import { exactFps, sequenceDuration } from '@cutroom/core';
import { useEffect, useState } from 'react';
import { currentSeconds } from '../state/transport';
import { Button, Row, SliderNumber, Spinner } from '../ui';
import css from './export.module.css';
import type { Form, OutFile } from './form';
import { stillOf } from './run';

/** More would keep the graphics card busy for longer than it takes to choose. */
const SHOWN = 6;
const PREVIEW_HEIGHT = 340;
const REST_MS = 140;

export function Moment({ form: { files, settings, change } }: { form: Form }) {
  const length = Math.max(0.1, ...files.map(({ seq }) => sequenceDuration(seq) / exactFps(seq.fps)));
  return (
    <section>
      <Row label="Moment" title="Seconds on the timeline">
        <SliderNumber label="Moment" min={0} max={length} step={0.01} digits={2} unit="s" value={Math.min(length, settings.at)} onChange={(at) => change({ at })} />
        <Button size="sm" onClick={() => change({ at: currentSeconds() })}>Playhead</Button>
      </Row>
      <div className={css.stills}>
        {files.filter((f) => !f.stop).slice(0, SHOWN).map((file) => <Preview key={file.seq.id} file={file} settings={settings} />)}
      </div>
    </section>
  );
}

function Preview({ file: { seq, plan: { project } }, settings }: { file: OutFile; settings: Form['settings'] }) {
  const [shown, setShown] = useState<{ url?: string; error?: string }>({});
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    const stop = new AbortController();
    setBusy(true);
    const timer = setTimeout(() => {
      stillOf(project, seq.id, settings, { height: PREVIEW_HEIGHT, width: Math.round((PREVIEW_HEIGHT * seq.width) / seq.height) }, stop.signal).then(
        (picture) => setShown({ url: URL.createObjectURL(picture) }),
        (error: Error) => stop.signal.aborted || setShown({ error: error.message }),
      ).finally(() => stop.signal.aborted || setBusy(false));
    }, REST_MS);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [project, seq, settings]);
  useEffect(() => () => {
    if (shown.url) URL.revokeObjectURL(shown.url);
  }, [shown.url]);
  return (
    <figure style={{ aspectRatio: `${seq.width} / ${seq.height}` }} data-clear={settings.clear || undefined}>
      {shown.url && <img src={shown.url} alt={`${seq.name} at this moment`} />}
      {shown.error ? <p>{shown.error}</p> : busy && <Spinner size={16} />}
    </figure>
  );
}
