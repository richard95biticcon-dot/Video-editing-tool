/** What can be exported, and the sums around it: size, stretch, file name, and how large the file will be. Nothing here touches the page. */
import { ASPECTS, aspectOf, chaptersOf, ENDS_SENTENCE, episodeNotes, exactFps, footprintOf, fpsRational, inShape, runCommand, secondsToFrames, sequenceDuration, showArt, SOUND_GROUPS, soundGroup, subtitleCues, toSrt, toVtt, type AiShare, type Cue, type ExportRequest, type Project, type Sequence, type Settings, type SoundGroup, type TimelineFormat, type Track, type Transcripts } from '@cutroom/core';
import { differences } from '../lib/names';
import { online } from '../lib/place';
import { aiShare } from '../review/made';

export type FormatId = 'mp4' | 'hevc' | 'prores' | 'webm' | 'gif' | 'png' | 'jpg' | 'mp3' | 'wav' | 'srt' | 'vtt' | 'txt' | 'xml' | 'fcpxml' | 'otio' | 'edl';
export type Quality = ExportRequest['quality'];
/** What kind of thing comes out. Decides which settings mean something. */
export type Part = 'video' | 'still' | 'sound' | 'captions' | 'edit';

export interface Format {
  id: FormatId;
  name: string;
  about: string;
  ext: string;
  part: Part;
  /** How the server calls it. Left out: this window writes the file by itself. */
  server?: Pick<ExportRequest, 'format' | 'codec'>;
  /** Encoders ffmpeg must have for it, any one of each group. */
  encoders?: string[][];
  /** This window can write it too, when there is no ffmpeg. */
  alone?: boolean;
  /** Can keep the background see-through. */
  clear?: boolean;
  /** What core calls it, when it is a timeline for another program. */
  timeline?: TimelineFormat;
}

export const FORMATS: readonly Format[] = [
  // Without libx264, and over the internet, the browser encodes the picture, and ffmpeg only packs it.
  { id: 'mp4', name: 'MP4, H.264', about: 'Plays everywhere, and is what every platform wants.', ext: 'mp4', part: 'video', server: { format: 'mp4', codec: 'h264' } },
  { id: 'hevc', name: 'MP4, H.265 (HEVC)', about: 'About a quarter smaller, but takes three times as long. Some older computers cannot play it.', ext: 'mp4', part: 'video', server: { format: 'mp4', codec: 'h265' }, encoders: [['libx265']] },
  { id: 'prores', name: 'MOV, ProRes', about: 'Hardly any loss and very large. For archives and for more work in another editor.', ext: 'mov', part: 'video', server: { format: 'mov', codec: 'prores' }, encoders: [['prores_aw']], clear: true },
  { id: 'webm', name: 'WebM, VP9', about: 'For websites. Can keep the background see-through.', ext: 'webm', part: 'video', server: { format: 'webm', codec: 'vp9' }, encoders: [['libvpx-vp9'], ['libopus']], clear: true },
  { id: 'gif', name: 'GIF', about: 'For emails and chats. No sound, at most 256 colours.', ext: 'gif', part: 'video', server: { format: 'gif' }, encoders: [['gif'], ['ffv1']], clear: true },
  { id: 'jpg', name: 'JPG', about: 'Small. For covers and thumbnails.', ext: 'jpg', part: 'still' },
  { id: 'png', name: 'PNG', about: 'No loss. Can keep the background see-through.', ext: 'png', part: 'still', clear: true },
  { id: 'mp3', name: 'MP3', about: 'Small, plays everywhere.', ext: 'mp3', part: 'sound', server: { format: 'mp3' }, encoders: [['libmp3lame', 'libshine']] },
  { id: 'wav', name: 'WAV', about: 'No loss. For more work in another program.', ext: 'wav', part: 'sound', server: { format: 'wav' }, alone: true },
  { id: 'srt', name: 'SRT', about: 'For YouTube, Meta, LinkedIn and most players.', ext: 'srt', part: 'captions' },
  { id: 'vtt', name: 'VTT', about: 'For websites.', ext: 'vtt', part: 'captions' },
  { id: 'txt', name: 'Plain text', about: 'Only the words, to read or to paste somewhere.', ext: 'txt', part: 'captions' },
  { id: 'xml', name: 'XML for Premiere and Resolve', about: 'Final Cut Pro 7 XML, which both of them read. Holds most of a timeline.', ext: 'xml', part: 'edit', timeline: 'xmeml' },
  { id: 'fcpxml', name: 'FCPXML for Final Cut Pro', about: 'DaVinci Resolve reads it as well. Holds most of a timeline.', ext: 'fcpxml', part: 'edit', timeline: 'fcpxml' },
  { id: 'otio', name: 'OpenTimelineIO', about: 'An open format for tracks, cuts, dissolves and speed. DaVinci Resolve reads it, and so do many newer tools.', ext: 'otio', part: 'edit', timeline: 'otio' },
  { id: 'edl', name: 'EDL', about: 'A list of the cuts, for programs that read nothing else. One track of pictures and two of sound.', ext: 'edl', part: 'edit', timeline: 'edl' },
];

