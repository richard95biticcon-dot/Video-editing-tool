import type { FreeSound } from '@cutroom/core';
import { Check, Pause, Play, Plus, SearchX, WifiOff } from 'lucide-react';
import { memo, useEffect, useMemo, useRef } from 'react';
import { SearchBox } from '../editor/panels/parts';
import { endDrag, startDrag, type DragPayload } from '../lib/drag';
import { clock } from '../lib/format';
import { auditionAt, stopAudition, useAudition } from '../state/audition';
import { useProject } from '../state/project';
import { Button, Empty, IconButton, Segmented, Spinner, Tip } from '../ui';
import { look, search, typed, useFree, type SoundUse } from './free';
import css from './sounds.module.css';

type Spot = Parameters<Extract<DragPayload, { type: 'build' }>['build']>[0];

/** English, because that is what most of them are described in. */
const IDEAS: Record<SoundUse, string[]> = {
  music: ['upbeat', 'calm piano', 'acoustic guitar', 'lo-fi', 'cinematic', 'funk', 'tense', 'ambient', 'corporate', 'electronic'],
  sfx: ['whoosh', 'pop', 'click', 'cash register', 'camera shutter', 'typing', 'applause', 'page turn', 'pouring', 'record scratch'],
};
/** How long typing pauses before it counts as a question. Without an account only a few are allowed each minute. */
const PAUSE_MS = 900;

interface FreeSoundsProps {
  use: SoundUse;
  /** What the button of a row does. */
  label: string;
  /** The button says so in words, where there is room for them. */
  spelled?: boolean;
  onTake: (sound: FreeSound) => void;
  /** Lets a row be dragged onto the timeline. */
  onDrop?: (sound: FreeSound, spot: Spot) => void;
}

/** Looking for free music or sounds, listening to them and taking one. */
export function FreeSounds({ use, label, spelled = false, onTake, onDrop }: FreeSoundsProps) {
  const { text, credit, asked, items, more, busy, error, page } = useFree((s) => s[use]);
  const coming = useFree((s) => s.coming);
  const assets = useProject((p) => p.assets);
  const here = useMemo(() => new Set(Object.values(assets).flatMap((a) => (a.kind === 'audio' && a.status !== 'error' && a.rights?.url ? [a.rights.url] : []))), [assets]);
  const timer = useRef(0);
  const type = (next: string) => {
    typed(use, next);
    clearTimeout(timer.current);
    if (!next.trim()) void search(use);
    else if (next.trim().length > 2) timer.current = window.setTimeout(() => void search(use), PAUSE_MS);
  };
  const now = () => {
    clearTimeout(timer.current);
    void search(use);
  };
  useEffect(() => () => {
    clearTimeout(timer.current);
    stopAudition();
  }, []);
  return (
    <div className={css.free}>
      <SearchBox label={use === 'music' ? 'Search free music, in English' : 'Search free sounds, in English'} value={text} onChange={type} onKeyDownCapture={(e) => { if (e.key === 'Enter') now(); }} />
      {!asked && !busy && <div className={css.ideas}>{IDEAS[use].map((idea) => <button key={idea} type="button" onClick={() => look(use, { text: idea })}>{idea}</button>)}</div>}
      {(asked || busy) && (
        <Segmented label="Which licences" value={credit} onChange={(next) => look(use, { credit: next })} options={[{ value: 'none', label: 'No credit needed' }, { value: 'any', label: 'All', title: 'Also what asks for the name of its maker beside the video' }]} />
      )}
      {items.length > 0 ? (
        <ul className={css.list} data-dim={(busy && page === 1) || undefined}>
          {items.map((sound) => <Row key={sound.id} sound={sound} label={label} spelled={spelled} here={here.has(sound.pageUrl)} coming={coming.includes(sound.id)} onTake={onTake} onDrop={onDrop} />)}
        </ul>
      ) : busy ? (
        <ul className={css.list} aria-label="Searching">{Array.from({ length: 6 }, (_, i) => <li key={i} className={css.waiting} />)}</ul>
      ) : error ? (
        <Empty icon={<WifiOff size={20} />} title={error.message} actions={<Button size="sm" onClick={now}>Try again</Button>}>{error.hint}</Empty>
      ) : asked && (
        <Empty icon={<SearchX size={20} />} title={`Nothing found for "${asked}".`} actions={credit === 'none' && <Button size="sm" onClick={() => look(use, { credit: 'any' })}>Search all licences</Button>}>Try fewer or simpler words, in English.</Empty>
      )}
      {items.length > 0 && error && <p>{error.message}</p>}
      {items.length > 0 && (more || error) && <Button size="sm" busy={busy} onClick={() => void search(use, page + 1)}>{error ? 'Try again' : 'Show more'}</Button>}
      {items.length > 0 && <p>Found through Openverse. Their makers let everybody use them, also in ads. Nobody checks who uploads there, so leave out a tune you know from somewhere else.</p>}
    </div>
  );
}

interface RowProps extends Pick<FreeSoundsProps, 'label' | 'onTake'> {
  sound: FreeSound;
  spelled: boolean;
  here: boolean;
  coming: boolean;
  onDrop: FreeSoundsProps['onDrop'] | undefined;
}

const Row = memo(function Row({ sound, label, spelled, here, coming, onTake, onDrop }: RowProps) {
  const playing = useAudition((s) => s.id === sound.id);
  const { title, author, source, seconds, license, credit } = sound;
  const take = () => {
    stopAudition();
    onTake(sound);
  };
  return (
    <li
      className={css.row}
      {...(onDrop && { draggable: true, onDragStart: (e) => startDrag(e, { type: 'build', kind: 'audio', seconds: seconds || 5, build: (spot) => onDrop(sound, spot) }, title), onDragEnd: endDrag })}
    >
      <IconButton
        size="sm" label={playing ? 'Stop' : `Listen to ${title}`} on={playing} icon={playing ? <Pause size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
        onClick={() => auditionAt(sound.id, sound.previewUrl, title, 'Its page may still have it. Click the name of its maker to open that.')}
      />
      <div>
        <b title={title}>{title}</b>
        <small>
          <a href={sound.pageUrl} target="_blank" rel="noreferrer" draggable={false} title={`Its page at ${source}`}>{author || source}</a>
          <span title={credit ? 'Its maker has to be named, in the text of the post or on the picture.' : 'Use it without naming anybody.'}>{credit ? `${license}, name the maker` : license}</span>
        </small>
      </div>
      {here && <Tip label="In your library"><Check size={13} aria-label="In your library" /></Tip>}
      {seconds > 0 && <small>{clock(seconds)}</small>}
      {spelled ? <Button size="sm" busy={coming} onClick={take}>{label}</Button> : coming ? <span className={css.coming}><Spinner size={14} /></span> : <IconButton size="sm" label={label} icon={<Plus size={14} />} onClick={take} />}
    </li>
  );
});
