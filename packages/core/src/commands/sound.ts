/** Edits made from what was measured in the sound. */
import { z } from 'zod';
import { balance, duckBy, isBalanced, markBalanced, turnBy, volumeOf, type Change } from '../balance';
import { soundsOnCut } from '../cutsound';
import { heardLong, spokenLevels, unevenIn } from '../levels';
import { speaksIn, wasHeard } from '../sounds';
import { exactFps } from '../time';
import { removeClip } from '../timeline';
import type { Asset, Clip } from '../types';
import { command, type CommandContext } from './define';
import { clipFromAsset, putClip, sourceRange } from './edit';

/** What a sequence may be made for: podcasts and television want other levels than feeds, and somebody chose that on purpose. */
const CHOSEN = [-16, -23];
const FEEDS = -14;

const amount = (by: number): string => `${Math.abs(Math.round(by * 10) / 10)} dB ${by > 0 ? 'louder' : 'quieter'}`;

/** "\"Anna\" 4.2 dB louder, \"Ben\" 2 dB quieter and 3 more" */
function listChanges(changes: Change[]): string {
  const most = new Map<string, number>();
  for (const { asset, clip, by } of changes) {
    const name = asset?.name ?? clip.name;
    if (Math.abs(by) > Math.abs(most.get(name) ?? 0)) most.set(name, by);
  }
  const lines = [...most].map(([name, by]) => `"${name}" ${amount(by)}`);
  return `${lines.slice(0, 3).join(', ')}${lines.length > 3 ? ` and ${lines.length - 3} more` : ''}`;
}

/** What it changes that these clips play their recordings evenly from now on. Empty when nothing in them stood out. */
export function evenedOut({ project, seq }: CommandContext, clips: readonly Clip[]): string {
  const { passages, louder, most, files } = unevenIn(project.assets, clips, seq.fps);
  if (!passages) return '';
  const [what, were] = passages > 1 ? [`${passages} passages`, 'were up to'] : ['a passage', 'was'];
  return `Evened out ${what} in ${files.length > 1 ? `${files.length} recordings` : `"${files[0]!.name}"`} that ${were} ${most} dB ${louder === passages ? 'louder' : louder ? 'louder or quieter' : 'quieter'} than the rest.`;
}

/** A voice whose passages cannot be compared, because nobody has listened to what it says. */
const longWithoutWords = ({ project: { assets }, fps }: CommandContext, clips: readonly Clip[]): Asset | undefined =>
  heardLong(assets, clips, fps).find((asset) => !wasHeard(asset) && !spokenLevels(assets, asset));

