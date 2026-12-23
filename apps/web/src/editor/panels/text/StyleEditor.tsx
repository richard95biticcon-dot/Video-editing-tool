/** The settings of one title style. Every change shows at once on all titles that follow it. */
import { MOTIONS, type CommandInput, type TitleStyle } from '@cutroom/core';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { useMemo } from 'react';
import { cx } from '../../../lib/format';
import { liveEdit, run, useProject } from '../../../state/project';
import { IconButton, Input } from '../../../ui';
import { plain, SelectRow, type Bind, type Value } from '../../inspector/fields';
import rows from '../../inspector/inspector.module.css';
import { Group } from '../../inspector/section';
import { StyleRows, defaultStyle, readStyle } from '../../inspector/TextStyle';
import { followersLine, removeStyle } from '../../titleStyles';
import { PanelBody } from '../parts';
import { setText } from './store';
import css from './text.module.css';
import { StyledTitle, useFontLoads } from './TitlePicture';

type Changes = Omit<CommandInput<'set_text_style'>, 'styleId'>;
const back = () => setText({ styling: null });

const MOVES = [
  { slot: 'in', label: 'Comes in', words: 'entrance' }, { slot: 'loop', label: 'Meanwhile', words: 'loop camera move' }, { slot: 'out', label: 'Goes out', words: 'exit' },
] as const;
const movesFor = (slot: 'in' | 'out' | 'loop') => [{ value: 'none', label: 'Nothing' }, ...MOTIONS.filter((m) => (m.kind === 'inout') === (slot !== 'loop') && m.needs !== 'mark').map((m) => ({ value: m.id, label: m.name, about: m.about }))];

export function StyleEditor({ style }: { style: TitleStyle }) {
  const facts = useProject((p) => followersLine(p, style.id));
  const fonts = useFontLoads();
  const moves = useMemo(() => ({ in: style.in, loop: style.loop }), [style.in, style.loop]);
  const change = (key: string, changes: Changes) => liveEdit(`title style ${style.id} ${key}`, [{ name: 'set_text_style', input: { styleId: style.id, ...changes } }]);
  const bind = ((key: string) => ({
    property: plain<Value>(readStyle(style.style, key) ?? null, (value) => change(key, { style: key.split('.').reduceRight<unknown>((inner, part) => ({ [part]: inner }), value) as Changes['style'] & object })),
    neutral: defaultStyle(key),
  })) as Bind;
  return (
    <PanelBody>
      <div className={css.styling}>
        <IconButton size="sm" label="Back to all styles" icon={<ArrowLeft size={14} />} onClick={back} />
        <NameField key={style.name} style={style} />
        <IconButton size="sm" label="Delete this style. Its titles stay as they look." icon={<Trash2 size={13} />} onClick={() => removeStyle(style)} />
      </div>
      <div className={css.sample}><StyledTitle style={style.style} wrap={style.width} moves={moves} text={style.text} fonts={fonts} active={false} /></div>
      <p className={css.stylingNote}>
        {facts} What you change here changes on all of them. Only the size is for new titles: every title keeps its own words, place and size.
      </p>
      <div className={cx(rows.body, css.stylingRows)}>
        <StyleRows bind={bind} />
        <Group id="text.moves" title="Movement" words="motion animation">
          {MOVES.map(({ slot, label, words }) => (
            <SelectRow
              key={slot} label={label} words={words} options={movesFor(slot)}
              property={plain<string>(style[slot]?.id ?? 'none', (id) => void run('set_text_style', { styleId: style.id, [slot]: id === 'none' ? null : { id } } as CommandInput<'set_text_style'>), () => {})}
            />
          ))}
        </Group>
      </div>
    </PanelBody>
  );
}

function NameField({ style }: { style: TitleStyle }) {
  const save = (field: HTMLInputElement) => {
    const wanted = field.value.trim();
    if (!wanted || wanted === style.name || !run('set_text_style', { styleId: style.id, name: wanted })) field.value = style.name;
  };
  return (
    <Input
      defaultValue={style.name} aria-label="Name of the style" title="Name of the style" maxLength={80} onBlur={(e) => save(e.currentTarget)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') e.currentTarget.value = style.name;
        if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
        e.stopPropagation();
      }}
    />
  );
}
