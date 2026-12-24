/**
 * Doing it again: an edit that was made on some clips, made on others. The history keeps every edit with what it was given; here it is freed from
 * the clips it was made on, so that it can be done once more, or kept as a step of a macro. It is tried on a copy first, so that whatever does
 * not suit the new clips is known before anything changes.
 */
import { mainTrack } from './closed';
import { commandDef, CommandError, runCommand, type CommandGroup, type RunOptions } from './commands';
import { effectDef } from './effects';
import type { HistoryEntry, Made } from './history';
import { look } from './looks';
import { motionPreset } from './motion';
import type { Patch } from './patch';
import { ANIMATABLE } from './properties';
import { framesToSeconds, secondsToFrames } from './time';
import { allClips, clipAt, clipEnd, findClip } from './timeline';
import { transitionDef } from './transitions';
import type { Clip, Project, Sequence } from './types';

/** One edit with marks in place of everything that belonged to the clips it was made on. */
export interface SavedStep {
  name: string;
  input: Record<string, unknown>;
  /** Of a picture and the sound linked to it, the one it was made on. Not given: both, or it was not made on a clip. */
  half?: 'picture' | 'sound';
}
export interface SavedMacro {
  steps: SavedStep[];
}

// The marks. The brackets are ones that nobody types into a title.
const mark = (...words: (string | number)[]): string => `⟦${words.join(' ')}⟧`;
/** The clip it is done on. */
const CLIP = mark('clip');
/** ⟦made 0 2⟧ is the third id in the answer of the first step. */
const MADE = /⟦made (\d+) (\d+)⟧/g;
/** ⟦effect blur 0⟧ is the last blur of the clip, because that is where a new one goes. */
const EFFECT = /⟦effect ([\w-]+) (\d+)⟧/g;
/** In another project a track and a title style go by their names. A file keeps its id, because the shelf brings it along. */
const NAMED = /⟦(track|style) (.+?)⟧/g;
/** Seconds after the start of the clip, in place of a time on the timeline. */
const AFTER = mark('after');

/**
 * What an edit needs. `clips`: clips. `either`: clips, or else it is about the whole timeline. `timeline`: only that. `moment`: it puts something
 * new at a time. An edit that is not here belongs to the one place it was made at, such as an outline that follows somebody in one shot.
 */
type Needs = 'clips' | 'either' | 'timeline' | 'moment';
export const REPEATS: ReadonlyMap<string, Needs> = new Map(([
  ['clips', 'set_clip set_color set_audio loop_sound set_motion set_speed set_effect add_effect remove_effects set_keyframes remove_keyframes shift_path put_on_surface draw_mask fill_letters paste_attributes show_inside'],
  ['clips', 'trim_clip stretch_clip slip_clip slide_clip roll_edit freeze_frame delete_clips duplicate_clips move_clips detach_audio replace_media next_take nest_clips link_clips show_camera'],
  ['clips', 'set_text set_shape set_card set_sticker follow_text_style merge_captions'],
  ['either', 'set_transition auto_reframe punch_ins smooth_jumps cover_jumps tighten_speech set_caption_style add_caption_emoji'],
  ['timeline', 'close_gaps cut_repeats snap_cuts_to_beat add_captions add_name_labels color_captions_by_speaker replace_words set_bleep keep_closed_up'],
  ['moment', 'split_clip add_clip add_text add_shape add_card add_sticker add_mark add_solid add_adjustment add_marker'],
] as const).flatMap(([needs, names]) => names.split(' ').map((name) => [name, needs] as const)));

/** Of the edits on clips, those that name a time on the timeline. Every other time counts from the start of the clip already, or is a length. */
const AT = new Set(['freeze_frame', 'duplicate_clips', 'draw_mask']);
/** Of those that add something, the ones that can be told what kind of track it belongs on. */
const TAKES_ROLE = new Set(['add_clip', 'add_solid']);

