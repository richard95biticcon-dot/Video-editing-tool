/** What a ready-made graphic says and how it looks. The rows come from the table that the AI reads as well: packages/core/src/cards. */
import { cardFields, cardSeconds, cardTemplate, clipEnd, drawnMark, exactFps, fieldsInUse, findClip, givenBy, positionOfSourceTime, sourceSpan, startOf, type CardField, type CardValue, type Clip } from '@cutroom/core';
import { useMemo, type ComponentProps } from 'react';
import { AssetSlot } from '../../kit';
import { getSequence, runEdits, useProject, useSequence } from '../../state/project';
import { currentFrame, seek } from '../../state/transport';
import { setView } from '../../state/view';
import { Button, Input, TextArea } from '../../ui';
import { useProperty } from '../properties';
import { ChoiceRow, ColorRow, FontRow, Line, SelectRow, SliderRow, ToggleRow } from './fields';
import css from './inspector.module.css';
import { Part, Section, openSection } from './section';
import { StickerRows, areStickers } from './Sticker';

export function GraphicSection({ clips }: { clips: Clip[] }) {
  const brand = useProject((p) => p.brand);
  const ad = useProject((p) => p.ad);
  const given = useMemo(() => givenBy({ brand, ad }), [brand, ad]);
  const [first, ...others] = clips.map((c) => fieldsInUse(c.card!));
  // Of graphics of different kinds, what they have in common.
  const fields = first!.filter((f) => others.every((list) => list.some((o) => o.key === f.key && o.type === f.type)));
  const kinds = new Set(clips.map((c) => c.card!.template));
  const template = cardTemplate(clips[0]!.card!.template);
  const stickers = areStickers(clips);
  const size = stickers ? { label: 'Size', words: 'width scale larger smaller', title: 'How wide it is. Everything on it grows along', min: 0.05 } : { label: 'Width', words: 'wrap line break', title: 'How wide it is. The letters keep their size, and the height follows', min: 0.1 };
  return (
    <Section id="graphic" title={kinds.size > 1 ? (stickers ? 'Stickers' : 'Graphics') : (template?.name ?? 'Graphic')} words="graphic card words content" {...(kinds.size === 1 && template ? { about: template.use } : {})} open>
      <TooShort clips={clips} />
      {stickers && <StickerRows clips={clips} />}
      {fields.map((field) => <FieldRow key={field.key} clips={clips} field={field} neutral={startOf(field, given)} />)}
      {!template && <Part className={css.note}>This graphic was made with a newer version of the app. Update to change it.</Part>}
      <SliderRow clips={clips} path="card.width" {...size} max={1} limits={[Math.min(size.min, 0.05), 1]} scale={100} unit="%" />
    </Section>
  );
}

/** More was written than the clip has time for. */
function TooShort({ clips }: { clips: Clip[] }) {
  const fps = useSequence((s) => s.fps);
  const short = clips.flatMap((clip) => {
    const lacks = cardSeconds(clip.card!) - clip.sourceIn - sourceSpan(clip, fps);
    return lacks > 0.25 && clip.speed > 0 ? [{ clip, lacks: lacks / clip.speed }] : [];
  });
  if (!short.length) return null;
  const [{ clip, lacks }] = short as [(typeof short)[0]];
  const lasts = clip.duration / exactFps(fps);
  const extend = () => runEdits('Make longer', short.map((s) => ({ name: 'trim_clip', input: { clipId: s.clip.id, endBy: s.lacks } })));
  return (
    <Part words="length duration longer time" className={css.short}>
      <p className={css.note}>It lasts {lasts.toFixed(1)} s and needs {(lasts + lacks).toFixed(1)} s to play out and be read.</p>
      <Button size="sm" onClick={extend}>Make it longer</Button>
    </Part>
  );
}

