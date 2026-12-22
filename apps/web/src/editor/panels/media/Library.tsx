/** Files and folders of the project: a list that can hold thousands, chosen from like in any file manager. */
import type { Asset, AssetKind } from '@cutroom/core';
import { ChevronRight, FilePlus2, FolderOpen, FolderPlus, Info, LayoutGrid, Link, ListFilter, Menu as MenuIcon, MoreHorizontal, Plus, SearchX, SlidersHorizontal, Star, Trash2, Upload, X } from 'lucide-react';
import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type RefObject } from 'react';
import { bytes, clock, cx, plural } from '../../../lib/format';
import { dragPointer } from '../../../lib/pointer';
import { comboOf } from '../../../lib/shortcuts';
import { getProject, useProject } from '../../../state/project';
import { pickAndImport, reportImport } from '../../../state/uploads';
import { useReveal } from '../../../state/view';
import { Button, Empty, IconButton, Menu, Popover, RightClick, Segmented, Slider, Toggle, type MenuEntry } from '../../../ui';
import { SearchBox, useSize } from '../parts';
import * as act from './actions';
import { boxOf, gridOf, inRect, inView, scrollFor, stepFrom, type Box, type Grid } from './layout';
import { KINDS, NO_FILTERS, ROLES, SORTS, binPath, filtered, listLibrary, usedKey, type Filters, type SortKey } from './library';
import css from './media.module.css';
import { entriesFor } from './menu';
import { useFolderDrop } from './moving';
import { controls } from './SourceViewer';
import { openFolder, openSource, setMedia, useMedia } from './store';
import { FileTile, FolderTile } from './tiles';

const upload = (folder: boolean) => void pickAndImport({ folder, binId: currentFolder() }).catch(reportImport);

/** The open folder, or the top one when it has been deleted since. */
export function currentFolder(): string | null {
  const { binId } = useMedia.getState();
  return binId && getProject().bins[binId] ? binId : null;
}

export const importEntries = (): MenuEntry[] => [
  { label: 'Files…', icon: <Upload size={14} />, run: () => upload(false) },
  { label: 'A whole folder…', icon: <FolderOpen size={14} />, run: () => upload(true) },
  { label: 'From a link or a path…', icon: <Link size={14} />, run: () => setMedia({ dialog: { type: 'link' } }) },
  'line',
  { label: 'New folder', icon: <FolderPlus size={14} />, run: () => act.newFolder(currentFolder()) },
];

function useShown() {
  const assets = useProject((p) => p.assets);
  const bins = useProject((p) => p.bins);
  const key = useProject(usedKey);
  const used = useMemo(() => new Set(key.split(' ')), [key]);
  const wanted = useMedia((s) => s.binId);
  const binId = wanted && bins[wanted] ? wanted : null;
  const filters = useMedia((s) => s.filters);
  const sort = useMedia((s) => s.sort);
  // Typing stays smooth in a library of thousands: the list may lag a moment behind.
  const query = useDeferredValue(useMedia((s) => s.query));
  const shown = useMemo(() => listLibrary({ assets, bins }, used, { binId, query, filters, sort }), [assets, bins, used, binId, query, filters, sort]);
  const ids = useMemo(() => [...shown.bins.map((b) => b.id), ...shown.assets.map((a) => a.id)], [shown]);
  const counts = useMemo(() => {
    const all = new Map<string, number>();
    for (const asset of Object.values(assets)) for (const bin of binPath(bins, asset.binId)) all.set(bin.id, (all.get(bin.id) ?? 0) + 1);
    return all;
  }, [assets, bins]);
  return { ...shown, ids, used, binId, allBins: bins, counts, total: Object.keys(assets).length };
}

export function Library() {
  const shown = useShown();
  return (
    <>
      <Tools shown={shown} />
      <List shown={shown} />
      <Status shown={shown} />
    </>
  );
}

type Shown = ReturnType<typeof useShown>;

// ---------------------------------------------------------------------------------------------------------------------
// Search, filters, the way back up

