import type { Asset } from '@cutroom/core';
import { Star, Trash2, X } from 'lucide-react';
import { useMemo, useState, type MouseEvent } from 'react';
import { parsePoints, useModels, type Made, type MakeRequest } from '../../../ai/generate';
import { MakeButton, ModelSelect, NeedsKey, Thumb, useModel } from '../../../kit';
import { cx } from '../../../lib/format';
import { showError } from '../../../state/app';
import { run, useProject } from '../../../state/project';
import { Button, Dialog, Row, Segmented, SliderNumber, TextArea } from '../../../ui';
import { ANGLES_OF_VIEW, sceneIdeas, sceneRequest, type SceneIdea } from '../media/requests';
import { addPictures } from '../reading';
import { factsFor, getAd, useAd } from '../state';
import { makeMain } from './Pictures';
import css from './product.module.css';

export type PictureTab = 'cut' | 'scene' | 'side';

/** One product picture, large, with everything that can be done to it. What gets made joins the product's pictures. */
export function PictureDialog({ assetId, tab: first, onChange, onClose }: { assetId: string; tab: PictureTab; onChange: (assetId: string) => void; onClose: () => void }) {
  const [tab, setTab] = useState(first);
  const [points, setPoints] = useState('');
  const asset = useProject((p) => p.assets[assetId]);
  const { product } = useAd();
  const assets = useProject((p) => p.assets);
  const [clicking, setClicking] = useState(false);
  if (!asset) return null;
  const pictures = product.imageAssetIds.flatMap((id) => assets[id] ?? []);
  const isMain = product.imageAssetIds[0] === assetId;

  /** What comes back belongs to the product. A cut-out becomes the main picture, because closing shots need one. */
  const keep = (made: Made) => {
    if (made.asset) {
      addPictures([made.asset.id]);
      onChange(made.asset.id);
      return;
    }
    made.done.then((done) => {
      addPictures([done.id], true);
      onChange(done.id);
    }).catch(showError);
  };
  const click = (e: MouseEvent<HTMLDivElement>) => {
    if (!clicking) return;
    e.preventDefault();
    const box = e.currentTarget.getBoundingClientRect();
    const at = `${((e.clientX - box.left) / box.width).toFixed(3)},${((e.clientY - box.top) / box.height).toFixed(3)}`;
    setPoints((p) => [p, `${e.altKey || e.type === 'contextmenu' ? '-' : ''}${at}`].filter(Boolean).join('; '));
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
          <Button variant="ghost" icon={<Trash2 size={14} />} onClick={() => { run('set_product', { imageAssetIds: getAd().product.imageAssetIds.filter((x) => x !== assetId) }); onClose(); }}>Take it out</Button>
          <span className={css.push} />
          <Button variant="primary" onClick={onClose}>Done</Button>
        </>
      }
    >
      <div className={css.studio}>
        <div>
          <div className={css.canvas}>
            <div className={cx(css.sheet, asset.hasAlpha && css.checker, clicking && css.clicking)} style={{ aspectRatio: `${asset.width || 1} / ${asset.height || 1}` }} onClick={click} onContextMenu={click}>
              <Thumb asset={asset} fit="contain" badge={false} scrub={false} className={css.big} />
              {clicking && parsePoints(points).map((p, i) => <i key={i} data-keep={p.keep || undefined} style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }} />)}
            </div>
          </div>
          <div className={css.strip}>
            {pictures.map((a) => <button key={a.id} type="button" aria-current={a.id === assetId || undefined} aria-label={a.name} title={a.name} onClick={() => onChange(a.id)}><Thumb asset={a} fit="contain" badge={false} className={css.picture} /></button>)}
          </div>
        </div>
        <div className={css.tools}>
          <Segmented label="What to do with it" value={tab} onChange={(t) => { setTab(t); setClicking(false); }} options={[{ value: 'cut', label: 'Background' }, { value: 'scene', label: 'New scene' }, { value: 'side', label: 'Other side' }]} />
          {tab === 'cut' && <CutOut asset={asset} points={points} onPoints={setPoints} onClicking={setClicking} onMade={keep} />}
          {tab === 'scene' && <Scene asset={asset} onMade={keep} />}
          {tab === 'side' && <OtherSide asset={asset} onMade={keep} />}
        </div>
      </div>
    </Dialog>
  );
}

const nameOf = (asset: Asset): string => asset.name.replace(/\.[^.]+$/, '');

type Way = 'plain' | 'click' | 'ai';

