/** Brings ads up to date that stand on an older plan, each in its own place. */
import { z } from 'zod';
import { changesIn, hasResults, holdsWork, ingredients, plannedFor, usable, whyNotBuilt } from '../built';
import { aspectOf } from '../defaults';
import { spokenShot, voicePart } from '../filmed';
import { exactFps } from '../time';
import { allClips, sequenceDuration } from '../timeline';
import type { Range } from '../transcripts';
import type { Asset, Clip, Project, Sequence, Track } from '../types';
import { buildCommands } from './build';
import { command, invoke, type CommandContext } from './define';
import { named } from './pile';
import { recordAgain } from './repair';
import { dropScenes } from './scenes';
import { makeAgain, OWN_WORK } from './versions';

const buildAds = named(buildCommands, 'build_ads');

/** Why it is better left as it is, or null. */
function whyLeft(ctx: CommandContext, id: string, anyway: boolean): string | null {
  const seq = ctx.sequence(id);
  const [gone, shut] = [whyNotBuilt(ctx.project, seq), seq.tracks.find((t) => !ctx.canEdit(t) && (t.role === 'main' || t.clips.length))];
  if (gone) return gone;
  if (hasResults(ctx.project, id)) return 'It has results, so it stays the film that people saw. Build a new version beside it.';
  if (shut) return `Its track "${shut.name}" is ${shut.locked ? 'locked' : 'protected from AI edits'}.`;
  const work = anyway ? false : holdsWork(seq, 'plan');
  if (work === false) return null;
  const reason = work ? 'Somebody has worked on it, and that would be lost.' : 'It was built before the app noted who works on an ad, so there may be work in it.';
  if (ctx.actor !== 'ai') return reason;
  return `${reason}${changesIn(ctx.project, seq).includes('voices') ? ' With only "voices" it takes over just the new recordings, and that work stays.' : ''} ${OWN_WORK}`;
}

/** Puts an ad together from the plan as if it were new, in the place of the old one. Returns how many shots it still lacks. */
function buildAgain(ctx: CommandContext, old: Sequence): number {
  const { built, variant } = old;
  const nested = allClips(old).map(({ clip }) => clip.sequenceId);
  const [made] = invoke(ctx, buildAds, {
    scriptIds: [variant!.scriptId!], hookIds: variant!.hookId ? [variant!.hookId] : [], aspects: [aspectOf(old.width, old.height)],
    captions: built?.from?.captions !== null, music: built?.from?.music !== null,
  }).sequences;
  const { sequences, ad } = ctx.project;
  makeAgain(ctx, sequences[made!.sequenceId]!, old);
  const now = { opening: ctx.now, body: ctx.now };
  sequences[old.id]!.built!.took = now;
  sequences[old.id]!.edition = { ...now };
  delete sequences[made!.sequenceId];
  ad.variants = ad.variants.filter((v) => v.sequenceId !== made!.sequenceId);
  dropScenes(ctx, nested);
  return made!.shotsNeeded;
}

// ---------------------------------------------------------------------------------------------------------------------
// Only the recordings

/** What the plan has recorded for the lines of an ad, in the order of its script. A line that is said in the shot itself has nothing of its own. */
function recordings(project: Project, { variant }: Sequence): { role: string; voice: Asset; part: Range }[] {
  const { assets } = project;
  return plannedFor(project, variant!)!.beats.flatMap((beat) => {
    const voice = assets[beat.voAssetId ?? ''];
    return usable(voice) && voice.kind !== 'image' && !spokenShot(beat, assets) ? [{ role: beat.role, voice, part: voicePart(beat, voice) }] : [];
  });
}

interface Line { role: string; track: Track; clips: Clip[] }

/** The lines that are heard in an ad, in their order. What somebody has cut into pieces is still one line. */
function linesOf({ tracks }: Sequence): Line[] {
  const lines: Line[] = [];
  for (const track of tracks) if (track.role === 'voice') for (const clip of track.clips) {
    const last = lines.at(-1);
    if (last?.track === track && last.role === clip.beat && last.clips[0]!.assetId === clip.assetId) last.clips.push(clip);
    else if (clip.beat) lines.push({ role: clip.beat, track, clips: [clip] });
  }
  return lines.sort((a, b) => a.clips[0]!.start - b.clips[0]!.start);
}

