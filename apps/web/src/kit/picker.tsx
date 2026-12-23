import type { Asset, AssetKind, AssetRole, FreeSound } from '@cutroom/core';
import { Check, FolderOpen, Plus, Search, Upload, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import { clock, cx, plural } from '../lib/format';
import { bring, type SoundUse } from '../sounds/free';
import { FreeSounds } from '../sounds/FreeSounds';
import { showError } from '../state/app';
import { DOCS } from '../lib/docs';
import { useProject } from '../state/project';
import { pickAndImport, PICTURE_TYPES, reportImport } from '../state/uploads';
import { Button, Dialog, Empty, IconButton, Input, Segmented } from '../ui';
import { useDrop } from './drop';
import css from './kit.module.css';
import { PlayAsset } from './PlayAsset';
import { Thumb } from './Thumb';

const ACCEPT: Partial<Record<AssetKind, string>> = { video: 'video/*,.mkv,.mov,.mxf,.avi,.webm', audio: 'audio/*', image: PICTURE_TYPES, lut: '.cube', font: '.ttf,.otf,.woff2', document: DOCS };
const PLURAL: Record<AssetKind, string> = { video: 'Videos', audio: 'Sounds', image: 'Pictures', lut: 'Colour tables', font: 'Fonts', document: 'Documents' };
const accept = (kinds: AssetKind[]) => kinds.map((k) => ACCEPT[k]).join(',');

export interface PickOptions {
  title: string;
  about?: string;
  kinds: AssetKind[];
  multiple?: boolean;
  /** Given to files uploaded from here. What has it already is offered first. */
  role?: AssetRole;
  /** Leaves out media that cannot work, e.g. videos without sound. */
  fits?: (asset: Asset) => boolean;
  /** Music and sounds can come from the web too. Which of both is shown first. */
  from?: 'library' | 'web';
}

const usePicker = create<{ open: (PickOptions & { answer: (ids: string[]) => void }) | null }>(() => ({ open: null }));

/** Lets the person choose from the library or upload something new. Resolves with nothing when they close it. */
export function pickAssets(options: PickOptions): Promise<string[]> {
  return new Promise((resolve) => {
    usePicker.getState().open?.answer([]);
    usePicker.setState({ open: { ...options, answer: (ids) => { usePicker.setState({ open: null }); resolve(ids); } } });
  });
}

export const pickAsset = async (options: Omit<PickOptions, 'multiple'>): Promise<string | null> => (await pickAssets(options))[0] ?? null;

/** What was filed as something else comes last: seven takes of a voice are hardly ever the music somebody looks for. */
const fitsRole = (asset: Asset, role: AssetRole | undefined): number => (!role || asset.role === role ? 0 : asset.role ? 2 : 1);

export function AssetPicker() {
  const open = usePicker((s) => s.open);
  return open ? <PickerDialog key={open.title} {...open} /> : null;
}

function PickerDialog({ title, about, kinds, multiple, role, fits, from = 'library', answer }: PickOptions & { answer: (ids: string[]) => void }) {
  const assets = useProject((p) => p.assets);
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<AssetKind | 'all'>('all');
  const [chosen, setChosen] = useState<string[]>([]);
  const free = !multiple && kinds.every((k) => k === 'audio') && (role === 'music' || role === 'sfx') ? role : null;
  const [place, setPlace] = useState(free ? from : 'library');
  const all = useMemo(() => Object.values(assets).filter((a) => kinds.includes(a.kind) && a.status !== 'error' && (!fits || fits(a))).sort((a, b) => fitsRole(a, role) - fitsRole(b, role) || b.createdAt - a.createdAt), [assets, kinds, fits, role]);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = all.filter((a) => (kind === 'all' || a.kind === kind) && words.every((w) => `${a.name} ${a.tags.join(' ')} ${a.description ?? ''} ${a.role ?? ''}`.toLowerCase().includes(w)));
  const take = (ids: string[]) => (multiple ? setChosen((c) => [...c, ...ids.filter((id) => !c.includes(id))]) : ids[0] && answer([ids[0]]));
  const { over, target } = useDrop({ kinds, onAssets: take, ...(role ? { role } : {}) });
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => { open.current = false; };
  }, []);
  const fetchFree = (sound: FreeSound, use: SoundUse) => void bring(sound, use).then(({ id }) => open.current && answer([id]), (error) => showError(error, `"${sound.title}" could not be fetched.`));
  const upload = (folder: boolean) => pickAndImport({ accept: accept(kinds), multiple: !!multiple || folder, folder, ...(role ? { role } : {}) }).then((made) => made.length && take(made.map((a) => a.id))).catch(reportImport);

  const library = (
    <>
      <div className={css.pickerHead}>
        <div className={css.search}><Search size={14} /><Input placeholder="Search by name, tag or what is in it" aria-label="Search the library" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus /></div>
        {kinds.length > 1 && <Segmented label="Kind" value={kind} onChange={setKind} options={[{ value: 'all', label: 'All' }, ...kinds.map((k) => ({ value: k, label: PLURAL[k] }))]} />}
      </div>
      <div className={cx(css.pickerGrid, over && css.over)} {...target}>
        {shown.map((asset) => {
          const on = chosen.includes(asset.id);
          return (
            <span key={asset.id} className={css.cardBox}>
              <button type="button" className={css.card} data-on={on || undefined} disabled={asset.status === 'offline'} onClick={() => (on ? setChosen(chosen.filter((id) => id !== asset.id)) : take([asset.id]))}>
                <Thumb asset={asset} className={css.cardThumb}>{on && <i className={css.tick}><Check size={12} strokeWidth={3} /></i>}</Thumb>
                <span title={asset.name}>{asset.name}</span>
              </button>
              {asset.kind === 'audio' && asset.status === 'ready' && <span className={css.cardPlay}><PlayAsset asset={asset} /></span>}
            </span>
          );
        })}
        {!shown.length && (
          <Empty icon={<Upload size={22} />} title={all.length ? 'Nothing matches.' : `No ${kinds.map((k) => PLURAL[k].toLowerCase()).join(' or ')} here yet.`}>
            {all.length ? 'Try fewer words.' : 'Drop files here, or upload them below.'}
          </Empty>
        )}
      </div>
    </>
  );
  return (
    <Dialog
      open
      onClose={() => answer([])}
      title={title}
      about={about}
      width={760}
      footer={
        <>
          <Button icon={<Upload size={14} />} onClick={() => void upload(false)}>Upload</Button>
          {multiple && <Button icon={<FolderOpen size={14} />} onClick={() => void upload(true)}>Upload a folder</Button>}
          <span className={css.push} />
          <Button variant="ghost" onClick={() => answer([])}>Cancel</Button>
          {multiple && <Button variant="primary" disabled={!chosen.length} onClick={() => answer(chosen)}>{chosen.length ? `Use ${plural(chosen.length, 'file')}` : 'Use'}</Button>}
        </>
      }
    >
      {free && <div className={css.pickerHead}><Segmented label="Where from" value={place} onChange={setPlace} options={[{ value: 'library', label: 'Your library' }, { value: 'web', label: free === 'music' ? 'Free music from the web' : 'Free sounds from the web' }]} /></div>}
      {free && place === 'web' ? <div className={css.pickerFree}><FreeSounds use={free} label="Use it" spelled onTake={(sound) => fetchFree(sound, free)} /></div> : library}
    </Dialog>
  );
}

