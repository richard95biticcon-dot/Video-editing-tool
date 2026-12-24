import { busesOf, busOf, mainTrack, soundTracks, type Track, type TrackRole } from '@cutroom/core';
import { Eye, EyeOff, Inbox, Lock, LockOpen, MoreHorizontal, Volume2, VolumeX } from 'lucide-react';
import { memo, useState, type CSSProperties } from 'react';
import { getProject, getSequence, run, select } from '../../state/project';
import { IconButton, Menu, Tip, type MenuEntry } from '../../ui';
import { toggleClosedUp } from '../actions';
import { withOwn } from '../pairs';
import { newSoundGroup } from '../panels/audio/store';
import { HEADER } from './geometry';
import { resizeTrack } from './gestures';
import css from './timeline.module.css';

const COLORS: Record<TrackRole, string> = { main: 'video', broll: 'video', overlay: 'text', captions: 'caption', voice: 'audio', music: 'music', sfx: 'audio' };

const ROLES: { value: TrackRole; label: string; kind: Track['kind'] }[] = [
  { value: 'main', label: 'Main story', kind: 'video' },
  { value: 'broll', label: 'B-roll', kind: 'video' },
  { value: 'overlay', label: 'Titles and overlays', kind: 'video' },
  { value: 'captions', label: 'Captions', kind: 'video' },
  { value: 'voice', label: 'Voice', kind: 'audio' },
  { value: 'music', label: 'Music', kind: 'audio' },
  { value: 'sfx', label: 'Sound effects', kind: 'audio' },
];

const receive = (track: Track): void => void run('set_target', { trackId: track.id, on: !track.target });
/** As a double click on the name does. */
const rename = (track: Track): void => void document.querySelector(`[data-track-header="${track.id}"] [title]`)?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
const LOCKED = 'This track is locked.';

export function trackMenu(track: Track): MenuEntry[] {
  const seq = getSequence();
  const { assets } = getProject();
  const same = seq.tracks.filter((t) => t.kind === track.kind);
  const index = same.indexOf(track);
  // On screen, sound tracks run downward while picture tracks stack upward.
  const up = track.kind === 'video' ? 1 : -1;
  const set = (fields: Omit<Parameters<typeof run<'set_track'>>[1], 'trackId'>) => run('set_track', { trackId: track.id, ...fields });
  return [
    { label: 'Rename', run: () => rename(track) },
    { label: 'Used for', items: ROLES.filter((r) => r.kind === track.kind).map((r) => ({ label: r.label, checked: track.role === r.value, run: () => void set({ role: track.role === r.value ? null : r.value }) })) },
    // Captions stand where their words are heard, so nothing else is sent to their track.
    track.role !== 'captions' && { label: 'Receives new clips', checked: Boolean(track.target), run: () => receive(track) },
    mainTrack(seq)?.id === track.id && { label: 'Without gaps', shortcut: 'edit.closed-up', checked: Boolean(seq.closedUp), disabled: track.locked, why: LOCKED, run: toggleClosedUp },
    'line',
    { label: 'Protect from AI', checked: track.aiLocked, run: () => void set({ aiLocked: !track.aiLocked }) },
    { label: 'Lock', checked: track.locked, run: () => void set({ locked: !track.locked }) },
    track.kind === 'audio' && { label: 'Solo', checked: track.solo, run: () => void set({ solo: !track.solo }) },
    track.kind === 'audio' && { label: 'Lower under speech', checked: track.duck.enabled, run: () => void set({ duck: { enabled: !track.duck.enabled } }) },
    soundTracks(seq, assets).includes(track) && { label: 'Plays into', items: [
      ...busesOf(seq).map(({ id, name }): MenuEntry => ({ label: name, checked: busOf(seq, track, assets).id === id, run: () => void set({ group: id }) })),
      'line',
      { label: 'New group…', run: () => newSoundGroup(track.name, [track.id]) },
    ] },
    'line',
    { label: 'Select all of its clips', disabled: !track.clips.length, why: 'This track is empty.', run: () => select([...withOwn(getProject(), seq, track.clips.map((c) => c.id))]) },
    { label: 'Close gaps', disabled: !track.clips.length || track.locked, why: track.locked ? LOCKED : 'This track is empty.', run: () => void run('close_gaps', { trackId: track.id }) },
    { label: 'Move up', disabled: !same[index + up], why: 'It is the top one already.', run: () => void run('move_track', { trackId: track.id, index: index + up }) },
    { label: 'Move down', disabled: !same[index - up], why: 'It is the bottom one already.', run: () => void run('move_track', { trackId: track.id, index: index - up }) },
    { label: track.kind === 'video' ? 'Add video track above' : 'Add audio track below', run: () => void run('add_track', { kind: track.kind, index: index + 1 }) },
    'line',
    { label: track.clips.length ? 'Delete track and its clips' : 'Delete track', tone: 'danger', disabled: track.locked, why: LOCKED, run: () => void run('remove_track', { trackId: track.id }) },
  ];
}