function CutOut({ asset, points, onPoints, onClicking, onMade }: { asset: Asset; points: string; onPoints: (points: string) => void; onClicking: (on: boolean) => void; onMade: (made: Made) => void }) {
  const models = useModels('remove-background');
  const paid = models.filter((m) => !m.inBrowser);
  const ready = paid.some((m) => m.available);
  const [way, setWay] = useState<Way>(ready ? 'ai' : 'plain');
  const [modelId, setModel] = useState<string | null>(null);
  const [tolerance, setTolerance] = useState(0.5);
  const model = paid.find((m) => m.id === modelId) ?? paid.find((m) => m.available);
  const flat = models.find((m) => m.id === 'local/flat-background')?.params.find((p) => p.key === 'tolerance');
  const change = (next: Way) => {
    setWay(next);
    onClicking(next === 'click');
  };
  const base = { capability: 'remove-background' as const, name: `${nameOf(asset)} cutout`, role: 'cutout' as const, inputs: { image: asset.id } };
  const request: MakeRequest | null = way === 'plain' ? { ...base, modelId: 'local/flat-background', params: { tolerance } } : way === 'click' ? (points ? { ...base, modelId: 'local/magic-cut', params: { points } } : null) : model ? { ...base, modelId: model.id } : null;
  if (asset.hasAlpha) return <p className={css.note}>The background is already gone. This version is used on offer and closing shots, on your brand colour.</p>;
  const ways: { id: Way; name: string; about: string }[] = [
    { id: 'plain', name: 'Plain backdrop', about: 'For pictures on white or one colour. Free, works here.' },
    { id: 'click', name: 'Click what to keep', about: 'For everything else. Free, works here.' },
    { id: 'ai', name: 'By an AI service', about: 'Hair, glass and messy backgrounds. One press.' },
  ];
  return (
    <>
      <div className={css.choices} role="radiogroup" aria-label="How to clear the background">
        {ways.map((w) => <button key={w.id} type="button" role="radio" aria-checked={way === w.id} onClick={() => change(w.id)}><strong>{w.name}</strong><span>{w.about}</span></button>)}
      </div>
      {way === 'plain' && <Row label="How much to take" title="Higher takes more of the backdrop, and may take light parts of the product with it"><SliderNumber label="How much to take" min={flat?.min ?? 0} max={flat?.max ?? 1} step={flat?.step ?? 0.05} digits={2} value={tolerance} onChange={setTolerance} /></Row>}
      {way === 'click' && (
        <div className={css.note}>
          <p>Click on the product in the picture. Hold Alt, or use the right button, to click on what should go.</p>
          {points && <Button size="sm" variant="ghost" icon={<X size={13} />} onClick={() => onPoints('')}>Start again</Button>}
        </div>
      )}
      {way === 'ai' && (ready ? <Row label="Model"><ModelSelect capability="remove-background" value={model?.id ?? null} onChange={setModel} /></Row> : <NeedsKey capability="remove-background">The two ways above are free.</NeedsKey>)}
      <MakeButton block request={request} why={way === 'click' && !points ? 'Click on the product first' : undefined} onMade={onMade}>Clear the background</MakeButton>
    </>
  );
}

const SHAPES = [{ value: '9:16', label: '9:16' }, { value: '4:5', label: '4:5' }, { value: '1:1', label: '1:1' }];

function Ideas({ ideas, value, onChange }: { ideas: SceneIdea[]; value: SceneIdea; onChange: (idea: SceneIdea) => void }) {
  return <div className={css.ideas}>{ideas.map((idea) => <button key={idea.name} type="button" aria-pressed={idea.name === value.name} onClick={() => onChange(idea)}>{idea.name}</button>)}</div>;
}

function Scene({ asset, onMade }: { asset: Asset; onMade: (made: Made) => void }) {
  const ad = useAd();
  const brand = useProject((p) => p.brand);
  const facts = factsFor(ad);
  const ideas = useMemo(() => sceneIdeas(facts, brand), [facts, brand]);
  const [idea, setIdea] = useState(ideas[0]!);
  const [aspect, setAspect] = useState('9:16');
  const [modelId, setModel] = useState<string | null>(null);
  const model = useModel('edit-image', modelId);
  if (!model) return <NeedsKey capability="edit-image">New scenes need a picture model.</NeedsKey>;
  const others = ad.product.imageAssetIds.filter((id) => id !== asset.id);
  return (
    <>
      <Ideas ideas={ideas} value={idea} onChange={setIdea} />
      <TextArea rows={5} aria-label="The scene" value={idea.prompt} onChange={(e) => setIdea({ name: 'My own scene', prompt: e.target.value })} onKeyDown={(e) => e.stopPropagation()} />
      <Row label="Shape"><Segmented label="Shape" value={aspect} options={SHAPES} onChange={setAspect} /></Row>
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
