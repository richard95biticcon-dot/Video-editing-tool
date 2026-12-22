import type { Track } from '@cutroom/core';
import { endLive, liveEdit, run, useProject } from '../../../state/project';
import { ColorField, Row, Switch } from '../../../ui';
import css from './captions.module.css';

/** Captions in the colour of whoever says them, with the colours to choose. */
export function BySpeaker({ track }: { track: Track }) {
  const people = useProject((p) => p.people);
  const on = track.captionStyle?.speakerColors ?? false;
  const speaking = on ? [...new Set(track.clips.map((c) => c.caption?.speaker))].flatMap((id) => (id && people?.[id]) || []) : [];
  return (
    <>
      <Row label="By speaker" title="Each caption in the colour of the person who says it"><Switch label="Captions in speaker colours" checked={on} onChange={(checked) => void run('color_captions_by_speaker', { on: checked })} /></Row>
      {speaking.length > 0 && (
        <div className={css.people}>
          {speaking.map(({ id, name, color }) => (
            <Row key={id} label={name}><ColorField label={`Colour of ${name}`} value={color} alpha={false} onChange={(next) => liveEdit(`speaker colour ${id}`, [{ name: 'style_speaker', input: { speaker: name, color: next } }])} onDone={endLive} /></Row>
          ))}
        </div>
      )}
    </>
  );
}
