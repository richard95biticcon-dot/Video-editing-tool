/** Shows on the timeline which cut is open, and which of its two clips change. */
import type { Track } from '@cutroom/core';
import { edgeOf } from '../panels/transitions/cuts';
import { useTrim } from './store';
import css from './trim.module.css';

export function TrimMark({ track, ppf }: { track: Track; ppf: number }) {
  const subject = useTrim((s) => s.open?.subject);
  const index = subject ? track.clips.findIndex((clip) => clip.id === subject.clipId) : -1;
  if (!subject || index < 0) return null;
  return <i className={css.mark} data-side={subject.side} style={{ left: edgeOf(track, index, subject.where).at * ppf }} />;
}
