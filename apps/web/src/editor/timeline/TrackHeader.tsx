import { type Track, type TrackRole } from '@cutroom/core';
import { Eye, EyeOff, Lock, LockOpen, MoreHorizontal, Volume2, VolumeX } from 'lucide-react';
import { memo, useState, type CSSProperties } from 'react';
import { getSequence, run } from '../../state/project';
import { IconButton, Menu, type MenuEntry } from '../../ui';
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

export function trackMenu(track: Track, rename: () => void): MenuEntry[] {
  const same = getSequence().tracks.filter((t) => t.kind === track.kind);
  const index = same.indexOf(track);
  // On screen, sound tracks run downward while picture tracks stack upward.
  const up = track.kind === 'video' ? 1 : -1;
  const set = (fields: Omit<Parameters<typeof run<'set_track'>>[1], 'trackId'>) => run('set_track', { trackId: track.id, ...fields });
  return [
    { label: 'Rename', run: rename },
    { label: 'Used for', items: ROLES.filter((r) => r.kind === track.kind).map((r) => ({ label: r.label, checked: track.role === r.value, run: () => void set({ role: track.role === r.value ? null : r.value }) })) },
    'line',
    { label: 'Protect from AI', checked: track.aiLocked, run: () => void set({ aiLocked: !track.aiLocked }) },
    { label: 'Lock', checked: track.locked, run: () => void set({ locked: !track.locked }) },
    track.kind === 'audio' && { label: 'Solo', checked: track.solo, run: () => void set({ solo: !track.solo }) },
    track.kind === 'audio' && { label: 'Lower under speech', checked: track.duck.enabled, run: () => void set({ duck: { enabled: !track.duck.enabled } }) },
    'line',
    { label: 'Close gaps', disabled: !track.clips.length || track.locked, run: () => void run('close_gaps', { trackId: track.id }) },
    { label: 'Move up', disabled: !same[index + up], run: () => void run('move_track', { trackId: track.id, index: index + up }) },
    { label: 'Move down', disabled: !same[index - up], run: () => void run('move_track', { trackId: track.id, index: index - up }) },
    { label: track.kind === 'video' ? 'Add video track above' : 'Add audio track below', run: () => void run('add_track', { kind: track.kind, index: index + 1 }) },
    'line',
    { label: track.clips.length ? 'Delete track and its clips' : 'Delete track', tone: 'danger', disabled: track.locked, run: () => void run('remove_track', { trackId: track.id }) },
  ];
}

export const TrackHeader = memo(function TrackHeader({ track }: { track: Track }) {
  const [renaming, setRenaming] = useState(false);
  const silent = track.kind === 'audio';
  const set = (fields: Omit<Parameters<typeof run<'set_track'>>[1], 'trackId'>) => run('set_track', { trackId: track.id, ...fields });
  return (
    <div className={css.header} data-track-header={track.id} style={{ width: 172, '--c': `var(--clip-${track.role ? COLORS[track.role] : silent ? 'audio' : 'video'})` } as CSSProperties}>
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
      <Menu trigger={<button type="button" className={css.more} data-quiet="" aria-label={`Options for ${track.name}`}><MoreHorizontal size={14} /></button>} entries={() => trackMenu(track, () => setRenaming(true))} />
      <div className={css.resize} onPointerDown={(e) => resizeTrack(e, track)} />
    </div>
  );
});
