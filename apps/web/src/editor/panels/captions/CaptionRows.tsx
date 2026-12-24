/** What can be set about the look of captions: for new clips, for a finished one and in the brand kit. */
import { brandedCaptions, captionLabel, colorsSpoken, speakersTake, type CaptionStyle, type TextStyle } from '@cutroom/core';
import { useRef, useState } from 'react';
import { FontSelect } from '../../../kit';
import { weightOptions } from '../../../lib/weights';
import { useShelf, wearsCaptions } from '../../../shelf';
import { endLive, useProject } from '../../../state/project';
import { Button, ColorField, Row, Segmented, Select, SliderNumber } from '../../../ui';
import { GoesBySpeaker, SpeakerRows, type SpeakerRowsProps } from './BySpeaker';
import css from './rows.module.css';

/** Something the app decides until somebody does. */
export function Free({ on, children, title, onClick }: { on: boolean; children: string; title: string; onClick: () => void }) {
  return <button type="button" className={css.free} aria-pressed={on} title={title} onClick={onClick}>{children}</button>;
}

interface Place {
  /** Where they stand in the picture that is shown, as a fraction of its height from the middle. */
  y: number;
  /** Nobody has chosen this height. */
  free: boolean;
  onFree: () => void;
}
export const Height = ({ of, y, free, onChange, onFree }: Place & { of: 'captions' | 'headline'; onChange: (y: number) => void }) => (
  <Row label="Height" title="Up and down from the middle of the picture">
    <SliderNumber label={`Height of the ${of}`} min={-45} max={45} step={1} digits={0} unit="%" value={Math.round(y * 100)} onChange={(v) => onChange(v / 100)} onDone={endLive} />
    <Free on={free} title={free ? 'In every clip where it is clear of faces and of the buttons of the apps' : `Let the app find the place in every clip, clear of faces and buttons`} onClick={onFree}>Auto</Free>
  </Row>
);

const LABELS: { value: TextStyle['box']['mode']; label: string; title: string }[] = [
  { value: 'none', label: 'None', title: 'Letters straight on the picture, with an outline' }, { value: 'line', label: 'Per line', title: 'A label behind every line' }, { value: 'block', label: 'One box', title: 'One box behind all lines' },
];

export interface CaptionRowsProps {
  style: CaptionStyle;
  /** Left out where every video finds its own. */
  place?: Place;
  /** Offered where more than one person is heard. */
  speakers?: SpeakerRowsProps;
  onChange: (style: Partial<CaptionStyle>) => void;
  /** Lays the captions out again, so it is not done while a slider is held. */
  onWords: (maxWords: number) => void;
  /** Back to the ready-made look, as the brand kit has it. */
  onReset: () => void;
  /** Where that is not the brand's look but the one it began with. */
  reset?: string;
}

/** The most wanted things first. The rest is in the editor. */
export function CaptionRows({ style, place, speakers, onChange, onWords, onReset, reset = "Back to the brand's look" }: CaptionRowsProps) {
  const brand = useProject((p) => p.brand);
  const saved = useShelf('caption');
  const [held, setHeld] = useState<number | null>(null);
  const wished = useRef<number | null>(null);
  const { box, animation } = style;
  const changed = !wearsCaptions(style, brandedCaptions(style.preset, brand)) && !saved?.some((item) => wearsCaptions(style, item.content!));
  const taken = speakers?.on ? speakersTake(style) : null;
  const weights = weightOptions(style.font);
  const once = (change: Partial<CaptionStyle>) => {
    onChange(change);
    endLive();
  };
  const color = (label: string, name: string, part: 'fill' | 'activeColor' | 'activeBox' | 'box', value: string, change: (hex: string) => void) => (
    <Row label={label}>{taken?.has(part) ? <GoesBySpeaker /> : <ColorField label={name} value={value} swatches={brand.colors} onChange={change} onDone={endLive} />}</Row>
  );
  return (
    <div className={css.rows}>
      <Row label="Font"><FontSelect label="Font of the captions" value={style.font} onChange={(font) => once({ font })} /></Row>
      {weights.length > 1 && <Row label="Weight"><Select label="Weight of the captions" value={String(style.weight)} options={weights} onChange={(weight) => once({ weight: Number(weight) })} /></Row>}
      <Row label="Size"><SliderNumber label="Size of the captions" min={24} max={180} step={1} digits={0} value={style.size} onChange={(size) => onChange({ size })} onDone={endLive} /></Row>
      {place && <Height of="captions" {...place} onChange={(y) => onChange({ y })} />}
      <Row label="Words at once">
        <SliderNumber label="Words at once" min={1} max={12} step={1} digits={0} value={held ?? style.maxWords} onChange={(n) => setHeld((wished.current = n))} onDone={() => {
          if (wished.current !== null && wished.current !== style.maxWords) onWords(wished.current);
          setHeld((wished.current = null));
        }} />
      </Row>
      {color('Letters', 'Colour of the letters', 'fill', style.fill, (fill) => onChange({ fill }))}
      {animation === 'box' ? color('Word box', 'Colour of the box behind the spoken word', 'activeBox', style.activeBox, (activeBox) => onChange({ activeBox }))
        : colorsSpoken(animation) && color('Spoken word', 'Colour of the spoken word', 'activeColor', style.activeColor, (activeColor) => onChange({ activeColor }))}
      <Row label="Label"><Segmented label="Label behind the captions" value={box.mode} options={LABELS} onChange={(mode) => once(captionLabel(style, mode, brand))} /></Row>
      {box.mode !== 'none' && color('Label colour', 'Colour of the label behind the letters', 'box', box.color, (hex) => onChange({ box: { ...box, color: hex } }))}
      {speakers && (speakers.on || speakers.people.length > 1) && <SpeakerRows {...speakers} />}
      <Button size="sm" variant="ghost" className={css.back} disabled={!changed} title={changed ? 'Takes back what was changed here' : 'Nothing was changed'} onClick={onReset}>{reset}</Button>
    </div>
  );
}
