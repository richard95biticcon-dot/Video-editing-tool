import type { Asset, StockItem } from '@cutroom/core';
import { SHOTS } from '@cutroom/core/marketing';
import { Clapperboard, Columns2, ImagePlus, LibraryBig, RotateCcw, Search, Type, Video, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { make, useModels, type MakeRequest } from '../../../ai/generate';
import { MakeButton, ModelSelect, NeedsKey, pickAsset, PresenterPicker, Thumb, useDrop, useModel, type Settings } from '../../../kit';
import { api, type ApiFailure } from '../../../lib/api';
import { clock, cx } from '../../../lib/format';
import { showError } from '../../../state/app';
import { endLive, getProject, importAssets, liveEdit, useProject, useProjectStore } from '../../../state/project';
import { openGenerate } from '../../../state/view';
import { takesKnown } from '../../../takes/entries';
import { openTakesOf } from '../../../takes/store';
import { Button, IconButton, Input, Row, Segmented, Select, SliderNumber, Spinner, Tip, Toggle } from '../../../ui';
import { matchFootage, sourceOf } from '../craft/match';
import { EditText, typing } from '../parts/EditText';
import { factsFor, useAd } from '../state';
import { dismissFailure, follow, givePicture, setCard, useWaiting, type Card } from './card';
import { chooseTake, filmCards, isFilmed, setSpoken } from './film';
import { useRecorded } from './recorded';
import { pictureRequest, videoRequest, type Wish } from './requests';
import { TakeList } from './TakeList';
import css from './media.module.css';

type Way = 'own' | 'stock' | 'image' | 'video' | 'presenter';

/** Everything that can become the picture of one card, with what is there already first. */
export function ShotPicker({ card, aspect }: { card: Card; aspect: string }) {
  const assets = useProject((p) => p.assets);
  const [way, setWay] = useState<Way>('own');
  const asset = card.assetId ? assets[card.assetId] : undefined;
  const { over, target } = useDrop({ kinds: ['video', 'image'], onAssets: (ids) => ids[0] && givePicture(card, ids[0], 0, sourceOf(getProject().assets[ids[0]]!)) });
  const words = typing(`visual ${card.id}`, (visual) => [card.scriptId ? { name: 'set_beat', input: { scriptId: card.scriptId, beatId: card.id, visual } } : { name: 'set_hook', input: { hookId: card.id, visual } }]);
  return (
    <div className={cx(css.picker, over && css.over)} {...target}>
      <TakeList card={card} as="shot" />
      <label className={css.visual}>
        <span>What we see</span>
        <EditText label="What we see" value={card.visual} placeholder="An egg slides across the pan and off the edge" {...words} />
      </label>
      <Row label="Kind of shot" title="Gives AI pictures their lens and light, and tells whoever films it what to do">
        <Select label="Kind of shot" value={card.shotId} placeholder="Any" options={SHOTS.map((s) => ({ value: s.id, label: s.name, about: s.description }))} onChange={(shotId) => setCard(card, { shotId })} />
      </Row>
      {asset && <Current card={card} asset={asset} />}
      <Trouble card={card} />
      <Segmented label="Where the picture comes from" className={css.ways} value={way} onChange={setWay} options={[
        { value: 'own', label: 'Yours', title: 'Your footage and product pictures' }, { value: 'stock', label: 'Stock' }, { value: 'image', label: 'AI still', title: 'A generated picture' }, { value: 'video', label: 'AI video', title: 'A generated moving shot' }, { value: 'presenter', label: 'Presenter', title: 'A computer-made person who speaks the line' },
      ]} />
      {way === 'own' && <Own card={card} />}
      {way === 'stock' && <Stock card={card} aspect={aspect} />}
      {way === 'image' && <Generate card={card} aspect={aspect} kind="image" />}
      {way === 'video' && <Generate card={card} aspect={aspect} kind="video" />}
      {way === 'presenter' && <PresenterShot card={card} aspect={aspect} />}
    </div>
  );
}

function Current({ card, asset }: { card: Card; asset: Asset }) {
  const most = Math.max(0, asset.duration - Math.min(asset.duration, 0.5));
  const spoken = isFilmed(card);
  const takes = takesKnown(asset);
  // What was filmed for this card brings its own voice.
  const put = (take: Asset) => (take.filmedFor === card.id ? chooseTake(card, take) : givePicture(card, take.id, 0, sourceOf(take)));
  const set = (change: { sourceIn: number } | { sourceOut: number }) => liveEdit(`${Object.keys(change)[0]} ${card.id}`, [card.scriptId ? { name: 'set_beat', input: { scriptId: card.scriptId, beatId: card.id, ...change } } : { name: 'set_hook', input: { hookId: card.id, ...change } }]);
  return (
    <>
      <div className={css.current}>
        <Thumb asset={asset} at={card.sourceIn} badge={false} className={css.currentThumb} />
        <div>
          <b title={asset.name}>{asset.name}</b>
          {asset.kind === 'video' && asset.duration > 0
            ? <Row label="Start at"><SliderNumber label="Start at" min={0} max={most} step={0.1} digits={1} unit="s" value={card.sourceIn} onChange={(sourceIn) => set({ sourceIn })} onDone={endLive} /></Row>
            : <small>{asset.kind === 'image' ? 'A still. It gets a slow camera move.' : ''}</small>}
          {spoken && <Row label="End at"><SliderNumber label="End at" min={Math.min(most, card.sourceIn + 0.5)} max={asset.duration} step={0.1} digits={1} unit="s" value={card.sourceOut ?? asset.duration} onChange={(sourceOut) => set({ sourceOut })} onDone={endLive} /></Row>}
        </div>
        <IconButton size="sm" label="Take the picture off" icon={<X size={13} />} onClick={() => setCard(card, { assetId: null, sourceIn: 0 })} />
      </div>
      {takes > 1 && <Button size="sm" icon={<Columns2 size={13} />} title="Side by side, playing together. The one you keep goes onto this card." onClick={() => openTakesOf(asset, null, { name: 'the card', assetId: asset.id, put })}>Compare {takes} takes</Button>}
      {asset.kind === 'video' && asset.hasAudio && asset.duration > 0 && card.vo.trim() && <Toggle label="The line is spoken in this shot" about="It keeps its sound and gets captions, and no voice is laid over it." checked={spoken} onChange={(on) => setSpoken(card, asset, on)} />}
    </>
  );
}

/** What is still being made, or why it was not. */
export function Trouble({ card, small }: { card: Card; small?: boolean }) {
  const waiting = useWaiting(card);
  const [busy, setBusy] = useState(false);
  if (!waiting) return null;
  const { job, failed } = waiting;
  if (!failed) return <p className={css.making}><Spinner size={12} /><span>{small ? 'Making it' : `Making "${job.title}"`}</span>{job.progress !== null && job.progress > 0 && <em>{Math.round(job.progress * 100)}%</em>}</p>;
  const { modelId, capability, prompt, inputs, params, name, role, tags } = job.request as Partial<MakeRequest>;
  const again = () => {
    if (!capability) return;
    setBusy(true);
    make({ capability, ...(modelId ? { modelId } : {}), ...(prompt ? { prompt } : {}), ...(inputs ? { inputs } : {}), ...(params ? { params } : {}), ...(name ? { name } : {}), ...(role ? { role } : {}), ...(tags ? { tags } : {}) }, { quiet: true })
      .then((made) => made && follow(card.id, made, capability === 'voiceover' ? 'voice' : (card.source ?? 'ai-image')))
      .catch(showError).finally(() => setBusy(false));
  };
  return (
    <div className={css.failed} role="alert">
      <p><b>{job.status === 'cancelled' ? 'Stopped.' : (job.error?.message ?? 'This did not work.')}</b> {!small && job.error?.hint}</p>
      <Button size="sm" busy={busy} icon={<RotateCcw size={13} />} onClick={again}>Try again</Button>
      <IconButton size="sm" label="Dismiss" icon={<X size={13} />} onClick={() => dismissFailure(card)} />
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// The person's own

function Own({ card }: { card: Card }) {
  const assets = useProject((p) => p.assets);
  const transcripts = useProjectStore((s) => s.transcripts);
  // A recording of the line itself is on the list of takes, where it brings its sound.
  const takes = useRecorded(card).get(card.id);
  const matches = useMemo(() => matchFootage({ role: card.role, visual: card.visual, vo: card.vo, shotId: card.shotId, seconds: card.seconds }, { assets }, transcripts).filter((m) => !takes?.some((t) => t.assetId === m.asset.id) && (m.asset.id !== card.assetId || Math.abs(m.sourceIn - card.sourceIn) > 0.5)).slice(0, 6), [assets, transcripts, takes, card.visual, card.vo, card.shotId, card.assetId, card.sourceIn]);
  const choose = () => void pickAsset({ title: `Picture for "${card.name}"`, about: card.visual, kinds: ['video', 'image'] }).then((id) => id && givePicture(card, id, 0, sourceOf(getProject().assets[id]!)));
  return (
    <>
      {matches.length > 0 && (
        <div className={css.matches}>
          {matches.map((m) => (
            <button key={`${m.asset.id} ${m.sourceIn}`} type="button" onClick={() => givePicture(card, m.asset.id, m.sourceIn, sourceOf(m.asset))} aria-label={`Use ${m.asset.name}`} title={m.asset.name}>
              <Thumb asset={m.asset} at={m.sourceIn} badge={false} className={css.matchThumb}>{m.sourceIn > 0 && <small>{clock(m.sourceIn)}</small>}</Thumb>
              <span>{m.reason}</span>
            </button>
          ))}
        </div>
      )}
      {!matches.length && <p className={css.quiet}>Nothing in the library looks like this. Names and tags such as "egg slides off" help it to be found.</p>}
      <div className={css.actions}>
        <Tip label="With the camera of this computer, and the line in front of you"><Button size="sm" icon={<Clapperboard size={13} />} onClick={() => void filmCards([card])}>Film it</Button></Tip>
        <Button size="sm" icon={<LibraryBig size={13} />} onClick={choose}>Library or upload</Button>
        {card.scriptId && <Tip label="Words on a plain card in your brand colour"><Button size="sm" variant={card.source === 'text' ? 'outline' : 'ghost'} icon={<Type size={13} />} onClick={() => setCard(card, { source: 'text', assetId: null, sourceIn: 0, jobId: null })}>Text card</Button></Tip>}
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Stock

/** Two or three words out of a sentence are what a stock library understands. */
const searchFor = (card: Card): string => SHOTS.find((s) => s.id === card.shotId)?.stock[0] ?? card.visual.split(/[,.]/)[0]!.split(/\s+/).slice(0, 4).join(' ');

function Stock({ card, aspect }: { card: Card; aspect: string }) {
  const [query, setQuery] = useState(() => searchFor(card));
  const [found, setFound] = useState<{ items: StockItem[]; more: boolean; page: number } | null>(null);
  const [error, setError] = useState<ApiFailure | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const round = useRef(0);
  const search = (page = 1) => {
    if (!query.trim()) return;
    const turn = ++round.current;
    setBusy('search');
    setError(null);
    api.stock(query.trim(), 'video', aspect, page).then(
      (r) => turn === round.current && setFound((old) => ({ ...r, items: page > 1 ? [...(old?.items ?? []), ...r.items] : r.items })),
      (e: ApiFailure) => turn === round.current && setError(e),
    ).finally(() => turn === round.current && setBusy(null));
  };
  useEffect(() => search(), []);
  const take = async (item: StockItem) => {
    setBusy(item.id);
    try {
      const result = await api.importStock(getProject().id, item);
      importAssets(result.assets, result.bins);
      if (result.assets[0]) givePicture(card, result.assets[0].id, 0, 'stock');
    } catch (e) {
      showError(e);
    } finally {
      setBusy(null);
    }
  };
  return (
    <>
      <form className={css.search} onSubmit={(e) => { e.preventDefault(); search(); }}>
        <Input value={query} aria-label="Search stock video" placeholder="frying egg close up" onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
        <Button type="submit" busy={busy === 'search'} icon={<Search size={13} />}>Search</Button>
      </form>
      {error && <p className={css.quiet}>{error.message} {error.hint} {error.code === 'no_key' && <button type="button" onClick={() => showError(error)}>Add a key</button>}</p>}
      {found && !found.items.length && <p className={css.quiet}>Nothing found. Two or three plain words work best.</p>}
      {!!found?.items.length && (
        <div className={css.stock}>
          {found.items.map((item) => (
            <button key={item.id} type="button" aria-label={`Use "${item.title}" by ${item.author}`} title={`${item.title}, ${item.author}`} disabled={!!busy} onClick={() => void take(item)}>
              <img src={item.previewUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />
              {busy === item.id ? <span><Spinner /></span> : item.duration > 0 && <small>{clock(item.duration)}</small>}
            </button>
          ))}
        </div>
      )}
      {found?.more && <Button size="sm" variant="ghost" busy={busy === 'search'} onClick={() => search(found.page + 1)}>More</Button>}
      <p className={css.quiet}>Good for ordinary scenes. Never let a stock face stand in for a customer.</p>
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Made by AI

function Generate({ card, aspect, kind }: { card: Card; aspect: string; kind: 'image' | 'video' }) {
  const ad = useAd();
  const assets = useProject((p) => p.assets);
  const [modelId, setModel] = useState<string | null>(null);
  const [seconds, setSeconds] = useState<number | null>(null);
  const facts = factsFor(ad);
  const wish: Wish = { name: `${card.name}: ${card.visual}`, visual: card.visual, shotId: card.shotId, aspect, seconds: seconds ?? card.seconds };
  const plain = card.visual.trim() ? (kind === 'image' ? pictureRequest(wish, ad, facts, assets) : videoRequest(wish, ad, facts, assets, card.assetId)) : null;
  const capability = plain?.capability ?? (kind === 'image' ? 'text-to-image' : 'text-to-video');
  const model = useModel(capability, modelId);
  const length = model?.params.find((p) => p.key === 'seconds');
  const others = useModels(capability);
  if (!model) return <NeedsKey capability={capability}>{kind === 'image' ? 'AI pictures need a key.' : 'AI video needs a key.'}</NeedsKey>;
  const fits = (value: number) => Math.min(length?.max ?? value, Math.max(length?.min ?? value, Math.ceil(value)));
  const request = plain && { ...plain, modelId: model.id, params: { ...plain.params, ...(kind === 'video' && length ? { seconds: fits(seconds ?? card.seconds) } : {}) } };
  const from = capability === 'image-to-video' ? 'Moves the picture that is on the card now.' : capability === 'edit-image' ? 'Uses your product pictures, so it is really your product.' : 'Made from the words above alone.';
  return (
    <>
      <p className={css.quiet}>{from}</p>
      {others.length > 1 && <Row label="Model"><ModelSelect capability={capability} value={model.id} onChange={setModel} /></Row>}
      {kind === 'video' && length && <Row label="Length"><SliderNumber label="Length" min={length.min ?? 3} max={length.max ?? 10} step={1} unit="s" value={fits(seconds ?? card.seconds)} onChange={setSeconds} /></Row>}
      <div className={css.actions}>
        <MakeButton request={request} why={plain ? undefined : 'Describe what we see first'} onMade={(made) => follow(card.id, made, kind === 'image' ? 'ai-image' : 'ai-video')}>{kind === 'image' ? 'Make the picture' : card.assetId && capability === 'image-to-video' ? 'Make it move' : 'Make the video'}</MakeButton>
        {request && <Tip label="Opens the full form with everything this model can do"><Button size="sm" variant="ghost" icon={kind === 'image' ? <ImagePlus size={13} /> : <Video size={13} />} onClick={() => openGenerate({ capability, ...(request.prompt ? { prompt: request.prompt } : {}), ...(request.inputs ? { inputs: request.inputs } : {}), ...(request.params ? { params: request.params as Settings } : {}) })}>All settings</Button></Tip>}
      </div>
      <p className={css.quiet}>{kind === 'image' ? 'Look closely at the product before you use it. A changed label or shape counts as a false claim.' : 'For places, textures and metaphors. Never for customers, doctors or results: that is a fake testimonial.'}</p>
    </>
  );
}

function PresenterShot({ card, aspect }: { card: Card; aspect: string }) {
  const [who, setWho] = useState('');
  const assets = useProject((p) => p.assets);
  const model = useModel('avatar', null);
  if (!model) return <NeedsKey capability="avatar">A presenter can say this line for you.</NeedsKey>;
  const voice = card.voAssetId && assets[card.voAssetId]?.status === 'ready' ? card.voAssetId : null;
  const request: MakeRequest | null = card.vo.trim() && who ? { capability: 'avatar', name: `${card.name}, presenter`, prompt: card.vo, role: 'talking-head', tags: ['ad'], params: { aspect, avatarId: who }, ...(voice ? { inputs: { audio: voice } } : {}) } : null;
  return (
    <>
      <Row label="Presenter"><PresenterPicker value={who} onChange={(p) => setWho(p.id)} /></Row>
      <div className={css.actions}><MakeButton request={request} why={!card.vo.trim() ? 'There is nothing to say yet' : !who ? 'Choose a presenter first' : undefined} onMade={(made) => follow(card.id, made, 'avatar')}>Let them say it</MakeButton></div>
      <p className={css.quiet}>{voice ? 'They speak with the voice you made for this line. ' : ''}They can explain. They cannot say they bought or used it, because nobody did. The ad has to be marked as made with AI.</p>
    </>
  );
}

