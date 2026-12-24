/** Which style of the project a title follows: choosing one, handing a change on to all others, and taking a change back. */
import { differsIn, followersOf, settingNames, titleOf, titleStyles, type Clip } from '@cutroom/core';
import { PencilLine, Plus, RefreshCw, Undo2 } from 'lucide-react';
import { useMemo, useState, type ReactElement } from 'react';
import { useProject, useSequence } from '../../state/project';
import { Button, Field, IconButton, Input, Popover, Select } from '../../ui';
import { follow, followersLine, newStyle, openStyle, updateAll, updates } from '../titleStyles';
import { Line } from './fields';
import css from './inspector.module.css';
import { Part } from './section';

const OWN = 'own';
const WORDS = 'follow linked shared same look all titles update every name project';

export function FollowedStyle({ clips }: { clips: Clip[] }) {
  const styles = useProject((p) => p.textStyles);
  const fps = useSequence((s) => s.fps);
  const all = useMemo(() => titleStyles({ textStyles: styles }), [styles]);
  const [first, ...others] = clips.map((c) => styles?.[c.text!.follows ?? '']);
  const mixed = others.some((s) => s !== first);
  const style = mixed ? undefined : first;
  const facts = useProject((p) => (style ? followersLine(p, style.id) : ''));
  const make = clips.length === 1 ? 'New style from this title' : `New style from the first of these ${clips.length} titles, for all of them`;
  if (!all.length) return (
    <Line label="Style" words={WORDS}>
      <NewStyle clips={clips}><Button size="sm" icon={<Plus size={13} />} title="Gives this look a name. Titles that follow it change together, in every timeline.">Share this look</Button></NewStyle>
    </Line>
  );
  return (
    <>
      <Line label="Style" words={WORDS} title="A style of this project that the title goes along with">
        <Select
          className={css.select!} label="Style this title follows" placeholder="Several" value={mixed ? null : (style?.id ?? OWN)}
          options={[{ value: OWN, label: 'Its own' }, ...all.map((s) => ({ value: s.id, label: s.name }))]} onChange={(id) => follow(clips, id === OWN ? null : id)}
        />
        {style && <IconButton size="sm" label={`Change "${style.name}" itself`} icon={<PencilLine size={13} />} onClick={() => openStyle(style.id)} />}
        <NewStyle clips={clips}><IconButton size="sm" label={make} icon={<Plus size={13} />} /></NewStyle>
      </Line>
      {style && <Changed clips={clips} styleId={style.id} fps={fps} facts={facts} />}
    </>
  );
}

/** What was changed on these titles since they follow the style, and what can be done about it. One line high whatever it says, so that nothing moves under a slider. */
function Changed({ clips, styleId, fps, facts }: { clips: Clip[]; styleId: string; fps: number; facts: string }) {
  const style = useProject((p) => p.textStyles![styleId]!);
  const count = useProject((p) => followersOf(p, styleId).length);
  const changed = clips.filter((c) => differsIn(c, style, fps).length);
  const [first] = changed;
  if (!first) return <Part className={css.follow} words={WORDS}><span className={css.note}>{facts}</span></Part>;
  const names = settingNames(changed.flatMap((c) => differsIn(c, style, fps))).join(', ');
  const look = titleOf(first, fps)!;
  const alike = changed.every((c) => !differsIn(c, look, fps).length);
  return (
    <Part className={css.follow} words={WORDS}>
      <Button size="sm" variant="primary" icon={<RefreshCw size={13} />} disabled={!alike} title={alike ? `Gives all titles that follow "${style.name}" this look, in every timeline. Words, place and size stay.` : 'These titles look different from each other. Select the one the others should look like.'} onClick={() => updateAll(styleId, first)}>{updates(count)}</Button>
      <Button size="sm" icon={<Undo2 size={13} />} title={`Makes ${clips.length === 1 ? 'this title' : 'these titles'} look like "${style.name}" again`} onClick={() => follow(clips, styleId)}>Put back</Button>
      <span className={css.fact} title={`Different here: ${names}`}>{names}</span>
    </Part>
  );
}

/** Asks for a name, then makes a style out of the first of these titles, which they all follow. */
export function NewStyle({ clips, children }: { clips: Clip[]; children: ReactElement }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen} width={264} trigger={children}>
      <NameIt clips={clips} onDone={() => setOpen(false)} />
    </Popover>
  );
}

function NameIt({ clips, onDone }: { clips: Clip[]; onDone: () => void }) {
  const [name, setName] = useState(clips[0]?.name.slice(0, 40).trim() ?? '');
  return (
    <form
      className={css.words}
      onSubmit={(e) => {
        e.preventDefault();
        if (newStyle(clips, name)) onDone();
      }}
    >
      <Field label="Name of the style" hint="Titles that follow it change together, in every timeline. Each keeps its own words, place and size.">
        {(id) => <Input id={id} value={name} autoFocus maxLength={80} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />}
      </Field>
      <Button type="submit" size="sm" variant="primary" disabled={!name.trim()} title={name.trim() ? undefined : 'Give it a name first'}>Make this style</Button>
    </form>
  );
}
