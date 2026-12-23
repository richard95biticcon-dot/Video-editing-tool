/** Whose face is whose, from somebody who knows, and the picture that goes along with it. */
import { isDraft, original, produce } from 'immer';
import { z } from 'zod';
import { clipAtFrame } from '../evaluate';
import { clipSource, facesKnown } from '../faces';
import { bothParts } from '../pieces';
import { exactFps } from '../time';
import { clipEnd } from '../timeline';
import type { Clip, Project, Sequence } from '../types';
import { castOf, whoIsIn } from '../who';
import { command, CommandContext, CommandError, invoke } from './define';
import { framingCommands } from './framing';
import { within } from './scenes';
import { personOf, settle } from './words';

const autoReframe = framingCommands[0]!;

/** Two versions of a clip show the same piece of the picture when they are this close to each other, and the app framed one of them when that is so in this much of it. */
const [CLOSE, MOSTLY] = [0.03, 0.7];

function samePicture(a: Clip, b: Clip): boolean {
  const near = (p: number, q: number) => Math.abs(p - q) < CLOSE;
  const sides = ['left', 'right', 'top', 'bottom'] as const;
  return a.fit === b.fit && near(a.transform.x, b.transform.x) && near(a.transform.y, b.transform.y) && near(a.transform.scale, b.transform.scale) && sides.every((s) => near(a.crop[s], b.crop[s]));
}

interface Shown {
  clip: Clip;
  trackId: string;
}

/** How much of a clip shows the same as another version of its timeline, from 0 to 1. Where that one was cut does not matter. */
function alike({ clip, trackId }: Shown, other: Sequence): number {
  const row = other.tracks.find((t) => t.id === trackId)?.clips ?? [];
  // Two looks at every second, for changes of camera.
  const looks = Math.min(400, Math.max(4, Math.ceil(clip.duration / exactFps(other.fps)) * 2));
  const same = Array.from({ length: looks }, (_, i) => clip.start + Math.floor(((i + 0.5) / looks) * clip.duration)).filter((frame) => {
    const there = row.find((c) => frame >= c.start && frame < clipEnd(c));
    return there && samePicture(clipAtFrame(clip, frame - clip.start), clipAtFrame(there, frame - there.start));
  });
  return same.length / looks;
}

type Both = boolean | 'always' | undefined;

interface Following {
  seq: Sequence;
  clips: Shown[];
  input: { clipIds: string[]; both?: Exclude<Both, undefined>; zoom: number };
}

/** The ways in which the app may have framed a timeline, the likeliest first: which of them it was is not written anywhere. */
function waysOf({ clip: { recipe, candidates } }: Project, seq: Sequence, pairs: boolean): Both[] {
  const made = candidates.some((c) => c.sequenceId === seq.id);
  const usual: Both = made && (recipe.layout === 'split' ? 'always' : recipe.layout === 'follow' && recipe.both !== false);
  const ways = new Set<Both>([...(usual ? [usual] : []), ...(pairs ? [true, 'always' as const] : [])]);
  return ways.size ? [...ways] : [undefined];
}

/**
 * The timelines on which the picture goes along with the people of a recording, exactly as the app does it at the moment. A clip that shows anything
 * else was framed by a person, or before it was known who is who, and is only among them with `all`.
 */
function following(ctx: CommandContext, assetId: string, all: boolean): { by: Following[]; other: Sequence[] } {
  const project = isDraft(ctx.project) ? original(ctx.project)! : ctx.project;
  const asset = project.assets[assetId]!;
  const by: Following[] = [];
  const other: Sequence[] = [];
  for (const seq of Object.values(project.sequences)) {
    const clips = seq.tracks.flatMap((track) => (track.kind === 'video' && ctx.canEdit(track) ? track.clips.flatMap((clip, index) => {
      const { base, over } = bothParts(seq, { clip, track, index });
      const shown = clip.assetId === assetId && !clip.front && base.clip === clip && (over || clip.fit === 'cover') && facesKnown(asset, [clipSource(clip, seq.fps)]);
      return shown ? [{ clip, trackId: track.id, pair: over !== null }] : [];
    }) : []));
    if (!clips.length) continue;
    const zoom = Math.min(3, Math.max(1, clips.find((c) => !c.pair)?.clip.transform.scale ?? 1));
    const inputFor = (own: readonly Shown[], both: Both) => ({ clipIds: own.map(({ clip }) => clip.id), zoom, ...(both === undefined ? {} : { both }) });
    const framedAs = (both: Both) => {
      const again = produce(project, (draft) => {
        const trial = new CommandContext(draft as Project, ctx.actor, ctx.newId, ctx.now, ctx.transcripts);
        within(trial, seq.id, () => invoke(trial, autoReframe, inputFor(clips, both)));
      });
      return clips.filter((c) => alike(c, again.sequences[seq.id]!) >= MOSTLY);
    };
    const ways = waysOf(project, seq, clips.some((c) => c.pair));
    let best = { both: ways[0], own: all ? clips : [] };
    for (const both of ways) {
      if (best.own.length === clips.length) break;
      const own = framedAs(both);
      if (own.length > best.own.length) best = { both, own };
    }
    if (best.own.length) by.push({ seq, clips: best.own, input: inputFor(best.own, best.both) });
    if (clips.some((c) => !best.own.includes(c) && (c.clip.transform.x !== 0 || c.clip.keyframes['transform.x']))) other.push(seq);
  }
  return { by, other };
}