export const formatOf = (id: FormatId): Format => FORMATS.find((f) => f.id === id)!;

const WITH_NOTES: ReadonlySet<FormatId> = new Set(['mp4', 'hevc', 'prores', 'jpg', 'png']);
/** Formats with a place for chapters. A podcast often goes out as an MP3. */
const WITH_CHAPTERS: ReadonlySet<FormatId> = new Set(['mp4', 'hevc', 'prores', 'webm', 'mp3']);
export const takesChapters = (format: FormatId): boolean => WITH_CHAPTERS.has(format);

/** Why a format cannot be written on this computer, or null when it can. */
export function unavailable({ id, part, server, encoders = [], alone }: Format, ffmpeg: Settings['ffmpeg'] | undefined, web = online): string | null {
  if (!server || alone) return null;
  // Its pictures would travel to the server uncompressed, a hundred megabytes for every second.
  if (part === 'video' && id !== 'mp4' && web) return 'Only a copy on your own computer can write it. MP4 works here.';
  if (!ffmpeg) return 'Needs ffmpeg, which was not found on this computer.';
  return encoders.every((any) => any.some((name) => ffmpeg.encoders.includes(name))) ? null : 'The ffmpeg on this computer cannot write it. A full build can.';
}

export interface ExportSettings {
  format: FormatId;
  quality: Quality;
  /** Length of the shorter side in pixels. Null: as edited. */
  side: number | null;
  /** Frames per second. Null: as edited. */
  fps: number | null;
  /** A GIF shows every n-th frame. */
  every: number;
  /** Leave the background see-through instead of filling it. */
  clear: boolean;
  captions: 'picture' | 'file' | 'both' | 'none';
  /** What a sound file holds: the whole mix, or only one part of it. "apart" asks for a file of each part. */
  sound: 'all' | 'apart' | SoundGroup;
  /** LUFS, for a sound file. Null: as the timeline. */
  loudness: number | null;
  /** An MP3 says which episode of which show it is, and holds the cover of the show. */
  episode: boolean;
  /** Say inside the file that it was made with AI, when it was. */
  aiNote: boolean;
  range: 'all' | 'marked';
  /** Seconds on the timeline, for stills. */
  at: number;
}

export const DEFAULTS: ExportSettings = { format: 'mp4', quality: 'high', side: null, fps: null, every: 1, clear: false, captions: 'picture', sound: 'all', loudness: null, episode: false, aiNote: true, range: 'all', at: 0 };

/** Sides a picture may be exported with. The largest is what the server and most graphics cards still take. */
export const SIDES = [360, 480, 540, 720, 1080, 1440, 2160];
const MAX_SIDE = 8192;
export const FRAME_RATES = [23.976, 24, 25, 29.97, 30, 50, 59.94, 60] as const;

export interface Size {
  width: number;
  height: number;
}

/** Keeps the shape. Video needs even sides. */
export function sizeOf(seq: Size, side: number | null): Size {
  const scale = side === null ? 1 : side / Math.min(seq.width, seq.height);
  const even = (n: number) => Math.max(2, Math.round((n * scale) / 2) * 2);
  return { width: even(seq.width), height: even(seq.height) };
}