const WHY_NOT: Record<CommandGroup, string> = {
  edit: 'It was made for this one place in the video.', clip: 'It was made for what happens in this one shot.', text: 'It is about these words.', track: 'It is about a whole track, not about clips.',
  sequence: 'It is about the timeline, not about clips.', library: 'It is about the library or the brand, not about clips.', ads: 'It is a step of the Ads studio, not an edit of clips.', clips: 'It is a step of the Clips studio, not an edit of clips.',
};

/** Without its edits a step can only be undone. */
const whyUnknown = (kept: HistoryEntry['kept']): string => (kept ? 'It was made before the project was opened this time, so it can only be undone.' : WHY_NOT.edit);

const ID = /\b(?:clp|trk|mrk|fx|lnk|grp|ast|sty)_[0-9a-z]+\b/g;
/** Every id in an answer, in order. The same edit answers in the same shape, so the n-th id here is the n-th id there. */
const idsIn = (value: unknown): string[] => JSON.stringify(value ?? null).match(ID) ?? [];
const seqOf = (project: Project): Sequence => project.sequences[project.activeSequenceId]!;
const isOn = (seq: Sequence, id: string): boolean => seq.markers.some((m) => m.id === id) || seq.tracks.some((t) => t.id === id || t.clips.some((c) => c.id === id || c.effects.some((e) => e.id === id)));
const round = (seconds: number): number => Math.round(seconds * 1e4) / 1e4;
const isSound = (clip: Clip): boolean => clip.kind === 'audio';

/** Changes every text in something, however deep. */
function eachText(value: unknown, by: (text: string) => string): unknown {
  if (typeof value === 'string') return by(value);
  if (Array.isArray(value)) return value.map((v) => eachText(v, by));
  return value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, eachText(v, by)])) : value;
}

/** What goes by its name in another project. */
function named(project: Project, id: string): string | null {
  const track = seqOf(project).tracks.find((t) => t.id === id);
  if (track) return mark('track', track.name);
  return project.textStyles?.[id] ? mark('style', project.textStyles[id].name) : null;
}

// ---------------------------------------------------------------------------------------------------------------------
// From the history

interface Freed {
  step: SavedStep;
  /** The clips it was made on. */
  ids: string[];
  /** The same without what an earlier step had made. A picture and its linked sound count as one. */
  on: Set<string>;
}

/** Times on the timeline, told from the clip instead. */
function fromClip(name: string, fields: Record<string, unknown>, clips: readonly Clip[], seq: Sequence, needs: Needs): void {
  const seconds = (frames: number): number => framesToSeconds(frames, seq.fps);
  const after = (frames: number): void => {
    if (typeof fields.at === 'number') fields.at = { [AFTER]: round(fields.at - seconds(frames)) };
  };
  const turn = (key: string, into: string, value: (time: number) => number): void => {
    const time = fields[key];
    if (typeof time !== 'number') return;
    delete fields[key];
    fields[into] = round(value(time));
  };
  const [clip] = clips;
  if (needs === 'moment') {
    const main = mainTrack(seq);
    const under = main && typeof fields.at === 'number' ? clipAt(main, secondsToFrames(fields.at, seq.fps)) : undefined;
    after((clip ?? under)?.start ?? 0);
  }
  if (!clip) return;
  const first = Math.min(...clips.map((c) => c.start));
  if (AT.has(name)) after(first);
  if (name === 'move_clips') turn('to', 'by', (t) => t - seconds(first));
  if (name === 'trim_clip') {
    turn('start', 'startBy', (t) => t - seconds(clip.start));
    turn('end', 'endBy', (t) => t - seconds(clipEnd(clip)));
  }
  if (name === 'stretch_clip') {
    turn('start', 'seconds', (t) => seconds(clipEnd(clip)) - t);
    turn('end', 'seconds', (t) => t - seconds(clip.start));
  }
}

