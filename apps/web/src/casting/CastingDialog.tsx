/** Puts somebody in front of the camera, with the product in their hands or on them. The picture can speak afterwards, or be moved like any other. */
import { aspectOf, type Asset, type ModelInfo } from '@cutroom/core';
import { Check, ScanSearch, UserRound } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AssetRow, AssetSlot, ClaudeButton, MakeButton, ModelSelect, NeedsKey, Thumb, useModel } from '../kit';
import { showError } from '../state/app';
import { getProject, getSequence, useProject } from '../state/project';
import { leadingShape } from '../studios/ads/craft/plan';
import { productPictures } from '../studios/ads/media/requests';
import { shapeOptions } from '../studios/ads/parts/Places';
import { useAd, useClaude } from '../studios/ads/state';
import { Button, Dialog, Input, Row, Segmented, TextArea } from '../ui';
import css from './casting.module.css';
import { compareCost, compareProduct, correctionRequest, type Compared } from './compare';
import { mayPerform } from './consent';
import { asPerson } from './mark';
import type { Start } from './open';
import { Agreement, Faces } from './People';
import { canCast, capabilityFor, castingRequest, LOOKS, oneOfThem, peopleIn, PLACES, wayFor, WAYS, type Casting } from './request';

/** More of them make no model more faithful. */
const MOST_PRODUCTS = 3;

/** The shape of the ads. Elsewhere that of the open timeline. */
function shapeHere(): string {
  const [project, { width, height }] = [getProject(), getSequence()];
  return project.kind === 'ad' ? leadingShape(project) : aspectOf(width, height);
}

export default function CastingDialog({ start, onDone }: { start: Start; onDone: (person: Asset | null) => void }) {
  const ad = useAd();
  const assets = useProject((p) => p.assets);
  const [looks] = useState(() => {
    const theirs = oneOfThem(getProject());
    return theirs ? [theirs, ...LOOKS] : LOOKS;
  });
  const [casting, setCasting] = useState<Casting>(() => {
    const products = (start.products ?? productPictures(ad, assets)).slice(0, MOST_PRODUCTS);
    return { photo: start.photo ?? null, looks: looks[0]![1], products, productName: ad.product.name, way: products.length ? 'holds' : 'talks', place: PLACES[0]![1] };
  });
  const [real, setReal] = useState(!!start.photo);
  const [aspect, setAspect] = useState(shapeHere);
  const [modelId, setModel] = useState<string | null>(null);
  const [shownId, setShown] = useState<string | null>(start.photo ?? null);
  const people = peopleIn(assets);
  const shown = assets[shownId ?? ''] ?? people[0];
  const set = (change: Partial<Casting>) => setCasting((c) => ({ ...c, ...change }));

  const choosePhoto = (id: string | null) => {
    if (id) asPerson(id);
    set({ photo: id });
  };
  const asked: Casting = real ? casting : { ...casting, photo: null };
  const photo = asked.photo ? assets[asked.photo] : undefined;
  const capability = capabilityFor(real ? { ...asked, photo: asked.photo ?? 'to come' } : asked);
  const fits = (m: ModelInfo) => canCast(m, asked);
  const model = useModel(capability, modelId, fits);
  const why = real && !photo ? 'Choose the photo first.'
    : photo && photo.status !== 'ready' ? 'The photo is not ready yet.'
      : photo && !mayPerform(photo, assets) ? 'Say first that whoever is in the photo has agreed.'
        : !real && !asked.looks.trim() ? 'Say what the person looks like first.' : undefined;
  const way = wayFor(asked);
  return (
    <Dialog
      open
      onClose={() => onDone(null)}
      title="Somebody in front of the camera"
      about="A picture of a person with your product. Afterwards they can say your lines, or the picture can be moved like any other."
      width={980}
      footer={
        <>
          <Button variant="ghost" onClick={() => onDone(null)}>Cancel</Button>
          <Button variant="primary" icon={<Check size={14} />} disabled={shown?.status !== 'ready' || !mayPerform(shown, assets)} onClick={() => onDone(shown!)}>Use this person</Button>
        </>
      }
    >
      <div className={css.studio}>
        <div>
          <div className={css.canvas}>
            {shown ? <Thumb key={shown.id} asset={shown} fit="contain" badge={false} scrub={false} className={css.big} /> : <div className={css.nobody}><UserRound size={30} strokeWidth={1.4} /><p>Nobody yet. Say on the right who it is and what they do with the product.</p></div>}
          </div>
          {people.length > 0 && <Faces people={people} value={shown?.id ?? null} onChange={setShown} />}
          {shown && <Agreement asset={shown} />}
          {shown?.ai && shown.status === 'ready' && asked.products.length > 0 && <RealProduct key={shown.id} made={shown} products={asked.products} onMade={setShown} />}
        </div>
        <div className={css.form}>
          <Segmented label="Who it is" value={real ? 'photo' : 'made'} onChange={(v) => setReal(v === 'photo')} options={[{ value: 'made', label: 'Made up', title: 'Somebody who does not exist' }, { value: 'photo', label: 'From a photo', title: 'You, or somebody who agreed' }]} />
          {real ? (
            <>
              <AssetSlot label="Photo of the person" kinds={['image']} role="talking-head" value={casting.photo} onChange={choosePhoto} hint="One adult, the whole face to be seen" />
              {photo && photo.id !== shown?.id && <Agreement asset={photo} />}
            </>
          ) : (
            <>
              <Chips label="Who it is" ideas={looks} value={casting.looks} onChange={(text) => set({ looks: text })} />
              <TextArea rows={3} aria-label="What the person looks like" value={casting.looks} onChange={(e) => set({ looks: e.target.value })} onKeyDown={(e) => e.stopPropagation()} />
            </>
          )}
          <h3>The product</h3>
          <AssetRow label="Pictures of the product" kinds={['image']} role="product" max={MOST_PRODUCTS} value={casting.products} onChange={(products) => set({ products, ...(products.length && !casting.products.length ? { way: 'holds' as const } : {}) })} hint="Without one, the person only talks" />
          {asked.products.length > 0 && <div className={css.chips} role="group" aria-label="What they do">{WAYS.map((w) => <button key={w.id} type="button" aria-pressed={w.id === way.id} onClick={() => set({ way: w.id })}>{w.name}</button>)}</div>}
          <h3>Where</h3>
          <Chips label="Where" ideas={PLACES} value={casting.place} onChange={(text) => set({ place: text })} />
          <Input aria-label="Where" value={casting.place} onChange={(e) => set({ place: e.target.value })} onKeyDown={(e) => e.stopPropagation()} />
          <Row label="Shape"><Segmented label="Shape" value={aspect} options={shapeOptions(aspect)} onChange={setAspect} /></Row>
          {model ? (
            <div className={css.make}>
              <Row label="Model"><ModelSelect capability={capability} value={model.id} fits={fits} onChange={setModel} /></Row>
              <MakeButton block quiet request={why ? null : castingRequest(asked, model, aspect, assets)} why={why} onMade={(made) => made.asset && setShown(made.asset.id)}>{people.length ? 'Make another one' : 'Make this person'}</MakeButton>
              <p className={css.note}>{asked.products.length ? 'Look at the hands and at the product before you use it: a wrong label or shape counts as a false claim.' : 'Look at the face and the hands before you use it.'}</p>
            </div>
          ) : <NeedsKey capability={capability}>Pictures of people need a picture model.</NeedsKey>}
        </div>
      </div>
    </Dialog>
  );
}

