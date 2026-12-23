/** How captions and headlines look: the same tiles and fields for all new clips, in the step Style, and for one that is finished. */
import {
  brandedCaptions, brandHasLook, colorsSpoken, HEADLINE_LOOKS, HEADLINE_SECONDS, headlineStyle, speakersTake, usualHeadline, type CaptionStyle, type CommandInput, type HeadlineLook, type Sequence, type TextStyle,
} from '@cutroom/core';
import { useMemo, useRef, useState } from 'react';
import { openBrandKit } from '../../brandkit';
import { GoesBySpeaker, SpeakerRows, type SpeakerRowsProps } from '../../editor/panels/captions/BySpeaker';
import { PresetGrid } from '../../editor/panels/captions/PresetGrid';
import { Card, Cards } from '../../editor/panels/parts';
import { StyledTitle, useFontLoads } from '../../editor/panels/text/TitlePicture';
import { FontSelect } from '../../kit';
import { list, plural } from '../../lib/format';
import { useShelf, wearsCaptions, wearsHeadline, YourCaptions, YourHeadlines } from '../../shelf';
import { toast } from '../../state/app';
import { endLive, getProject, run, undo, useProject } from '../../state/project';
import { Button, ColorField, NumberField, Row, SliderNumber } from '../../ui';
import css from './looks.module.css';
import { beginning } from './sampleWords';

/** Whose colours and type all of it comes in, and the way to change them. */
export function BrandLine() {
  const brand = useProject((p) => p.brand);
  const own = brandHasLook(brand);
  return (
    <div className={css.brand}>
      <i aria-hidden>{brand.colors.slice(0, 4).map((color, i) => <b key={i} style={{ background: color }} />)}</i>
      {own ? <p>Used for captions and headlines.<small>{[...new Set([brand.headingFont, brand.bodyFont])].join(' and ')}</small></p>
        : <p>Fill in your brand kit, and captions and headlines come in your colours and fonts.</p>}
      <Button size="sm" onClick={() => openBrandKit()}>{own ? 'Change' : 'Brand kit'}</Button>
    </div>
  );
}

/** Something the app decides until somebody does. */
function Free({ on, children, title, onClick }: { on: boolean; children: string; title: string; onClick: () => void }) {
  return <button type="button" className={css.free} aria-pressed={on} title={title} onClick={onClick}>{children}</button>;
}

interface HeightProps {
  of: 'captions' | 'headline';
  /** Where they stand in the picture that is shown, as a fraction of its height from the middle. */
  y: number;
  /** Nobody has chosen this height. */
  free: boolean;
  onChange: (y: number) => void;
  onFree: () => void;
}
const Height = ({ of, y, free, onChange, onFree }: HeightProps) => (
  <Row label="Height" title="Up and down from the middle of the picture">
    <SliderNumber label={`Height of the ${of}`} min={-45} max={45} step={1} digits={0} unit="%" value={Math.round(y * 100)} onChange={(v) => onChange(v / 100)} onDone={endLive} />
    <Free on={free} title={free ? 'In every clip where it is clear of faces and of the buttons of the apps' : `Let the app find the place in every clip, clear of faces and buttons`} onClick={onFree}>Auto</Free>
  </Row>
);

interface CaptionRowsProps {
  style: CaptionStyle;
  y: number;
  /** Nobody has chosen the height. */
  free: boolean;
  /** Offered where more than one person is heard. */
  speakers: SpeakerRowsProps;
  onChange: (style: Partial<CaptionStyle>) => void;
  /** Lays the captions out again, so it is not done while a slider is held. */
  onWords: (maxWords: number) => void;
  onFree: () => void;
  /** Back to the ready-made look, as the brand kit has it. */
  onReset: () => void;
}