export const fits = (seq: Size, side: number): boolean => {
  const { width, height } = sizeOf(seq, side);
  return Math.max(width, height) <= MAX_SIDE;
};

/** A sequence and all that are nested in it. */
export const inside = (project: Project, seq: Sequence, seen = new Set<string>()): Sequence[] => {
  if (seen.has(seq.id)) return [];
  seen.add(seq.id);
  return [seq, ...seq.tracks.flatMap((t) => t.clips.flatMap((c) => (c.sequenceId && project.sequences[c.sequenceId] ? inside(project, project.sequences[c.sequenceId]!, seen) : [])))];
};

/** The kinds of sound in it: voice, music, effects. */
export function soundsIn(project: Project, seq: Sequence): SoundGroup[] {
  const heard = new Set(inside(project, seq).flatMap((s) => s.tracks.filter((t) => !t.muted).flatMap((t) => t.clips.flatMap((c) => {
    const asset = c.enabled && !c.audio.muted && c.assetId ? project.assets[c.assetId] : undefined;
    return asset?.hasAudio ? [soundGroup(t, asset)] : [];
  }))));
  return SOUND_GROUPS.filter((group) => heard.has(group));
}

/** Whether anything in it can make a sound. */
export const hasSound = (project: Project, seq: Sequence): boolean => soundsIn(project, seq).length > 0;

/** The files that one choice makes out of a sequence: a single one, or one for every kind of sound in it. */
export function partsOf(project: Project, seq: Sequence, name: string, settings: ExportSettings): { name: string; settings: ExportSettings }[] {
  const apart = settings.sound === 'apart' && formatOf(settings.format).part === 'sound' ? soundsIn(project, seq) : [];
  return apart.length ? apart.map((sound) => ({ name: `${name} ${sound}`, settings: { ...settings, sound } })) : [{ name, settings }];
}

/** dBTP. Packing loud music as AAC, MP3 or Opus made its peaks 0.4 to 1.6 dB higher, and players crackle above 0. */
const PACKED_CEILING = -2.5;
const LOSSLESS: ReadonlySet<FormatId> = new Set(['prores', 'wav']);

/** What a file wants from the mix, in the words of the engine: only one part of it, and room above the peaks when the sound is packed. */
export function mixFor({ sound, format }: Pick<ExportSettings, 'sound' | 'format'>): { only?: SoundGroup; ceiling?: number } {
  const only = SOUND_GROUPS.find((group) => group === sound);
  return { ...(only ? { only } : {}), ...(LOSSLESS.has(format) ? {} : { ceiling: PACKED_CEILING }) };
}

/** Whether captions are in the picture. */
export const hasCaptions = (seq: Sequence): boolean => seq.tracks.some((t) => t.clips.some((c) => c.caption && c.enabled));

export interface Stretch {
  /** Frames; the end is not part of it. */
  from: number;
  to: number;
}

export function stretchOf(seq: Sequence, range: ExportSettings['range']): Stretch {
  const end = sequenceDuration(seq);
  if (range === 'all') return { from: 0, to: end };
  const from = Math.min(seq.inPoint ?? 0, Math.max(0, end - 1));
  return { from, to: Math.max(from + 1, Math.min(seq.outPoint ?? end, end)) };
}

/** The frame of a still, or the last one when `at` lies behind the end. */
export const stillFrame = (seq: Sequence, at: number): number => Math.min(secondsToFrames(at, seq.fps), Math.max(0, sequenceDuration(seq) - 1));

/** How much of the media in a file was made with AI. Null: nothing, or this kind of file has no place to say so. */
export function aiIn(project: Project, seq: Sequence, { format, range, at }: ExportSettings): AiShare | null {
  if (!WITH_NOTES.has(format)) return null;
  if (formatOf(format).part === 'video') return aiShare(project, seq, stretchOf(seq, range));
  const frame = stillFrame(seq, at);
  return aiShare(project, seq, { from: frame, to: frame + 1 }, false);
}

/** What is said in a stretch as lines for a file, counted from its beginning. */
export function cuesOf(project: Project, seq: Sequence, transcripts: Transcripts, { from, to }: Stretch): Cue[] {
  const rate = exactFps(seq.fps);
  return subtitleCues(project, seq, transcripts, { start: from / rate, end: to / rate });
}

