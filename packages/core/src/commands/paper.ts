/** Cutting by the script: lines from the recordings put in order, a first cut from raw footage, and takes that were said twice. */
import { z } from 'zod';
import { heardOnce } from '../alternates';
import { camerasBeside, withoutCameras } from '../besides';
import { ASPECTS, makeSequence, numbered } from '../defaults';
import { shotStarts, withoutGlimpses } from '../glimpses';
import { cutaways, cutOf, fitted, goodStart, linesIn, onCuts, piecesOf, repeatsIn, STUMBLE, type Placed } from '../paper';
import { placementsFor } from '../safe';
import { inOrder, judgeTakes } from '../takes';
import { exactFps } from '../time';
import { clipEnd, findClip, sequenceDuration } from '../timeline';
import { knownMatch } from '../together';
import { correctedWords, subtractRanges, timelineWords, wordFinder } from '../transcripts';
import type { Asset, PaperLine, Project, Sequence } from '../types';
import { saidDuring } from '../who';
import { saidLines } from '../wording';
import { cameraCommands, filmSounds } from './cameras';
import { command, CommandError, invoke, type CommandContext } from './define';
import { cutTime, editCommands } from './edit';
import { rateFor, sizeFor } from './firstShot';
import { graphicsCommands } from './graphics';
import { aspect, conformFps } from './structure';

const run = (ctx: CommandContext, name: string, input: Record<string, unknown>): Record<string, unknown> => {
  const def = [...editCommands, ...graphicsCommands, ...cameraCommands].find((c) => c.name === name)!;
  const notes = ctx.notes.length;
  const result = invoke(ctx, def as never, input as never) as Record<string, unknown>;
  ctx.notes.length = notes;
  return result;
};

const how = {
  name: z.string().trim().min(1).max(120).optional().describe('Name of the new sequence.'),
  aspect: aspect.optional().describe('Shape of the timeline. Left out, it gets the shape of the recording that is heard the most. In an ad project, and for voices without a picture, it is the shape of the open timeline.'),
  maxPause: z.number().min(0.1).max(5).nullable().default(0.5).describe('Pauses longer than this are cut, seconds. null keeps every pause.'),
  stumbles: z.boolean().default(true).describe('Leave out "um" and the first go of a phrase that was started twice.'),
  footage: z.array(z.string()).max(200).default([]).describe('Videos and pictures to lay over the cut: first where a voice was recorded without a picture, then over lines that mention what they show, and else over the longest stretches, in the order given.'),
  captions: z.boolean().default(false),
};
const options = z.object(how);

/** Fewer words than this are somebody in the background of a shot, not somebody talking to the camera. */
const TALKING = 4;
const talks = (ctx: CommandContext, asset: Asset): boolean => (ctx.transcripts[asset.id]?.words.length ?? 0) >= TALKING;

type Shape = Pick<Sequence, 'width' | 'height' | 'fps'>;

/**
 * The shape of a cut nobody chose one for: that of the recording that is heard the most, whatever timeline is open. A conversation that was filmed
 * wide does not become upright by itself. An ad keeps the shape it is made in, because that is where it runs, and so do voices without a picture.
 * `recorded` says which of the two it is.
 */
export function paperShape(project: Pick<Project, 'assets' | 'kind' | 'together'>, lines: readonly PaperLine[], open: Shape): Shape & { recorded: boolean } {
  const heard = new Map<string, number>();
  for (const { assetId, start, end, out } of lines) if (out === undefined) heard.set(assetId, (heard.get(assetId) ?? 0) + end - start);
  const filmed = [...heard].flatMap(([id, seconds]) => {
    // A sound recorder comes with the pictures of the cameras that ran beside it.
    const films = [id, ...camerasBeside(project, id).map((r) => r.assetId)].flatMap((film) => project.assets[film] ?? []).filter((a) => a.kind === 'video' && a.width && a.height);
    return films.length ? [{ asset: films.reduce((a, b) => (b.width * b.height > a.width * a.height ? b : a)), seconds }] : [];
  });
  if (project.kind === 'ad' || !filmed.length) return { width: open.width, height: open.height, fps: open.fps, recorded: false };
  const { asset } = filmed.reduce((a, b) => (b.seconds > a.seconds ? b : a));
  return { ...sizeFor(asset), fps: rateFor(asset) ?? open.fps, recorded: true };
}