function FieldRow({ clips, field, neutral }: { clips: Clip[]; field: CardField; neutral: CardValue }) {
  const line = { clips, path: `card.fields.${field.key}`, label: field.name, title: field.hint };
  switch (field.type) {
    case 'text':
      return <WordsRow clips={clips} field={field} />;
    case 'number':
      return <SliderRow {...line} neutral={neutral as number} min={field.min} max={field.usual ?? field.max} limits={[field.min, field.max]} step={field.step} unit={field.unit} />;
    case 'switch':
      return <ToggleRow {...line} neutral={neutral as boolean} />;
    case 'choice': {
      const options = field.options.map(({ value, name }) => ({ value, label: name }));
      // Two short names fit beside each other; more of them, or long ones, go into a list.
      const few = options.length < 3 && options.every((o) => o.label.length < 10);
      return few ? <ChoiceRow {...line} neutral={neutral as string} options={options} /> : <SelectRow {...line} neutral={neutral as string} options={options} />;
    }
    case 'color':
      return <ColorRow {...line} neutral={neutral as string} alpha />;
    case 'font':
      return <FontRow {...line} neutral={neutral as string} />;
    case 'picture':
      return <PictureRow clips={clips} field={field} />;
  }
}

/** Texts longer than this get a box of their own instead of a line. */
const LONG = 60;
/** "[Their name]" is a blank to be filled in: the first key that is pressed replaces it. */
const BLANK = /^\s*(> *)?\[[\s\S]*\]\s*$/;

function WordsRow({ clips, field }: { clips: Clip[]; field: Extract<CardField, { type: 'text' }> }) {
  const { value, set, done } = useProperty<string>(clips, `card.fields.${field.key}`);
  const long = field.lines || field.max > LONG;
  const show = () => showGraphic(clips[0]!.id, field);
  const box = {
    'aria-label': field.name, 'data-write': '', title: field.hint, maxLength: field.max, value: value ?? '', placeholder: value === null && clips.length > 1 ? 'Different on each' : field.hidden ? 'A link or an order number' : 'Left out',
    onChange: (e: { target: { value: string } }) => {
      set(e.target.value);
      show();
    },
    onBlur: done,
    onFocus: (e) => {
      if (BLANK.test(e.target.value)) e.target.select();
      show();
    },
    onKeyDown: (e) => {
      if (e.key === 'Escape' || (e.key === 'Enter' && !long)) e.currentTarget.blur();
      e.stopPropagation();
    },
  } satisfies ComponentProps<'input'> & ComponentProps<'textarea'> & Record<'data-write', string>;
  if (!long || field.hidden) return <Line label={field.name} title={field.hint}><Input className={css.wideInput} {...box} /></Line>;
  const trouble = clips.length === 1 && field.trouble?.(cardFields(clips[0]!.card!));
  return (
    <Part words={`${field.name} ${field.hint ?? ''}`} className={css.write}>
      <span>{field.name}</span>
      <TextArea rows={field.lines ? 4 : 2} {...box} />
      {trouble && <small data-trouble role="status">{trouble}</small>}
      {field.lines && field.hint && <small>{field.hint}</small>}
    </Part>
  );
}

function PictureRow({ clips, field }: { clips: Clip[]; field: CardField }) {
  const { value, set, done } = useProperty<string | null>(clips, `card.fields.${field.key}`);
  const change = (id: string | null) => {
    set(id);
    done();
  };
  return <Part words={`${field.name} picture photo image`} className={css.write}><AssetSlot label={field.name} hint={field.hint ?? 'Without one, their initials are drawn'} kinds={['image']} value={value} onChange={change} /></Part>;
}

/** Moves the playhead to where a graphic, or one thing written on it, can be seen, if it cannot be seen where the playhead is. */
export function showGraphic(clipId: string, field?: CardField): void {
  const { clip } = findClip(getSequence(), clipId) ?? {};
  // On its first frame a mark drawn by hand is no more than a dot.
  if (!clip || !(clip.card ?? drawnMark(clip.shape?.shape))) return;
  const last = clipEnd(clip) - 1 - (clip.motionOut?.duration ?? 0);
  const appears = positionOfSourceTime(clip, (clip.card && field?.appears?.(cardFields(clip.card))) ?? 0, getSequence().fps);
  const from = Math.min(last, Math.max(Math.ceil(appears), clip.start + (clip.motionIn?.duration ?? 0)));
  const now = currentFrame();
  if (now < from || now > last) seek(from);
}

/** Puts the caret where the first words of the selected graphic are written. */
export function writeOnGraphic(): void {
  setView({ rightTab: 'inspector' });
  openSection('graphic');
  requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-fold="graphic"] [data-write]')?.focus());
}
