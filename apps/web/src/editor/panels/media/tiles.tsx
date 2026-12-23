/** One file and one folder of the library, as a picture or as a line. */
import { isFootage, isMadeByAi, type Asset, type Bin, type SavedSearch } from '@cutroom/core';
import { BookOpenText, Clock3, Folder, FolderSearch, Play, Plus, Sparkles, Star } from 'lucide-react';
import { memo, type DragEvent, type MouseEvent, type PointerEvent } from 'react';
import { openDocument } from '../../../documents/store';
import { Thumb } from '../../../kit';
import { endDrag, startDrag } from '../../../lib/drag';
import { ago, bytes, clock, moment, plural } from '../../../lib/format';
import { getProject } from '../../../state/project';
import { Input, Tip } from '../../../ui';
import { showSource } from '../../sourceLink';
import * as act from './actions';
import type { Box } from './layout';
import { KINDS, LABELS, ROLES, rightsState } from './listing';
import css from './media.module.css';
import { useFolderDrop } from './moving';
import { openFolder, openSearch, openSource, setMedia, useMedia } from './store';

interface TileProps {
  /** The list id of the row, so that a screen reader can follow the arrow keys. */
  domId: string;
  box: Box;
  picked: boolean;
  lead: boolean;
  renaming: boolean;
  /** Tells the list which entry was pressed; it works out what that selects. */
  onPick: (id: string, event: MouseEvent) => void;
}

const place = ({ x, y, width, height }: Box) => ({ transform: `translate(${x}px, ${y}px)`, width, height });

function dragStart(event: DragEvent, id: string): void {
  const { picked } = useMedia.getState();
  const ids = picked.includes(id) ? picked : [id];
  const { assets, bins } = getProject();
  const files = act.allFiles(ids).map((file) => assets[file]!);
  const footage = files.filter(act.canPlace);
  const label = ids.length === 1 ? (assets[id] ?? bins[id])!.name : `${ids.length} items`;
  setMoving(ids);
  // A colour table is dropped onto a clip like any other look.
  if (files.length === 1 && files[0]!.kind === 'lut') startDrag(event, { type: 'look', id: files[0]!.id }, label);
  else startDrag(event, { type: 'assets', ids: (footage.length ? footage : files).map((a) => a.id) }, label);
}
const setMoving = (ids: string[]): void => act.useMoving.setState({ ids });

/** What every entry does: be pressed, dragged and right-clicked. */
const handlers = (id: string, onPick: TileProps['onPick']) => ({
  draggable: true,
  onPointerDown: (event: PointerEvent) => {
    // Pressing an entry selects it at once, so that it can be dragged in the same movement.
    if (event.button === 0 && !event.shiftKey && !event.metaKey && !event.ctrlKey && !useMedia.getState().picked.includes(id)) onPick(id, event);
  },
  onClick: (event: MouseEvent) => onPick(id, event),
  onContextMenu: () => {
    if (!useMedia.getState().picked.includes(id)) setMedia({ picked: [id], lead: id, anchor: id });
  },
  onDragStart: (event: DragEvent) => dragStart(event, id),
  onDragEnd: () => {
    endDrag();
    setMoving([]);
  },
});

export function NameField({ id, name }: { id: string; name: string }) {
  const done = (value?: string) => {
    if (value !== undefined) act.rename(id, value);
    setMedia({ renaming: null });
  };
  return (
    <Input
      className={css.nameField}
      defaultValue={name}
      aria-label="New name"
      maxLength={300}
      autoFocus
      onFocus={(e) => e.target.setSelectionRange(0, /\.\w{2,5}$/.test(name) ? name.lastIndexOf('.') : name.length)}
      onBlur={(e) => done(e.target.value)}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter') e.currentTarget.blur();
        else if (e.key === 'Escape') done();
      }}
    />
  );
}