export const soundCommands = [
  command({
    name: 'balance_mix', title: 'Balance the sound', group: 'edit',
    // The copilot has balance_sound, which measures first.
    ai: false,
    description: 'Sets the volume of everything on the sequence from measured loudness: voices equally loud, passage by passage, music under speech, effects not louder than the voices, and the target loudness of the finished file.',
    input: z.object({
      levels: z.array(z.object({
        clipIds: z.array(z.string()).min(1).describe('Clips that sound alike, such as all pieces of one recording.'),
        loudness: z.number().describe('LUFS, with everything but their volume applied.'),
        loudest: z.number().describe('LUFS of the loudest 0.4 seconds.'),
        even: z.boolean().optional().describe('Measured with the passages of its recording at one level, so the clips play it like that from now on.'),
      })).min(1).max(5000),
    }),
    run(ctx, { levels }) {
      const { seq } = ctx;
      const { assets } = ctx.project;
      const { changes, spoken: talking, unsure, duck, voices, faint } = balance(ctx.project, seq, levels, exactFps(seq.fps));
      const free = changes.filter(({ track }) => ctx.canEdit(track));
      for (const { clip, by } of free) turnBy(clip, by);
      const ours = talking.flatMap(({ clip, track }) => (ctx.canEdit(track) ? clip : []));
      const even = new Set(levels.flatMap((level) => (level.even ? level.clipIds : [])));
      const evened = ours.filter((clip) => even.has(clip.id) && !clip.audio.even);
      for (const clip of evened) clip.audio.even = true;
      for (const clip of ours) if (!isBalanced(assets, clip)) markBalanced(assets, clip);
      const making = duck.filter((track) => ctx.canEdit(track));
      for (const track of making) track.duck = { ...track.duck, amount: duckBy(track), enabled: true };
      const target = CHOSEN.includes(seq.loudness) ? seq.loudness : FEEDS;
      const levelled = seq.loudness !== target || seq.masterVolume !== 0;
      Object.assign(seq, { loudness: target, masterVolume: 0 });

      const of = (group: Change['group']) => free.filter((c) => c.group === group);
      const nameOf = ({ assetId = '', name }: Clip) => assets[assetId]?.name ?? name;
      const [spoken, music, effects] = [of('voice'), of('music'), of('effects')];
      const said = [
        evenedOut(ctx, evened),
        spoken.length ? `${voices > 1 ? 'Voices are equally loud now' : 'Voice'}: ${listChanges(spoken)}.` : '',
        music.length || making.length ? `Music: ${[music.length ? listChanges(music) : '', making.length ? 'goes down while someone speaks' : ''].filter(Boolean).join(', ')}.` : '',
        effects.length ? `Turned down so they do not cover the voice: ${listChanges(effects)}.` : '',
        faint.length ? `"${nameOf(faint[0]!)}" is so quiet that it could not be raised enough.` : '',
        unsure.length ? `"${nameOf(unsure[0]!)}" was not turned up, because ${speaksIn(assets[unsure[0]!.assetId ?? ''] ?? {}) === false ? 'nothing in it sounds like a voice' : 'nobody knows yet whether somebody speaks in it'}. If somebody does, ${ctx.actor === 'ai' ? 'say so with set_asset (role voiceover or talking-head)' : 'choose that in the library under "What it is"'}, then balance once more.` : '',
        free.length < changes.length ? 'Locked tracks stayed as they were.' : '',
      ].filter(Boolean);
      if (!said.length && !levelled) ctx.note('The sound was balanced already. Nothing had to change.');
      else {
        ctx.note('The sound is balanced.');
        if (said.length) ctx.note(said.join(' '));
        ctx.note(`The finished file comes out at ${target} LUFS.`);
      }
      const wordless = longWithoutWords(ctx, ours);
      if (wordless) ctx.note(`Loud and quiet passages in "${wordless.name}" stay, because nobody knows yet what is said in it. ${ctx.actor === 'ai' ? 'Call transcribe for it, then this once more.' : 'Choose "Get the words" in the Script panel, then balance once more.'}`);
      const about = (list: Change[]) => list.map(({ clip, by }) => ({ clipId: clip.id, by: Math.round(by * 10) / 10, volume: Math.round(volumeOf(clip) * 10) / 10 }));
      return { changed: free.map((c) => c.clip.id), evened: evened.map((c) => c.id), voices: about(spoken), music: about(music), effects: about(effects), duckingOn: making.map((t) => t.name), loudness: target };
    },
  }),

  command({
    name: 'sound_on_cuts', title: 'Sound on the cut', group: 'edit',
    // The copilot has cut_sound, which makes the sound and finds its loudest moment first.
    ai: false,
    description: 'Puts a short sound on cuts so that its loudest moment falls on them, in place of the one that is there. Without a sound it takes off the one that is there.',
    input: z.object({
      at: z.array(z.number().min(0)).min(1).max(5000).describe('Seconds of the cuts.'),
      assetId: z.string().nullable().describe('The sound, or null for none.'),
      loudest: z.record(z.string(), z.number().min(0)).describe('Every file that is used for this, with the second at which it is loudest.'),
      volume: z.number().min(-60).max(12).default(-8).describe('dB. Quieter than a voice, so that it adds to it instead of covering it.'),
    }),
    run(ctx, { at, assetId, loudest, volume }) {
      const rate = exactFps(ctx.fps);
      const cuts = [...new Set(at.map((seconds) => ctx.frames(seconds)))];
      for (const { track, clip } of cuts.flatMap((cut) => soundsOnCut(ctx.seq, cut, loudest))) {
        if (ctx.canEdit(track)) removeClip(track, clip.id);
        else ctx.note(`"${track.name}" is locked, so the sound there stayed.`);
      }
      if (!assetId) return { clipIds: [] };
      const asset = ctx.asset(assetId);
      const lead = loudest[assetId] ?? 0;
      const clipIds = cuts.map((cut) => {
        const early = Math.max(0, lead - cut / rate);
        const clip = clipFromAsset(ctx, asset, early ? 0 : Math.round(cut - lead * rate), sourceRange(ctx, asset, { from: early }));
        clip.audio.volume = volume;
        putClip(ctx, clip, { role: 'sfx', mode: 'place' });
        return clip.id;
      });
      return { clipIds };
    },
  }),
];
