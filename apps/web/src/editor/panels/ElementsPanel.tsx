import { emptyBrand, type Asset } from '@cutroom/core';
import { loadFonts } from '@cutroom/engine';
import { Film, Layers, Plus, Stamp } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { BrandButton } from '../../brandkit';
import { mediaUrl } from '../../lib/api';
import { endDrag, startDrag } from '../../lib/drag';
import { clock } from '../../lib/format';
import { useFindsYours, YourPieces } from '../../shelf';
import { useProject, useSequence } from '../../state/project';
import { Button, ColorField, IconButton } from '../../ui';
import type { Shown } from './effects/scenes';
import { add, addAdjustment, addColor, addSequence, drag } from './elements/apply';
import { COMBINATIONS, LOGO, SHAPES, type Element } from './elements/build';
import css from './elements/elements.module.css';
import { GRAPHICS } from './elements/graphics';
import { nestable } from './elements/nested';
import { elementScene, lengthOf, type Look } from './elements/scene';
import { LivePicture } from './LivePicture';
import { matches } from './match';
import { Card, Cards, Hint, Panel, PanelBody, SearchBox, Section } from './parts';
import type { Still } from './stage';

export function ElementsPanel() {
  const [query, setQuery] = useState('');
  const look = useLook();
  const found = (all: Element[]) => all.filter((e) => matches(query, e.name, e.about));
  const [graphics, ready, shapes] = [found(GRAPHICS), found(COMBINATIONS), found(SHAPES)];
  const yours = useFindsYours(query, 'piece');
  const hasLogo = useProject((p) => !!p.brand.logoAssetId && !!p.assets[p.brand.logoAssetId]);
  // Shapes and graphics are shown on a square, because most of a tall frame around them would be empty.
  const square = useMemo(() => ({ ...look, width: 1080, height: 1080 }), [look]);
  const cards = (all: Element[], over: 'picture' | 'nothing', frame = over === 'picture' ? look : square) => {
    const { width, height } = frame;
    return (
      <Cards least={width > height || all === graphics ? 128 : width === height ? 68 : 82} ratio={`${width} / ${height}`}>
        {all.map((element) => (
          <Card key={element.id} name={element.name} about={element.about} onUse={() => void add(element)} drag={() => drag(element)}>
            {(active) => <Preview element={element} look={frame} over={over} active={active} />}
          </Card>
        ))}
      </Cards>
    );
  };
  return (
    <Panel>
      <div className={css.top}><SearchBox value={query} onChange={setQuery} label="Search elements" /></div>
      <PanelBody>
        <YourPieces query={query} />
        {graphics.length > 0 && <Section title="Graphics" fold="elements graphics" about="Fill in the words on the right.">{cards(graphics, 'picture', square)}</Section>}
        {ready.length > 0 && <Section title="Combinations" fold="elements ready">{cards(ready, 'picture')}</Section>}
        {shapes.length > 0 && <Section title="Shapes" fold="elements shapes">{cards(shapes, 'nothing')}</Section>}
        {!query && (
          <>
            <Section title="Logo" action={<BrandButton />}>
              {look.logo ? cards([LOGO], 'picture') : hasLogo ? <Line icon={<Stamp size={14} />} element={LOGO} label="Add it for the whole video" /> : <p className={css.none}>Add your logo in the brand kit, and it is one click away here.</p>}
            </Section>
            <Colors />
            <Section title="Adjustment layer" about="An empty clip. A look or an effect on it changes everything below.">
              <button type="button" className={css.line} draggable onClick={addAdjustment} onDragStart={(e) => startDrag(e, { type: 'adjustment' }, 'Adjustment layer')} onDragEnd={endDrag}><Layers size={14} /><span>Add from the playhead to the end</span><Plus size={14} /></button>
            </Section>
            <OtherTimelines />
          </>
        )}
        {query && !graphics.length && !ready.length && !shapes.length && !yours && <p className={css.nothing}>Nothing here is called "{query}".</p>}
      </PanelBody>
      <Hint>Click to add one at the playhead, or drag it to where it belongs.</Hint>
    </Panel>
  );
}

/** An element without a picture of it. */
const Line = ({ icon, label, element }: { icon: ReactNode; label: string; element: Element }) => (
  <button type="button" className={css.line} draggable onClick={() => void add(element)} onDragStart={(e) => startDrag(e, drag(element), element.name)} onDragEnd={endDrag}>{icon}<span>{label}</span><Plus size={14} /></button>
);

/** Null when it cannot be put together, for example because the brand's font was deleted. A click then says what is wrong. */
function sceneFor(element: Element, look: Look, over: 'picture' | 'nothing'): Shown | null {
  try {
    return elementScene(element, look, over);
  } catch {
    return null;
  }
}

function Preview({ element, look, over, active }: { element: Element; look: Look; over: 'picture' | 'nothing'; active: boolean }) {
  const shown = useMemo(() => sceneFor(element, look, over), [element, look, over]);
  const [ready, setReady] = useState<Shown | null>(null);
  useEffect(() => {
    if (!shown) return setReady(null);
    let live = true;
    // Without its fonts a text would be drawn in another one. If they cannot be had, that is better than nothing.
    void loadFonts(shown.scene.project, 'card').catch(() => {}).then(() => live && setReady(shown));
    return () => { live = false; };
  }, [shown]);
  return <LivePicture scene={ready && ready.scene} rest={ready?.rest ?? 0} length={ready?.length ?? 0} active={active} />;
}

function useLook(): Look {
  const brand = useProject((p) => p.brand);
  const product = useProject((p) => p.ad.product);
  const width = useSequence((s) => s.width);
  const height = useSequence((s) => s.height);
  const logo = usePicture(useProject((p) => (p.brand.logoAssetId ? p.assets[p.brand.logoAssetId] : undefined)));
  const assets = useProject((p) => p.assets);
  // Media comes and goes all the time; only a change of the fonts is a reason to draw everything again.
  const key = Object.values(assets).filter((a) => a.kind === 'font').map((a) => a.id).join();
  const fonts = useMemo(() => Object.fromEntries(key.split(',').filter(Boolean).map((id) => [id, assets[id]!])), [key]);
  return useMemo(() => ({ brand, product, width, height, logo, fonts }), [brand, product, width, height, logo, fonts]);
}

const SIDE = 640;
/** A picture of the library, small. Null until it is there. */
function usePicture(asset: Asset | undefined): Still | null {
  const [still, setStill] = useState<Still | null>(null);
  const url = asset && mediaUrl(asset, 'original');
  useEffect(() => {
    setStill(null);
    if (!url) return;
    let live = true;
    const image = new Image();
    image.src = url;
    image.decode().then(() => {
      if (!live) return;
      const size = SIDE / Math.max(image.naturalWidth, image.naturalHeight, 1);
      const canvas = new OffscreenCanvas(Math.max(1, Math.round(image.naturalWidth * size)), Math.max(1, Math.round(image.naturalHeight * size)));
      canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
      setStill(canvas);
    }, () => {});
    return () => { live = false; };
  }, [url]);
  return still;
}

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
