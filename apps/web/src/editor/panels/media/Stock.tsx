import { aspectOf, type StockItem } from '@cutroom/core';
import { Check, ExternalLink, ImageOff, KeyRound, Plus, SearchX, Sparkles } from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { endDrag, startDrag } from '../../../lib/drag';
import { clock, cx } from '../../../lib/format';
import { openSettings, useApp } from '../../../state/app';
import { useProject, useSequence } from '../../../state/project';
import { showInLibrary } from '../../../state/view';
import { Button, Empty, Segmented, Spinner, Tip } from '../../../ui';
import { PanelBody, SearchBox } from '../parts';
import css from './media.module.css';
import { COMMON_SEARCHES, look, placeItem, search, setStock, take, thinkOfSearches, useStock } from './stockSearch';

/** How long typing pauses before it counts as a question. Libraries only allow so many an hour. */
const PAUSE_MS = 700;

export function Stock() {
  const providers = useApp((s) => s.settings?.providers);
  const libraries = providers?.filter((p) => p.id === 'pexels' || p.id === 'pixabay') ?? [];
  if (!providers) return null;
  if (!libraries.some((l) => l.hasKey)) {
    return (
      <Empty icon={<KeyRound size={24} />} title="Millions of free videos and pictures" actions={<Button variant="primary" onClick={() => openSettings('keys')}>Enter a key</Button>}>
        Pexels and Pixabay give theirs away, also for ads. A key costs nothing and takes a minute to get:
        <span className={css.keyLinks}>{libraries.map((l) => <a key={l.id} href={l.keyUrl} target="_blank" rel="noreferrer">{l.name} <ExternalLink size={12} /></a>)}</span>
      </Empty>
    );
  }
  return <Search />;
}