/** What can be set about a caption style, the most wanted things first. The rest is in the editor. */
function CaptionRows({ style, y, free, speakers, onChange, onWords, onFree, onReset }: CaptionRowsProps) {
  const brand = useProject((p) => p.brand);
  const saved = useShelf('caption');
  const [held, setHeld] = useState<number | null>(null);
  const wished = useRef<number | null>(null);
  const { box, animation } = style;
  const changed = !wearsCaptions(style, brandedCaptions(style.preset, brand)) && !saved?.some((item) => wearsCaptions(style, item.content!));
  const taken = speakers.on ? speakersTake(style) : null;
  const color = (label: string, name: string, part: 'fill' | 'activeColor' | 'activeBox' | 'box', value: string, change: (hex: string) => void) => (
    <Row label={label}>{taken?.has(part) ? <GoesBySpeaker /> : <ColorField label={name} value={value} swatches={brand.colors} onChange={change} onDone={endLive} />}</Row>
  );
  return (
    <div className={css.rows}>
      <Row label="Font"><FontSelect label="Font of the captions" value={style.font} onChange={(font) => { onChange({ font }); endLive(); }} /></Row>
      <Row label="Size"><SliderNumber label="Size of the captions" min={24} max={180} step={1} digits={0} value={style.size} onChange={(size) => onChange({ size })} onDone={endLive} /></Row>
      <Height of="captions" y={y} free={free} onChange={(next) => onChange({ y: next })} onFree={onFree} />
      <Row label="Words at once">
        <SliderNumber label="Words at once" min={1} max={12} step={1} digits={0} value={held ?? style.maxWords} onChange={(n) => setHeld((wished.current = n))} onDone={() => {
          if (wished.current !== null && wished.current !== style.maxWords) onWords(wished.current);
          setHeld((wished.current = null));
        }} />
      </Row>
      {color('Letters', 'Colour of the letters', 'fill', style.fill, (fill) => onChange({ fill }))}
      {animation === 'box' ? color('Word box', 'Colour of the box behind the spoken word', 'activeBox', style.activeBox, (activeBox) => onChange({ activeBox }))
        : colorsSpoken(animation) && color('Spoken word', 'Colour of the spoken word', 'activeColor', style.activeColor, (activeColor) => onChange({ activeColor }))}
      {box.mode !== 'none' && color('Label', 'Colour of the label behind the letters', 'box', box.color, (hex) => onChange({ box: { ...box, color: hex } }))}
      {(speakers.on || speakers.people.length > 1) && <SpeakerRows {...speakers} />}
      <Button size="sm" variant="ghost" className={css.back} disabled={!changed} title={changed ? 'Takes back what was changed here' : 'Nothing was changed: this is how the brand kit has it'} onClick={onReset}>Back to the brand's look</Button>
    </div>
  );
}

interface CaptionLooksProps extends CaptionRowsProps {
  /** Something that is said, to choose by. */
  words: string[];
  onPreset: (preset: string) => void;
  onSaved: Parameters<typeof YourCaptions>[0]['onUse'];
  /** For the clips that are still to be made. */
  usual?: boolean;
}

/** All styles, their own first, and under them what can be set about the chosen one. */
export function CaptionLooks({ words, onPreset, onSaved, usual = false, ...rows }: CaptionLooksProps) {
  const saved = useShelf('caption');
  const { style } = rows;
  return (
    <>
      <YourCaptions words={words} wears={style} loose={usual} use={usual ? 'Click to make new clips in it.' : 'Click to use it in this clip.'} onUse={onSaved} />
      <PresetGrid value={saved?.some((item) => wearsCaptions(style, item.content!)) ? null : style.preset} words={words} onChange={onPreset} />
      <CaptionRows {...rows} />
    </>
  );
}

export type HeadlineEdit = Omit<CommandInput<'set_headline'>, 'text'>;

interface HeadlineLooksProps {
  look: HeadlineLook;
  /** The headline itself, to choose by. */
  words: string;
  y: number;
  /** `live` names what is being dragged. */
  onChange: (change: HeadlineEdit, live?: string) => void;
  onSaved: Parameters<typeof YourHeadlines>[0]['onUse'];
  /** A recording that is only sound has nothing else to show: its headline stays, at its place. */
  onlySound: boolean;
}

