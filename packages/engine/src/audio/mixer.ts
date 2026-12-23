/** Mixes a sequence: clips into tracks, tracks into the master, with nested sequences as sounds of their own. */
import { clipEnd, heardTracks, soundGroup, talks, transitionDef, transitionWindows, type Clip, type Project, type Sequence, type SoundGroup, type Track } from '@cutroom/core';
import { Bleeps } from './bleep';
import { Ducker, type Talker } from './duck';
import { Rounds } from './round';
import { stereo, type Sound, type SoundLibrary, type Stereo } from './sound';
import { amplitude, frameToSample, Gains, POINTS, QUANTUM, Voice, type Edge } from './voice';

/** Samples: half the crossfade that keeps a cut from clicking, and the fade where a clip has no neighbour. 2.5 and 2 ms. */
const CUT = 120;
const FREE = 96;
const MAX_DEPTH = 8;
/** Mixed pieces that are kept: enough for everything that is waiting to be heard. */
const KEEP = 256;

interface Strip {
  track: Track;
  voices: Voice[];
  ducker: Ducker | null;
}

export interface Mixed extends Stereo {
  /** Loudest sample of each track that is playing. */
  peaks: Map<string, number>;
}

const audibleTracks = (seq: Sequence): Track[] => heardTracks(seq).filter((t) => amplitude(t.volume) > 0);

/** Where each clip's sound comes in and goes out: along its transitions, and in a hairline crossfade at every other cut. */
function edgesOf(track: Track, sounds: ReadonlyMap<Clip, Sound>, fps: number): Map<Clip, { in: Edge; out: Edge }> {
  const edges = new Map<Clip, { in: Edge; out: Edge }>();
  const at = (frame: number) => frameToSample(frame, fps);
  const joined = (a: Clip | undefined, b: Clip | undefined) => a && b && clipEnd(a) === b.start && sounds.has(a) && sounds.has(b);
  track.clips.forEach((clip, i) => {
    if (!sounds.has(clip)) return;
    const [start, end] = [at(clip.start), at(clipEnd(clip))];
    edges.set(clip, {
      in: joined(track.clips[i - 1], clip) ? { from: start - CUT, to: start + CUT, slow: false } : { from: start, to: start + FREE, slow: false },
      out: joined(clip, track.clips[i + 1]) ? { from: end - CUT, to: end + CUT, slow: false } : { from: end - FREE, to: end, slow: false },
    });
  });
  for (const { from, to, start, end, transition } of transitionWindows(track)) {
    if (from?.enabled === false || to?.enabled === false || (from && to && transitionDef(transition.type)?.cutsSound)) continue;
    const blend: Edge = { from: at(start), to: at(end), slow: true, ...(from && to && transition.same && { same: transition.same }) };
    const [leaving, coming] = [from && edges.get(from), to && edges.get(to)];
    if (leaving) leaving.out = blend;
    if (coming) coming.in = blend;
  }
  return edges;
}

const peakOf = ({ left, right }: Stereo): number => {
  let peak = 0;
  for (let i = 0; i < QUANTUM; i++) peak = Math.max(peak, Math.abs(left[i]!), Math.abs(right[i]!));
  return peak;
};

export class Mixer implements Sound {
  /** Goes up whenever the sound changes. */
  version = 0;

  private strips: Strip[] = [];
  private master = 1;
  /** Everything that has a say in the sound, in a fixed order. */
  private recipe: unknown[] = [];
  private voices = new Map<string, Voice>();
  private nested = new Map<string, Mixer>();
  private readonly mixed = new Map<number, Mixed>();
  private readonly clipBus = stereo(QUANTUM);
  private readonly trackBus = stereo(QUANTUM);
  private readonly gains = new Gains();
  private readonly bleeps = new Bleeps();
  private readonly rounds = new Rounds();

  constructor(
    private readonly library: SoundLibrary,
    /** Sequences this one is inside of. */
    private readonly parents: readonly string[] = [],
    /** Leaves everything else out, without changing what is left: music still makes way for a voice nobody hears. */
    private readonly only?: SoundGroup,
  ) {}

