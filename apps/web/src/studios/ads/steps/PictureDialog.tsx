import type { Asset } from '@cutroom/core';
import { Star, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useModels, type Made } from '../../../ai/generate';
import { MakeButton, ModelSelect, NeedsKey, Thumb, useModel } from '../../../kit';
import { cx, plural } from '../../../lib/format';
import { openCutOut } from '../../../local';
import { showError, toast } from '../../../state/app';
import { getProject, run, undo, useProject } from '../../../state/project';
import { cutoutName } from '../../../state/uploads';
import { Button, Dialog, Row, Segmented, TextArea } from '../../../ui';
import { backdropsAtTheEnd } from '../craft/match';
import { leadingShape } from '../craft/plan';
import { ANGLES_OF_VIEW, sceneIdeas, sceneRequest, type SceneIdea } from '../media/requests';
import { shapeOptions } from '../parts/Places';
import { addPictures } from '../reading';
import { factsFor, oneStep, useAd } from '../state';
import { makeMain, remove } from './Pictures';
import css from './product.module.css';

export type PictureTab = 'cut' | 'scene' | 'side';

/** One product picture, large, with everything that can be done to it. What gets made joins the product's pictures. */
export function PictureDialog({ assetId, tab: first, onChange, onClose }: { assetId: string; tab: PictureTab; onChange: (assetId: string, from: string) => void; onClose: () => void }) {
  const [tab, setTab] = useState(first);
  const asset = useProject((p) => p.assets[assetId]);
  const { product } = useAd();
  const assets = useProject((p) => p.assets);
  if (!asset) return null;
  const pictures = product.imageAssetIds.flatMap((id) => assets[id] ?? []);
  const isMain = product.imageAssetIds[0] === assetId;

  /** What comes back belongs to the product. */
  const keep = ({ id }: Asset) => {
    addPictures([id]);
    onChange(id, assetId);
  };
  const onMade = ({ asset: made, done }: Made) => {
    if (!made) return void done.then(keep, showError);
    keep(made);
    // A failed attempt is no picture of the product. The message says why.
    done.catch(() => {
      remove(made.id);
      onChange(assetId, made.id);
    });
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title={asset.name}
      width={940}
      footer={
        <>
          {!isMain && <Button icon={<Star size={14} />} onClick={() => makeMain(assetId)}>Make it the main picture</Button>}
          <Button variant="ghost" icon={<Trash2 size={14} />} onClick={() => { remove(assetId); onClose(); }}>Take it out</Button>
          <span className={css.push} />
          <Button variant="primary" onClick={onClose}>Done</Button>
        </>
      }
    >
      <div className={css.studio}>
        <div>
          <div className={css.canvas}>
            <div className={cx(css.sheet, asset.hasAlpha && css.checker)} style={{ aspectRatio: `${asset.width || 1} / ${asset.height || 1}` }}>
              <Thumb asset={asset} fit="contain" badge={false} scrub={false} className={css.big} />
            </div>
          </div>
          <div className={css.strip}>
            {pictures.map((a) => <button key={a.id} type="button" aria-current={a.id === assetId || undefined} aria-label={a.name} title={a.name} onClick={() => onChange(a.id, assetId)}><Thumb asset={a} fit="contain" badge={false} className={css.picture} /></button>)}
          </div>
        </div>
        <div className={css.tools}>
          <Segmented label="What to do with it" value={tab} onChange={setTab} options={[{ value: 'cut', label: 'Background' }, { value: 'scene', label: 'New scene' }, { value: 'side', label: 'Other side' }]} />
          {!asset.width ? <p className={css.note}>This picture is still being made. It goes on when you close this window.</p>
            : tab === 'scene' ? <Scene asset={asset} onMade={onMade} />
            : tab === 'side' ? <OtherSide asset={asset} onMade={onMade} />
            : asset.hasAlpha ? <Cleared asset={asset} /> : <CutOut asset={asset} onMade={onMade} onCut={keep} />}
        </div>
      </div>
    </Dialog>
  );
}

type Way = 'here' | 'ai';
const WAYS: { id: Way; name: string; about: string }[] = [
  { id: 'here', name: 'On this computer', about: 'A plain backdrop goes by itself. In front of anything else, click on the product. Free.' },
  { id: 'ai', name: 'By an AI service', about: 'Hair, glass and messy backgrounds. One press.' },
];

function CutOut({ asset, onMade, onCut }: { asset: Asset; onMade: (made: Made) => void; onCut: (made: Asset) => void }) {
  const paid = useModels('remove-background').filter((m) => !m.inBrowser);
  const [modelId, setModel] = useState<string | null>(null);
  const model = paid.find((m) => m.id === modelId) ?? paid.find((m) => m.available);
  const [way, setWay] = useState<Way>(model ? 'ai' : 'here');
  return (
    <>
      <div className={css.choices} role="radiogroup" aria-label="How to clear the background">
        {WAYS.map((w) => <button key={w.id} type="button" role="radio" aria-checked={way === w.id} onClick={() => setWay(w.id)}><strong>{w.name}</strong><span>{w.about}</span></button>)}
      </div>
      {way === 'here' ? <Button block variant="primary" onClick={() => void openCutOut(asset.id).then((made) => made && onCut(made))}>Clear the background</Button>
        : !model ? <NeedsKey capability="remove-background">The way above is free.</NeedsKey>
        : (
          <>
            <Row label="Model"><ModelSelect capability="remove-background" value={model.id} onChange={setModel} /></Row>
            <MakeButton block request={{ capability: 'remove-background', name: cutoutName(asset), role: 'cutout', inputs: { image: asset.id }, modelId: model.id }} onMade={onMade}>Clear the background</MakeButton>
          </>
        )}
    </>
  );
}

