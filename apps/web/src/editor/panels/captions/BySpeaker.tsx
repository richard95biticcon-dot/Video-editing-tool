import type { Person, Track } from '@cutroom/core';
import { endLive, liveEdit, run, useProject } from '../../../state/project';
import { ColorField, Row, Switch } from '../../../ui';
import css from './captions.module.css';

/** Captions in the colour of whoever says them, with the colours to choose. */
export function BySpeaker({ track }: { track: Track }) {
  const people = useProject((p) => p.people);
  const on = track.captionStyle?.speakerColors ?? false;
  const speaking = on ? [...new Set(track.clips.map((c) => c.caption?.speaker))].flatMap((id) => (id && people?.[id]) || []) : [];
  return <SpeakerRows on={on} people={speaking} onChange={(checked) => void run('color_captions_by_speaker', { on: checked })} />;
}

/** In the place of a colour that does not show as long as captions are in those of the speakers. */
export const GoesBySpeaker = () => <span className={css.note}>Goes by whoever speaks</span>;

export interface SpeakerRowsProps {
  on: boolean;
  onChange: (on: boolean) => void;
  /** Whose colours can be chosen. A colour holds wherever they are heard. */
  people: Pick<Person, 'name' | 'color'>[];
}

export function SpeakerRows({ on, onChange, people }: SpeakerRowsProps) {
  const brand = useProject((p) => p.brand.colors);
  return (
    <>
      <Row label="By speaker" title="Each caption in the colour of the person who says it"><Switch label="Captions in speaker colours" checked={on} onChange={onChange} /></Row>
      {on && people.length > 0 && (
        <div className={css.people}>
          {people.map(({ name, color }) => (
            <Row key={name} label={name}><ColorField label={`Colour of ${name}`} value={color} alpha={false} swatches={brand} onChange={(next) => liveEdit(`speaker colour ${name}`, [{ name: 'style_speaker', input: { speaker: name, color: next } }])} onDone={endLive} /></Row>
          ))}
        </div>
      )}
    </>
  );
}
