/** Where nobody says a word for a reason: a laugh, a clap, a line that the transcriber missed, or a pause that is meant. People hear it before they cut it out. */
import { exactFps } from '@cutroom/core';
import { Play } from 'lucide-react';
import { getSequence } from '../../../state/project';
import { getPlayer } from '../../../state/transport';
import { Button, Popover } from '../../../ui';
import css from './script.module.css';
import type { Pause, SpokenWord } from './text';

/** Seconds of what is said around it that are played along. */
const AROUND = 0.4;

export function playGap(words: readonly SpokenWord[], after: number): void {
  const fps = exactFps(getSequence().fps);
  getPlayer()?.play({ from: Math.max(0, Math.round((words[after]!.end - AROUND) * fps)), to: Math.round((words[after + 1]!.start + AROUND) * fps) });
}

export interface WordlessProps {
  words: readonly SpokenWord[];
  pause: Pause;
  left: number;
  top: number;
  onWrite: () => void;
  onCut: () => void;
  /** It may be shortened like any other pause again. */
  onFree: () => void;
  onClose: () => void;
}

export function Wordless({ words, pause: { after, seconds, reaction }, left, top, onWrite, onCut, onFree, onClose }: WordlessProps) {
  return (
    <Popover open width={270} onOpenChange={(open) => !open && onClose()} trigger={<span className={css.anchor} style={{ left, top }} />}>
      <div className={css.form}>
        {reaction ? <div><b>{seconds.toFixed(1)} seconds without words</b><p>It can be a laugh, a clap, or a line that nobody wrote down. Listen to it before you cut it out.</p></div>
          : <div><b>A pause of {seconds.toFixed(1)} seconds</b><p>It is meant, so "Clean up" and the clips made from this recording leave it alone.</p></div>}
        <footer>
          <Button size="sm" variant="primary" icon={<Play size={11} fill="currentColor" />} onClick={() => playGap(words, after)}>Play</Button>
          {reaction ? <Button size="sm" onClick={onWrite}>Write it down</Button> : <Button size="sm" onClick={onFree}>Unlock</Button>}
          <Button size="sm" onClick={onCut}>{reaction ? 'Cut it out' : 'Shorten it'}</Button>
        </footer>
      </div>
    </Popover>
  );
}
