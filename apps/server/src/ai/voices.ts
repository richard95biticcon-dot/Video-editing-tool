/** Who can speak: ready-made voices, copies of real ones, and presenters with a face. */
import type { Asset, CloneVoiceBody, Presenter, ProviderId, Voice } from '@cutroom/core';
import { randomUUID } from 'node:crypto';
import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { ServerError, type Media } from '../contracts';
import { fromUs, type Ffmpeg } from '../ffmpeg';
import { Cache } from './cache';
import { VENDORS, vendorOf } from './catalog';
import type { Connections } from './connections';
import { findSpeaker, type Installed } from './local/speakers';
import { speakLocally } from './local/speech';
import type { Vendor } from './model';
import { cloneVoice, elevenlabs } from './vendors/elevenlabs';
import { heygen, listPresenters } from './vendors/heygen';
import { local } from './vendors/local';

/**
 * POST /api/ai/voices -> Voice. Makes a voice from recordings of one person. It costs a voice slot of the ElevenLabs plan
 * and no money, and it makes no media, which is why it is not a generation. The new voice is in GET /api/ai/voices at once.
 */
export const CloneBody = z.strictObject({
  projectId: z.string().max(100),
  name: z.string().trim().min(1, 'the voice needs a name').max(100),
  assetIds: z.array(z.string().max(100)).min(1, 'pick a recording').max(10),
  parts: z.record(z.string().max(100), z.array(z.tuple([z.number().min(0), z.number().min(0)])).min(1).max(1000)).default({}),
  description: z.string().trim().max(500).optional(),
  consent: z.boolean().default(false),
  removeNoise: z.boolean().default(false),
}) satisfies z.ZodType<CloneVoiceBody>;

const KEEP_MS = 10 * 60_000;
/** One that was just installed should be there when somebody looks again. */
const KEEP_OWN_MS = 30_000;
/** Longer recordings make the upload slower and the copy no better. */
const SAMPLE_SECONDS = 180;
const SHORTEST = 10;
const SAMPLE_MS = 20_000;

/** Voices that belong to single models. `labels.model` says which, because one vendor can have several sets. */
const named = ({ id: provider, models }: Vendor): Voice[] =>
  models.flatMap(({ id, name: model, params, voices }) => {
    const list = voices ?? params.find((p) => p.key === 'voiceId')?.options?.map(({ value, label }) => [String(value), label] as const) ?? [];
    return list.map(([voice, label]) => {
      const [name, manner] = label.split(', ');
      return { id: voice, provider, name: name!, about: [manner, model].filter(Boolean).join(' · '), labels: { model: id } };
    });
  });

export interface VoicesOptions {
  connections: Connections;
  media: Media;
  ffmpeg: Ffmpeg;
  tempDir: string;
}

export class Voices {
  private readonly voices = new Cache<Voice[]>(KEEP_MS);
  private readonly own = new Cache<Installed[]>(KEEP_OWN_MS);
  private readonly faces = new Cache<Presenter[]>(KEEP_MS);

  constructor(private readonly options: VoicesOptions) {}

  /** Of one service, or of every one that is connected. One that does not answer is left out as long as others do, and so are those of this computer, which are only for trying out. */
  async list(provider?: ProviderId): Promise<Voice[]> {
    const { connections } = this.options;
    if (provider) return this.of(vendorOf(provider) ?? unknownService(provider));
    const speaking = VENDORS.filter((v) => v !== local && connections.has(v.id));
    const found = await Promise.allSettled(speaking.map((v) => this.of(v)));
    const voices = found.flatMap((f) => (f.status === 'fulfilled' ? f.value : []));
    const failed = found.find((f) => f.status === 'rejected');
    if (!voices.length && failed) throw failed.reason;
    return voices;
  }

  /** What a voice of this computer sounds like, as a wav file. */
  async sample(id: string): Promise<Buffer> {
    const voice = (await this.installed()).find((v) => v.id === id);
    if (!voice) throw new ServerError('not_found', 'This voice is not installed on this computer any more.', undefined, 404);
    const temp = (ext: string) => join(this.options.tempDir, `hello-${randomUUID()}.${ext}`);
    const path = temp('wav');
    try {
      // Every voice reads figures in its own language.
      await speakLocally(this.options.ffmpeg, voice.hello ?? '1, 2, 3, 4, 5.', path, { speed: 1, voice: id, temp, signal: AbortSignal.timeout(SAMPLE_MS) });
      return await readFile(path);
    } finally {
      await rm(path, { force: true });
    }
  }

  /** Who can be named as `avatarId` for heygen/presenter. */
  presenters(): Promise<Presenter[]> {
    const http = this.options.connections.open(heygen);
    return this.faces.get(heygen.id, () => listPresenters(http));
  }

  async clone({ projectId, assetIds, parts, consent, ...request }: z.infer<typeof CloneBody>): Promise<Voice> {
    if (!consent) throw new ServerError('invalid', 'Nobody has confirmed that the owner of this voice agrees.', 'Ask the person first, then confirm it and try again.', 422);
    const { connections, media, ffmpeg, tempDir } = this.options;
    const http = connections.open(elevenlabs);
    const recordings = await Promise.all(assetIds.map((id) => media.asset(projectId, id)));
    const silent = recordings.find((a) => !a.hasAudio);
    if (silent) throw new ServerError('invalid', `“${silent.name}” has no sound.`, 'Pick a recording in which the person speaks.', 422);
    const heard = ({ id, duration }: Asset): number => parts[id]?.reduce((sum, [start, end]) => sum + Math.max(0, Math.min(end, duration) - start), 0) ?? duration;
    if (recordings.reduce((sum, a) => sum + heard(a), 0) < SHORTEST) throw new ServerError('invalid', 'That is too short to copy a voice.', 'Use at least ten seconds. One or two minutes of clean speech work best.', 422);
    const samples: { path: string; type: string }[] = [];
    try {
      for (const { id } of recordings) {
        const path = join(tempDir, `voice-${randomUUID()}.mp3`);
        samples.push({ path, type: 'audio/mpeg' });
        const only = parts[id] ? ['-af', `aselect='${parts[id].map(([start, end]) => `between(t,${start},${end})`).join('+')}',asetpts=N/SR/TB`] : [];
        await ffmpeg.run([...fromUs(await media.file(projectId, id, 'audio')), '-vn', ...only, '-t', String(SAMPLE_SECONDS), '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '128k', path]);
      }
      return await cloneVoice(http, { ...request, samples });
    } finally {
      this.forget('elevenlabs');
      await Promise.all(samples.map(({ path }) => rm(path, { force: true })));
    }
  }

  /** After the key was changed, another account's voices apply. */
  forget(provider: ProviderId): void {
    this.voices.forget(provider);
    this.faces.forget(provider);
  }

  private installed(): Promise<Installed[]> {
    return this.own.get(local.id, async () => (await findSpeaker(this.options.ffmpeg))?.voices() ?? []);
  }

  private async of(vendor: Vendor): Promise<Voice[]> {
    if (vendor === local) return (await this.installed()).map(({ hello: _, ...voice }) => ({ ...voice, previewUrl: `/api/ai/voices/sample?${new URLSearchParams({ voice: voice.id })}` }));
    if (!vendor.voices) return named(vendor);
    const http = this.options.connections.open(vendor);
    return this.voices.get(vendor.id, () => vendor.voices!(http));
  }
}

function unknownService(id: string): never {
  throw new ServerError('not_found', `There is no service called “${id}”.`, undefined, 404);
}