/** Whether captions can lie beside it as a file. */
export const takesFile = ({ part, id }: Format): boolean => part === 'video' && id !== 'gif';

/** The captions that go beside a video, or null when none do. */
export function besideOf(project: Project, seq: Sequence, { format, captions, range }: ExportSettings, transcripts: Transcripts): string | null {
  if (!takesFile(formatOf(format)) || (captions !== 'file' && captions !== 'both')) return null;
  const cues = cuesOf(project, seq, transcripts, stretchOf(seq, range));
  return cues.length ? toFile(cues) : null;
}

/** Whether a file says which episode of which show it is. One part of the mix is for another sound program. */
export const isEpisode = ({ format, sound, episode }: Pick<ExportSettings, 'format' | 'sound' | 'episode'>): boolean => episode && format === 'mp3' && sound === 'all';

/** The project as it should look and sound in the file: without captions in the picture, at another frame rate, or louder. */
function prepare(project: Project, sequenceId: string, { captions, fps, format, loudness }: ExportSettings): Project {
  const seq = project.sequences[sequenceId]!;
  let next = project;
  if (captions === 'none' || (captions === 'file' && takesFile(formatOf(format)))) {
    const bare = (track: Track): Track => (track.clips.some((c) => c.caption) ? { ...track, clips: track.clips.map((c) => (c.caption ? { ...c, enabled: false } : c)) } : track);
    const sequences = Object.fromEntries(inside(project, seq).map((s) => [s.id, { ...s, tracks: s.tracks.map(bare) }]));
    next = { ...project, sequences: { ...project.sequences, ...sequences } };
  }
  if (fps !== null && fps !== seq.fps && formatOf(format).part === 'video' && format !== 'gif') next = runCommand(next, 'set_sequence', { sequenceId, fps: fps as 30 }).project;
  if (loudness !== null && formatOf(format).part === 'sound') next = { ...next, sequences: { ...next.sequences, [sequenceId]: { ...next.sequences[sequenceId]!, loudness } } };
  return next;
}

/** Everything needed to make one file: what to draw, and what to tell the server about it. The captions beside it are written once it is asked for. */
export interface Plan {
  project: Project;
  stretch: Stretch;
  /** Every n-th frame goes into the file. */
  every: number;
  request: ExportRequest;
}

export function planOf(project: Project, sequenceId: string, name: string, settings: ExportSettings, encoders: string[] = ['libx264'], web = online): Plan {
  const { server, part, clear } = formatOf(settings.format);
  const ready = prepare(project, sequenceId, settings);
  const seq = ready.sequences[sequenceId]!;
  const stretch = stretchOf(seq, settings.range);
  const [num, den] = fpsRational(seq.fps);
  const every = settings.format === 'gif' ? settings.every : 1;
  const original = project.sequences[sequenceId]!;
  const madeWithAi = settings.aiNote ? aiIn(project, original, settings) : null;
  const shown = stretchOf(original, settings.range);
  const chapters = takesChapters(settings.format) ? chaptersOf(original, shown) : [];
  const [filmed, episode] = [part === 'video' && settings.format !== 'gif', isEpisode(settings)];
  return {
    project: ready, stretch, every,
    request: {
      // Stills are drawn the same way, only that this window writes the file.
      sequenceId, name, ...(server ?? { format: 'png' }), quality: settings.quality, ...(part === 'sound' ? { width: 0, height: 0 } : sizeOf(seq, settings.side)),
      fps: [num, den * every], frames: Math.ceil((stretch.to - stretch.from) / every),
      hasAudio: settings.format !== 'gif' && hasSound(project, seq),
      transport: clear && settings.clear ? 'rgba' : settings.format === 'mp4' && (web || !encoders.includes('libx264')) ? 'h264' : 'nv12',
      ...(madeWithAi ? { madeWithAi } : {}),
      ...(chapters.length ? { chapters } : {}),
      ...(episode ? { notes: episodeNotes(project, original) } : {}),
      ...((filmed && original.cover && !original.cover.gone) || (episode && showArt(project)) ? { cover: true } : {}),
      // So that notes on this video still find their place when the timeline has changed.
      ...(part === 'video' ? { footprint: footprintOf(original, shown.from, shown.to) } : {}),
    },
  };
}

