/** Studio voice: one switch for everything a recording of a voice needs, and back again. */
import { z } from 'zod';
import { volumeOf } from '../balance';
import { changedSince, STUDIO_PARTS, studioFindings, studioNow, studioSettings, studioValue, voicesAmong } from '../studioVoice';
import { SILENCE_DB, type Clip, type StudioSettings } from '../types';
import { command, CommandError } from './define';
import { clipIds } from './schemas';

/** A volume that moves goes up or down as a whole. */
function put(clip: Clip, { volume, ...tone }: StudioSettings): void {
  Object.assign(clip.audio, tone);
  const by = volume - volumeOf(clip);
  if (!by) return;
  const to = (db: number) => (db <= SILENCE_DB ? db : Math.round(Math.min(12, Math.max(SILENCE_DB, db + by)) * 100) / 100);
  clip.audio.volume = to(clip.audio.volume);
  for (const key of clip.keyframes['audio.volume'] ?? []) key.v = to(key.v);
}

/** Puts back what was there before, except for what was changed by hand since. Returns that. */
function switchOff(clip: Clip): string[] {
  const own = changedSince(clip);
  const now = studioNow(clip);
  const back: StudioSettings = { ...clip.audio.studio!.before };
  for (const key of own) back[key] = now[key];
  if (own.includes('deHum')) back.humHz = now.humHz;
  put(clip, back);
  delete clip.audio.studio;
  return STUDIO_PARTS.filter(({ key }) => own.includes(key)).map(({ noun }) => noun);
}

const list = (words: string[]): string => (words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : (words[0] ?? ''));

export const studioVoiceCommands = [
  command({
    name: 'studio_voice', title: 'Studio voice', group: 'edit',
    description:
      'One switch that makes somebody recorded on a phone or in a room sound as if recorded in a studio: noise, hum, rumble, the echo of the room, S sounds, evenness and volume (-16 LUFS). Each is set from what was measured in the recording and only as far as it needs it, so a clean recording hardly changes. on: false puts back what was there before, except for what was changed by hand since. Use it on every clip of a recording that sounds bad or was made without care. Not for music or effects. The recording has to be listened to once before: analyze_media with "voice". It cannot take away music or people talking behind the voice; clean-voice (generate) can.',
    input: z.object({ clipIds, on: z.boolean().default(true) }),
    run(ctx, { clipIds: ids, on }) {
      const clips = ids.map((id) => ctx.clip(id).clip);
      if (!on) {
        const were = clips.filter((clip) => clip.audio.studio);
        const kept = [...new Set(were.flatMap(switchOff))];
        if (!were.length) ctx.note('Studio voice was not on.');
        else if (kept.length) ctx.note(kept.length > 1 || kept[0] === 'S sounds' ? `Studio voice is off. You changed ${list(kept)} since, so they stay as they are.` : `Studio voice is off. You changed the ${kept[0]} since, so it stays as it is.`);
        return { changed: were.map((clip) => clip.id), set: {} };
      }
      const voices = voicesAmong(ctx.project.assets, ctx.seq, ids);
      if (!voices.length) throw new CommandError(`"${clips[0]!.name}" is not a recording of a voice.`, 'Choose a clip in which somebody speaks.');
      const unheard = voices.find(({ asset }) => !asset.voice || asset.loudness === undefined);
      if (unheard) throw new CommandError(`Nobody has listened to the voice in "${unheard.asset.name}" yet.`, `Run analyze_media with "voice" on ${unheard.asset.id} first.`);
      const set: Record<string, Record<string, string>> = {};
      const nouns = new Set<string>();
      for (const { clip, asset } of voices) {
        const before = clip.audio.studio?.before ?? studioNow(clip);
        const wanted = studioSettings(asset.voice!, asset.loudness!);
        // Without a hum its pitch says nothing.
        put(clip, { ...wanted, ...(!wanted.deHum && { humHz: before.humHz }) });
        clip.audio.studio = { assetId: asset.id, set: studioNow(clip), before };
        const found = studioFindings(asset.voice!, asset.loudness!);
        const made = STUDIO_PARTS.filter(({ key }) => wanted[key]);
        set[asset.name] = Object.fromEntries(made.map(({ key, name }) => [name, `${studioValue(key, wanted[key])}, because: ${found[key]}`]));
        for (const { noun } of made) nouns.add(noun);
      }
      const whose = voices.length > 1 ? 'these voices' : 'this voice';
      ctx.note(nouns.size ? `Set for ${whose}: ${list(STUDIO_PARTS.map(({ noun }) => noun).filter((noun) => nouns.has(noun)))}.` : `Nothing had to be set for ${whose}: recorded as it should be.`);
      const left = clips.length - voices.length;
      if (left) ctx.note(`${left} of the clips ${left > 1 ? 'are' : 'is'} no recording of a voice and stayed as before.`);
      return { changed: voices.map(({ clip }) => clip.id), set };
    },
  }),
];
