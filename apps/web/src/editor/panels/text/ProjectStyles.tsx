/** The title styles of the project: every title that follows one changes with it. */
import { differsIn, followersOf, titleStyles, type TitleStyle } from '@cutroom/core';
import { MoreHorizontal, Paintbrush, PencilLine, Plus } from 'lucide-react';
import { useMemo } from 'react';
import { openWindow } from '../../../shelf/windows';
import { plural } from '../../../lib/format';
import { getProject, getSequence, useProject, useProjectStore } from '../../../state/project';
import { Button, Menu, Tip, type MenuEntry } from '../../../ui';
import { NewStyle } from '../../inspector/TitleStyle';
import { useSelectedClips } from '../../properties';
import { follow, followersLine, removeStyle, selectFollowers } from '../../titleStyles';
import { Card, Cards, Section } from '../parts';
import { addTitle, titleDrag } from './place';
import { setText } from './store';
import { StyledTitle } from './TitlePicture';

/** `words` are what the person typed, to be seen in every style. */
export function ProjectStyles({ words, fonts }: { words: string; fonts: number }) {
  const styles = useProject((p) => p.textStyles);
  const all = useMemo(() => titleStyles({ textStyles: styles }), [styles]);
  const titles = useSelectedClips().filter((c) => c.text);
  const make = <Button size="sm" variant="ghost" icon={<Plus size={13} />} disabled={!titles.length} title={titles.length ? 'Gives the look of the selected title a name. Titles that follow it change together.' : 'Select a title on the timeline first'}>New</Button>;
  return (
    <Section
      title="Styles of this project" fold="text project" count={all.length || undefined} action={titles.length ? <NewStyle clips={titles}>{make}</NewStyle> : make}
      about={!all.length && 'Give the look of a title a name here, and other titles can follow it. Change one, and all of them change, in every timeline.'}
    >
      {all.length > 0 && (
        <Cards least={110} ratio="16 / 10">
          {all.map((style) => <StyleCard key={style.id} style={style} words={words} fonts={fonts} />)}
        </Cards>
      )}
    </Section>
  );
}

function StyleCard({ style, words, fonts }: { style: TitleStyle; words: string; fonts: number }) {
  const facts = useProject((p) => followersLine(p, style.id));
  const titles = useSelectedClips().filter((c) => c.text);
  const text = words || style.text;
  const moves = useMemo(() => ({ in: style.in, loop: style.loop }), [style.in, style.loop]);
  const others = titles.filter((c) => c.text!.follows !== style.id || differsIn(c, style, getSequence().fps).length);
  return (
    <Card
      name={style.name} about={`${facts} Click to add one at the playhead, or drag it onto the timeline.`}
      on={titles.length > 0 && titles.every((c) => c.text!.follows === style.id)} onUse={() => addTitle(text, style.id)} drag={() => titleDrag(text, style.id)}
      tools={
        <>
          {others.length > 0 && <Tip label={titles.length === 1 ? 'Let the selected title follow this style' : `Let the ${titles.length} selected titles follow this style`}><button type="button" aria-label={`Let the selection follow ${style.name}`} onClick={() => follow(titles, style.id)}><Paintbrush size={13} /></button></Tip>}
          <Tip label="Change this style, and every title that follows it"><button type="button" aria-label={`Change ${style.name}`} onClick={() => setText({ styling: style.id })}><PencilLine size={13} /></button></Tip>
          <Menu align="end" trigger={<button type="button" aria-label={`More for ${style.name}`}><MoreHorizontal size={13} /></button>} entries={() => entries(style)} />
        </>
      }
    >
      {(active) => <StyledTitle style={style.style} wrap={style.width} moves={moves} text={text} fonts={fonts} active={active} />}
    </Card>
  );
}

function entries(style: TitleStyle): MenuEntry[] {
  const { id, name, ...content } = style;
  const project = getProject();
  const here = followersOf(project, id).filter(({ seq }) => seq.id === project.activeSequenceId).length;
  return [
    { label: 'Change or rename', run: () => setText({ styling: id }) },
    { label: here ? `Select its ${plural(here, 'title')} here` : 'Select its titles here', disabled: !here, why: 'No title on this timeline follows it.', run: () => selectFollowers(id) },
    { label: 'Save for every project…', run: () => openWindow({ type: 'save', draft: { kind: 'title', content, name, projectId: project.id, client: useProjectStore.getState().client } }) },
    'line',
    { label: 'Delete', tone: 'danger', run: () => removeStyle(style) },
  ];
}