export const whoCommands = [
  command({
    name: 'set_face', title: 'Say whose face it is', group: 'library',
    description: 'Says whose face it is in a recording with several people, by pointing at one. The app works that out from who is alone in the picture while a voice is heard, from moving mouths and from where people sit (analyze_media with people shows the result), so this is for what it got wrong or could not tell. One face is enough for everything that was filmed the same way, and of two people the other one is known then as well. Following whoever speaks, showing both, and name labels go by it. Every timeline on which the picture follows these people is framed again; clips that were framed in another way, such as by hand, are named and stay as they are.',
    input: z.object({
      assetId: z.string(),
      speaker: z.string().trim().max(80).nullable().describe('Name or number as get_transcript shows it. null: somebody whose voice is never heard. An empty text takes back what was said about this face.'),
      at: z.number().min(0).describe('Second of the recording at which the face is seen.'),
      x: z.number().min(0).max(1).describe('Where the face is then: 0 is the left edge of the picture, 1 the right one.'),
      y: z.number().min(0).max(1).describe('0 is the upper edge, 1 the lower one.'),
      all: z.boolean().optional().describe('Frames the clips again as well that were framed in another way. What somebody did by hand is lost then, so only when they want that.'),
    }),
    run(ctx, { assetId, speaker, at, x, y, all = false }) {
      const asset = ctx.asset(assetId);
      const who = whoIsIn(ctx.project, assetId, ctx.transcripts);
      const face = who.faceAt({ t: at, x, y });
      if (!face) throw new CommandError(`No face is known at that place of "${asset.name}".`, ctx.actor === 'ai' ? 'analyze_media with people looks for faces and lists where they are. It needs the shots as well, which analyze_media with scenes finds.' : 'Click on a face that is marked in one of the pictures.');
      const { by, other } = following(ctx, assetId, all);
      const person = speaker ? personOf(ctx, speaker) : null;
      const known = ctx.project.knownFaces?.[assetId] ?? [];
      const said = known.flatMap((mark) => {
        const there = who.faceAt(mark);
        return there?.angle === face.angle && there.shot === face.shot ? [{ mark, person: there.person }] : [];
      });
      const own = said.filter((s) => s.person === face.person);
      // Of one face the last word counts, and nobody is in a picture twice. What was said about one of them can be why the others are known.
      const over = speaker === '' ? (own.length ? own : said) : said.filter((s) => own.includes(s) || s.mark.person === person?.id);
      if (speaker === '' && !over.length) throw new CommandError('Nobody has said whose face this is.', 'What is known about it comes from the voices and the picture.');
      const others = known.filter((mark) => !over.some((s) => s.mark === mark));
      (ctx.project.knownFaces ??= {})[assetId] = [...others, ...(speaker === '' ? [] : [{ person: person?.id ?? null, t: at, x, y }])];
      settle(ctx);
      for (const { seq, input } of by) within(ctx, seq.id, () => invoke(ctx, autoReframe, input));
      const named = ({ id, name }: Sequence) => ({ sequenceId: id, name });
      return {
        angles: castOf(whoIsIn(ctx.project, assetId, ctx.transcripts)),
        // Those that show the same as before need no mention.
        framedAgain: by.filter(({ seq, clips }) => clips.some((c) => alike(c, ctx.project.sequences[seq.id]!) < 1)).map(({ seq }) => named(seq)),
        ...(other.length ? { leftAsTheyAre: other.map(named) } : {}),
      };
    },
  }),
];