function Search() {
  const { text, kind, fitting, asked, items, more, busy, error, coming, page } = useStock();
  const width = useSequence((s) => s.width);
  const height = useSequence((s) => s.height);
  const assets = useProject((p) => p.assets);
  const here = useMemo(() => new Map(Object.values(assets).flatMap((a) => (a.rights?.url ? [[a.rights.url, a.id] as const] : []))), [assets]);
  const timer = useRef(0);
  const type = (next: string) => {
    setStock({ text: next });
    clearTimeout(timer.current);
    if (!next.trim()) void search();
    else if (next.trim().length > 2) timer.current = window.setTimeout(() => void search(), PAUSE_MS);
  };
  const now = () => {
    clearTimeout(timer.current);
    void search();
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  const ratio = fitting ? Math.min(1.78, Math.max(0.62, width / height)) : 1.2;
  return (
    <>
      <div className={css.tools}>
        <SearchBox label="Search Pexels and Pixabay" value={text} onChange={type} onKeyDownCapture={(e) => { if (e.key === 'Enter') now(); }} />
        <div className={css.stockRow}>
          <Segmented label="What to look for" value={kind} onChange={(next) => look({ kind: next })} options={[{ value: 'video', label: 'Videos' }, { value: 'image', label: 'Pictures' }]} />
          <Segmented label="Shape" value={fitting ? 'fits' : 'any'} onChange={(next) => look({ fitting: next === 'fits' })} options={[{ value: 'fits', label: aspectOf(width, height), title: 'Only what fits the open sequence' }, { value: 'any', label: 'Any shape' }]} />
        </div>
      </div>
      <PanelBody className={css.stockBody}>
        {items.length > 0 ? (
          <ul className={css.stock} data-dim={(busy && page === 1) || undefined} style={{ '--ratio': ratio, '--least': ratio < 0.9 ? '92px' : '132px' } as CSSProperties}>
            {items.map((item) => <Item key={item.id} item={item} assetId={here.get(item.pageUrl)} coming={coming.includes(item.id)} />)}
          </ul>
        ) : busy ? (
          <ul className={css.stock} style={{ '--ratio': ratio, '--least': ratio < 0.9 ? '92px' : '132px' } as CSSProperties} aria-label="Searching">{Array.from({ length: 9 }, (_, i) => <li key={i} className={css.waiting} />)}</ul>
        ) : error ? (
          <Empty icon={<ImageOff size={22} />} title={error.message} actions={<Button onClick={now}>Try again</Button>}>{error.hint}</Empty>
        ) : asked ? (
          <Empty icon={<SearchX size={22} />} title={`Nothing found for "${asked}".`} actions={fitting && <Button onClick={() => look({ fitting: false })}>Search every shape</Button>}>Try fewer or simpler words, in English.</Empty>
        ) : <Suggestions />}
        {items.length > 0 && (
          <div className={css.stockEnd}>
            {error ? <><p>{error.message}</p><Button size="sm" onClick={() => void search(page + 1)}>Try again</Button></> : more && <More busy={busy} onMore={() => void search(page + 1)} />}
            <p>From <a href="https://www.pexels.com" target="_blank" rel="noreferrer">Pexels</a> and <a href="https://pixabay.com" target="_blank" rel="noreferrer">Pixabay</a>. Free to use in ads, but the people and brands in them have not agreed to recommend your product.</p>
          </div>
        )}
      </PanelBody>
    </>
  );
}

/** Asks for the next page shortly before the end comes into view. */
function More({ busy, onMore }: { busy: boolean; onMore: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  const ask = useRef(onMore);
  ask.current = onMore;
  useEffect(() => {
    if (busy) return;
    const watcher = new IntersectionObserver(([entry]) => entry?.isIntersecting && ask.current(), { rootMargin: '300px' });
    watcher.observe(button.current!);
    return () => watcher.disconnect();
  }, [busy]);
  return <Button ref={button} size="sm" busy={busy} onClick={onMore}>Show more</Button>;
}

function Suggestions() {
  const { ideas, thinking } = useStock();
  return (
    <div className={css.ideas}>
      <p>Look for something a camera can film: a person doing something, an object, a place.</p>
      <div className={css.chips}>{(ideas.length ? ideas : COMMON_SEARCHES).map((idea) => <button key={idea} type="button" onClick={() => look({ text: idea })}>{idea}</button>)}</div>
      <Button size="sm" variant="aiSoft" busy={thinking} icon={<Sparkles size={13} />} onClick={() => void thinkOfSearches()}>{ideas.length ? 'Suggest others' : 'Suggest searches for this video'}</Button>
    </div>
  );
}

const Item = memo(function Item({ item, assetId, coming }: { item: StockItem; assetId: string | undefined; coming: boolean }) {
  const [playing, setPlaying] = useState(false);
  const timer = useRef(0);
  const rest = () => {
    clearTimeout(timer.current);
    setPlaying(false);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <li
      className={cx(css.item, assetId && css.here)}
      draggable
      onDragStart={(e) => startDrag(e, { type: 'build', kind: 'video', seconds: item.duration || 3, build: (place) => void placeItem(item, place) }, item.title)}
      onDragEnd={endDrag}
      // Moving across the pictures should not start all of them.
      onPointerEnter={() => { timer.current = window.setTimeout(() => setPlaying(true), 160); }}
      onPointerLeave={rest}
    >
      <img src={item.previewUrl} alt="" loading="lazy" draggable={false} />
      {playing && item.previewVideoUrl && <video src={item.previewVideoUrl} autoPlay muted loop playsInline />}
      <button type="button" className={css.take} aria-label={assetId ? `Show ${item.title} in your library` : `Add ${item.title} to your library`} title={assetId ? 'In your library. Click to show it there.' : `${item.title}\nClick to add it to your library, or drag it onto the timeline.`} disabled={coming} onClick={() => (assetId ? showInLibrary(assetId) : take(item))} />
      {coming ? <span className={css.coming}><Spinner size={18} /></span> : assetId && <Check className={css.got} size={13} strokeWidth={3} aria-hidden />}
      {item.duration > 0 && <small>{clock(item.duration)}</small>}
      <a href={item.pageUrl} target="_blank" rel="noreferrer" title={`Open the page of ${item.author}`} draggable={false}>{item.author}</a>
      <span className={css.quick}><Tip label="Add at the playhead"><button type="button" disabled={coming} aria-label={`Add ${item.title} at the playhead`} onClick={() => void placeItem(item)}><Plus size={13} /></button></Tip></span>
    </li>
  );
});
