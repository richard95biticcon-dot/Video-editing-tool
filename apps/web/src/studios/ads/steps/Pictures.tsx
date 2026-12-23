import { isMadeByAi, withoutTwins, type Asset, type AssetKind } from '@cutroom/core';
import { Film, FolderOpen, ImagePlus, Images, LibraryBig, Star, Trash2, Upload } from 'lucide-react';
import { useState } from 'react';
import { pickAssets, Thumb, useDrop } from '../../../kit';
import { openCasting } from '../../../casting/open';
import { cx, plural } from '../../../lib/format';
import { toast } from '../../../state/app';
import { getProject, run, useProject } from '../../../state/project';
import { MEDIA_TYPES, pickAndImport, reportImport } from '../../../state/uploads';
import { showInLibrary } from '../../../state/view';
import { Button, IconButton, Menu, RightClick, type MenuEntry } from '../../../ui';
import { productPictures } from '../media/requests';
import { useSpeaking } from '../media/speaking';
import { addPictures, sortIn } from '../reading';
import { getAd, goTo, useAd, useDoing } from '../state';
import { PictureDialog, type PictureTab } from './PictureDialog';
import css from './product.module.css';

/** What may be brought to the product. Everything finds its place, see `sortIn`. */
export const EVERYTHING: AssetKind[] = ['image', 'video', 'audio', 'document'];

export const remove = (id: string): void => void run('set_product', { imageAssetIds: getAd().product.imageAssetIds.filter((x) => x !== id) });
export const makeMain = (id: string): void => void run('set_product', { imageAssetIds: [id, ...getAd().product.imageAssetIds.filter((x) => x !== id)] });

/** Somebody with this picture of the product, and the others that show it. Whoever it is speaks on the storyboard from then on. */
async function cast(id: string): Promise<void> {
  const person = await openCasting({ products: [id, ...productPictures(getAd(), getProject().assets).filter((x) => x !== id)] });
  if (!person) return;
  useSpeaking.setState({ speaker: { kind: 'picture', id: person.id } });
  toast('They are in your library now.', { tone: 'ai', detail: 'On the storyboard, "Presenter" lets them say your lines.', action: { label: 'To the storyboard', run: () => goTo('storyboard') } });
}