  /** Follows the project. Returns true when it now sounds different. Clips that did not change carry on undisturbed. */
  update(project: Project, sequenceId: string): boolean {
    const seq = project.sequences[sequenceId];
    if (this.recipe[0] !== sequenceId) this.nested.clear();
    const recipe: unknown[] = [sequenceId, seq?.masterVolume];
    const voices = new Map<string, Voice>();
    const nested = new Map<string, Mixer>();
    const strips: Strip[] = [];
    const talkers: (Talker & { track: Track })[] = [];
    for (const track of seq ? audibleTracks(seq) : []) {
      const { fps } = seq!;
      const strip: Strip = { track, voices: [], ducker: null };
      recipe.push(track.id, track.volume, track.pan, track.duck, track.role);
      const sounds = new Map<Clip, Sound>();
      for (const clip of track.clips) {
        const sound = this.soundOf(project, clip, sequenceId, nested, this.only);
        if (sound) sounds.set(clip, sound);
      }
      for (const [clip, edge] of edgesOf(track, sounds, fps)) {
        const asset = clip.assetId ? project.assets[clip.assetId] : undefined;
        const sound = sounds.get(clip)!;
        const measured = { loudness: asset?.loudness, noise: asset?.voice?.noise };
        const voiceOf = (key: string, heard: Sound): Voice => {
          const known = this.voices.get(key);
          const voice = known?.fits(clip, heard, fps, measured) ? known : new Voice(clip, heard, fps, measured);
          voice.set(clip, edge.in, edge.out);
          voices.set(key, voice);
          return voice;
        };
        const voice = voiceOf(clip.id, sound);
        const inner = clip.kind === 'sequence';
        if (!this.only || inner || soundGroup(track, asset) === this.only) strip.voices.push(voice);
        const talking = talks(track, asset);
        // Who speaks inside a nested sequence has to be heard even where only its music is mixed.
        const whole = talking && inner && this.only ? this.soundOf(project, clip, sequenceId, nested) : null;
        if (talking) talkers.push({ voice: whole ? voiceOf(`${clip.id} whole`, whole) : voice, level: amplitude(track.volume), track });
        recipe.push(voice, clip.audio, clip.keyframes['audio.volume'], clip.keyframes['audio.pan'], edge.in.from, edge.in.to, edge.in.same, edge.out.from, edge.out.to, edge.out.same, talking);
      }
      strips.push(strip);
    }
    if (recipe.length === this.recipe.length && recipe.every((item, i) => item === this.recipe[i])) return false;
    for (const strip of strips) {
      const { duck } = strip.track;
      const others = talkers.filter((t) => t.track !== strip.track);
      if (duck.enabled && duck.amount > 0 && others.length) strip.ducker = new Ducker(duck, others);
    }
    this.master = amplitude(seq?.masterVolume ?? 0);
    this.recipe = recipe;
    this.voices = voices;
    this.nested = nested;
    this.strips = strips;
    this.mixed.clear();
    this.version++;
    return true;
  }

  /** Drops what was mixed before, because some of it was mixed from sound that could not be read. */
  forget(): void {
    this.mixed.clear();
    for (const inner of this.nested.values()) inner.forget();
  }

  load(from: number, to: number): Promise<unknown> | null {
    const [a, b] = [Math.floor(from / QUANTUM) * QUANTUM, Math.ceil(to / QUANTUM) * QUANTUM];
    const jobs: (Promise<unknown> | null)[] = [];
    for (const { voices, ducker } of this.strips) {
      const playing = voices.filter((v) => v.begin < b && v.end > a);
      for (const voice of playing) jobs.push(voice.load(a, b));
      if (playing.length && ducker) jobs.push(ducker.load(a, b));
    }
    const open = jobs.filter((job) => job !== null);
    return open.length ? Promise.all(open) : null;
  }

  read(from: number, count: number, out: Stereo): void {
    for (let i = 0; i < count; ) {
      const index = Math.floor((from + i) / QUANTUM);
      const offset = from + i - index * QUANTUM;
      const length = Math.min(count - i, QUANTUM - offset);
      const { left, right } = this.quantum(index);
      out.left.set(left.subarray(offset, offset + length), i);
      out.right.set(right.subarray(offset, offset + length), i);
      i += length;
    }
  }

  /** The mix of one quantum. What it needs has to be loaded. */
  quantum(index: number): Mixed {
    const known = this.mixed.get(index);
    if (known) return known;
    const { clipBus, trackBus, gains } = this;
    const out: Mixed = { ...stereo(QUANTUM), peaks: new Map() };
    const from = index * QUANTUM;
    for (const { track, voices, ducker } of this.strips) {
      const playing = voices.filter((v) => v.begin < from + QUANTUM && v.end > from);
      if (!playing.length) continue;
      for (const side of [clipBus.left, clipBus.right, trackBus.left, trackBus.right]) side.fill(0);
      for (const voice of playing) voice.mix(index, clipBus);
      const level = amplitude(track.volume) * this.master;
      for (let p = 0; p < POINTS; p++) gains.set(p, level * (ducker?.level(from + (p * QUANTUM) / (POINTS - 1)) ?? 1), track.pan);
      gains.mix(clipBus, trackBus);
      out.peaks.set(track.id, peakOf(trackBus));
      for (let i = 0; i < QUANTUM; i++) {
        out.left[i]! += trackBus.left[i]!;
        out.right[i]! += trackBus.right[i]!;
      }
    }
    this.mixed.set(index, out);
    for (const old of this.mixed.keys()) {
      if (this.mixed.size <= KEEP) break;
      this.mixed.delete(old);
    }
    return out;
  }

  private soundOf(project: Project, clip: Clip, sequenceId: string, nested: Map<string, Mixer>, only?: SoundGroup): Sound | null {
    if (!clip.enabled || clip.audio.muted || (clip.speed === 0 && !clip.ramp?.length)) return null;
    if (clip.kind === 'video' || clip.kind === 'audio') {
      const asset = clip.assetId ? project.assets[clip.assetId] : undefined;
      const sound = asset ? this.library.get(asset) : null;
      return sound && this.rounds.of(clip, asset!, this.bleeps.cover(project, asset!, sound));
    }
    const parents = [...this.parents, sequenceId];
    if (clip.kind !== 'sequence' || !clip.sequenceId || parents.includes(clip.sequenceId) || parents.length > MAX_DEPTH) return null;
    const key = `${clip.id} ${only ?? ''}`;
    const inner = this.nested.get(key) ?? new Mixer(this.library, parents, only);
    inner.update(project, clip.sequenceId);
    nested.set(key, inner);
    return inner;
  }
}
