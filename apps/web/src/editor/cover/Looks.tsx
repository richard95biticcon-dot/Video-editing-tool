/** The looks a title on a cover can have, in one row: the styles of the project first, then the ready-made ones in the brand's colours. */
import { changedSettings, coverWith, TITLE_PRESETS, titleStyles, type CoverChange, type CoverTitle, type Project, type Sequence } from '@cutroom/core';
import { useMemo } from 'react';
import { brandStyle } from '../../brandkit';
import { useProject } from '../../state/project';
import { Card } from '../panels/parts';
import { StyledTitle, TitlePicture, useFontLoads } from '../panels/text/TitlePicture';
import css from './cover.module.css';

/** What a look means for the edit. A title goes along with a style of the project later on, a ready-made look gets the brand's colours and fonts. */
export const dressed = ({ textStyles, brand }: Project, look: string): CoverChange => (textStyles?.[look] ? { follows: look } : { preset: look, follows: null, style: brandStyle(look, brand) });

/** The look that words have, whatever their size. Null when somebody has changed it. */
export function lookOf(project: Project, seq: Sequence, { text }: CoverTitle): string | null {
  if (text.follows) return text.follows;
  const styled = (id: string) => coverWith(project, seq, undefined, { at: 0, title: 'Words', ...dressed(project, id) }).title!.text.style;
  return TITLE_PRESETS.find(({ id }) => !changedSettings({ style: text.style }, { style: styled(id) }).length)?.id ?? null;
}

const STILL = {};

/** `value` is the look in use. Null when it was changed by hand. */
export function Looks({ value, words, onChange }: { value: string | null; words: string; onChange: (look: string) => void }) {
  const brand = useProject((p) => p.brand);
  const textStyles = useProject((p) => p.textStyles);
  const own = useMemo(() => titleStyles({ textStyles }), [textStyles]);
  const fonts = useFontLoads();
  return (
    <div className={css.looks} role="group" aria-label="Look of the words">
      {own.map((s) => (
        <Card key={s.id} name={s.name} about="A style of this project. The words change with it." on={value === s.id} onUse={() => onChange(s.id)}>
          {() => <StyledTitle style={s.style} wrap={s.width} moves={STILL} text={words} fonts={fonts} active={false} />}
        </Card>
      ))}
      {TITLE_PRESETS.map((preset) => (
        <Card key={preset.id} name={preset.name} on={value === preset.id} onUse={() => onChange(preset.id)}>
          {() => <TitlePicture preset={preset} text={words} brand={brand} fonts={fonts} active={false} />}
        </Card>
      ))}
    </div>
  );
}
