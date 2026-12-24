import { arrivalFor, emptyBrand, timelinesOf, tonesOf, type Arrival } from '@cutroom/core';
import { Film, Layers, Plus, Stamp } from 'lucide-react';
import { useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { BrandButton } from '../../brandkit';
import { endDrag, startDrag } from '../../lib/drag';
import { clock } from '../../lib/format';
import { useFindsYours, YourPieces } from '../../shelf';
import { useProject } from '../../state/project';
import { openLeft } from '../../state/view';
import { Button, ColorField, IconButton, Input, Row, Segmented, Toggle } from '../../ui';
import { cardIn, openSharing } from '../endCard/sharing';
import { add, addAdjustment, addColor, addSequence, drag } from './elements/apply';
import { COMBINATIONS, LOGO, SHAPES, type Element } from './elements/build';
import { ElementCards, useLook } from './elements/ElementCards';
import css from './elements/elements.module.css';
import { GRAPHICS } from './elements/graphics';
import { MARKS } from './elements/marks';
import { ROUTE } from './elements/route';
import { nestable } from './elements/nested';
import { SCENES } from './elements/readyScenes';
import { useSaid } from './elements/said';
import { lengthOf, type Look } from './elements/scene';
import { signOffs } from './elements/signoffs';
import { stickerGroups } from './elements/stickers';
import { setElements, useElements } from './elements/store';
import { matches } from './match';
import { Hint, Panel, PanelBody, PanelTabs, SearchBox, Section } from './parts';

const TABS = [{ value: 'graphics', label: 'Graphics' }, { value: 'stickers', label: 'Stickers' }, { value: 'drawn', label: 'Drawn' }, { value: 'basics', label: 'Basics' }] as const;

/** `look` has the shape of the video, `square` is for what would only have empty room around it there. */
interface ShownProps {
  look: Look;
  square: Look;
  query: string;
  /** Numbers somebody says, and whether there is speech that nobody has written down. */
  said: ReturnType<typeof useSaid>;
}

export function ElementsPanel() {
  const tab = useElements((s) => s.tab);
  const typed = useElements((s) => s.query);
  const query = useDeferredValue(typed.trim());
  const look = useLook();
  const square = useMemo(() => ({ ...look, width: 1080, height: 1080 }), [look]);
  const said = useSaid();
  const shown = { look, square, query, said };
  return (
    <Panel>
      <PanelTabs label="Elements" value={tab} options={TABS} onChange={(value) => setElements({ tab: value, query: '' })} />
      <div className={css.top}><SearchBox value={typed} onChange={(value) => setElements({ query: value })} label="Search elements" /></div>
      <PanelBody key={query ? 'search' : tab}>
        {query ? <Found {...shown} /> : tab === 'graphics' ? <Graphics {...shown} /> : tab === 'stickers' ? <Stickers {...shown} /> : tab === 'drawn' ? <Drawn {...shown} /> : <><Shapes {...shown} /><Basics {...shown} /></>}
      </PanelBody>
      <Hint>Click to add one at the playhead, or drag it to where it belongs.</Hint>
    </Panel>
  );
}

const find = (query: string, all: Element[]): Element[] => all.filter((e) => matches(query, e.name, e.about, e.words));

function Found(shown: ShownProps) {
  const { query, said } = shown;
  const yours = useFindsYours(query, 'piece');
  const dress = useElements();
  const found = [...said.all, ...GRAPHICS, ...SCENES, ...COMBINATIONS, ...MARKS, ROUTE, ...SHAPES, ...signOffs(dress), ...stickerGroups(dress).flatMap((g) => g.all)];
  if (!yours && !find(query, found).length) return <p className={css.nothing}>Nothing here is called "{query}".</p>;
  return <><Graphics {...shown} /><Stickers {...shown} /><Drawn {...shown} /><Shapes {...shown} /></>;
}

function Graphics({ look, square, query, said }: ShownProps) {
  const [graphics, scenes, ready] = [find(query, GRAPHICS), find(query, SCENES), find(query, COMBINATIONS)];
  const numbers = <Said all={find(query, said.all)} missing={said.missing} look={square} query={query} />;
  return (
    <>
      <YourPieces query={query} />
      {said.all.length > 0 && numbers}
      {graphics.length > 0 && <Section title="Graphics" fold="elements graphics" about="Fill in the words on the right."><ElementCards all={graphics} look={square} over="picture" least={128} /></Section>}
      {scenes.length > 0 && <Section title="Scenes" fold="elements scenes" about="Several things that move together, laid out for this video. Fill in the words on the right."><ElementCards all={scenes} look={look} over="picture" /></Section>}
      {ready.length > 0 && <Section title="Combinations" fold="elements ready"><ElementCards all={ready} look={look} over="picture" /></Section>}
      <Closings look={look} query={query} />
      {!said.all.length && numbers}
    </>
  );
}

const FEW = 4;
/** What is said with a number in it, as graphics for their moments. */
function Said({ all, missing, look, query }: { all: Element[]; missing: boolean; look: Look; query: string }) {
  const [more, setMore] = useState(false);
  const shown = more || query ? all : all.slice(0, FEW);
  const unheard = missing && !query && (
    <div className={css.unheard}>
      <p>{all.length ? 'Not everything that is heard here has been written down yet.' : 'Once what is said here is written down, its numbers are offered as graphics for their moments.'}</p>
      <Button size="sm" onClick={() => openLeft('transcript')}>Get the words</Button>
    </div>
  );
  if (!all.length) return unheard && <Section title="Numbers somebody says">{unheard}</Section>;
  return (
    <Section title="Numbers somebody says" count={all.length} fold="elements said" about="A click puts one at the moment it is said. Check that it is true.">
      <ElementCards all={shown} look={look} over="picture" least={128} />
      {shown.length < all.length && <Button size="sm" variant="ghost" onClick={() => setMore(true)}>Show all {all.length}</Button>}
      {unheard}
    </Section>
  );
}

const ARRIVALS: { value: Arrival; label: string }[] = [{ value: 'logo', label: 'Logo' }, { value: 'cover', label: 'Podcast cover' }];

/** Ways for the logo to arrive at the end, or the cover of a podcast. */
function Closings({ look, query }: Pick<ShownProps, 'look' | 'query'>) {
  const usual = useProject((p) => arrivalFor(p, p.sequences[p.activeSequenceId]!));
  const arrives = useElements((s) => s.arrives) ?? usual;
  const cover = arrives === 'cover' && !!look.cover;
  const line = useElements((s) => s.line);
  const sound = useElements((s) => s.sound);
  const shown = useDeferredValue(line);
  const logo = useMemo(() => {
    if (!look.logo) return null;
    const { width, height } = look.logo.still;
    return tonesOf({ data: look.logo.still.getContext('2d')!.getImageData(0, 0, width, height).data, width, height });
  }, [look.logo]);
  const all = useMemo(() => find(query, signOffs({ arrives: cover ? 'cover' : 'logo', line: shown, sound }, cover ? null : logo)), [query, cover, shown, sound, logo]);
  const project = useProject((p) => p);
  const shared = useMemo(() => !query && timelinesOf(project).length > 1 && cardIn(project, project.sequences[project.activeSequenceId]!).sure, [query, project]);
  return all.length > 0 && (
    <Section title="Sign-offs" fold="elements sign-offs" about={`${cover ? 'The cover of your podcast' : 'Your logo'} arrives, with your website. A click puts it at the end of the video.`} action={<BrandButton />}>
      {!query && (
        <div className={css.closing}>
          {look.cover && <Segmented label="What arrives" value={cover ? 'cover' : 'logo'} options={ARRIVALS} onChange={(value) => setElements({ arrives: value })} />}
          <Input value={line} maxLength={70} aria-label={`Line under the ${cover ? 'cover' : 'logo'}`} placeholder={cover ? 'Such as: Listen to the whole episode' : 'A line under the logo, if you like'} onChange={(e) => setElements({ line: e.target.value })} />
          <Toggle checked={sound} onChange={(on) => setElements({ sound: on })} label="With a sound that suits it" />
        </div>
      )}
      <ElementCards all={all} look={look} over="picture" />
      {shared && <Button size="sm" variant="ghost" title="Puts the end card of this one into the others, fitted to the shape of each" onClick={() => openSharing()}>Same end card in other videos</Button>}
    </Section>
  );
}

function Stickers({ square, query }: ShownProps) {
  const style = useElements((s) => s.style);
  const colors = useElements((s) => s.colors);
  const groups = useMemo(() => stickerGroups({ style, colors }), [style, colors]);
  if (query) {
    const found = find(query, groups.flatMap((g) => g.all));
    return found.length > 0 && <Section title="Stickers"><ElementCards all={found} look={square} over="nothing" /></Section>;
  }
  return (
    <>
      <div className={css.dress}>
        <Row label="Style"><Segmented label="Style of new stickers" value={style} options={[{ value: 'clean', label: 'Clean' }, { value: 'inked', label: 'Inked' }]} onChange={(value) => setElements({ style: value })} /></Row>
        <Row label="Colours"><Segmented label="Colours of new stickers" value={colors} options={[{ value: 'own', label: 'Own' }, { value: 'brand', label: 'Brand' }]} onChange={(value) => setElements({ colors: value })} /></Row>
      </div>
      {groups.map((g) => <Section key={g.id} title={g.title} fold={`elements ${g.id}`}><ElementCards all={g.all} look={square} over="nothing" /></Section>)}
    </>
  );
}

function Drawn({ square, query }: ShownProps) {
  const [marks, routes] = [find(query, MARKS), find(query, [ROUTE])];
  return (
    <>
      {marks.length > 0 && <Section title="Drawn by hand" {...(query ? {} : { about: 'Select something on the picture first, and the mark goes around it.' })}><ElementCards all={marks} look={square} over="nothing" /></Section>}
      {routes.length > 0 && <Section title="On a map or a photo" {...(query ? {} : { about: 'Click the places on the picture, one after the other.' })}><ElementCards all={routes} look={square} over="nothing" /></Section>}
    </>
  );
}

function Shapes({ square, query }: ShownProps) {
  const shapes = find(query, SHAPES);
  return shapes.length > 0 && <Section title="Shapes"><ElementCards all={shapes} look={square} over="nothing" /></Section>;
}

function Basics({ look }: ShownProps) {
  const hasLogo = useProject((p) => !!p.brand.logoAssetId && !!p.assets[p.brand.logoAssetId]);
  return (
    <>
      <Section title="Logo" action={<BrandButton />}>
        {look.logo ? <ElementCards all={[LOGO]} look={look} over="picture" /> : hasLogo ? <Line icon={<Stamp size={14} />} element={LOGO} label="Add it for the whole video" /> : <p className={css.none}>Add your logo in the brand kit, and it is one click away here.</p>}
      </Section>
      <Colors />
      <Section title="Adjustment layer" about="An empty clip. A look or an effect on it changes everything below.">
        <button type="button" className={css.line} draggable onClick={addAdjustment} onDragStart={(e) => startDrag(e, { type: 'adjustment' }, 'Adjustment layer')} onDragEnd={endDrag}><Layers size={14} /><span>Add from the playhead to the end</span><Plus size={14} /></button>
      </Section>
      <OtherTimelines />
    </>
  );
}

/** An element without a picture of it. */
const Line = ({ icon, label, element }: { icon: ReactNode; label: string; element: Element }) => (
  <button type="button" className={css.line} draggable onClick={() => void add(element)} onDragStart={(e) => startDrag(e, drag(element), element.name)} onDragEnd={endDrag}>{icon}<span>{label}</span><Plus size={14} /></button>
);

const BASICS = ['#000000', '#ffffff', '#808080'];
function Colors() {
  const own = useProject((p) => p.brand.colors);
  const [color, setColor] = useState(emptyBrand().colors[2]!);
  const colors = [...new Set([...own, ...BASICS].map((c) => c.toLowerCase()))];
  return (
    <Section title="Colours" about="A full frame of one colour, behind a cut-out product or as a card between two shots.">
      <div className={css.colors}>
        {colors.map((c) => <button key={c} type="button" aria-label={`Add ${c}`} title={`Add ${c}`} style={{ background: c }} draggable onClick={() => addColor(c)} onDragStart={(e) => startDrag(e, { type: 'build', kind: 'video', seconds: 3, build: (place) => addColor(c, place) }, c)} onDragEnd={endDrag} />)}
      </div>
      <div className={css.other}>
        <ColorField label="Another colour" value={color} onChange={setColor} />
        <Button onClick={() => addColor(color)}>Add it</Button>
      </div>
    </Section>
  );
}

function OtherTimelines() {
  const sequences = useProject((p) => p.sequences);
  const activeSequenceId = useProject((p) => p.activeSequenceId);
  const others = useMemo(() => nestable({ sequences, activeSequenceId }), [sequences, activeSequenceId]);
  if (!others.length) return null;
  return (
    <Section title="Other timelines" count={others.length} about="Puts one into this video as a single clip. Changes to it show up here too.">
      <ul className={css.lines}>
        {others.map((s) => (
          <li key={s.id} draggable onDragStart={(e) => startDrag(e, { type: 'build', kind: 'video', seconds: lengthOf(s), build: (place) => addSequence(s.id, place) }, s.name)} onDragEnd={endDrag}>
            <Film size={14} /><span title={s.name}>{s.name}</span><small>{clock(lengthOf(s))}</small>
            <IconButton size="sm" label={`Add ${s.name} at the playhead`} icon={<Plus size={14} />} onClick={() => addSequence(s.id)} />
          </li>
        ))}
      </ul>
    </Section>
  );
}