/** Puts what the plan has recorded by now in the place of what is heard in an ad, and leaves everything else as it is. Returns why it cannot, or null. */
function takeRecordings(ctx: CommandContext, seq: Sequence): string | null {
  const [lines, wanted] = [linesOf(seq), recordings(ctx.project, seq)];
  // Two lines of one kind, such as two benefits, are told apart by their order.
  const pairs = wanted.map((line, i) => ({ ...line, spot: lines.filter((l) => l.role === line.role)[wanted.slice(0, i).filter((w) => w.role === line.role).length] }));
  if (lines.length !== wanted.length || pairs.some((p) => !p.spot)) return 'Its lines are not those of the script any more, so nobody can tell where each new recording goes. Put them in one by one.';
  const fresh = pairs.filter(({ voice, part, spot }) => !spot!.clips.some((c) => c.assetId === voice.id && c.sourceIn >= part.start - 0.05 && c.sourceIn < part.end));
  if (!fresh.length) return 'It has the recordings of the script already.';
  const unheard = seq.tracks.some((t) => t.role === 'captions' && t.clips.length) ? fresh.find(({ voice }) => !ctx.transcripts[voice.id]?.words.length) : undefined;
  if (unheard) return `Nobody has listened to "${unheard.voice.name}" yet, so the captions could not follow it. Transcribe it first.`;
  ctx.project.activeSequenceId = seq.id;
  for (const { spot, voice, part } of fresh) recordAgain(ctx, spot!, voice, part);
  const { built } = seq;
  const now = built?.from && ingredients(ctx.project, seq.variant!, { captions: built.from.captions !== null, music: built.from.music !== null });
  // This is no work of somebody's, and the rest of the plan stays as new to it as it was.
  if (now) seq.built = { ...built, from: { ...built.from!, opening: { ...built.from!.opening, voices: now.opening.voices }, body: { ...built.from!.body, voices: now.body.voices } } };
  return null;
}

export const renewCommands = [
  command({
    name: 'renew_ads', title: 'Build ads again', group: 'ads',
    description: 'Builds ads again from their script and hook as these are now, each in its place: after new voices, pictures, words, music, another caption style or a change of the brand. They keep their name, the texts for the post, their cover and the notes on them. get_studio says which ads are out of date. Leaves out ads that somebody has worked on, unless "anyway" is set, and says why. After another voice has spoken the lines, only "voices" keeps that work. To take edits from one timeline into the others use update_versions.',
    input: z.object({
      sequenceIds: z.array(z.string()).min(1).max(60),
      anyway: z.boolean().default(false).describe('Also ads that somebody has worked on. What was moved, resized or hidden there stays, every other change is lost, so ask the person first.'),
      only: z.enum(['voices']).optional().describe('Takes over just the new recordings of the lines, also in ads that somebody has worked on. Scenes last as long as their line, titles, captions and music follow, and everything else stays.'),
    }),
    run(ctx, { sequenceIds, anyway, only }) {
      const { activeSequenceId } = ctx.project;
      const renewed: { sequenceId: string; name: string; changed: string[]; seconds: number; shotsNeeded: number }[] = [];
      const left: { sequenceId: string; name: string; reason: string }[] = [];
      for (const id of new Set(sequenceIds)) {
        const old = ctx.sequence(id);
        const { name } = old;
        const changed = only ? [only] : changesIn(ctx.project, old);
        const reason = whyLeft(ctx, id, anyway || Boolean(only)) ?? (only ? takeRecordings(ctx, old) : null);
        if (reason) {
          left.push({ sequenceId: id, name, reason });
          continue;
        }
        const shotsNeeded = only ? allClips(old).filter(({ clip }) => clip.note === 'shot-needed').length : buildAgain(ctx, old);
        const seq = ctx.project.sequences[id]!;
        renewed.push({ sequenceId: id, name, changed, seconds: Math.round((sequenceDuration(seq) / exactFps(seq.fps)) * 100) / 100, shotsNeeded });
      }
      ctx.project.activeSequenceId = activeSequenceId;
      return { renewed, left };
    },
  }),
];