/** What a picture without a background is good for, and where it could stand already. */
function Cleared({ asset }: { asset: Asset }) {
  const ad = useAd();
  const assets = useProject((p) => p.assets);
  const cards = backdropsAtTheEnd({ ad, assets });
  const use = () => {
    const step = oneStep('Close with the cut-out');
    for (const card of cards) run('set_beat', { ...card, assetId: asset.id, sourceIn: 0, source: 'product', jobId: null }, step);
    toast(cards.length > 1 ? `${cards.length} closing cards show it now.` : 'The closing card shows it now.', { tone: 'ok', action: { label: 'Undo', run: undo } });
  };
  return (
    <>
      <p className={css.note}>The background is gone. Offer and closing shots take a picture like this first, and put it on your brand colour.</p>
      {cards.length > 0 && (
        <>
          <p className={css.note}>{plural(cards.length, 'closing card')} still {cards.length > 1 ? 'show' : 'shows'} the product with a background.</p>
          <Button block onClick={use}>Put this picture there</Button>
        </>
      )}
    </>
  );
}

function Ideas({ ideas, value, onChange }: { ideas: SceneIdea[]; value: SceneIdea; onChange: (idea: SceneIdea) => void }) {
  return <div className={css.ideas}>{ideas.map((idea) => <button key={idea.name} type="button" aria-pressed={idea.name === value.name} onClick={() => onChange(idea)}>{idea.name}</button>)}</div>;
}

function Scene({ asset, onMade }: { asset: Asset; onMade: (made: Made) => void }) {
  const ad = useAd();
  const brand = useProject((p) => p.brand);
  const facts = factsFor(ad);
  const ideas = useMemo(() => sceneIdeas(facts, brand), [facts, brand]);
  const [idea, setIdea] = useState(ideas[0]!);
  const [aspect, setAspect] = useState(() => leadingShape(getProject()));
  const [modelId, setModel] = useState<string | null>(null);
  const model = useModel('edit-image', modelId);
  if (!model) return <NeedsKey capability="edit-image">New scenes need a picture model.</NeedsKey>;
  const others = ad.product.imageAssetIds.filter((id) => id !== asset.id);
  return (
    <>
      <Ideas ideas={ideas} value={idea} onChange={setIdea} />
      <TextArea rows={5} aria-label="The scene" value={idea.prompt} onChange={(e) => setIdea({ name: 'My own scene', prompt: e.target.value })} onKeyDown={(e) => e.stopPropagation()} />
      <Row label="Shape"><Segmented label="Shape" value={aspect} options={shapeOptions(aspect)} onChange={setAspect} /></Row>
      <Row label="Model"><ModelSelect capability="edit-image" value={model.id} onChange={setModel} /></Row>
      <MakeButton block request={idea.prompt.trim() ? { ...sceneRequest(asset.id, others, idea, aspect, facts.name), modelId: model.id } : null} onMade={onMade}>Make this scene</MakeButton>
      <p className={css.note}>The product is kept as it is. Check the label and the shape before you use it: a wrong detail counts as a false claim.</p>
    </>
  );
}

function OtherSide({ asset, onMade }: { asset: Asset; onMade: (made: Made) => void }) {
  const ad = useAd();
  const facts = factsFor(ad);
  const [idea, setIdea] = useState(ANGLES_OF_VIEW[0]!);
  const [modelId, setModel] = useState<string | null>(null);
  const model = useModel('edit-image', modelId);
  if (!model) return <NeedsKey capability="edit-image">Other views need a picture model.</NeedsKey>;
  const others = ad.product.imageAssetIds.filter((id) => id !== asset.id);
  return (
    <>
      <Ideas ideas={ANGLES_OF_VIEW} value={idea} onChange={setIdea} />
      <TextArea rows={4} aria-label="The view" value={idea.prompt} onChange={(e) => setIdea({ name: 'My own view', prompt: e.target.value })} onKeyDown={(e) => e.stopPropagation()} />
      <Row label="Model"><ModelSelect capability="edit-image" value={model.id} onChange={setModel} /></Row>
      <MakeButton block request={idea.prompt.trim() ? { ...sceneRequest(asset.id, others, idea, '1:1', facts.name), modelId: model.id } : null} onMade={onMade}>Make this view</MakeButton>
      <p className={css.note}>The model has to guess what it cannot see. The more real pictures the product has, the less it guesses.</p>
    </>
  );
}
