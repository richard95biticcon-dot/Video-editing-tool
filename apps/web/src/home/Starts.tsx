import type { ProjectKind } from '@cutroom/core';
import { Plus, Scissors, SquarePlay, Target } from 'lucide-react';
import { useState, type DragEvent } from 'react';
import { hasFiles } from '../lib/drag';
import { cx } from '../lib/format';
import { isPack, openPack } from '../pack/open';
import { filesFromDrop, type PickedFile } from '../state/uploads';
import { Spinner } from '../ui';
import css from './home.module.css';

const STARTS: { kind: ProjectKind; title: string; about: string; steps: string; drop: string; icon: typeof Target }[] = [
  { kind: 'ad', title: 'Make ads', about: 'Start from a product. Get angles, hooks, a script, voiceover and a set of variants to test.', steps: 'Product · Angles · Hooks · Script · Variants', drop: 'Drop product photos or footage', icon: Target },
  { kind: 'clip', title: 'Make clips', about: 'Start from a long video. Get its best moments as captioned vertical clips.', steps: 'Source · Moments · Style · Clips', drop: 'Drop a podcast, talk or stream', icon: Scissors },
  { kind: 'edit', title: 'Edit a video', about: 'Start from a blank timeline, with the AI beside you when you want it.', steps: 'Timeline · Effects · Colour · Sound', drop: 'Drop files or folders', icon: SquarePlay },
];

interface StartsProps {
  /** The one that is being opened. */
  busy: string | null;
  /** For whom a project file is that is dropped here. */
  clientId: string | undefined;
  onStart: (kind: ProjectKind, files?: PickedFile[]) => void;
}
export const Starts = ({ busy, clientId, onStart }: StartsProps) => (
  <div className={css.starts}>
    {STARTS.map((s) => <Start key={s.kind} {...s} clientId={clientId} busy={busy === s.kind} disabled={busy !== null} onStart={(files) => onStart(s.kind, files)} />)}
  </div>
);

function Start({ title, about, steps, drop, icon: Icon, kind, clientId, busy, disabled, onStart }: (typeof STARTS)[number] & { clientId: string | undefined; busy: boolean; disabled: boolean; onStart: (files?: PickedFile[]) => void }) {
  const [over, setOver] = useState(false);
  return (
    <button
      type="button"
      className={cx(css.start, over && css.over)}
      data-kind={kind}
      disabled={disabled}
      onClick={() => onStart()}
      onDragOver={(e: DragEvent) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e: DragEvent) => {
        e.preventDefault();
        setOver(false);
        void filesFromDrop(e.dataTransfer).then(async ([first, ...rest]) => {
          if (!first) return;
          if (await isPack(first.file)) void openPack(first.file, clientId);
          else onStart([first, ...rest]);
        });
      }}
    >
      <span className={css.startIcon}>{busy ? <Spinner size={20} /> : <Icon size={22} strokeWidth={1.7} />}</span>
      <strong>{title}</strong>
      <span>{about}</span>
      <small>{over ? 'Let go to start' : steps}</small>
      <em><Plus size={13} /> {drop}, or click to start</em>
    </button>
  );
}