/** `known` are the ids that earlier steps made, with their marks. `anywhere`: it must also work in another project. Text says why it does not work. */
function free({ name, input, before }: Made, known: ReadonlyMap<string, string>, anywhere: boolean): Freed | string {
  const needs = REPEATS.get(name);
  if (!needs) return WHY_NOT[commandDef(name)?.group ?? 'edit'];
  const seq = seqOf(before);
  const { clipId, clipIds, ...fields } = (input ?? {}) as Record<string, unknown> & { clipId?: string; clipIds?: string[] };
  const ids = clipId === undefined ? (clipIds ?? []) : [clipId];
  const clips = ids.flatMap((id) => findClip(seq, id)?.clip ?? []);
  if (needs === 'clips' && !clips.length) return WHY_NOT.edit;

  fromClip(name, fields, clips, seq, needs);
  if (needs === 'moment' && anywhere) {
    const role = seq.tracks.find((t) => t.id === fields.trackId)?.role;
    delete fields.trackId;
    if (role && TAKES_ROLE.has(name)) fields.role ??= role;
  }

  const old = clips.filter((c) => !known.has(c.id));
  let foreign = false;
  const free = eachText(fields, (text) => text.replace(ID, (id) => {
    const owner = clips.find((c) => c.effects.some((e) => e.id === id));
    if (owner) {
      const { type } = owner.effects.find((e) => e.id === id)!;
      return mark('effect', type, owner.effects.filter((e) => e.type === type).reverse().findIndex((e) => e.id === id));
    }
    const other = known.get(id) ?? (old.some((c) => c.id === id) ? CLIP : anywhere ? named(before, id) : null);
    foreign ||= other === null && isOn(seq, id);
    return other ?? id;
  })) as Record<string, unknown>;
  if (anywhere && foreign) return 'It takes something from another clip, which may not be there next time.';

  const marks = [...(old.length ? [CLIP] : []), ...ids.flatMap((id) => known.get(id) ?? [])];
  const half = old.every((c) => !isSound(c)) ? 'picture' : old.every(isSound) ? 'sound' : undefined;
  return {
    ids: [...ids], on: new Set(old.map((c) => c.linkId ?? c.id)),
    step: { name, input: { ...(clipId === undefined ? {} : { clipId: marks[0] }), ...(clipIds === undefined ? {} : { clipIds: marks }), ...free }, ...(half ? { half } : {}) },
  };
}

const same = (a: ReadonlySet<string>, b: ReadonlySet<string>): boolean => a.size === b.size && [...a].every((id) => b.has(id));

/** Adds what was made in one go to `steps`, or says why that does not work. */
function addSteps(all: readonly Made[], steps: SavedStep[], known: Map<string, string>, anywhere: boolean): string | null {
  const found: Freed[] = [];
  for (const one of all) {
    const next = free(one, known, anywhere);
    if (typeof next === 'string') return next;
    // The same for one clip after the other is one step.
    const twin = found.findIndex((f) => next.ids.length > 0 && !next.ids.some((id) => f.ids.includes(id)) && JSON.stringify(f.step) === JSON.stringify(next.step));
    if (twin >= 0) {
      found[twin]!.ids.push(...next.ids);
      next.on.forEach((id) => found[twin]!.on.add(id));
    }
    const index = steps.length + (twin >= 0 ? twin : found.push(next) - 1);
    // An answer also names things that were there before.
    idsIn(one.output).forEach((id, i) => !known.has(id) && !isOn(seqOf(one.before), id) && known.set(id, mark('made', index, i)));
  }
  const groups = found.flatMap(({ on }) => (on.size ? [on] : []));
  if (groups.some((on) => !same(on, groups[0]!))) return 'It did different things to different clips.';
  steps.push(...found.map((f) => f.step));
  return null;
}

/** The steps of an entry of the history, for other clips of this project, or why they only belong where they were made. */
export function repeatable({ made, kept }: Pick<HistoryEntry, 'made' | 'kept'>): { steps: SavedStep[] } | { why: string } {
  const steps: SavedStep[] = [];
  const why = made?.length ? addSteps(made, steps, new Map(), false) : whyUnknown(kept);
  return why ? { why } : { steps };
}

