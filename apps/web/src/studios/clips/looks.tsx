/** How captions and headlines look: the same tiles and fields for all new clips, in the step Style, and for one that is finished. */
import {
  brandHasLook, HEADLINE_LOOKS, HEADLINE_SECONDS, headlineStyle, usualHeadline, type CommandInput, type HeadlineLook, type Sequence, type TextStyle,
} from '@cutroom/core';
import { useMemo } from 'react';
import { openBrandKit } from '../../brandkit';
import { CaptionRows, Free, Height, type CaptionRowsProps } from '../../editor/panels/captions/CaptionRows';
import { PresetGrid } from '../../editor/panels/captions/PresetGrid';
import rows from '../../editor/panels/captions/rows.module.css';
import { Card, Cards } from '../../editor/panels/parts';
import { StyledTitle, useFontLoads } from '../../editor/panels/text/TitlePicture';
import { list, plural } from '../../lib/format';
import { useShelf, wearsCaptions, wearsHeadline, YourCaptions, YourHeadlines } from '../../shelf';
import { toast } from '../../state/app';
import { endLive, getProject, run, undo, useProject } from '../../state/project';
import { Button, NumberField, Row, SliderNumber } from '../../ui';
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

interface CaptionLooksProps extends CaptionRowsProps {
  /** Something that is said, to choose by. */
  words: string[];
  onPreset: (preset: string) => void;
  onSaved: Parameters<typeof YourCaptions>[0]['onUse'];
  /** For the clips that are still to be made. */
  usual?: boolean;
}

/** All styles, their own first, and under them what can be set about the chosen one. */
export function CaptionLooks({ words, onPreset, onSaved, usual = false, ...rest }: CaptionLooksProps) {
  const saved = useShelf('caption');
  const { style } = rest;
  return (
    <>
      <YourCaptions words={words} wears={style} loose={usual} use={usual ? 'Click to make new clips in it.' : 'Click to use it in this clip.'} onUse={onSaved} />
      <PresetGrid value={saved?.some((item) => wearsCaptions(style, item.content!)) ? null : style.preset} words={words} onChange={onPreset} />
      <CaptionRows {...rest} />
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
      <div className={rows.rows}>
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