const takesPhotos = (model: ModelInfo): boolean => canCast(model, { photo: null, products: ['made', 'real'] });

/** The made picture next to the real thing. Nobody reads a label as patiently as Claude. */
function RealProduct({ made, products, onMade }: { made: Asset; products: string[]; onMade: (assetId: string) => void }) {
  const assets = useProject((p) => p.assets);
  const claude = useClaude();
  const model = useModel('edit-image', null, takesPhotos);
  const [found, setFound] = useState<Compared | null>(null);
  const [busy, setBusy] = useState(false);
  const stop = useRef<AbortController | null>(null);
  useEffect(() => () => stop.current?.abort(), []);
  const photos = products.flatMap((id) => (assets[id]?.status === 'ready' ? [assets[id]] : []));
  if (!photos[0]) return null;
  const compare = () => {
    const { signal } = (stop.current = new AbortController());
    setBusy(true);
    compareProduct(made, photos, signal).then(setFound, (error: unknown) => signal.aborted || showError(error)).finally(() => setBusy(false));
  };
  const wrong = found && [...found.differences.map((d) => ({ text: `${d.part}: ${d.made}. Really ${d.real}.`, serious: d.serious })), ...found.faults.map((text) => ({ text, serious: false }))];
  return (
    <section className={css.real}>
      <Thumb asset={photos[0]} fit="contain" badge={false} scrub={false} className={css.photo} />
      <div>
        <h3>Is it really your product?</h3>
        {!wrong && <p>Look at the label, the shape and the size. In an ad, a product that looks different is a false claim.</p>}
        {wrong && !wrong.length && <p><Check size={13} data-ok /> Claude found no difference, and nothing wrong with the person. Have a last look yourself.</p>}
        {!!wrong?.length && <ul>{wrong.map((w) => <li key={w.text} data-serious={w.serious || undefined}>{w.text}</li>)}</ul>}
        <div className={css.actions}>
          {found && !!wrong?.length && model && <MakeButton size="sm" quiet request={correctionRequest(made, products, found, model)} onMade={(next) => next.asset && onMade(next.asset.id)}>Put that right</MakeButton>}
          {claude && <ClaudeButton size="sm" variant="aiSoft" cost={() => compareCost(photos.length)} busy={busy} icon={<ScanSearch size={13} />} onClick={compare}>{busy ? 'Claude is comparing' : found ? 'Compare again' : 'Let Claude compare'}</ClaudeButton>}
        </div>
      </div>
    </section>
  );
}

function Chips({ label, ideas, value, onChange }: { label: string; ideas: typeof LOOKS; value: string; onChange: (text: string) => void }) {
  return <div className={css.chips} role="group" aria-label={`Ideas: ${label.toLowerCase()}`}>{ideas.map(([name, text]) => <button key={name} type="button" aria-pressed={text === value} title={text} onClick={() => onChange(text)}>{name}</button>)}</div>;
}