export const FileTile = memo(function FileTile({ asset, used, list, dated, folder, domId, box, picked, lead, renaming, onPick }: TileProps & { asset: Asset; used: boolean; list: boolean; /** The library is in the order of filming, so it says when that was. */ dated: boolean; /** Named when the list shows files from several folders. */ folder: string | undefined }) {
  const rights = rightsState(asset);
  const viewable = asset.status === 'ready' && isFootage(asset);
  const readable = asset.status === 'ready' && asset.kind === 'document';
  const filmed = dated && asset.filmedAt ? moment(asset.filmedAt) : null;
  // Whoever filmed with many pictures a second wants to find that for slow motion.
  const fast = asset.kind === 'video' && asset.fps > 45 && `${Math.round(asset.fps)} fps`;
  const about = [filmed, folder, asset.role ? ROLES[asset.role] : KINDS[asset.kind], fast, asset.loops && 'loops', used && 'used', asset.subclips?.length && plural(asset.subclips.length, 'subclip')].filter(Boolean).join(' · ');
  return (
    <div
      id={domId}
      role="option"
      aria-selected={picked}
      aria-label={asset.name}
      className={list ? css.line : css.file}
      data-lead={lead || undefined}
      style={place(box)}
      {...handlers(asset.id, onPick)}
      draggable={!renaming}
      onDoubleClick={() => (viewable ? showSource(asset.id) : act.add([asset.id]))}
    >
      <Thumb asset={asset} className={css.thumb} badge={!list} fit={asset.height > asset.width || asset.hasAlpha ? 'contain' : 'cover'}>
        {!list && (
          <span className={css.marks}>
            {isMadeByAi(asset) && <Sparkles data-ai aria-label="Made with AI" />}
            {asset.favorite && <Star data-star aria-label="Favourite" />}
            {rights && <Clock3 data-warn={rights} aria-label={rights === 'over' ? 'May no longer be used' : 'May not be used much longer'} />}
          </span>
        )}
        <span className={css.quick}>
          {viewable && <Tip label="Open in the source viewer"><button type="button" tabIndex={-1} aria-label={`Open ${asset.name} in the source viewer`} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); openSource(asset.id); }} onDoubleClick={(e) => e.stopPropagation()}><Play size={12} /></button></Tip>}
          {readable && <Tip label="Read it"><button type="button" tabIndex={-1} aria-label={`Read ${asset.name}`} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); openDocument(asset.id); }} onDoubleClick={(e) => e.stopPropagation()}><BookOpenText size={13} /></button></Tip>}
          {(asset.kind === 'lut' || act.canPlace(asset)) && <Tip label={asset.kind === 'lut' ? 'Use on the selected clips' : 'Add at the playhead'}><button type="button" tabIndex={-1} aria-label={`Add ${asset.name} at the playhead`} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); act.add([asset.id]); }} onDoubleClick={(e) => e.stopPropagation()}><Plus size={13} /></button></Tip>}
        </span>
      </Thumb>
      <span className={css.label}>
        {renaming ? <NameField id={asset.id} name={asset.name} /> : <b title={asset.name}>{asset.label && <i className={css.dot} data-label={asset.label} role="img" aria-label={LABELS[asset.label]} />}{asset.name}</b>}
        <small data-warn={rights ?? undefined}>{rights === 'over' ? 'Rights have ended' : about}</small>
      </span>
      {list && (
        <>
          <span className={css.marks}>
            {isMadeByAi(asset) && <Sparkles data-ai aria-label="Made with AI" />}
            {asset.favorite && <Star data-star aria-label="Favourite" />}
          </span>
          <span className={css.cell} data-wide>{ago(asset.createdAt)}</span>
          <span className={css.cell} data-wide>{bytes(asset.sizeBytes)}</span>
          <span className={css.cell}>{asset.duration > 0 ? clock(asset.duration) : asset.width ? `${asset.width}×${asset.height}` : ''}</span>
        </>
      )}
    </div>
  );
});

export const FolderTile = memo(function FolderTile({ bin, count, domId, box, picked, lead, renaming, onPick }: TileProps & { bin: Bin; count: number }) {
  const { over, target } = useFolderDrop(bin.id);
  return (
    <div
      id={domId}
      role="option"
      aria-selected={picked}
      aria-label={`Folder ${bin.name}, ${plural(count, 'file')}`}
      className={css.folder}
      data-lead={lead || undefined}
      data-over={over || undefined}
      data-folder-drop
      style={place(box)}
      {...handlers(bin.id, onPick)}
      {...target}
      draggable={!renaming}
      onDoubleClick={() => openFolder(bin.id)}
    >
      <Folder size={15} />
      {renaming ? <NameField id={bin.id} name={bin.name} /> : <b title={bin.name}>{bin.name}</b>}
      {!renaming && <small>{count}</small>}
    </div>
  );
});

/** A search that was given a name. It looks like a folder, but nothing can be put into it. */
export const SearchTile = memo(function SearchTile({ search, count, domId, box, picked, lead, renaming, onPick }: TileProps & { search: SavedSearch; count: number }) {
  return (
    <div
      id={domId}
      role="option"
      aria-selected={picked}
      aria-label={`Search ${search.name}, ${plural(count, 'file')}`}
      className={css.folder}
      data-lead={lead || undefined}
      style={place(box)}
      {...handlers(search.id, onPick)}
      draggable={false}
      onDoubleClick={() => openSearch(search)}
    >
      <FolderSearch size={15} />
      {renaming ? <NameField id={search.id} name={search.name} /> : <b title={search.name}>{search.name}</b>}
      {!renaming && <small>{count}</small>}
    </div>
  );
});