/** The pictures of the product, and the footage the ads can use. */
export function Pictures() {
  const { product } = useAd();
  const assets = useProject((p) => p.assets);
  const fetching = useDoing((s) => s.pictures);
  const [open, setOpen] = useState<{ id: string; tab: PictureTab } | null>(null);
  const pictureDrop = useDrop({ kinds: EVERYTHING, onAssets: sortIn });
  const footageDrop = useDrop({ kinds: EVERYTHING, onAssets: sortIn });
  const pictures = product.imageAssetIds.flatMap((id) => (assets[id]?.kind === 'image' ? [assets[id]] : []));
  const once = withoutTwins(pictures);
  const footage = Object.values(assets).filter((a) => a.kind === 'video' && a.role !== 'export' && a.status !== 'error');
  const upload = (folder: boolean) => void pickAndImport({ folder, multiple: true, accept: MEDIA_TYPES }).then((made) => made.length && sortIn(made.map((a) => a.id)), reportImport);
  const choose = () => void pickAssets({ title: 'Pictures of the product', about: 'Offer and closing shots take one without a background, or else the first.', kinds: ['image'], multiple: true, role: 'product' }).then((ids) => ids.length && addPictures(ids));
  const entries = (asset: Asset, at: number): MenuEntry[] => [
    { label: 'Clear the background', run: () => setOpen({ id: asset.id, tab: 'cut' }) },
    { label: 'Put it in a new scene', tone: 'ai', run: () => setOpen({ id: asset.id, tab: 'scene' }) },
    { label: 'Show it from another side', tone: 'ai', run: () => setOpen({ id: asset.id, tab: 'side' }) },
    { label: 'Put it into somebody\'s hands', tone: 'ai', run: () => cast(asset.id) },
    'line',
    at > 0 && { label: 'Make it the main picture', icon: <Star size={14} />, run: () => makeMain(asset.id) },
    { label: 'Show in the library', icon: <LibraryBig size={14} />, run: () => showInLibrary(asset.id) },
    { label: 'Take it out of the product', icon: <Trash2 size={14} />, tone: 'danger', run: () => remove(asset.id) },
  ];
  return (
    <>
      <section className={cx(css.box, pictureDrop.over && css.over)} {...pictureDrop.target}>
        <header>
          <h3>Pictures of the product</h3>
          <Menu align="end" trigger={<IconButton size="sm" label="Add pictures" icon={<ImagePlus size={14} />} />} entries={[
            { label: 'Upload pictures', icon: <Upload size={14} />, run: () => upload(false) },
            { label: 'Upload a folder', icon: <FolderOpen size={14} />, run: () => upload(true) },
            { label: 'Choose from the library', icon: <LibraryBig size={14} />, run: choose },
          ]} />
        </header>
        {pictures.length > 0 || fetching ? (
          <div className={css.gallery}>
            {pictures.map((asset, i) => (
              <RightClick key={asset.id} entries={() => entries(asset, i)}>
                <button type="button" onClick={() => setOpen({ id: asset.id, tab: 'cut' })} aria-label={`${asset.name}: open`} title={asset.name}>
                  <Thumb asset={asset} fit="contain" badge={false} className={css.picture}>
                    {i === 0 && <small>Main</small>}
                    {isMadeByAi(asset) && <small data-ai>AI</small>}
                  </Thumb>
                </button>
              </RightClick>
            ))}
            {fetching && <span className={css.waiting} />}
          </div>
        ) : (
          <button type="button" className={css.dropHere} onClick={() => upload(false)}>
            <Images size={18} />
            <span>Drop photos here, or choose them. A clean picture of the product is the one thing every ad needs.</span>
          </button>
        )}
        {once.length < pictures.length && (
          <p className={css.twins}>
            {pictures.length - once.length === 1 ? 'One photo is in here twice.' : `${pictures.length - once.length} photos are in here twice.`}
            <Button size="sm" variant="ghost" title="The smaller ones stay in the library" onClick={() => run('set_product', { imageAssetIds: once.map((a) => a.id) })}>Keep the larger {pictures.length - once.length === 1 ? 'one' : 'ones'}</Button>
          </p>
        )}
        {pictures[0] && (
          <div className={css.pictureActions}>
            <Button size="sm" onClick={() => setOpen({ id: pictures[0]!.id, tab: 'cut' })}>Clear background</Button>
            <Button size="sm" variant="aiSoft" onClick={() => setOpen({ id: pictures[0]!.id, tab: 'scene' })}>New scene</Button>
            <Button size="sm" variant="aiSoft" onClick={() => setOpen({ id: pictures[0]!.id, tab: 'side' })}>Other side</Button>
            <Button size="sm" variant="aiSoft" onClick={() => cast(pictures[0]!.id)}>With a person</Button>
          </div>
        )}
      </section>
      <section className={cx(css.box, footageDrop.over && css.over)} {...footageDrop.target}>
        <header>
          <h3>Footage</h3>
          <Menu align="end" trigger={<IconButton size="sm" label="Add footage" icon={<Film size={14} />} />} entries={[
            { label: 'Upload footage', icon: <Upload size={14} />, run: () => upload(false) },
            { label: 'Upload a folder', icon: <FolderOpen size={14} />, run: () => upload(true) },
          ]} />
        </header>
        {footage.length ? (
          <>
            <div className={css.reel}>{footage.slice(0, 6).map((a) => <button key={a.id} type="button" title={a.name} aria-label={`${a.name}: show in the library`} onClick={() => showInLibrary(a.id)}><Thumb asset={a} badge={false} className={css.picture} /></button>)}</div>
            <p>{plural(footage.length, 'video')} in the library. The storyboard picks from them by name, tags and what is said, so names like "egg slides off" help.</p>
          </>
        ) : <p>Nothing yet. Phone clips of someone using it do more for an ad than anything else.</p>}
      </section>
      {open && <PictureDialog key={open.id} assetId={open.id} tab={open.tab} onChange={(id, from) => setOpen((o) => (o?.id === from ? { ...o, id } : o))} onClose={() => setOpen(null)} />}
    </>
  );
}