const STILL = {};
/** So wide that its two lines are never broken again: every line has a label of its own. */
const WIDE = 2.4;
export function HeadlineLooks({ look, words, y, onChange, onSaved, onlySound }: HeadlineLooksProps) {
  const brand = useProject((p) => p.brand);
  const saved = useShelf('title');
  const fonts = useFontLoads();
  const text = beginning(words);
  const own = look.own && !saved?.some((item) => wearsHeadline(look, item.content!)) ? look.own : null;
  const ready = useMemo(() => HEADLINE_LOOKS.map(({ id, name, use }) => ({ id, name, use, ...headlineStyle({ look: id }, brand) })), [brand]);
  const { size } = headlineStyle(look, brand).style;
  const { seconds = HEADLINE_SECONDS } = look;
  const picture = (style: TextStyle) => () => <StyledTitle style={style} wrap={WIDE} moves={STILL} text={text} fonts={fonts} active={false} />;
  return (
    <>
      <YourHeadlines words={text} look={look} onUse={onSaved} />
      <Cards least={104} ratio="16 / 10" role="group" aria-label="Look of the headline">
        {own && <Card name="Own look" about="Set on a timeline or by the copilot" on onUse={() => {}}>{picture(own.style)}</Card>}
        {ready.map(({ id, name, use, style }) => <Card key={id} name={name} about={use} on={!look.own && id === (look.look ?? usualHeadline(brand))} onUse={() => onChange({ look: id })}>{picture(style)}</Card>)}
      </Cards>
      <div className={css.rows}>
        <Row label="Size" title="Long headlines are set smaller than this by themselves"><SliderNumber label="Size of the headline" min={30} max={160} step={1} digits={0} value={size} onChange={(next) => onChange({ size: next }, 'size')} onDone={endLive} /></Row>
        {onlySound ? <p className={css.note}>It is shown all the time, because a recording that is only sound has nothing else to look at.</p> : (
          <>
            <Height of="headline" y={y} free={look.y === undefined} onChange={(next) => onChange({ y: next }, 'height')} onFree={() => onChange({ y: null })} />
            <Row label="Stays" title="How long it is shown from the start of the clip">
              <NumberField label="Seconds the headline stays" min={1} max={60} step={0.5} digits={1} unit="s" fixed value={seconds} placeholder="All" disabled={seconds === null} onChange={(next) => onChange({ seconds: next }, 'seconds')} onDone={endLive} />
              <Free on={seconds === null} title={seconds === null ? 'Show it for the first seconds only' : 'Show it until the clip ends, or until the words at its end'} onClick={() => onChange({ seconds: seconds === null ? HEADLINE_SECONDS : null })}>To the end</Free>
            </Row>
          </>
        )}
      </div>
    </>
  );
}

function hand(input: CommandInput<'hand_on_look'>, done: (clips: number) => [title: string, detail?: string]): void {
  const output = run('hand_on_look', input)?.output;
  if (!output) return;
  const { changed, left = [] } = output;
  const locked = left.length ? `${list(left.map((l) => `"${l.name}"`))} ${left.length === 1 ? 'was' : 'were'} left alone: ${left[0]!.reason}` : '';
  const [title, detail = ''] = changed.length ? done(changed.length) : ['No clip was changed.'];
  toast(title, { tone: left.length ? 'info' : 'ok', detail: [detail, locked].filter(Boolean).join(' '), action: { label: 'Undo', run: undo } });
}

/** Gives all finished clips one look: that of the step Style, or of one of them, which new clips then get as well. */
export const handOn = (from?: Sequence): void => hand(from ? { from: from.id } : {}, (n) => [`${plural(n, 'clip looks', 'clips look')} like this now.`, `Captions and headline. Words and cuts stayed as they were.${from ? ' New clips get this look as well.' : ''}`]);

/** Puts the music of new clips under the finished ones, or takes it off them when new ones have none. */
export const handOnMusic = (): void => hand({ captions: false, headline: false, music: true }, (n) => [getProject().clip.recipe.musicAssetId ? `${plural(n, 'clip has', 'clips have')} this music now.` : `The music is off ${plural(n, 'clip')}.`]);