/** An empty sequence that is open is used, so that a new project does not end up with one that nobody needs. */
function sequenceFor(ctx: CommandContext, name: string, { width, height, fps }: Shape): Sequence {
  const { project, seq: open } = ctx;
  const placement = placementsFor({ width, height }).find((p) => p.id === open.placement)?.id;
  if (!sequenceDuration(open) && !open.tracks.some((t) => t.locked || t.aiLocked)) {
    Object.assign(open, { name, width, height });
    conformFps(open, fps);
    delete open.asShot;
    if (!placement) delete open.placement;
    return open;
  }
  const seq = makeSequence({ id: ctx.newId('seq'), name: numbered(name, Object.values(project.sequences)), width, height, fps, createdAt: ctx.now, ...(placement ? { placement } : {}) });
  for (const track of seq.tracks) track.id = ctx.newId('trk');
  project.sequences[seq.id] = seq;
  project.activeSequenceId = seq.id;
  return project.sequences[seq.id]!;
}

function build(ctx: CommandContext, input: z.output<typeof options>, name: string) {
  const { project } = ctx;
  const lines = (project.paper ?? []).filter((l) => l.out === undefined && project.assets[l.assetId]);
  if (!lines.length) throw new CommandError('No lines are chosen yet.', ctx.actor === 'ai' ? 'Put lines on the list with set_paper_cut, or let first_cut choose them.' : 'Choose lines on the left, or press "Suggest a first cut".');
  // Cameras that ran beside a recording are seen in step with its lines, not laid over them from anywhere.
  const cameras = new Set(lines.flatMap((l) => camerasBeside(project, l.assetId).map((r) => r.assetId)));
  const inStep = (line: PaperLine): boolean => line.over !== undefined && knownMatch(project, line.assetId, line.over) !== null;
  const footage = [...new Set([...input.footage.filter((id) => !cameras.has(id)), ...lines.flatMap((l) => (l.over && !inStep(l) ? [l.over] : []))])].map((id) => ctx.asset(id));
  const wrong = footage.find((a) => (a.kind !== 'video' && a.kind !== 'image') || (a.kind === 'video' && !a.duration));
  if (wrong) throw new CommandError(`"${wrong.name}" has no picture to show over the lines.`, 'Choose videos or pictures.');
  const pieces = piecesOf(project, ctx.transcripts, lines, input);
  const seq = sequenceFor(ctx, input.name ?? name, { ...paperShape(project, lines, ctx.seq), ...(input.aspect ? sizeFor(ASPECTS[input.aspect]!) : {}) });
  const rate = exactFps(seq.fps);
  const spots = new Map<string, { start: number; end: number }>();
  let at = 0;
  const sounds: string[] = [];
  for (const piece of pieces) {
    const asset = project.assets[piece.assetId]!;
    // Every piece names its place, because picture and voice recordings take turns on different tracks.
    const { clipId } = run(ctx, 'add_clip', { assetId: asset.id, at: at / rate, from: piece.start, to: Math.min(piece.end, asset.duration || piece.end), role: asset.kind === 'video' ? 'main' : 'voice', mode: 'overwrite', fit: 'cover' });
    const { clip } = findClip(seq, String(clipId))!;
    if (asset.kind === 'audio') sounds.push(clip.id);
    for (const id of piece.lines) {
      const spot = spots.get(id);
      if (spot) spot.end = clipEnd(clip) / rate;
      else spots.set(id, { start: at / rate, end: clipEnd(clip) / rate });
    }
    at = clipEnd(clip);
  }
  const { middle } = filmSounds(ctx, sounds);
  // A piece can carry several lines, and each begins where its first word is heard.
  const find = new Map([...new Set(lines.map((l) => l.assetId))].map((id) => [id, wordFinder(correctedWords(project, id, ctx.transcripts[id]?.words ?? []))]));
  const laid = seq.tracks.flatMap((t) => t.clips.map((c) => ({ assetId: c.assetId, kind: c.kind, start: c.start / rate, end: clipEnd(c) / rate, sourceIn: c.sourceIn })));
  const placed: Placed[] = [];
  for (const line of lines) {
    const spot = spots.get(line.id);
    if (!spot) continue;
    const place = within(laid, line, spot);
    const beside = inStep(line);
    placed.push({ ...place, words: find.get(line.assetId)!(line), ...(line.over && !beside ? { over: line.over } : {}) });
    if (beside && laid.some((c) => c.kind === 'video' && c.start < place.end && c.end > place.start)) run(ctx, 'show_camera', { assetId: line.over, from: place.start, to: place.end });
  }
  const pictures = laid.filter((c) => c.kind !== 'audio');
  const dark = subtractRanges([{ start: 0, end: at / rate }], pictures);
  const over = onCuts(cutaways(placed, footage, at / rate, dark), shotStarts(project, seq).map((frame) => frame / rate), footage);
  for (const { assetId, at: from, seconds } of over) {
    const asset = project.assets[assetId]!;
    // Both ends on a frame, so that nothing flashes up between two of them.
    const [first, end] = [Math.round(from * rate), Math.round((from + seconds) * rate)];
    run(ctx, 'add_clip', { assetId, at: first / rate, duration: (end - first) / rate, role: pictures.length ? 'broll' : 'main', mode: 'overwrite', fit: 'cover', ...(asset.kind === 'video' ? { part: 'picture', from: goodStart(asset, seconds) } : { motion: { id: 'push-in' } }) });
  }
  const ai = ctx.actor === 'ai';
  const nameless = [...new Set(lines.map((l) => l.assetId))].find((id) => camerasBeside(project, id).length > 1 && !saidDuring(project, id, ctx.transcripts).some((w) => w.speaker));
  if (nameless) ctx.note(`Nobody has said yet who speaks in "${project.assets[nameless]!.name}", so one camera is shown all the time. ${ai ? 'Find out with tell_voices_apart' : 'Say it under "Speakers" in the script'}, then make this again.`);
  if (middle.length) ctx.note(`Nobody has looked yet for faces in ${middle.length === 1 ? 'one of these shots, so it shows' : `${middle.length} of these shots, so they show`} the middle of the picture. ${ai ? 'analyze_media with "people" looks for them, auto_reframe then moves the picture' : '"Follow people" in the inspector moves the picture'} to whoever speaks.`);
  if (input.captions && lines.some((l) => ctx.transcripts[l.assetId]?.words.length)) run(ctx, 'add_captions', {});
  const spare = footage.filter((a) => !over.some((c) => c.assetId === a.id));
  if (spare.length) ctx.note(`${spare.length === 1 ? `"${spare[0]!.name}" was` : `${spare.length} files were`} left out, because the cut is too short for more footage. To show ${spare.length === 1 ? 'it' : 'one'} anyway, choose it for a line in the cut on paper.`);
  const black = subtractRanges(dark, over.map((c) => ({ start: c.at, end: c.at + c.seconds }))).reduce((sum, r) => sum + r.end - r.start, 0);
  if (black > 0.5) {
    const blind = [...new Set(lines.map((l) => project.assets[l.assetId]!))].filter((a) => a.kind === 'audio');
    ctx.note(`The video is black for ${black.toFixed(1)} seconds, because ${blind.length === 1 ? `"${blind[0]!.name}" has` : 'some of these recordings have'} no picture. Add other footage and build it again, or lay something over it.`);
  }
  return { sequenceId: seq.id, name: seq.name, width: seq.width, height: seq.height, fps: seq.fps, seconds: ctx.seconds(sequenceDuration(seq)), clips: pieces.length, cutaways: over.length };
}

