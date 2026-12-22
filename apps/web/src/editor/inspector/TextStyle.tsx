/** The look of letters, for titles and captions alike. */
import { DEFAULT_TEXT_STYLE, FONTS, type TextStyle } from '@cutroom/core';
import { AlignCenter, AlignLeft, AlignRight, Blend, CaseUpper, Italic } from 'lucide-react';
import type { ReactNode } from 'react';
import { IconButton } from '../../ui';
import { ChoiceRow, ColorRow, PairRow, SelectRow, SliderRow, useSource, type Bind, type Source, type Value } from './fields';
import { ShadowRows } from './Frame';
import { Group } from './section';

const WEIGHTS: Record<number, string> = { 100: 'Thin', 200: 'Extra light', 300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'Semibold', 700: 'Bold', 800: 'Extra bold', 900: 'Black' };
const MOODS = { clean: 'Clean', loud: 'Loud', elegant: 'Elegant', playful: 'Playful', technical: 'Technical' };
const FONT_OPTIONS = FONTS.map(({ family, mood }) => ({ value: family, label: family, about: MOODS[mood], style: { fontFamily: `'${family}'`, fontSize: 14 } }));

const ALIGN = [
  { value: 'left' as const, label: <AlignLeft size={13} />, title: 'Left' }, { value: 'center' as const, label: <AlignCenter size={13} />, title: 'Centre' }, { value: 'right' as const, label: <AlignRight size={13} />, title: 'Right' },
];
const BOXES = [{ value: 'none' as const, label: 'None' }, { value: 'block' as const, label: 'One box', title: 'One box behind all lines' }, { value: 'line' as const, label: 'Per line', title: 'A box behind every line' }];

/** Reads "shadow.blur" from a style. */
export function readStyle(style: Partial<TextStyle>, key: string): Value | undefined {
  let node: unknown = style;
  for (const part of key.split('.')) node = (node as Record<string, unknown> | undefined)?.[part];
  return node as Value | undefined;
}

/** `children` are lines of the caller's own, before the parts that fold. */
export function StyleRows({ bind, children }: { bind: Bind; children?: ReactNode }) {
  const font = useSource<string>(bind('font')).value;
  const family = FONTS.find((f) => f.family === font);
  const italic = useSource<boolean>(bind('italic'));
  const upper = useSource<boolean>(bind('uppercase'));
  const weight = useSource<number>(bind('weight'));
  const weights = (family?.weights ?? Object.keys(WEIGHTS).map(Number)).map((w) => ({ value: String(w), label: WEIGHTS[w]! }));
  const flip = (p: typeof italic) => () => {
    p.set(!p.value);
    p.done();
  };
  return (
    <>
      <SelectRow {...bind<string>('font')} label="Font" words="typeface family" options={FONT_OPTIONS} />
      <SelectRow label="Weight" words="bold italic" options={weights} property={{ ...weight, value: weight.value === null ? null : String(weight.value), set: (w: string) => weight.set(Number(w)), canAnimate: false, animated: false }}>
        <IconButton size="sm" label={family?.italic === false ? `${font} has no italic` : 'Italic'} icon={<Italic size={13} />} on={!!italic.value} disabled={family?.italic === false && !italic.value} onClick={flip(italic)} />
      </SelectRow>
      <SliderRow {...bind<number>('size')} label="Size" words="font text" min={16} max={260} limits={[4, 1000]} step={1} unit="px" />
      <SliderRow {...bind<number>('lineHeight')} label="Line height" words="leading spacing" min={0.7} max={2} limits={[0.5, 3]} step={0.01} />
      <SliderRow {...bind<number>('tracking')} label="Tracking" words="letter spacing kerning" title="Space between letters" min={-100} max={400} limits={[-200, 1000]} step={1} />
      <ChoiceRow {...bind<'left' | 'center' | 'right'>('align')} label="Align" words="left centre right uppercase capitals case" options={ALIGN}>
        <IconButton size="sm" label="Capitals" icon={<CaseUpper size={15} />} on={!!upper.value} onClick={flip(upper)} />
      </ChoiceRow>
      <FillRows fill={bind('fill')} fillTo={bind('fillTo')} />
      <ColorRow {...bind<string>('accent')} label="Accent" words="highlight colour" title="Colour of the words that are picked out" />
      {children}
      <Group id="text.edges" title="Outline and shadow" words="stroke border">
        <SliderRow {...bind<number>('stroke.width')} label="Outline" words="stroke width" min={0} max={40} limits={[0, 80]} step={1} unit="px" />
        <ColorRow {...bind<string>('stroke.color')} label="Outline colour" words="stroke" />
        <ShadowRows bind={(key) => bind(`shadow.${key}`)} />
      </Group>
      <BoxGroup bind={bind} />
    </>
  );
}

/** One colour, or two that run into each other from one of the `ends` to the other. */
export function FillRows({ fill, fillTo, ends = ['top', 'bottom'] }: { fill: Source<string>; fillTo: Source<string>; ends?: [string, string] }) {
  const from = useSource(fill);
  const to = useSource(fillTo);
  const gradient = to.value !== null && to.value !== undefined;
  const flip = () => {
    to.set((gradient ? null : (from.value ?? '#ffffff')) as string);
    to.done();
  };
  return (
    <>
      <ColorRow {...fill} label={gradient ? `Fill, ${ends[0]}` : 'Fill'} words="colour gradient">
        <IconButton size="sm" label={gradient ? 'One colour' : 'Gradient'} icon={<Blend size={13} />} on={gradient} onClick={flip} />
      </ColorRow>
      {gradient && <ColorRow {...fillTo} label={`Fill, ${ends[1]}`} words="colour gradient" />}
    </>
  );
}

function BoxGroup({ bind }: { bind: Bind }) {
  const { value: mode } = useSource<string>(bind('box.mode'));
  const range = { min: 0, max: 300, step: 1, unit: 'px' };
  return (
    <Group id="text.box" title="Box behind the text" words="background label pill">
      <ChoiceRow {...bind<'none' | 'block' | 'line'>('box.mode')} label="Box" words="background" options={BOXES} />
      {mode !== 'none' && (
        <>
          <ColorRow {...bind<string>('box.color')} label="Box colour" />
          <PairRow label="Room" words="box padding" title="Space between the letters and the edge of the box" items={[{ ...bind<number>('box.padX'), prefix: 'X', label: 'Room left and right', ...range }, { ...bind<number>('box.padY'), prefix: 'Y', label: 'Room above and below', ...range }]} />
          <SliderRow {...bind<number>('box.radius')} label="Corners" words="box round radius" min={0} max={100} limits={[0, 999]} step={1} unit="px" />
        </>
      )}
    </Group>
  );
}

/** Lines for the style of titles, with what a plain title has as the way back. */
export const defaultStyle = (key: string): Value | undefined => readStyle(DEFAULT_TEXT_STYLE, key);
