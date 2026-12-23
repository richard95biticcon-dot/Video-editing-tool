/** What was pasted: a web address, or a place on this computer. And how an episode of a podcast is described. */
import type { Episode } from '@cutroom/core';
import { ago, bytes, clock } from '../../../lib/format';

/** The web address in a line, or null when it is a path. */
export function linkOf(line: string): string | null {
  if (/^(https?|feed|pcast|itpc|podcasts?):\/\/\S+$/i.test(line)) return line;
  // The beginning is often lost on the way: "www.dropbox.com/s/…".
  if (/^([\w-]+\.)+[a-z]{2,}\/\S+$/i.test(line)) return `https://${line}`;
  if (/^([/~\\]|[a-z]:\\)/i.test(line)) return null;
  // Copied out of a message, with words or brackets around it.
  return /https?:\/\/[^\s<>"]+/i.exec(line)?.[0].replace(/[),.;:!?']+$/, '') ?? null;
}

export const aboutEpisode = ({ at, seconds, sizeBytes }: Episode, now = Date.now()): string =>
  [at === undefined ? '' : ago(at, now), seconds ? clock(seconds) : '', sizeBytes ? bytes(sizeBytes) : ''].filter(Boolean).join(' · ');
