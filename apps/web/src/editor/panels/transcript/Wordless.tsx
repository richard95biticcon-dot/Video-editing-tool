/** Where something is heard and nobody wrote down what: a laugh, a clap, or a line that the transcriber missed. Only a person can tell which, so they hear it first. */
import { exactFps } from '@cutroom/core';
import { Play } from 'lucide-react';
import { getSequence } from '../../../state/project';
import { getPlayer } from '../../../state/transport';
import { Button, Popover } from '../../../ui';
import css from './script.module.css';
import type { SpokenWord } from './text';

/** Seconds of what is said around it that are played along. */
const AROUND = 0.4;

export interface WordlessProps {
  words: readonly SpokenWord[];
  /** Position of the word before it. */
  after: number;
  /** How long it is heard. */
  seconds: number;
  left: number;
  top: number;
  onWrite: () => void;
  onCut: () => void;
  onClose: () => void;
}

export function Wordless({ words, after, seconds, left, top, onWrite, onCut, onClose }: WordlessProps) {
  const play = () => {
    const fps = exactFps(getSequence().fps);
    getPlayer()?.play({ from: Math.max(0, Math.round((words[after]!.end - AROUND) * fps)), to: Math.round((words[after + 1]!.start + AROUND) * fps) });
  };
  return (
    <Popover open width={270} onOpenChange={(open) => !open && onClose()} trigger={<span className={css.anchor} style={{ left, top }} />}>
      <div className={css.form}>
        <div><b>{seconds.toFixed(1)} seconds without words</b><p>It can be a laugh, a clap, or a line that nobody wrote down. Listen to it before you cut it out.</p></div>
        <footer>
          <Button size="sm" variant="primary" icon={<Play size={11} fill="currentColor" />} onClick={play}>Play</Button>
          <Button size="sm" onClick={onWrite}>Write it down</Button>
          <Button size="sm" onClick={onCut}>Cut it out</Button>
        </footer>
      </div>
    </Popover>
  );
}
