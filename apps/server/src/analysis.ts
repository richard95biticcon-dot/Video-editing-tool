/** Looks and listens through media on request: pauses, loudness, which passages are louder than others, beats, what repeats in music, how a voice was recorded, cuts, and the best seconds of a film. */
import { findLevels, type AnalysisKind, type Asset, type Job, type Transcript } from '@cutroom/core';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { findBeats } from './beats';
import { ServerError } from './contracts';
import type { Ffmpeg } from './ffmpeg';
import { readJson } from './files';
import { isFinished, type JobQueue } from './jobs';
import { TRANSCRIPT, type Library } from './library';
import { PRIORITY, type Pool } from './pool';
import { measureVoice } from './recording';
import { findRepeats, LONGEST } from './repeats';
import { findScenes } from './scenes';
import { measureSound, TICK, type Sound } from './sound';
import { findWorth } from './worth';

const DOING: Record<AnalysisKind, string> = {
  silence: 'Finding pauses', loudness: 'Measuring loudness', levels: 'Finding loud and quiet passages', beats: 'Finding the beat', repeats: 'Finding what sounds alike',
  voice: 'Listening to the voice', scenes: 'Finding cuts', worth: 'Finding the best seconds',
};
/** These look at the picture. The others listen. */
const LOOKS: readonly AnalysisKind[] = ['scenes', 'worth'];

export class Analyzer {
  constructor(private readonly library: Library, private readonly queue: JobQueue, private readonly ffmpeg: Ffmpeg, private readonly pool: Pool) {
    queue.register<{ what: AnalysisKind[] }>('analyze', {
      concurrency: 2,
      onRestart: () => 'resume',
      run: ({ job, state, signal, progress }) => this.run(job.projectId, job.assetId!, state.what, signal, progress),
    });
  }

  async start(projectId: string, assetId: string, what: AnalysisKind[]): Promise<Job> {
    const { asset } = await this.library.find(projectId, assetId);
    if (what.some((kind) => !LOOKS.includes(kind)) && !asset.hasAudio) throw new ServerError('invalid', `"${asset.name}" has no sound to listen to.`, undefined, 422);
    if (what.includes('repeats') && asset.duration > LONGEST) throw new ServerError('invalid', `"${asset.name}" is longer than ${LONGEST / 60} minutes, too long for a piece of music.`, 'Cut out the song first, and import that.', 422);
    if (what.includes('scenes') && !asset.hasVideo) throw new ServerError('invalid', `"${asset.name}" is not a video, so there are no cuts to find.`, undefined, 422);
    if (what.includes('worth') && asset.kind !== 'video') throw new ServerError('invalid', `"${asset.name}" is not a video, so it has no seconds to compare.`, undefined, 422);
    return this.queue.start({ projectId, kind: 'analyze', title: `${what.map((kind) => DOING[kind]).join(', ')} in "${asset.name}"`, assetId }, { what });
  }

  private async run(projectId: string, assetId: string, what: AnalysisKind[], signal: AbortSignal, progress: (value: number | null, message?: string) => void): Promise<Partial<Job>> {
    const found: Partial<Asset> = {};
    const notes: string[] = [];
    let sound: Sound | undefined;
    const listen = async () => (sound ??= await measureSound(await this.need(projectId, assetId, 'audio', signal), signal));
    for (const [i, kind] of what.entries()) {
      progress(i / what.length, DOING[kind]);
      await this.pool.run(async () => {
        if (kind === 'silence') {
          const { silences, voiced, voicedMost } = await listen();
          Object.assign(found, { silences, voiced, voicedMost });
        } else if (kind === 'loudness') {
          const { loudness } = await listen();
          if (loudness === null) notes.push('It is silent from start to end.');
          else found.loudness = loudness;
        } else if (kind === 'levels') {
          const heard = await readJson<Transcript>(join(this.library.folder(projectId, assetId), TRANSCRIPT));
          if (heard?.words.length) found.levels = findLevels(heard.words, (await listen()).energy, TICK);
          else notes.push('Nobody has listened to what is said in it yet, so its passages are not known.');
        } else if (kind === 'beats') {
          const music = await findBeats(await this.need(projectId, assetId, 'audio', signal), signal);
          if (!music) notes.push('No steady beat was found.');
          Object.assign(found, music ?? { beats: [], bpm: undefined });
        } else if (kind === 'repeats') {
          const path = await this.need(projectId, assetId, 'audio', signal);
          const known = found.beats ?? (await this.library.find(projectId, assetId)).asset.beats;
          if (!known?.length) Object.assign(found, (await findBeats(path, signal)) ?? { beats: [], bpm: undefined });
          const repeats = await findRepeats(path, known?.length ? known : found.beats!, signal);
          if (repeats) found.repeats = repeats;
          if (!repeats?.places.length) notes.push(repeats ? 'No two places in it sound alike.' : 'It is silent from start to end.');
        } else if (kind === 'voice') {
          const heard = await listen();
          const voice = await measureVoice(await this.need(projectId, assetId, 'audio', signal), heard, signal);
          if (voice) Object.assign(found, { voice, loudness: heard.loudness });
          else notes.push('It is silent from start to end.');
        } else if (kind === 'worth') {
          const path = await this.need(projectId, assetId, 'proxy', signal);
          const worth = await findWorth(this.ffmpeg, path, (await this.library.find(projectId, assetId)).asset, { signal });
          if (worth) found.worth = worth;
          else notes.push('It is too short to compare its seconds.');
        } else found.scenes = await findScenes(this.ffmpeg, await this.need(projectId, assetId, 'proxy', signal), { signal });
      }, { priority: PRIORITY.analysis, signal });
    }
    await this.library.change(projectId, assetId, (r) => {
      Object.assign(r.asset, found);
      for (const field of ['bpm', 'drive'] as const) if (r.asset[field] === undefined) delete r.asset[field];
    });
    return notes.length ? { message: notes.join(' ') } : {};
  }

  /** The file made at import. Waits for an import that is still running. */
  private async need(projectId: string, assetId: string, file: 'audio' | 'proxy', signal: AbortSignal): Promise<string> {
    for (;;) {
      const record = await this.library.find(projectId, assetId);
      const path = this.library.path(projectId, record, file);
      if (path) return path;
      if (!this.queue.list(projectId).some((j) => j.kind === 'import' && j.assetId === assetId && !isFinished(j.status))) throw new ServerError('conflict', `"${record.asset.name}" could not be prepared for this.`, 'Try its import again first.', 409);
      await wait(300, undefined, { signal });
    }
  }
}