function Tools({ shown }: { shown: Shown }) {
  const { query, filters, sort, layout } = useMedia();
  const active = Object.entries(filters).filter(([, value]) => value).length;
  return (
    <div className={css.tools}>
      <div className={css.toolRow}>
        <SearchBox label="Search your media" value={query} onChange={(text) => setMedia({ query: text })} />
        <Popover width={264} align="end" trigger={<Button size="sm" variant="ghost" className={cx(css.square, active > 0 && css.lit)} icon={<ListFilter size={15} />} aria-label={active ? `Filters, ${active} on` : 'Filters'} title="Show only some of it">{active || null}</Button>}>
          <FilterForm filters={filters} />
        </Popover>
        <Menu
          align="end"
          trigger={<IconButton size="sm" label="Order and view" icon={<SlidersHorizontal size={15} />} />}
          entries={[
            { heading: 'Order' },
            ...(Object.entries(SORTS) as [SortKey, string][]).map(([key, label]): MenuEntry => ({ label, checked: sort === key, run: () => setMedia({ sort: key }) })),
            { heading: 'View' },
            { label: 'Pictures', checked: layout === 'grid', run: () => setMedia({ layout: 'grid' }) },
            { label: 'List', checked: layout === 'list', run: () => setMedia({ layout: 'list' }) },
          ]}
        />
      </div>
      {(shown.binId || shown.deep) && <Trail shown={shown} />}
    </div>
  );
}

function FilterForm({ filters }: { filters: Filters }) {
  const set = (fields: Partial<Filters>) => setMedia((s) => ({ filters: { ...s.filters, ...fields }, picked: [] }));
  return (
    <div className={css.filterForm}>
      <Segmented label="Kind of file" value={filters.kind ?? 'all'} onChange={(kind) => set({ kind: kind === 'all' ? null : (kind as AssetKind) })} options={[{ value: 'all', label: 'All' }, { value: 'video', label: 'Video' }, { value: 'image', label: 'Pictures' }, { value: 'audio', label: 'Sound' }]} />
      <Segmented label="Used or not" value={filters.use ?? 'any'} onChange={(use) => set({ use: use === 'any' ? null : (use as 'used') })} options={[{ value: 'any', label: 'Any' }, { value: 'used', label: 'Used' }, { value: 'unused', label: 'Not used yet' }]} />
      <div className={css.chips} role="group" aria-label="What it is">
        {(Object.entries(ROLES) as [keyof typeof ROLES, string][]).map(([role, label]) => <button key={role} type="button" aria-pressed={filters.role === role} onClick={() => set({ role: filters.role === role ? null : role })}>{label}</button>)}
      </div>
      <Toggle label="Favourites" checked={filters.favorite} onChange={(favorite) => set({ favorite })} />
      <Toggle label="Made with AI" checked={filters.ai} onChange={(ai) => set({ ai })} />
      <Toggle label="Needs attention" about="Failed, missing, or no longer allowed" checked={filters.trouble} onChange={(trouble) => set({ trouble })} />
      {filtered(filters) && <Button size="sm" variant="ghost" onClick={() => set(NO_FILTERS)}>Clear the filters</Button>}
    </div>
  );
}

function Trail({ shown }: { shown: Shown }) {
  const filters = useMedia((s) => s.filters);
  const path = binPath(shown.allBins, shown.binId);
  const chips: [keyof Filters, string][] = [];
  if (filters.kind) chips.push(['kind', KINDS[filters.kind]]);
  if (filters.role) chips.push(['role', ROLES[filters.role]]);
  if (filters.use) chips.push(['use', filters.use === 'used' ? 'Used' : 'Not used yet']);
  if (filters.favorite) chips.push(['favorite', 'Favourites']);
  if (filters.ai) chips.push(['ai', 'Made with AI']);
  if (filters.trouble) chips.push(['trouble', 'Needs attention']);
  return (
    <div className={css.trail}>
      {shown.binId && (
        <nav aria-label="Folder">
          <Crumb binId={null} name="All media" />
          {path.map((bin, i) => <Crumb key={bin.id} binId={bin.id} name={bin.name} current={i === path.length - 1} />)}
        </nav>
      )}
      {chips.map(([key, label]) => <button key={key} type="button" className={css.chip} title="Take this filter off" onClick={() => setMedia((s) => ({ filters: { ...s.filters, [key]: NO_FILTERS[key] } }))}>{label}<X size={11} /></button>)}
    </div>
  );
}