export const TrackHeader = memo(function TrackHeader({ track }: { track: Track }) {
  const [renaming, setRenaming] = useState(false);
  const silent = track.kind === 'audio';
  const set = (fields: Omit<Parameters<typeof run<'set_track'>>[1], 'trackId'>) => run('set_track', { trackId: track.id, ...fields });
  return (
    <div className={css.header} data-track-header={track.id} style={{ width: HEADER, '--c': `var(--clip-${track.role ? COLORS[track.role] : silent ? 'audio' : 'video'})` } as CSSProperties}>
      {track.role === 'captions' ? <span className={css.receive} /> : (
        <Tip label={track.target ? 'New clips go to this track. Click to let the app choose' : `Send new ${silent ? 'sounds' : 'clips'} to this track`}>
          <button type="button" className={css.receive} aria-pressed={Boolean(track.target)} aria-label={`${track.name} receives new clips`} data-quiet={track.target ? undefined : ''} onClick={() => receive(track)}><Inbox size={12} /></button>
        </Tip>
      )}
      <div className={css.name} onDoubleClick={() => setRenaming(true)} title={track.aiLocked ? `${track.name} (protected from AI)` : track.name}>
        {renaming ? (
          <input
            autoFocus
            defaultValue={track.name}
            aria-label="Track name"
            onFocus={(e) => e.target.select()}
            onBlur={(e) => {
              const name = e.target.value.trim();
              setRenaming(false);
              if (name && name !== track.name) set({ name });
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
              if (e.key === 'Escape') {
                e.currentTarget.value = track.name;
                e.currentTarget.blur();
              }
              e.stopPropagation();
            }}
          />
        ) : (
          track.name
        )}
      </div>
      {track.solo && <IconButton size="sm" label="Solo is on. Click to hear everything" icon={<b>S</b>} on onClick={() => set({ solo: false })} />}
      <IconButton size="sm" label={track.locked ? 'Unlock track' : 'Lock track'} icon={track.locked ? <Lock size={13} /> : <LockOpen size={13} />} on={track.locked} data-quiet={track.locked ? undefined : ''} onClick={() => set({ locked: !track.locked })} />
      {!silent && <IconButton size="sm" label={track.hidden ? 'Show track' : 'Hide track'} icon={track.hidden ? <EyeOff size={13} /> : <Eye size={13} />} on={track.hidden} data-quiet={track.hidden ? undefined : ''} onClick={() => set({ hidden: !track.hidden })} />}
      <IconButton size="sm" label={track.muted ? 'Unmute track' : 'Mute track'} icon={track.muted ? <VolumeX size={13} /> : <Volume2 size={13} />} on={track.muted} data-quiet={track.muted || silent ? undefined : ''} onClick={() => set({ muted: !track.muted })} />
      <Menu trigger={<button type="button" className={css.more} data-quiet="" aria-label={`Options for ${track.name}`}><MoreHorizontal size={14} /></button>} entries={() => trackMenu(track)} />
      <div className={css.resize} onPointerDown={(e) => resizeTrack(e, track)} />
    </div>
  );
});
