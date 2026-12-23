/** Edits for sound groups: which track plays into which, and what is done to everything in one of them. */
import { z } from 'zod';
import { busesOf, busOf, isIdle, isStanding, makeBus, soundTracks } from '../buses';
import { numbered } from '../defaults';
import type { Bus, Track } from '../types';
import { command, CommandError, type CommandContext } from './define';

/** As many of one's own as a person can still tell apart. */
const MOST = 12;
const share = z.number().min(0).max(1).optional();
const gain = z.number().min(-24).max(24).optional();
const named = z.string().trim().min(1).max(60);

function busNamed(ctx: CommandContext, id: string): Bus {
  const buses = busesOf(ctx.seq);
  const bus = buses.find((b) => b.id === id);
  if (!bus) throw new CommandError(`There is no sound group "${id}" on "${ctx.seq.name}".`, `Groups: ${buses.map((b) => (isStanding(b.id) ? b.id : `${b.id} (${b.name})`)).join(', ')}.`);
  return bus;
}

/** Tracks with sound that play into a group. Those the AI must not touch keep it from changing the group too. */
function playingInto(ctx: CommandContext, id: string): Track[] {
  const { assets } = ctx.project;
  const tracks = soundTracks(ctx.seq, assets).filter((t) => busOf(ctx.seq, t, assets).id === id);
  if (ctx.actor === 'ai') for (const track of tracks) ctx.assertEditable(track);
  return tracks;
}

/** One of the three that are always there is only stored while something about it is set, so that putting it back leaves nothing behind. */
function store(ctx: CommandContext, bus: Bus): void {
  const { seq } = ctx;
  const buses = seq.buses ?? [];
  const at = buses.findIndex((b) => b.id === bus.id);
  const plain = isStanding(bus.id) && isIdle(bus) && !bus.muted && !bus.solo;
  if (plain && at < 0) return;
  seq.buses = plain ? buses.filter((b) => b.id !== bus.id) : at < 0 ? [...buses, bus] : buses.map((b, i) => (i === at ? bus : b));
  if (!seq.buses.length) delete seq.buses;
}

/** Lets a track play into a group. `null` leaves it to what lies on the track. */
export function playInto(ctx: CommandContext, track: Track, id: string | null): void {
  if (id === null) delete track.bus;
  else track.bus = busNamed(ctx, id).id;
}

export const busCommands = [
  command({
    name: 'add_sound_group', title: 'New sound group', group: 'track',
    description: 'Makes a sound group in the mixer for tracks that are to be set as one, such as both guests of a talk or all sounds of one place. "voice", "music" and "effects" are always there, and every track plays into one of them by what lies on it, so most videos need no other. set_sound_group sets it, set_track moves a track into another one.',
    input: z.object({ name: named, trackIds: z.array(z.string()).max(100).default([]).describe('Tracks that play into it from now on.') }),
    run(ctx, { name, trackIds }) {
      const { seq } = ctx;
      if ((seq.buses ?? []).filter((b) => !isStanding(b.id)).length >= MOST) throw new CommandError(`There are ${MOST} sound groups already.`, 'Use one of them, or remove one that is not needed any more.');
      const tracks = trackIds.map((id) => ctx.track(id));
      if (ctx.actor === 'ai') for (const track of tracks) ctx.assertEditable(track);
      const bus = makeBus({ id: ctx.newId('bus'), name: numbered(name, busesOf(seq)) });
      seq.buses = [...(seq.buses ?? []), bus];
      for (const track of tracks) track.bus = bus.id;
      return { groupId: bus.id, name: bus.name, tracks: tracks.map((t) => t.name) };
    },
  }),

  command({
    name: 'set_sound_group', title: 'Change sound group', group: 'track',
    description: 'Sets a whole sound group at once ("voice", "music", "effects" or one made with add_sound_group): level, balance, mute, solo, tone, compressor and repair. This comes on top of what its tracks and clips are set to. Use it for "all voices warmer" or "the music as a whole 3 dB lower"; for a single recording use set_audio, for one track set_track, and balance_sound to make clips fit each other.',
    input: z.object({
      groupId: z.string().describe('"voice", "music", "effects" or an id.'),
      name: named.optional(),
      volume: z.number().min(-60).max(12).optional().describe('dB on top of its tracks; 0 = as they are, -60 = silent.'),
      pan: z.number().min(-1).max(1).optional(),
      muted: z.boolean().optional(), solo: z.boolean().optional(),
      eqLow: gain.describe('dB at 120 Hz and below.'), eqMid: gain.describe('dB around 1.8 kHz.'), eqHigh: gain.describe('dB above 7 kHz.'),
      highpass: z.number().min(0).max(1000).optional().describe('Hz; 0 = off.'),
      compress: share.describe('Evens out the sum of the group, so that several voices sit together: 0.2 to 0.4.'),
      deEss: share.describe('Softens sharp S sounds.'),
      deHum: share.describe('Takes out mains hum.'), humHz: z.number().min(45).max(65).optional(),
      deReverb: share.describe('Less echo of the room, taken out of each recording in the group.'),
      deNoise: share.describe('Less steady noise, taken out of each recording in the group that was listened to (analyze_media with "voice").'),
    }),
    run(ctx, { groupId, name, ...v }) {
      const before = busNamed(ctx, groupId);
      const tracks = playingInto(ctx, groupId);
      if (name !== undefined && isStanding(groupId)) throw new CommandError(`"${before.name}" is always there and keeps its name.`, 'Make a group of your own with add_sound_group.');
      const set = Object.fromEntries(Object.entries(v).filter(([, value]) => value !== undefined)) as Partial<Bus>;
      const others = busesOf(ctx.seq).filter((b) => b.id !== groupId);
      store(ctx, { ...before, ...set, ...(name !== undefined && { name: numbered(name, others) }) });
      if (v.deNoise) {
        const heard = new Set(tracks.flatMap((t) => t.clips.flatMap((c) => ctx.project.assets[c.assetId ?? ''] ?? [])).filter((a) => a.hasAudio && !a.voice));
        const names = [...heard].map((a) => `"${a.name}"`);
        if (names.length) ctx.note(`Nobody has listened to ${names.slice(0, 3).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''} yet, so the noise there stays until ${ctx.actor === 'ai' ? 'analyze_media has measured it ("voice")' : 'it is measured'}.`);
      }
      return { groupId, tracks: tracks.map((t) => t.name) };
    },
  }),

  command({
    name: 'remove_sound_group', title: 'Remove sound group', group: 'track',
    description: 'Takes away a sound group that was made with add_sound_group, with everything that was set on it. Its tracks play into voice, music or effects again, by what lies on them.',
    input: z.object({ groupId: z.string() }),
    run(ctx, { groupId }) {
      const bus = busNamed(ctx, groupId);
      if (isStanding(groupId)) throw new CommandError(`"${bus.name}" is always there.`, 'Its settings can be put back with set_sound_group.');
      playingInto(ctx, groupId);
      const { seq } = ctx;
      const tracks = seq.tracks.filter((t) => t.bus === groupId);
      for (const track of tracks) delete track.bus;
      seq.buses = seq.buses!.filter((b) => b.id !== groupId);
      if (!seq.buses.length) delete seq.buses;
      return { name: bus.name, tracks: tracks.map((t) => t.name) };
    },
  }),
];