/** Several entries as one macro, in the order in which they were made, for any project. `why` says of each entry what keeps it out. */
export function macroOf(entries: readonly Pick<HistoryEntry, 'made' | 'kept'>[]): { steps: SavedStep[]; why: (string | null)[] } {
  const steps: SavedStep[] = [];
  const known = new Map<string, string>();
  const why = entries.map(({ made, kept }) => (made?.length ? addSteps(made, steps, known, true) : whyUnknown(kept)));
  return { steps, why };
}

// ---------------------------------------------------------------------------------------------------------------------
// On other clips

const has = ({ input }: SavedStep, what: string): boolean => JSON.stringify(input).includes(what);
const goesOn = (step: SavedStep): boolean => has(step, '⟦made ');

/** Whether there have to be clips to do it on. `playhead` is where something new goes when there are none. */
export const needsClips = (steps: readonly SavedStep[], playhead?: number): boolean =>
  steps.some((s) => has(s, CLIP) || has(s, '⟦effect ') || (playhead === undefined && has(s, AFTER)));

export interface Problem {
  step: SavedStep;
  /** Not given when it is not about one of the clips. */
  clipId?: string;
  why: string;
}

/** Where the edits go: the open project, or a copy to try them on. */
interface Runner {
  project: () => Project;
  /** Makes an edit and gives back its answer. */
  act: (name: string, input: Record<string, unknown>) => unknown;
  options: RunOptions;
}

const refuse = (why: string): never => {
  throw new CommandError(why);
};

/** The clip itself, or what is linked to it when that is the half that is meant. */
function meant(seq: Sequence, ids: readonly string[], half: SavedStep['half']): string[] {
  const right = (clip: Clip): boolean => isSound(clip) === (half === 'sound');
  const found = ids.flatMap((id) => {
    const clip = findClip(seq, id)?.clip;
    if (!half || !clip?.linkId || right(clip)) return [id];
    const others = allClips(seq).flatMap((c) => (c.clip.linkId === clip.linkId && right(c.clip) ? [c.clip.id] : []));
    return others.length ? others : [id];
  });
  return [...new Set(found)];
}

/** The input for these clips: every mark replaced by what it stands for here. */
function aim({ name, input }: SavedStep, ids: readonly string[], made: readonly (string[] | undefined)[], project: Project, playhead: number | undefined): Record<string, unknown> {
  const seq = seqOf(project);
  const clips = ids.map((id) => findClip(seq, id)?.clip ?? refuse('The clip is not on the timeline any more.'));
  const earlier = (step: string, index: string): string | undefined => made[Number(step)]?.[Number(index)];
  const effect = (type: string, back: string): string => clips[0]?.effects.filter((e) => e.type === type).at(-1 - Number(back))?.id ?? refuse(`"${clips[0]?.name}" does not have that effect.`);
  const byName = (kind: string, wanted: string): string => {
    const things = kind === 'track' ? seq.tracks : Object.values(project.textStyles ?? {});
    return things.find((t) => t.name === wanted)?.id ?? refuse(kind === 'track' ? `There is no track "${wanted}" on this timeline.` : `There is no title style "${wanted}" in this project.`);
  };
  const { clipId, clipIds, ...rest } = input as { clipId?: string; clipIds?: string[] };
  // One clip alone has less to go on with than several had.
  const own = [clipId ?? clipIds ?? []].flat().flatMap((m) => (m === CLIP ? ids : [...m.matchAll(MADE)].flatMap(([, step, index]) => earlier(step!, index!) ?? [])));
  if ((clipId ?? clipIds?.[0]) !== undefined && !own.length) refuse('An earlier step made something else here than it did then.');

  const starts = (own.length ? own : ids).flatMap((id) => findClip(seq, id)?.clip.start ?? []);
  const start = framesToSeconds(starts.length ? Math.min(...starts) : 0, seq.fps);
  const texts = eachText(rest, (text) => text
    .replace(MADE, (_, step: string, index: string) => earlier(step, index) ?? refuse('An earlier step made something else here than it did then.'))
    .replace(EFFECT, (_, type: string, back: string) => effect(type, back))
    .replace(NAMED, (_, kind: string, wanted: string) => byName(kind, wanted))
    .replaceAll(CLIP, () => ids[0] ?? refuse('It needs a clip.'))) as Record<string, unknown>;
  const at = texts.at as { [AFTER]?: number } | undefined;
  if (at?.[AFTER] !== undefined) texts.at = REPEATS.get(name) === 'moment' && playhead !== undefined && !own.length ? playhead : Math.max(0, round(start + at[AFTER]));
  return { ...texts, ...(clipId === undefined ? {} : { clipId: own[0] }), ...(clipIds === undefined ? {} : { clipIds: own }) };
}