/** Seconds of silence after which plain text starts a new paragraph. */
const PARAGRAPH = 1.2;

/** Text to read has no lines of a fixed length. It starts anew after a silence and with another person. Nobody is named where two share the lines, and one of them may still be in the middle of a sentence. */
const toText = (cues: Cue[]): string => cues.map(({ start, speaker, text }, i) => {
  const before = cues[i - 1];
  const apart = before && (start - before.end > PARAGRAPH || (speaker !== before.speaker && ((speaker && before.speaker) || ENDS_SENTENCE.test(before.text))));
  return `${before ? (apart ? '\n\n' : ' ') : ''}${text.replace(/^- /, '').replace(/\n(- )?/g, (_, turn?: string) => (turn ? '\n\n' : ' '))}`;
}).join('') + '\n';

export const toFile = (cues: Cue[], format: FormatId = 'srt'): string => (format === 'vtt' ? toVtt : format === 'txt' ? toText : toSrt)(cues);

// ---------------------------------------------------------------------------------------------------------------------
// File names

export const NAME_PARTS = { sequence: 'Sequence', project: 'Project', shape: 'Shape', size: 'Size', date: 'Date', number: 'Number' };
/** What only ads have. */
export const AD_PARTS = { hook: 'Hook number', line: 'Hook in words', angle: 'Angle', script: 'Script' };
export type NamePart = keyof typeof NAME_PARTS | keyof typeof AD_PARTS;
/** Whether a pattern still suits the videos of the next export. A name that was typed out does not. */
export const isPattern = (name: string): boolean => new RegExp(`\\{(?:sequence|${Object.keys(AD_PARTS).join('|')})\\}`).test(name);

export interface NameFacts {
  project: Project;
  seq: Sequence;
  settings: ExportSettings;
  /** Place among the files of one export, from 1, and how many there are. */
  index: number;
  count: number;
  now: Date;
}

function adParts({ ad }: Project, { name, variant }: Sequence): Record<keyof typeof AD_PARTS, string> {
  const hook = ad.hooks.find((h) => h.id === variant?.hookId);
  const script = ad.scripts.find((s) => s.id === variant?.scriptId);
  return {
    // The number an ad was given stays with it, also when a hook in front of its own is removed.
    hook: / · (H\d+) · /.exec(name)?.[1] ?? (hook ? `H${ad.hooks.indexOf(hook) + 1}` : ''),
    line: hook ? hook.verbal.replace(/^(.{1,60})(?:\s.*)?$/su, '$1').replace(/[\s.,;:!?…–-]+$/, '') : '',
    angle: ad.angles.find((a) => a.id === variant?.angleId)?.title ?? script?.title ?? '',
    script: script?.title ?? '',
  };
}

