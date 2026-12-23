/** Putting free music and sounds onto the timeline. */
import { clipEnd, exactFps, sequenceDuration, type FreeSound } from '@cutroom/core';
import { cutToFit } from '../editor/musicFit';
import type { DragPayload } from '../lib/drag';
import { showError, toast } from '../state/app';
import { getSequence, run, select, useProjectStore } from '../state/project';
import { currentSeconds } from '../state/transport';
import { bring, type SoundUse } from './free';

type Spot = Parameters<Extract<DragPayload, { type: 'build' }>['build']>[0];

/** Quieter than a voice, so that it adds to it instead of covering it. */
const SOFT = -8;

/** Fetches it and puts it on the timeline: music under the whole video, a sound at the playhead, or either of them where it was dropped. */
export async function place(sound: FreeSound, use: SoundUse, spot?: Spot): Promise<void> {
  const sequenceId = getSequence().id;
  const at = spot ?? { at: use === 'music' ? 0 : currentSeconds(), mode: 'place' as const };
  try {
    const asset = await bring(sound, use);
    if (useProjectStore.getState().project?.activeSequenceId !== sequenceId) return void toast(`"${asset.name}" is in your library.`, { tone: 'ok', detail: 'Another timeline is open now, so it was not put on it.' });
    const { output, notes } = run('add_clip', { assetId: asset.id, role: use, ...(use === 'sfx' ? { volume: SOFT } : {}), ...at }, { strict: true });
    select([output.clipId]);
    if (use === 'music' && !spot) underneath(asset.name, output.clipId, notes[0]);
  } catch (error) {
    showError(error, `"${sound.title}" could not be fetched.`);
  }
}

/** Says that music is under the video, and offers what is most likely wanted next. */
export function underneath(name: string, clipId: string, note = 'It goes down by itself when somebody talks. Change that in the mixer.'): void {
  const seq = getSequence();
  const music = seq.tracks.filter((t) => t.role === 'music' && !t.muted).flatMap((t) => t.clips);
  const mine = music.find((c) => c.id === clipId);
  if (!mine) return;
  const others = music.filter((c) => c !== mine && c.enabled && c.start < clipEnd(mine) && clipEnd(c) > mine.start).map((c) => c.id);
  const short = (sequenceDuration(seq) - clipEnd(mine)) / exactFps(seq.fps);
  const say = (detail: string, label?: string, act?: () => void) => toast(`"${name}" is under the video.`, { tone: 'ok', detail, ...(label && act ? { action: { label, run: act } } : {}) });
  if (others.length) say('There was music already, so both play together now.', 'Take the other out', () => run('delete_clips', { clipIds: others, ripple: 'none' }));
  else if (short > 1) say(`It is over ${Math.round(short)} seconds before the video.`, 'Make it long enough', () => void cutToFit({ clipId }));
  else say(note);
}