/**
 * Does the steps on these clips and returns what could not be done. An edit that takes several clips gets all of them at once, as when a person
 * selects them. When one of them does not suit it, the others still get it.
 */
function doSteps(steps: readonly SavedStep[], clipIds: readonly string[], { project, act, options }: Runner, playhead?: number): Problem[] {
  const problems: Problem[] = [];
  const now = (): Sequence => seqOf(project());
  const units = new Map<string, string[]>();
  for (const id of clipIds) {
    const key = findClip(now(), id)?.clip.linkId ?? id;
    units.set(key, [...(units.get(key) ?? []), id]);
  }
  // A step that goes on with what an earlier one made has to know for which clip, so then it is one clip after the other.
  const rounds = steps.some(goesOn) && units.size > 1 ? [...units.values()] : [[...clipIds]];
  rounds.forEach((ids, nth) => {
    const made: string[][] = [];
    const failed = new Set<number>();
    const attempt = (step: SavedStep, some: readonly string[], done: (input: Record<string, unknown>) => void): string | null => {
      try {
        done(aim(step, some, made, project(), playhead));
        return null;
      } catch (error) {
        if (!(error instanceof CommandError)) throw error;
        return error.message;
      }
    };
    steps.forEach((step, i) => {
      const needs = needsClips([step], playhead);
      if (!needs && !goesOn(step) && nth < rounds.length - 1) return;
      // What went wrong before has been said already.
      if ([...failed].some((f) => has(step, `⟦made ${f} `))) return;
      const keep = (input: Record<string, unknown>): void => void (made[i] = idsIn(act(step.name, input)));
      const say = (why: string, clipId?: string): void => {
        failed.add(i);
        problems.push({ step, why, ...(clipId ? { clipId } : {}) });
      };
      if (!REPEATS.has(step.name)) return say('It is not an edit of clips.');
      const mine = needs ? meant(now(), ids, step.half) : [];
      const together = !needs || (step.input.clipIds !== undefined && !has(step, '⟦effect '));
      for (const some of together ? [mine] : mine.map((id) => [id])) {
        const why = attempt(step, some, keep);
        if (why === null) continue;
        if (some.length < 2) {
          say(why, some[0]);
          continue;
        }
        const unfit = some.filter((id) => {
          const alone = attempt(step, [id], (input) => void runCommand(project(), step.name, input, options));
          if (alone !== null) say(alone, id);
          return alone !== null;
        });
        const rest = some.filter((id) => !unfit.includes(id));
        const still = !unfit.length ? why : rest.length ? attempt(step, rest, keep) : null;
        if (still !== null) say(still);
      }
    });
  });
  return problems;
}

export interface Rehearsal {
  /** What the project would be afterwards. */
  project: Project;
  patches: Patch[];
  inverse: Patch[];
  made: Made[];
  notes: string[];
  problems: Problem[];
}

