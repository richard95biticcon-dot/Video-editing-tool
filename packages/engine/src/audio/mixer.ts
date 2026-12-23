/** Mixes a sequence: clips into tracks, tracks into sound groups, and those into the master, with nested sequences as sounds of their own. */
import { busLoudness, busOf, clipEnd, gainOf, heardTracks, isIdle, playedLoudness, soundGroup, spokenLevels, talks, transitionDef, transitionWindows, TREATMENT, type Bus, type Clip, type Project, type Sequence, type SoundGroup, type Track } from '@cutroom/core';
import { Bleeps } from './bleep';
import { Ducker, type Talker } from './duck';
import { Rounds } from './round';
import { stereo, type Sound, type SoundLibrary, type Stereo } from './sound';
import { add, clear, peakOf, Strip } from './strip';
import { evens, Submix } from './submix';
import { amplitude, frameToSample, QUANTUM, Voice, type Edge } from './voice';

/** Samples: half the crossfade that keeps a cut from clicking, and the fade where a clip has no neighbour. 2.5 and 2 ms. */
const CUT = 120;
const FREE = 96;
const MAX_DEPTH = 8;
/** Mixed pieces that are kept: enough for everything that is waiting to be heard. */
const KEEP = 256;

export interface Mixed extends Stereo {
  /** Loudest sample of each track that is playing, and of each group. */
  peaks: Map<string, number>;
}

/** What a group has a say in. */
const SETTINGS = ['volume', 'pan', 'humHz', ...TREATMENT] as const satisfies readonly (keyof Bus)[];

const audibleTracks = (seq: Sequence, assets: Project['assets']): Track[] => heardTracks(seq, assets).filter((t) => gainOf(seq, t, assets) > -Infinity);

/** Noise and echo belong to a recording. A group therefore has them taken out of each clip in it and not out of the sum. */
const repaired = (clip: Clip, { deNoise, deReverb }: Bus): Clip =>
  deNoise || deReverb ? { ...clip, audio: { ...clip.audio, deNoise: Math.min(1, (clip.audio.deNoise ?? 0) + deNoise), deReverb: Math.min(1, (clip.audio.deReverb ?? 0) + deReverb) } } : clip;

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

export class Mixer implements Sound {
  /** Goes up whenever the sound changes. */
  version = 0;

  /** Tracks whose group leaves them as they are. They are added up in the order they have. */
  private strips: Strip[] = [];
  /** What the groups of those come to. It is only shown. */
  private sums = new Map<string, Stereo>();
  /** Groups that change their sound, by id. */
  private submixes = new Map<string, Submix>();
  private master = 1;
  /** Everything that has a say in the sound, in a fixed order. */
  private recipe: unknown[] = [];
  private voices = new Map<string, Voice>();
  private nested = new Map<string, Mixer>();
  private readonly mixed = new Map<number, Mixed>();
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
    const buses = new Map<string, { bus: Bus; loudness: number | undefined }>();
    const talkers: (Talker & { track: Track })[] = [];
    for (const track of seq ? audibleTracks(seq, project.assets) : []) {
      const { fps } = seq!;
      const bus = busOf(seq!, track, project.assets);
      const strip = new Strip(track, bus.id, amplitude(track.volume));
      if (!buses.has(bus.id)) buses.set(bus.id, { bus, loudness: evens(bus) ? busLoudness(project, seq!, bus.id) : undefined });
      recipe.push(track.id, track.volume, track.pan, track.duck, track.role, bus.id, buses.get(bus.id)!.loudness, ...SETTINGS.map((key) => bus[key]));
      const sounds = new Map<Clip, Sound>();
      for (const clip of track.clips) {
        const sound = this.soundOf(project, clip, sequenceId, nested, this.only);
        if (sound) sounds.set(clip, sound);
      }
      for (const [clip, edge] of edgesOf(track, sounds, fps)) {
        const asset = clip.assetId ? project.assets[clip.assetId] : undefined;
        const sound = sounds.get(clip)!;
        const measured = { loudness: playedLoudness(project.assets, clip), noise: asset?.voice?.noise, levels: asset && clip.audio.even ? spokenLevels(project.assets, asset) : undefined };
        const played = repaired(clip, bus);
        const voiceOf = (key: string, heard: Sound): Voice => {
          const known = this.voices.get(key);
          const voice = known?.fits(played, heard, fps, measured) ? known : new Voice(played, heard, fps, measured);
          voice.set(played, edge.in, edge.out);
          voices.set(key, voice);
          return voice;
        };
        const voice = voiceOf(clip.id, sound);
        const inner = clip.kind === 'sequence';
        const talking = talks(track, asset);
        const keyed = evens(bus);
        // Who speaks inside a nested sequence has to be heard even where only its music is mixed.
        const all = this.only && inner && (talking || keyed) ? this.soundOf(project, clip, sequenceId, nested) : null;
        const whole = all ? voiceOf(`${clip.id} whole`, all) : voice;
        if (!this.only || (inner && !keyed) || (!inner && soundGroup(track, asset) === this.only)) strip.add(voice);
        else if (inner) strip.add(voice, 'heard');
        if (this.only && keyed && (inner || soundGroup(track, asset) !== this.only)) strip.add(whole, 'key');
        if (talking) talkers.push({ voice: whole, level: amplitude(track.volume) * amplitude(bus.volume), track });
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
    this.gather(strips, buses);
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
    const jobs = [...this.strips.flatMap((strip) => strip.load(a, b)), ...[...this.submixes.values()].flatMap((submix) => submix.load(a, b))];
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
    const out: Mixed = { ...stereo(QUANTUM), peaks: new Map() };
    for (const sum of this.sums.values()) clear(sum);
    for (const strip of this.strips) {
      if (!strip.plays(index * QUANTUM, (index + 1) * QUANTUM)) continue;
      const sound = strip.mix(index, this.master);
      out.peaks.set(strip.track.id, peakOf(sound));
      add(sound, out);
      add(sound, this.sums.get(strip.busId)!);
    }
    for (const [id, sum] of this.sums) out.peaks.set(id, peakOf(sum));
    for (const [id, submix] of this.submixes) {
      const sound = submix.mix(index, this.master, out.peaks);
      if (!sound) continue;
      out.peaks.set(id, peakOf(sound));
      add(sound, out);
    }
    this.mixed.set(index, out);
    for (const old of this.mixed.keys()) {
      if (this.mixed.size <= KEEP) break;
      this.mixed.delete(old);
    }
    return out;
  }

  /** Tracks whose group does something to them are heard through it, and all others as if there were no groups. A group whose filters stay the same carries on. */
  private gather(strips: Strip[], buses: ReadonlyMap<string, { bus: Bus; loudness: number | undefined }>): void {
    const submixes = new Map<string, Submix>();
    for (const [id, { bus, loudness }] of buses) {
      if (isIdle(bus)) continue;
      const known = this.submixes.get(id);
      const submix = known?.fits(bus, loudness) ? known : new Submix(bus, loudness);
      submix.set(bus, strips.filter((s) => s.busId === id), this.only !== undefined);
      submixes.set(id, submix);
    }
    this.submixes = submixes;
    this.strips = strips.filter((s) => !submixes.has(s.busId));
    this.sums = new Map(this.strips.map((s) => [s.busId, stereo(QUANTUM)]));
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