const SHAPES = new RegExp(`(?<!\\d)(?:${Object.keys(ASPECTS).join('|')})(?!\\d)`, 'g');
/** Leaves out what no file system takes, or puts a hyphen between the words it stood between. */
const legal = (name: string): string =>
  name.replace(SHAPES, (shape) => shape.replace(':', 'x')).replace(/["?*<>]+/g, '').replace(/\s*[:|/\\]+\s+/g, ' - ').replace(/[:|/\\]+/g, '-').replace(/\s+/g, ' ').replace(/^[.\s-]+|[.\s]+$/g, '');

const signsIn = (pattern: string): string[] => (/\s/.test(pattern.trim()) ? [] : (pattern.replace(/\{\w+\}/g, '').match(/[_-]/g) ?? []));
/** What stands between the parts of a pattern. */
export const jointOf = (pattern: string): string => signsIn(pattern)[0] ?? ' ';
/** In a scheme such as BRSK_JAN_{sequence}_v1 the parts are told apart by its signs, so what fills one of them has to stay in one piece. */
const fit = (pattern: string, part: string): string => (signsIn(pattern).length > 1 ? legal(part).replace(/[\s·-]+/g, '-') : part);

/** The name for a pattern that says the shape itself: "B 4:5" is only "B" then. */
function withoutShape(name: string, shape: string): string {
  const rest = inShape(name, shape, '');
  return rest === name ? name : rest.replace(/[\s_·.,()-]+$/, '') || name;
}

/** The server cuts off what is longer, a little further on. */
const MOST_BYTES = 150;
const bytes = (text: string): number => new TextEncoder().encode(text).length;
/** Ads differ at the end of their names, so it is the longest part that gives way. */
function within(name: string): string {
  let parts = name.split(' · ');
  while (bytes(parts.join(' · ')) > MOST_BYTES) {
    const longest = parts.reduce((a, b) => (bytes(b) > bytes(a) ? b : a));
    parts = parts.flatMap((p) => (p === longest ? [...p].slice(0, -1).join('').trimEnd() || [] : p));
  }
  return parts.join(' · ');
}

/** Fills in "{sequence} {date}". A part that a video does not have goes together with the sign in front of it. */
export function fileName(wish: string, { project, seq, settings, index, count, now }: NameFacts): string {
  const { width, height } = sizeOf(seq, settings.side);
  const shape = aspectOf(seq.width, seq.height);
  // The hook and the angle say nothing about a video that is no ad.
  const pattern = !seq.variant && isPattern(wish) && !wish.includes('{sequence}') ? '{sequence}' : wish;
  const parts: Record<string, string> & Record<NamePart, string> = {
    sequence: pattern.includes('{shape}') ? withoutShape(seq.name, shape) : seq.name, project: project.name, shape: shape.replace(':', 'x'), size: `${width}x${height}`,
    date: [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-'), number: String(index).padStart(String(count).length, '0'),
    ...adParts(project, seq),
  };
  const name = pattern.replace(/([\s_·.,-]*)\{(\w+)\}/g, (whole, sign: string, part: string) => (parts[part] === undefined ? whole : parts[part] && `${sign}${fit(pattern, parts[part])}`));
  return within(legal(pattern.startsWith('{') ? name.replace(/^[\s_·.,-]+/, '') : name)) || 'Untitled';
}

/** The names of all files of one export. Where two would be the same, what tells the videos apart is added, or else a number. */
export function fileNames(pattern: string, sequences: readonly Sequence[], facts: Pick<NameFacts, 'project' | 'settings' | 'now'>): string[] {
  const wishes = sequences.map((seq, i) => fileName(pattern, { ...facts, seq, index: i + 1, count: sequences.length }));
  const taken = new Map<string, number>();
  const joint = jointOf(pattern);
  return wishes.map((wish, i) => {
    const same = wishes.flatMap((w, n) => (w.toLowerCase() === wish.toLowerCase() ? [n] : []));
    const own = differences(same.map((n) => sequences[n]!.name)).map((text) => fit(pattern, legal(text)));
    const telling = new Set(own).size > 1 && own.every((text) => text.length <= 40);
    const name = telling ? [wish, own[same.indexOf(i)]].filter(Boolean).join(joint) : wish;
    const times = (taken.get(name.toLowerCase()) ?? 0) + 1;
    taken.set(name.toLowerCase(), times);
    return times > 1 ? `${name}${joint}${times}` : name;
  });
}

/** Every file that comes out of these videos, with its ending. */
export const filesFrom = (pattern: string, sequences: readonly Sequence[], facts: Pick<NameFacts, 'project' | 'settings' | 'now'>): string[] =>
  fileNames(pattern, sequences, facts).flatMap((name, i) => partsOf(facts.project, sequences[i]!, name, facts.settings).map((part) => `${part.name}.${formatOf(facts.settings.format).ext}`));

/** Words of its own, such as "BRSK_JAN", are those of one client. Without any a pattern suits every project. */
export const hasOwnWords = (pattern: string): boolean => /[\p{L}\d]/u.test(pattern.replace(/\{\w+\}/g, ''));

const VERSION = /(?<=(?:^|[\s_.-])v)\d+(?![\p{L}\d])/iu;
export const hasVersion = (name: string): boolean => VERSION.test(name);
/** More than anybody has, and an end for names in which the version gets lost. */
const MOST_VERSIONS = 200;
/**
 * The pattern with its version counted up until no file is in the way: after "_v1" comes "_v2", where the folder would only put a 2 behind the
 * name. Null when nothing is in the way, and when the videos have versions in their own names.
 */
export function nextVersion(pattern: string, named: (pattern: string) => readonly string[], there: Pick<ReadonlyMap<string, unknown>, 'has'>): { pattern: string; version: string } | null {
  const taken = (wish: string): boolean => named(wish).some((name) => there.has(name.toLowerCase()));
  if (!taken(pattern)) return null;
  const found = [...pattern.matchAll(new RegExp(VERSION, 'giu'))].at(-1);
  if (!found && named(pattern).some(hasVersion)) return null;
  const [before, number, after] = found ? [pattern.slice(0, found.index), found[0], pattern.slice(found.index + found[0].length)] : [`${pattern}${jointOf(pattern)}v`, '1', ''];
  for (let n = Number(number) + 1; n < Number(number) + MOST_VERSIONS; n++) {
    const count = String(n).padStart(number.length, '0');
    if (!taken(`${before}${count}${after}`)) return { pattern: `${before}${count}${after}`, version: `${before.slice(-1)}${count}` };
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Expected size and time

/**
 * Bits for each pixel at 30 frames per second in ordinary footage. Noise and fast movement take twice as much, slides
 * and drawings a fraction. ProRes is the exception: its rates are fixed.
 */
const WEIGHT: Partial<Record<FormatId, Record<Quality, number>>> = {
  mp4: { draft: 0.04, standard: 0.09, high: 0.14 }, hevc: { draft: 0.03, standard: 0.065, high: 0.1 }, webm: { draft: 0.035, standard: 0.07, high: 0.11 },
  prores: { draft: 1.64, standard: 2.36, high: 3.54 }, gif: { draft: 1.2, standard: 1.8, high: 2.6 },
};
const PRORES_4444 = 5.3;
/** Millions of pixels a second, drawn and encoded, on an ordinary computer. */
const PACE: Partial<Record<FormatId, Record<Quality, number>>> = {
  mp4: { draft: 120, standard: 100, high: 45 }, hevc: { draft: 60, standard: 40, high: 15 }, webm: { draft: 90, standard: 55, high: 12 },
  prores: { draft: 60, standard: 55, high: 50 }, gif: { draft: 60, standard: 60, high: 40 },
};
const SOUND_BITS: Record<Quality, number> = { draft: 128_000, standard: 192_000, high: 256_000 };
const wavBits = (quality: Quality): number => 48_000 * 2 * (quality === 'high' ? 24 : 16);

/** What earlier exports of the same kind on this computer turned out to be. */
export interface Experience {
  /** Real size divided by the expected one. */
  size: number;
  /** Millions of pixels a second. */
  pace: number;
}

export const kindOf = ({ format, quality }: Pick<ExportSettings, 'format' | 'quality'>): string => `${format}/${quality}`;

export interface Estimate {
  bytes: number;
  /** Null when it is over before anyone could read it. */
  seconds: number | null;
}

/** Null for what is too small to be worth a number. */
export function estimate({ request: { width, height, fps: [num, den], frames, hasAudio, transport }, every }: Pick<Plan, 'request' | 'every'>, { format, quality }: ExportSettings, learned?: Experience): Estimate | null {
  const { part } = formatOf(format);
  const seconds = (frames * den) / num;
  if (part === 'sound') return { bytes: (seconds * (format === 'wav' ? wavBits(quality) : quality === 'high' ? 320_000 : SOUND_BITS[quality])) / 8, seconds: null };
  const weight = WEIGHT[format]?.[quality];
  if (part !== 'video' || !weight) return null;
  const rate = num / den;
  // Neighbouring frames differ less at a higher rate, so twice the frames are not twice the size.
  const spread = format === 'prores' || format === 'gif' ? 1 : (rate / 30) ** -0.25;
  const picture = width * height * frames * (format === 'prores' && transport === 'rgba' ? PRORES_4444 : weight) * spread;
  const sound = hasAudio ? seconds * (format === 'prores' ? wavBits(quality) : SOUND_BITS[quality]) : 0;
  return { bytes: ((picture + sound) / 8) * (learned?.size ?? 1), seconds: (width * height * frames * every) / 1e6 / (learned?.pace ?? PACE[format]![quality]) };
}
