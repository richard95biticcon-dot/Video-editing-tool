/** The episodes of a podcast, to choose which of them come into the project. */
import type { Feed } from '@cutroom/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { bytes, plural } from '../../../lib/format';
import { showError } from '../../../state/app';
import { useProject } from '../../../state/project';
import { Button, Dialog } from '../../../ui';
import { matches } from '../match';
import { SearchBox } from '../parts';
import { addEpisodes, tellFailed, type Added } from './actions';
import css from './episodes.module.css';
import { aboutEpisode } from './links';

const AT_ONCE = 100;

/** Whether the window is still there. A download that was begun in it goes on without it, and must not close or fill the next one. */
export function useOpen(): { readonly current: boolean } {
  const open = useRef(false);
  useEffect(() => {
    open.current = true;
    return () => void (open.current = false);
  }, []);
  return open;
}

export function Episodes({ feed, binId, onAdded, onClose }: { feed: Feed; binId: string | null; onAdded?: (assetIds: string[]) => void; onClose: () => void }) {
  const { title, episodes } = feed;
  const assets = useProject((p) => p.assets);
  const [query, setQuery] = useState('');
  const [most, setMost] = useState(AT_ONCE);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set(episodes.length === 1 ? [episodes[0]!.url] : []));
  const [failed, setFailed] = useState<Added['failed']>([]);
  const [busy, setBusy] = useState(false);
  const open = useOpen();
  const here = useMemo(() => new Set(Object.values(assets).map((a) => a.rights?.url)), [assets]);
  const found = useMemo(() => episodes.filter((e) => matches(query, e.title)), [episodes, query]);
  const chosen = episodes.filter((e) => picked.has(e.url));
  const size = chosen.every((e) => e.sizeBytes) ? chosen.reduce((sum, e) => sum + e.sizeBytes!, 0) : 0;

  const toggle = (url: string) => setPicked((now) => (now.has(url) ? new Set([...now].filter((u) => u !== url)) : new Set([...now, url])));
  const add = async () => {
    setBusy(true);
    try {
      const { assetIds, failed: bad } = await addEpisodes(feed, chosen, binId);
      if (!open.current) return tellFailed(bad);
      if (assetIds.length) onAdded?.(assetIds);
      if (!bad.length) return onClose();
      setFailed(bad);
      setPicked(new Set(bad.flatMap((b) => b.url ?? [])));
    } catch (error) {
      showError(error);
    }
    setBusy(false);
  };

  return (
    <Dialog
      open
      onClose={onClose}
      width={600}
      title={title}
      about={episodes.length === 1 ? 'One episode. It is downloaded into the project.' : `${plural(episodes.length, 'episode')}. What you choose is downloaded into the project.`}
      footer={
        <>
          <span className={css.sum}>{busy ? 'This goes on when you close the window.' : chosen.length > 0 && [plural(chosen.length, 'episode'), size ? bytes(size) : ''].filter(Boolean).join(' · ')}</span>
          <Button variant="ghost" onClick={onClose}>{busy || failed.length ? 'Close' : 'Cancel'}</Button>
          <Button variant="primary" busy={busy} disabled={!chosen.length} onClick={() => void add()}>{chosen.length ? `Bring in ${plural(chosen.length, 'episode')}` : 'Choose an episode'}</Button>
        </>
      }
    >
      {episodes.length > 8 && <SearchBox autoFocus value={query} onChange={(value) => { setQuery(value); setMost(AT_ONCE); }} label="Find an episode" className={css.find} />}
      <ul className={css.rows} aria-label="Episodes" inert={busy}>
        {found.slice(0, most).map((episode) => (
          <li key={episode.url}>
            <label>
              <input type="checkbox" checked={picked.has(episode.url)} onChange={() => toggle(episode.url)} />
              <span>
                <b title={episode.title}>{episode.title}</b>
                <small>{aboutEpisode(episode) || 'The feed says nothing more about it'}</small>
              </span>
              {here.has(episode.url) && <em>In this project</em>}
            </label>
          </li>
        ))}
        {!found.length && <li className={css.none}>No episode is called that.</li>}
        {found.length > most && <li className={css.more}><Button size="sm" variant="ghost" onClick={() => setMost(most + AT_ONCE)}>Show more of {found.length.toLocaleString('en')}</Button></li>}
      </ul>
      {failed.length > 0 && <ul className={css.failed} role="alert">{failed.slice(0, 4).map((f) => <li key={f.url}><b>{f.line}</b>{f.reason}</li>)}{failed.length > 4 && <li>And {failed.length - 4} more.</li>}</ul>}
    </Dialog>
  );
}