interface SlotProps {
  /** What it is for: "First frame", "Voice". */
  label: string;
  kinds: AssetKind[];
  role?: AssetRole;
  fits?: (asset: Asset) => boolean;
  /** Shown while empty. */
  hint?: string | undefined;
}

/** One piece of media in a form: shows it, and takes a click or a drop to change it. One that is `needed` can only be exchanged. */
export function AssetSlot({ value, onChange, label, kinds, role, fits, hint, needed }: SlotProps & { value: string | null; needed?: boolean; onChange: (assetId: string | null) => void }) {
  const asset = useProject((p) => (value ? p.assets[value] : undefined));
  const { over, target } = useDrop({ kinds, onAssets: (ids) => ids[0] && onChange(ids[0]), ...(role ? { role } : {}) });
  const choose = () => void pickAsset({ title: label, kinds, ...(role ? { role } : {}), ...(fits ? { fits } : {}) }).then((id) => id && onChange(id));
  return (
    <div className={cx(css.slot, over && css.over)} data-empty={!asset || undefined} {...target}>
      <button type="button" onClick={choose} aria-label={asset ? `${label}: ${asset.name}. Change` : `${label}: choose`}>
        {asset ? <Thumb asset={asset} className={css.slotThumb} badge={false} scrub={false} /> : <i><Plus size={15} /></i>}
        <span>
          <b>{asset ? asset.name : label}</b>
          <small>{asset ? [label, asset.duration > 0 && clock(asset.duration)].filter(Boolean).join(' · ') : (hint ?? 'Click to choose, or drop a file')}</small>
        </span>
      </button>
      {asset && !needed && <IconButton label={`Remove ${label.toLowerCase()}`} size="sm" icon={<X size={13} />} onClick={() => onChange(null)} />}
    </div>
  );
}

/** Several pieces of media in a form, in order. */
export function AssetRow({ value, onChange, label, kinds, role, fits, hint, max = 40 }: SlotProps & { value: string[]; onChange: (assetIds: string[]) => void; max?: number }) {
  const assets = useProject((p) => p.assets);
  const add = (ids: string[]) => onChange([...new Set([...value, ...ids])].slice(0, max));
  const { over, target } = useDrop({ kinds, onAssets: add, ...(role ? { role } : {}) });
  const choose = () => void pickAssets({ title: label, kinds, multiple: true, ...(role ? { role } : {}), ...(fits ? { fits } : {}) }).then((ids) => ids.length && add(ids));
  // Media can be deleted from the library while it is still listed here.
  const known = value.filter((id) => assets[id]);
  return (
    <div className={cx(css.row, over && css.over)} role="group" aria-label={label} {...target}>
      {known.map((id) => (
        <span key={id} className={css.rowItem} title={assets[id]!.name}>
          <Thumb asset={assets[id]} className={css.rowThumb} scrub={false} badge={false} fit="contain" />
          <button type="button" aria-label={`Remove ${assets[id]!.name}`} onClick={() => onChange(value.filter((other) => other !== id))}><X size={11} strokeWidth={2.6} /></button>
        </span>
      ))}
      {known.length < max && (
        <button type="button" className={css.rowAdd} onClick={choose} aria-label={`Add to ${label.toLowerCase()}`}>
          <Plus size={16} />
          {!known.length && <span>{hint ?? 'Click to choose, or drop files'}</span>}
        </button>
      )}
    </div>
  );
}