function Crumb({ binId, name, current = false }: { binId: string | null; name: string; current?: boolean }) {
  const { over, target } = useFolderDrop(binId);
  return (
    <>
      {binId && <ChevronRight size={12} />}
      <button type="button" aria-current={current || undefined} title={name} data-over={over || undefined} data-folder-drop {...target} onClick={() => openFolder(binId)}>{name}</button>
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// The list

const PAD = 10;

/** Follows the visible part of a scrolling element, at most once a frame. */
function useScroll(ref: RefObject<HTMLElement | null>): number {
  const [top, setTop] = useState(0);
  useEffect(() => {
    const element = ref.current!;
    let queued = 0;
    const read = () => { queued ||= requestAnimationFrame(() => { queued = 0; setTop(element.scrollTop); }); };
    element.addEventListener('scroll', read, { passive: true });
    return () => {
      cancelAnimationFrame(queued);
      element.removeEventListener('scroll', read);
    };
  }, [ref]);
  return top;
}

function List({ shown }: { shown: Shown }) {
  const { ids, bins, assets, used, deep, binId, allBins, counts, total } = shown;
  const { layout, size, picked, lead, renaming, query } = useMedia();
  const scroller = useRef<HTMLDivElement>(null);
  const view = useSize(scroller);
  const top = useScroll(scroller);
  const [band, setBand] = useState<Box | null>(null);
  const grid = useMemo(() => gridOf(Math.max(0, view.width - PAD * 2), bins.length, assets.length, layout, size), [view.width, bins.length, assets.length, layout, size]);
  const chosen = useMemo(() => new Set(picked), [picked]);
  const onPick = usePicking(ids);

  /** The entry to scroll to once it has been laid out. */
  const follow = useRef<string | null>(null);
  useLayoutEffect(() => {
    const index = follow.current ? ids.indexOf(follow.current) : -1;
    if (index < 0 || !view.height) return;
    follow.current = null;
    const box = boxOf(grid, index);
    scroller.current!.scrollTop = scrollFor({ ...box, y: box.y + PAD }, scroller.current!.scrollTop, view.height);
  });
  useLayoutEffect(() => {
    scroller.current!.scrollTop = 0;
  }, [binId, deep]);
  const reveal = useReveal((s) => s.assetId);
  useEffect(() => {
    if (!reveal) return;
    useReveal.setState({ assetId: null });
    const asset = getProject().assets[reveal];
    if (!asset) return;
    openFolder(asset.binId);
    setMedia({ picked: [reveal], lead: reveal, anchor: reveal });
    follow.current = reveal;
  }, [reveal]);
  useEffect(() => {
    if (renaming) follow.current = renaming;
  }, [renaming]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.target !== event.currentTarget || !takeKey(comboOf(event.nativeEvent), ids, grid, view.height, (id) => (follow.current = id))) return;
    event.preventDefault();
    event.stopPropagation();
  };

  const startBand = (event: PointerEvent<HTMLDivElement>) => {
    const element = event.currentTarget;
    // The scroll bar belongs to the element too.
    if (event.button !== 0 || (event.target as HTMLElement).closest('[role="option"], button') || event.nativeEvent.offsetX >= element.clientWidth) return;
    const before = event.shiftKey || event.metaKey || event.ctrlKey ? useMedia.getState().picked : [];
    setMedia({ picked: before });
    const edge = element.getBoundingClientRect();
    const point = (x: number, y: number) => ({ x: x - edge.left - PAD, y: y - edge.top + element.scrollTop - PAD });
    const from = point(event.clientX, event.clientY);
    dragPointer(event, {
      move: ({ x, y }) => {
        const to = point(x, y);
        const rect = { x: Math.min(from.x, to.x), y: Math.min(from.y, to.y), width: Math.abs(to.x - from.x), height: Math.abs(to.y - from.y) };
        setBand(rect);
        setMedia({ picked: [...new Set([...before, ...inRect(grid, rect).map((i) => ids[i]!)])] });
      },
      tick: ({ y }) => {
        const by = y < edge.top + 24 ? y - edge.top - 24 : y > edge.bottom - 24 ? y - edge.bottom + 24 : 0;
        if (!by) return false;
        const old = element.scrollTop;
        element.scrollTop += by / 3;
        return element.scrollTop !== old;
      },
      end: () => setBand(null),
      cancel: () => {
        setBand(null);
        setMedia({ picked: before });
      },
    });
  };

  const leadIndex = lead ? ids.indexOf(lead) : -1;
  return (
    <RightClick entries={() => (useMedia.getState().picked.length ? entriesFor(useMedia.getState().picked) : importEntries())}>
      <div
        ref={scroller}
        className={css.list}
        role="listbox"
        aria-label="Media"
        aria-multiselectable
        aria-activedescendant={leadIndex >= 0 ? `media-${lead}` : undefined}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerDown={startBand}
        onContextMenu={(e) => {
          if (!(e.target as HTMLElement).closest('[role="option"]')) setMedia({ picked: [] });
        }}
      >
        {!ids.length ? <Nothing total={total} deep={deep} query={query} folder={binId ? allBins[binId]!.name : null} /> : view.width > 0 && (
          <div className={css.canvas} style={{ height: grid.height + PAD * 2 }}>
            {inView(grid, top, top + view.height).map((i) => {
              const id = ids[i]!;
              const box = boxOf(grid, i);
              const common = { domId: `media-${id}`, box, picked: chosen.has(id), lead: lead === id, renaming: renaming === id, onPick };
              const bin = bins[i];
              if (bin) return <FolderTile key={id} bin={bin} count={counts.get(id) ?? 0} {...common} />;
              const asset = assets[i - bins.length]!;
              return <FileTile key={id} asset={asset} used={used.has(id)} list={layout === 'list'} folder={deep && asset.binId && asset.binId !== binId ? allBins[asset.binId]?.name : undefined} {...common} />;
            })}
            {band && <i className={css.band} style={{ transform: `translate(${band.x}px, ${band.y}px)`, width: band.width, height: band.height }} />}
          </div>
        )}
      </div>
    </RightClick>
  );
}

/** Click selects one, with the command key several, with shift everything up to here. */
function usePicking(ids: string[]) {
  const order = useRef(ids);
  order.current = ids;
  return useCallback((id: string, event: MouseEvent) => {
    const { picked, anchor, source } = useMedia.getState();
    if (event.shiftKey) {
      const from = anchor ? order.current.indexOf(anchor) : -1;
      const to = order.current.indexOf(id);
      const range = order.current.slice(Math.min(from < 0 ? to : from, to), Math.max(from, to) + 1);
      setMedia({ picked: event.metaKey || event.ctrlKey ? [...new Set([...picked, ...range])] : range, lead: id, anchor: from < 0 ? id : anchor });
    } else if (event.metaKey || event.ctrlKey) setMedia({ picked: picked.includes(id) ? picked.filter((p) => p !== id) : [...picked, id], lead: id, anchor: id });
    else {
      setMedia({ picked: [id], lead: id, anchor: id });
      // With the viewer open, clicking through files looks at one after the other.
      const asset = getProject().assets[id];
      if (source && source !== id && asset?.status === 'ready' && asset.kind !== 'lut' && asset.kind !== 'font') openSource(id);
    }
  }, []);
}

const ARROWS = new Set(['left', 'right', 'up', 'down', 'home', 'end', 'pageup', 'pagedown']);

/** Does what a key means in the list. False when it means nothing here, so that it can still reach the timeline. */
function takeKey(combo: string, ids: string[], grid: Grid, page: number, follow: (id: string) => void): boolean {
  const { picked, lead, anchor, source } = useMedia.getState();
  const extend = combo.startsWith('shift+');
  const key = extend ? combo.slice(6) : combo;
  if (ARROWS.has(key)) {
    const next = ids[stepFrom(grid, lead ? ids.indexOf(lead) : -1, key, page)];
    if (!next) return true;
    const from = ids.indexOf(anchor ?? next);
    const to = ids.indexOf(next);
    setMedia({ lead: next, ...(extend && from >= 0 ? { picked: ids.slice(Math.min(from, to), Math.max(from, to) + 1) } : { picked: [next], anchor: next }) });
    follow(next);
    return true;
  }
  const { assets, bins } = getProject();
  const one = lead && picked.includes(lead) ? lead : picked[0];
  switch (combo) {
    case 'enter':
      if (picked.length === 1 && bins[picked[0]!]) openFolder(picked[0]!);
      else if (picked.length) act.add(picked);
      return true;
    case 'space':
      if (!one || !assets[one]) return false;
      if (source === one) controls.toggle();
      else openSource(one);
      return true;
    case 'mod+up': {
      const { binId } = useMedia.getState();
      if (binId) openFolder(bins[binId]?.parentId ?? null);
      return true;
    }
    case 'mod+a':
      setMedia({ picked: ids });
      return true;
    case 'del':
    case 'shift+del':
      if (!picked.length) return false;
      act.remove(picked);
      return true;
    case 'esc':
      if (!picked.length) return false;
      setMedia({ picked: [], lead: null, anchor: null });
      return true;
    case 'f2':
      if (one) setMedia({ renaming: one });
      return true;
    default:
      return false;
  }
}

function Nothing({ total, deep, query, folder }: { total: number; deep: boolean; query: string; folder: string | null }) {
  if (deep) {
    return (
      <Empty icon={<SearchX size={22} />} title={query.trim() ? `Nothing matches "${query.trim()}".` : 'Nothing matches these filters.'} actions={<Button onClick={() => setMedia({ query: '', filters: NO_FILTERS })}>Show everything</Button>}>
        Names, tags, descriptions and what a file is for are searched.
      </Empty>
    );
  }
  return (
    <Empty
      icon={<FilePlus2 size={24} />}
      title={folder && total ? `"${folder}" is empty.` : 'Add your footage'}
      actions={<><Button variant="primary" icon={<Upload size={14} />} onClick={() => upload(false)}>Choose files</Button><Button icon={<FolderOpen size={14} />} onClick={() => upload(true)}>A folder</Button></>}
    >
      {folder && total ? 'Drop files here, or drag media from another folder onto its name.' : 'Drop videos, pictures, sound or whole folders anywhere here. Subtitles, .cube looks and fonts work too.'}
    </Empty>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// The line at the bottom

function Status({ shown }: { shown: Shown }) {
  const { picked, layout, size } = useMedia();
  const known = picked.filter((id) => shown.allBins[id] || getProject().assets[id]);
  const files: Asset[] = known.length ? act.allFiles(known).map((id) => getProject().assets[id]!) : shown.assets;
  if (!shown.ids.length) return null;
  const seconds = files.reduce((sum, a) => sum + a.duration, 0);
  if (known.length) {
    return (
      <div className={css.status}>
        <span>{plural(known.length, 'item')}{seconds > 0 && ` · ${clock(seconds)}`}</span>
        <IconButton size="sm" label="Add at the playhead" shortcut="enter" side="top" icon={<Plus size={15} />} disabled={!files.some(act.canPlace) && !files.some((a) => a.kind === 'lut')} onClick={() => act.add(known)} />
        <IconButton size="sm" label={files.length > 0 && files.every((a) => a.favorite) ? 'Remove from favourites' : 'Favourite'} side="top" icon={<Star size={14} />} disabled={!files.length} onClick={() => act.toggleFavorite(files.map((a) => a.id))} />
        <IconButton size="sm" label="Details and rights" side="top" icon={<Info size={14} />} disabled={!files.length} onClick={() => setMedia({ dialog: { type: 'details', ids: files.map((a) => a.id) } })} />
        <IconButton size="sm" label="Delete" shortcut="del" side="top" icon={<Trash2 size={14} />} onClick={() => act.remove(known)} />
        <Menu align="end" side="top" trigger={<IconButton size="sm" label="Everything else" side="top" icon={<MoreHorizontal size={15} />} />} entries={() => entriesFor(known)} />
      </div>
    );
  }
  return (
    <div className={css.status}>
      <span>{shown.assets.length ? `${plural(shown.assets.length, 'file')} · ${bytes(files.reduce((sum, a) => sum + a.sizeBytes, 0))}` : plural(shown.bins.length, 'folder')}</span>
      {layout === 'grid' && <span className={css.size}><Slider label="Size of the pictures" min={64} max={240} step={4} value={size} onChange={(next) => setMedia({ size: next })} /></span>}
      <IconButton size="sm" side="top" label={layout === 'grid' ? 'Show as a list' : 'Show as pictures'} icon={layout === 'grid' ? <MenuIcon size={14} /> : <LayoutGrid size={14} />} onClick={() => setMedia({ layout: layout === 'grid' ? 'list' : 'grid' })} />
    </div>
  );
}