/** Where a line lies on the new timeline, from the clips that play it. Everything is in seconds. */
function within(laid: readonly { assetId: string | undefined; start: number; end: number; sourceIn: number }[], line: PaperLine, spot: { start: number; end: number }): { start: number; end: number } {
  const inside = laid.filter((c) => c.assetId === line.assetId && c.start < spot.end && c.end > spot.start);
  const at = (clip: (typeof inside)[number], seconds: number) => Math.min(clip.end, clip.start + Math.max(0, seconds - clip.sourceIn));
  const first = inside.find((c) => c.sourceIn + c.end - c.start > line.start) ?? inside[0];
  const last = inside.findLast((c) => c.sourceIn < line.end) ?? inside.at(-1);
  return first && last ? { start: at(first, line.start), end: Math.max(at(last, line.end), at(first, line.start)) } : spot;
}

export const paperCommands = [
  command({
    name: 'set_paper_cut', title: 'Cut on paper', group: 'clips',
    description: 'Writes the cut on paper: which lines of the recordings are used and in which order, from one recording or several. Give the whole list every time; lines that are missing from it are taken off. Name new lines by media id and word numbers from get_transcript, best whole sentences, and lines that are on the list already by their id. The person sees the list and can change it. build_paper_cut turns it into a timeline.',
    input: z.object({
      lines: z.array(z.object({
        id: z.string().optional().describe('A line that is on the list already. With from and to it gets other words of its recording.'),
        assetId: z.string().optional(),
        from: z.number().int().min(0).optional().describe('First word.'),
        to: z.number().int().min(0).optional().describe('Last word, inclusive.'),
        out: z.string().max(120).nullable().optional().describe('Leaves the line out but keeps it on the list, with this reason. null takes it back in.'),
        over: z.string().nullable().optional().describe('Media id of a video or picture to show over this line. A camera lined up with the recording is shown in step with it.'),
      })).max(3000),
    }),
    run(ctx, input) {
      const known = new Map((ctx.project.paper ?? []).map((l) => [l.id, l]));
      const scripts = new Map<string, ReturnType<typeof correctedWords>>();
      const taken = new Set<string>();
      ctx.project.paper = input.lines.map(({ id, assetId, from, to, out, over }): PaperLine => {
        const old = id ? known.get(id) : undefined;
        if (id && !old) throw new CommandError(`There is no line "${id}" on the list.`, 'Name new lines by assetId, from and to.');
        // The same line twice is two lines, for example when the best one also opens the video.
        const keeps = old !== undefined && !taken.has(old.id);
        if (keeps) taken.add(old.id);
        if (keeps && [from, to, out, over].every((given) => given === undefined)) return old;
        const words = old && from === undefined && to === undefined ? {} : stretchOf(ctx, scripts, assetId ?? old?.assetId, from, to);
        const line = { ...old, ...(keeps ? {} : { id: ctx.newId('lin') }), ...words } as PaperLine;
        if (out === null) delete line.out;
        else if (out !== undefined) line.out = out;
        if (over === null) delete line.over;
        else if (over !== undefined) line.over = ctx.asset(over).id;
        return line;
      });
      const used = ctx.project.paper.filter((l) => l.out === undefined);
      return { lines: ctx.project.paper.map((l) => l.id), used: used.length, seconds: Math.round(used.reduce((n, l) => n + l.end - l.start, 0) * 10) / 10 };
    },
  }),

  command({
    name: 'build_paper_cut', title: 'Build the paper cut', group: 'clips',
    description: 'Turns the cut on paper into a timeline: the chosen lines one after another, without long pauses and stumbles, and other footage over the longer stretches. It becomes a new sequence, or fills the open one when that is empty, and has the shape and the frame rate of the recording. Lines of a sound recorder show what the cameras lined up with it filmed, cut to whoever speaks. Everything in it is an ordinary clip.',
    input: options,
    run: (ctx, input) => build(ctx, input, 'Paper cut'),
  }),

  command({
    name: 'first_cut', title: 'First cut', group: 'clips',
    description: 'Makes a first draft from raw footage without anybody choosing: the talking parts of the recordings in the order given, without pauses, repeated lines and false starts (the last good take stays), and silent videos and pictures over the longer stretches and over voices without a picture. Recordings need transcripts. It fills the cut on paper, where the lines left out stay on the list with the reason. With build: false it only does that, so that lines can be chosen and moved before build_paper_cut. With seconds it keeps only a few whole stretches, chosen by simple rules about the wording. You understand what is said and the rules do not, so for a short version that has to be good, read get_transcript and choose the lines with set_paper_cut.',
    input: options.omit({ footage: true }).extend({
      assetIds: z.array(z.string()).min(1).max(200).describe('Recordings in the order of the story, and other footage.'),
      seconds: z.number().min(5).max(7200).optional().describe('How long the cut may get. Left out, everything that was said well is used.'),
      build: z.boolean().default(true),
    }),
    run(ctx, { assetIds, seconds, build: make, ...input }) {
      const assets = withoutCameras(ctx.project, heardOnce(ctx.project.assets, [...new Set(assetIds)].map((id) => ctx.asset(id))), (id) => Boolean(ctx.transcripts[id]));
      const spoken = assets.filter((a) => talks(ctx, a));
      const rest = assets.filter((a) => !spoken.includes(a) && (a.kind === 'image' || (a.kind === 'video' && a.duration > 0)));
      const unread = assets.filter((a) => a.hasAudio && !ctx.transcripts[a.id] && a.kind !== 'image');
      if (!spoken.length) throw new CommandError(unread.length ? 'Nobody has read yet what is said in these files.' : 'Nobody speaks in these files, so there is no order to cut them by.', unread.length ? 'Transcribe them first.' : 'Choose a recording with speech, or put the clips on the timeline by hand.');
      if (unread.length) ctx.note(`${unread.map((a) => `"${a.name}"`).slice(0, 3).join(', ')} ${unread.length > 1 ? 'have' : 'has'} no transcript, so ${unread.length > 1 ? 'they count' : 'it counts'} as footage without words.`);
      const takes = spoken.map((a) => linesIn(ctx.project, a.id, ctx.transcripts[a.id]!.words));
      const judged = judgeTakes(takes.flat());
      const dropped = judged.filter((l) => l.out !== undefined).map((l) => ({ text: l.text.slice(0, 160), why: l.out! }));
      if (dropped.length === judged.length) throw new CommandError('Every line looked like a false start.', ctx.actor === 'ai' ? 'Choose the lines yourself with set_paper_cut.' : 'Choose the lines yourself, on the left.');
      const order = inOrder(judged);
      const list = order.map((i): PaperLine => {
        const { assetId, start, end, out } = judged[i]!;
        return { id: ctx.newId('lin'), assetId, start, end, ...(out === undefined ? {} : { out }) };
      });
      const said = takes.flatMap((lines, i) => saidLines(lines, ctx.transcripts[spoken[i]!.id]!.reactions));
      const paper = (ctx.project.paper = seconds === undefined ? list : fitted(ctx.project, ctx.transcripts, list, order.map((i) => said[i]!), seconds, input));
      const used = paper.filter((l) => l.out === undefined).length;
      const heard = piecesOf(ctx.project, ctx.transcripts, paper, input).reduce((sum, p) => sum + p.end - p.start, 0);
      const footage = rest.map((a) => a.id);
      return {
        lines: used, leftOut: judged.length - used, dropped: dropped.slice(0, 60), ...(seconds === undefined ? {} : { noRoom: judged.length - dropped.length - used }), seconds: Math.round(heard * 10) / 10, footage,
        ...(make ? build(ctx, { ...input, footage }, 'First cut') : {}),
      };
    },
  }),

  command({
    name: 'cut_repeats', title: 'Cut repeats', group: 'edit',
    description: 'Finds lines on the timeline that were said again, false starts and doubled phrases, keeps the last good take and cuts the others, closing the gaps. Judged by the wording in the transcript, so look at the list it returns: a line repeated on purpose may be in it.',
    input: z.object({ stumbles: z.boolean().default(true).describe('Also the first go of a phrase that was started twice inside a line.') }),
    run(ctx, input) {
      const spoken = timelineWords(ctx.project, ctx.seq, ctx.transcripts);
      if (!spoken.length) throw new CommandError('Nothing spoken was found on the timeline.', 'Transcribe the speaking media first (transcribe tool), and check that those clips are not muted.');
      const found = repeatsIn(spoken).filter((r) => input.stumbles || r.why !== STUMBLE);
      if (!found.length) {
        ctx.note('No line was said twice.');
        return { cut: [], removedSeconds: 0 };
      }
      const clips = new Map(ctx.seq.tracks.flatMap((t) => t.clips).map((c) => [c.id, { start: ctx.seconds(c.start), end: ctx.seconds(clipEnd(c)) }]));
      // Takes in a row go in one piece, with the silence between them.
      const pieces: { from: number; to: number }[] = [];
      for (const { from, to } of found) {
        const last = pieces.at(-1);
        if (last && from === last.to + 1 && spoken[from]!.clipId === spoken[last.to]!.clipId) last.to = to;
        else pieces.push({ from, to });
      }
      const { removedSeconds } = cutTime(ctx, withoutGlimpses(ctx.project, ctx.seq, ctx.transcripts, pieces.map((piece) => cutOf(spoken, piece, clips))));
      return { cut: found.map((r) => ({ text: spoken.slice(r.from, r.to + 1).map((w) => w.text.trim()).join(' ').slice(0, 160), why: r.why })), removedSeconds };
    },
  }),
];

function stretchOf(ctx: CommandContext, scripts: Map<string, ReturnType<typeof correctedWords>>, assetId: string | undefined, from: number | undefined, to: number | undefined): Pick<PaperLine, 'assetId' | 'start' | 'end'> {
  if (!assetId || from === undefined || to === undefined) throw new CommandError('A new line needs assetId, from and to.', 'The word numbers are in get_transcript.');
  const asset = ctx.asset(assetId);
  let words = scripts.get(assetId);
  if (!words) scripts.set(assetId, (words = correctedWords(ctx.project, assetId, ctx.transcripts[assetId]?.words ?? [])));
  if (!words.length) throw new CommandError(`"${asset.name}" has no transcript yet.`, 'Transcribe it first.');
  const chosen = words.filter((w) => w.index >= from && w.index <= to);
  if (!chosen.length) throw new CommandError(`"${asset.name}" has no words ${from} to ${to}.`, `It has ${words.length} words; their numbers are in get_transcript.`);
  return { assetId, start: chosen[0]!.start, end: chosen.at(-1)!.end };
}