/** Does the steps on a copy of the project. What comes out can be taken over as it is, or thrown away. */
export function rehearse(project: Project, steps: readonly SavedStep[], clipIds: readonly string[], options: RunOptions = {}, playhead?: number): Rehearsal {
  const result: Rehearsal = { project, patches: [], inverse: [], made: [], notes: [], problems: [] };
  result.problems = doSteps(steps, clipIds, {
    project: () => result.project, options,
    act(name, input) {
      const { project: next, patches, inverse, output, notes } = runCommand(result.project, name, input, options);
      result.made.push({ name, input, output, before: result.project });
      result.patches.push(...patches);
      result.inverse.unshift(...inverse);
      result.notes.push(...notes);
      result.project = next;
      return output;
    },
  }, playhead);
  return result;
}

// ---------------------------------------------------------------------------------------------------------------------
// In words

/** Said by the edit itself, or of no interest to somebody who looks for the one with the blur. */
const UNSAID = new Set(['clipId', 'clipIds', 'fromClipId', 'trackId', 'mode', 'ripple', 'where', 'role', 'part', 'keep', 'align']);
/** Their value says it all. */
const BARE = new Set(['type', 'preset', 'template', 'mark', 'sticker', 'shape', 'action', 'by', 'follows', 'styleId']);
const SECONDS = /^(by|startBy|endBy|seconds|duration|fadeIn|fadeOut|from|to|at|hold)$/;

/** What the settings of an edit say, such as "Radius 80" or "0.5 s". */
function said(name: string, key: string, value: unknown, files: Project['assets']): string[] {
  if (UNSAID.has(key) || value === undefined) return [];
  const effect = (text: string): string => text.replace(EFFECT, (_, type: string) => effectDef(type)?.name ?? type);
  const label = key.replace(/[A-Z]/g, (c) => ` ${c.toLowerCase()}`);
  if (value === null) return [key === 'type' ? 'none' : `no ${label}`];
  if (typeof value === 'boolean') return [key === 'enabled' ? (value ? 'on' : 'off') : value ? label : `not ${label}`];
  if (typeof value === 'number') return [`${key === 'seconds' ? '' : `${label} `}${Math.round(value * 100) / 100}${SECONDS.test(key) ? ' s' : ''}`];
  if (Array.isArray(value)) return [`${value.length} ${value.length === 1 ? label.replace(/s$/, '') : label}`];
  if (typeof value === 'object') {
    if (AFTER in value) return [`${Math.round(Number((value as Record<string, unknown>)[AFTER]) * 100) / 100} s in`];
    if ('id' in value) return [`${label} ${motionPreset(String(value.id))?.name ?? String(value.id)}`];
    return key === 'params' || key === 'style' ? Object.entries(value).flatMap(([k, v]) => said(name, k, v, files)) : [label];
  }
  const text = String(value);
  if (key === 'text') return [`"${text.replace(/\s+/g, ' ').trim()}"`];
  if (key === 'assetId') return [files[text]?.name ?? 'a file'];
  if (key === 'effectId') return [effect(text) === text ? 'an effect' : effect(text)];
  if (key === 'lut') return [`look ${look(text)?.name ?? files[text]?.name ?? 'from a file'}`];
  if (key === 'path') return [ANIMATABLE.find((a) => a.path === text)?.label ?? effect(text).replace(/^effects\.(.+)\.\w+$/, '$1')];
  if (key === 'type') return [(name === 'set_transition' ? transitionDef(text) : effectDef(text))?.name ?? text];
  const plain = text.replace(NAMED, '$2');
  return [BARE.has(key) ? plain : `${label} ${plain}`];
}

/** What a step does, for a person who chooses from a list. `files` are those of the project it is about. */
export function stepWords({ name, input }: Pick<SavedStep, 'name' | 'input'>, files: Project['assets'] = {}): { title: string; detail: string } {
  return { title: commandDef(name)?.title ?? name, detail: Object.entries(input).flatMap(([key, value]) => said(name, key, value, files)).join(', ') };
}
