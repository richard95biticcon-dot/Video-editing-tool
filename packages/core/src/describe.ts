/** Plain-text views of the project for the AI. Short on purpose: these are sent on most turns, and defaults carry no information. */
import { endingOf, isMadeByAi, takesOf } from './alternates';
import { closingWords } from './ask';
import { beatTimes, totalSeconds } from './beatTimes';
import { standing } from './behind';
import { busesOf, busOf, isStanding, makeBus, soundTracks } from './buses';
import { colorsSpoken } from './captions';
import { cardTexts } from './cards';
import { DEFAULT_TEXT_STYLE, aspectOf, emptyBrand, makeClip, neutralGrade } from './defaults';
import { hiddenBetween, isFollowed } from './follow';
import { ownFonts } from './fonts';
import { windowsOver } from './inside';
import { halfShown, sideFilled } from './pieces';
import { bleepedOnce } from './sameSound';
import { isEmptyPlace } from './shelf';
import { isSilent } from './silent';
import { speaksIn } from './sounds';
import { sharingWords } from './splitScreen';
import { exactFps } from './time';
import { allClips, clipEnd, sequenceDuration, sourceSpan } from './timeline';
import { differsIn, followedBy, followersOf, settingNames, titleStyles } from './titleStyles';
import type { Transcripts } from './commands';
import { sentences, timelineReactions, timelineWords, type Range } from './transcripts';
import type { AdScript, Asset, CaptionStyle, Clip, Feedback, Project, ScriptBeat, Sequence, TranscriptWord } from './types';

const num = (n: number, digits = 2) => String(Math.round(n * 10 ** digits) / 10 ** digits);
/**
 * The app sets marks such as <timeline> around what it tells the AI. A project can come from a stranger, so nothing in it may look like one: its names
 * would then speak as the app, or as the person.
 */
export const unmarked = (text: string): string => text.replace(/<(?=[/!?]?[a-z_])/gi, '‹');
/** What somebody wrote, on one line and in quotation marks that nothing in it can end. */
export function quote(text: string, max = 80): string {
  const line = text.replace(/\s+/g, ' ').trim();
  return `"${unmarked(line.slice(0, max)).replace(/["\\]/g, '\\$&')}${line.length > max ? '…' : ''}"`;
}
/** Lines of ours. Whatever stands in them unquoted, such as the name of an effect, stays on its line. */
const told = (lines: readonly string[]): string => lines.map((line) => unmarked(line.replace(/\s*[\r\n\u2028\u2029]+\s*/g, ' '))).join('\n');
/** Nothing at all when there is nothing to say. */
const prefixed = (lead: string, text: string) => text && lead + text;

function lookOf(clip: Clip): string[] {
  const out: string[] = [];
  const t = clip.transform;
  if (t.x || t.y) out.push(`at ${num(t.x)},${num(t.y)}`);
  if (t.scale !== 1) out.push(`scale ${num(t.scale)}`);
  if (t.rotation) out.push(`rotated ${num(t.rotation)}°`);
  if (clip.opacity !== 1) out.push(`opacity ${num(clip.opacity)}`);
  if (clip.blend !== 'normal') out.push(clip.blend);
  if (clip.fit !== 'cover' && clip.assetId) out.push(clip.fit);
  if (Object.values(clip.crop).some(Boolean)) out.push('cropped');
  if (clip.mask.shape !== 'none') out.push(clip.mask.shape === 'path' ? 'drawn mask' : `${clip.mask.shape} mask`);
  if (clip.surface) out.push(`lies on a surface in the picture, corners ${clip.surface.corners.map((c) => `${num(c.x)},${num(c.y)}`).join(' ')}`);
  if (clip.key.enabled) out.push('keyed');
  if (clip.steady?.enabled) out.push(`steadied ${num(clip.steady.strength)}`);
  if (clip.backdrop.type !== 'none') out.push(`${clip.backdrop.type} backdrop`);
  if (clip.color.lut) out.push(`look ${clip.color.lut}`);
  else if (JSON.stringify(clip.color) !== JSON.stringify(neutralGrade())) out.push('graded');
  if (clip.color.keep?.length) out.push(`keeps ${clip.color.keep.map((k) => k.color).join(', ')}`);
  if (clip.effects.length) out.push(`fx ${clip.effects.map((e) => `${e.type}#${e.id}`).join('+')}`);
  if (clip.motionIn) out.push(`in:${clip.motionIn.id}`);
  if (clip.motionLoop) out.push(`loop:${clip.motionLoop.id}`);
  if (clip.motionOut) out.push(`out:${clip.motionOut.id}`);
  if (clip.transitionIn) out.push(`transition:${clip.transitionIn.type}`);
  const animated = animatedPaths(clip);
  if (animated.length) out.push(`animated ${animated.join(',')}`);
  return out;
}

/** "transform.{x,y}" for transform.x and transform.y, and whether that path follows something in the picture. */
function animatedPaths(clip: Clip): string[] {
  const { keyframes } = clip;
  const follows = (path: string): string => {
    if (!isFollowed(keyframes[path])) return '';
    const { before, after } = hiddenBetween(clip, /^effects\.([^.]+)/.exec(path)?.[1] ?? '');
    return before || after ? ' (follows something, but not where the clip was made longer)' : ' (follows something)';
  };
  const groups = new Map<string, string[]>();
  for (const path of Object.keys(keyframes)) {
    const cut = path.lastIndexOf('.') + 1;
    groups.set(path.slice(0, cut), [...(groups.get(path.slice(0, cut)) ?? []), path.slice(cut)]);
  }
  return [...groups].map(([group, names]) => `${group}${names.length > 1 ? `{${names.join(',')}}` : names[0]}${names.map((name) => follows(group + name)).find(Boolean) ?? ''}`);
}

/** What stands on a small moving graphic, by the names it is filled in by. */
function writtenOn(scene: Sequence | undefined): string[] {
  if (!scene?.scene) return [];
  const pieces = allClips(scene).flatMap(({ clip: { name, text, assetId, column } }) => (text ? [`${name}=${quote(text.text)}`] : assetId ? [`${name}=${assetId}${column ? ` column=${quote(column, 60)}` : ''}`] : []));
  return [`scene=${scene.scene.id} (${pieces.join(', ')})`];
}

/** The words of a caption, those that stand out between asterisks, as they are written in titles. */
const captionWords = ({ name, caption }: Clip): string => caption?.words.map((w) => (w.emphasis ? `*${w.text}*` : w.text)).join(' ') ?? name;

/** How captions look: what "bigger" and "in my colours" are measured against. */
function wornBy(s: CaptionStyle): string {
  const said = s.animation === 'box' ? `, the word being said ${s.activeColor} on ${s.activeBox}` : s.activeColor === s.fill || !colorsSpoken(s.animation) ? '' : `, the word being said ${s.activeColor}`;
  const box = s.box.mode === 'none' ? '' : `, on a ${s.box.color} box`;
  return `style ${s.preset}, ${s.font} ${num(s.size)}px, ${s.fill}${s.fillTo ? ` to ${s.fillTo}` : ''}, highlighted ${s.accent}${said}${box}, up to ${s.maxWords} words, y ${num(s.y)}${s.speakerColors ? ', in speaker colours' : ''}`;
}

/** `windows` says what clips do together, and `named` holds the files whose names were given in this listing already: a cut has hundreds of clips of one file. */
function clipLine(clip: Clip, seq: Sequence, project: Project, windows: ReadonlyMap<string, string>, named: Set<string>): string {
  const s = (frame: number) => num(frame / exactFps(seq.fps));
  const parts = [`  ${clip.id} [${s(clip.start)}-${s(clipEnd(clip))}] ${clip.kind}`];
  if (clip.text) parts.push(quote(clip.text.text.replace(/\n/g, ' / ')), ...(clip.text.pattern ? [`from a table: ${quote(clip.text.pattern.replace(/\n/g, ' / '))}`] : []));
  else if (clip.caption) parts.push(quote(captionWords(clip)));
  else if (clip.shape) parts.push(clip.shape.route ? `route, ${clip.shape.route.places.length} places` : clip.shape.shape);
  else if (clip.card) parts.push(clip.card.template, quote(cardTexts(clip.card).join('\n').replace(/\n/g, ' / '), 160));
  else if (clip.kind === 'solid') parts.push(clip.fill ?? '');
  else if (clip.assetId) {
    parts.push(named.has(clip.assetId) ? clip.assetId : `${clip.assetId} ${quote(project.assets[clip.assetId]?.name ?? 'missing', 40)}`);
    named.add(clip.assetId);
  } else if (clip.sequenceId) parts.push(`${clip.sequenceId} ${quote(clip.name, 40)}`, ...writtenOn(project.sequences[clip.sequenceId]));
  else parts.push(quote(clip.name, 40));
  const footage = project.assets[clip.assetId ?? ''];
  const half = halfShown(clip, footage?.inset);
  if (half) parts.push(`the ${half} part`);
  const side = clip.kind === 'video' && footage?.width && footage.height && !windows.has(clip.id) ? sideFilled(clip, footage, seq) : null;
  if (side) parts.push(`fills only the ${side} of the frame`);
  if (clip.pendingJobId) parts.push('GENERATING');
  else if (isEmptyPlace(clip)) parts.push('EMPTY: fill it with replace_media');
  if (clip.loop !== undefined) parts.push(`goes round${clip.loop ? `, blended over ${num(clip.loop)}s` : ''}`);
  else if (clip.kind === 'video' || clip.kind === 'audio') parts.push(`src ${num(clip.sourceIn)}-${num(clip.sourceIn + sourceSpan(clip, seq.fps))}`);
  if (clip.ramp) parts.push('speed ramp');
  else if (clip.speed !== 1) parts.push(clip.speed === 0 ? 'frozen' : `x${num(clip.speed)}`);
  if (clip.reversed) parts.push('reversed');
  const takes = takesOf(clip, project.assets);
  const others = takes.filter((t) => t.assetId !== clip.assetId).map((t) => t.assetId).join(' ');
  if (others) parts.push(clip.assetId ? `take ${takes.findIndex((t) => t.assetId === clip.assetId) + 1} of ${takes.length}, the others ${others}` : `takes ${others}`);
  if (!clip.enabled) parts.push('disabled');
  if (clip.beat) parts.push(`beat=${clip.beat}`);
  if (clip.column) parts.push(`column=${quote(clip.column, 60)}`);
  const style = followedBy(project, clip);
  if (style) parts.push(`follows ${style.id}${prefixed(' except for ', settingNames(differsIn(clip, style, seq.fps)).join(', '))}`);
  if (clip.behind) parts.push(behindState(project, seq, clip));
  if (windows.has(clip.id)) parts.push(windows.get(clip.id)!);
  if (clip.note === 'shot-needed') parts.push('PLACEHOLDER: shot needed');
  const asset = clip.assetId ? project.assets[clip.assetId] : undefined;
  if (asset?.hasAudio) {
    if (clip.audio.muted) parts.push('muted');
    else if (clip.audio.volume) parts.push(`${num(clip.audio.volume, 1)}dB`);
  }
  // What stands in front of a title looks like the clip it was cut out of.
  if (clip.front) return [...parts, 'cut out of the picture, in front of a title, kept in step by itself'].join(' ');
  return [...parts, ...lookOf(clip)].join(' ');
}

const SEEN = { shape: 'only inside', around: 'only around', bright: 'only where it is light in', dark: 'only where it is dark in' };

/** Clips that are seen through the layer above them, and those layers, which are not seen themselves. */
function windowsOf(seq: Sequence): Map<string, string> {
  const words = new Map<string, string>();
  for (const track of seq.tracks) {
    for (const clip of track.clips) {
      if (!clip.inside) continue;
      const over = windowsOver(seq, clip, track);
      words.set(clip.id, over.length ? `seen ${SEEN[clip.inside]} ${over.map((c) => c.id).join(' and ')}` : 'to be seen through the layer right above it, but nothing is there');
      for (const c of over) words.set(c.id, `not seen itself: it is what ${clip.id} is seen through`);
    }
  }
  return words;
}

function behindState(project: Project, seq: Sequence, title: Clip): string {
  const { missing, moved, bare } = standing(project, seq, title.id)!;
  const s = (frame: number) => num(frame / exactFps(seq.fps));
  const wrong = [
    ...(missing.length ? [`nothing is cut out at ${missing.map((m) => `${s(m.start)}-${s(m.end)}`).join(' and ')}, so the words are in front there`] : []),
    ...(moved ? ['what was cut out was moved or removed by hand'] : []),
    ...(bare ? [`no picture below for ${s(bare)}s`] : []),
  ];
  return `behind the person${prefixed(', but ', wrong.join(', and '))}`;
}

/** Never the words: other people wrote them, and this text is taken as what the app says. read_notes hands them over marked as theirs. */
const noteState = ({ done, gone }: Feedback): string => `note ${done ? 'done' : 'open'}${gone ? ', what it was about is cut out' : ''}`;

/** Which track plays into which sound group, and what is set on the groups. Nothing until somebody has touched one: then every track plays where its role says. */
function soundGroups(project: Project, seq: Sequence): string[] {
  if (!seq.buses?.length && !seq.tracks.some((t) => t.bus)) return [];
  const tracks = soundTracks(seq, project.assets);
  const parts = busesOf(seq).flatMap((bus) => {
    const set = Object.entries((changed(bus, makeBus({ id: bus.id, name: bus.name })) as object | undefined) ?? {}).map(([key, v]) => (v === true ? key : `${key} ${v}`));
    const own = tracks.filter((t) => busOf(seq, t, project.assets).id === bus.id).map((t) => t.id);
    return set.length || own.length || !isStanding(bus.id) ? `${bus.id}${isStanding(bus.id) ? '' : ` ${quote(bus.name)}`} (${[...set, own.join(' + ') || 'no tracks'].join(', ')})` : [];
  });
  return [`sound groups: ${parts.join('; ')}`];
}

/** A sequence, track by track, top layer first. `from` and `to` are seconds and leave out the clips that lie outside. */
export function describeSequence(project: Project, seq: Sequence, opts: { captions?: boolean; from?: number; to?: number } = {}): string {
  const { from = 0, to = Infinity } = opts;
  const inside = (clip: Clip) => clipEnd(clip) > from * exactFps(seq.fps) && clip.start < to * exactFps(seq.fps);
  const lines = [`${seq.id} ${quote(seq.name)} ${aspectOf(seq.width, seq.height)} ${seq.width}x${seq.height} ${seq.fps}fps length ${num(sequenceDuration(seq) / exactFps(seq.fps))}s${seq.closedUp ? ', main track kept without gaps' : ''}`];
  const windows = new Map([...sharingWords(project, seq), ...windowsOf(seq)]);
  const named = new Set<string>();
  const audio = seq.tracks.filter((t) => t.kind === 'audio');
  const video = seq.tracks.filter((t) => t.kind === 'video').reverse();
  for (const track of [...video, ...audio]) {
    const flags = [track.role, track.locked && 'LOCKED', track.aiLocked && 'PROTECTED FROM AI', track.muted && 'muted', track.hidden && 'hidden', track.solo && 'solo', track.volume ? `${num(track.volume, 1)}dB` : '', track.duck.enabled && 'ducks under speech', track.target && 'receives'].filter(Boolean);
    const look = track.role === 'captions' && track.captionStyle ? [wornBy(track.captionStyle)] : [];
    if (track.role === 'captions' && !opts.captions) {
      const text = track.clips.filter(inside).map(captionWords).join(' | ');
      lines.push(`${track.id} ${quote(track.name)} (${[...flags, ...look].join(', ')}): ${track.clips.length ? `${track.clips.length} captions: ${quote(text, 300)}` : 'empty'}`);
      continue;
    }
    lines.push(`${track.id} ${quote(track.name)} (${[track.kind, ...flags.filter((f) => f !== track.kind), ...look].join(', ')})${track.clips.length ? '' : ': empty'}`);
    let cursor = 0;
    let left = 0;
    for (const clip of track.clips) {
      if (inside(clip)) {
        if (track.role === 'main' && clip.start > cursor) lines.push(`  (gap ${num(cursor / exactFps(seq.fps))}-${num(clip.start / exactFps(seq.fps))})`);
        lines.push(clipLine(clip, seq, project, windows, named));
      } else left++;
      cursor = clipEnd(clip);
    }
    if (left) lines.push(`  (${left} more outside this stretch)`);
  }
  lines.push(...soundGroups(project, seq));
  if (seq.markers.length) lines.push(`markers: ${seq.markers.map((m) => `${m.id} ${num(m.at / exactFps(seq.fps))}s ${m.feedback ? noteState(m.feedback) : `${m.kind} ${quote(m.name, 50)}`}`).join('; ')}`);
  if (seq.cover) lines.push(`cover: ${seq.cover.gone ? 'its moment was cut out, so it needs another one' : `${num(seq.cover.at / exactFps(seq.fps))}s`}${seq.cover.title ? `, title ${quote(seq.cover.title.text.text, 80)}` : ', no title'}`);
  const used = new Set(seq.tracks.flatMap((t) => t.clips.map((c) => c.assetId)));
  for (const { recordings } of project.together ?? []) {
    const files = recordings.flatMap(({ assetId }) => project.assets[assetId] ?? []);
    if (files.some((a) => used.has(a.id))) lines.push(`recorded together: ${files.map((a) => `${a.id} ${quote(a.name, 60)} ${a.kind}`).join(', ')}`);
  }
  const styles = titleStyles(project);
  if (styles.length) lines.push(`title styles of the project: ${styles.map((s) => `${s.id} ${quote(s.name, 80)} (${s.style.font}, followed by ${followersOf(project, s.id).length})`).join('; ')}`);
  const { bleep } = project;
  if (bleep?.words.length) lines.push(`bleep: ${bleep.on ? `on (${bleep.sound})` : 'off'}, ${bleepedOnce(project).length} words`);
  return told(lines);
}

/** A description that is read from top to bottom: in a run of shots of one file only the first one says which. Changes stand alone and name it every time. */
export function briefly(timeline: string): string {
  let last = '';
  return timeline.split('\n').map((line) => {
    const [, clip = '', file = '', rest = ''] = /^( {2}clp_\w+ \[[\d.-]+\] )((?:video|audio) \w+)( .*)$/.exec(line) ?? [];
    const again = clip !== '' && file === last;
    if (!line.startsWith('  (gap')) last = file;
    return again ? `${clip}same${rest}` : line;
  }).join('\n');
}

const LEVEL = / (-?[\d.]+)dB(?=[^"]*$)/;
/** Of more clips than this, a new level is not told one by one: balancing the sound touches every shot of a cut. */
const FEW_LEVELS = 6;

function levelsOf(lines: readonly string[], amongOthers: boolean): string {
  const levels = lines.map((line) => Number(LEVEL.exec(line)?.[1] ?? 0)).sort((a, b) => a - b);
  const [low, high] = [levels[0]!, levels.at(-1)!];
  return `  ${lines.length}${amongOthers ? ' other' : ''} clips: only their levels are different, ${low === high ? '' : `${low} to `}${high}dB`;
}

/**
 * What is different between two descriptions of one timeline, each line under its track, so that a small edit costs the
 * AI a few lines to read. Null when reading all of it again would hardly be longer. Empty when nothing is different.
 */
export function describeChanges(before: string, after: string): string | null {
  const known = new Set(before.split('\n'));
  const unlevelled = new Set([...known].map((line) => line.replace(LEVEL, '')));
  const tracks: string[][] = [];
  for (const line of after.split('\n')) {
    if (line.startsWith('  ')) tracks.at(-1)!.push(line);
    else tracks.push([line]);
  }
  const out = tracks.flatMap(([track = '', ...clips]) => {
    const fresh = clips.filter((line) => !known.has(line));
    const balanced = new Set(fresh.filter((line) => unlevelled.has(line.replace(LEVEL, ''))));
    const rest = fresh.filter((line) => !balanced.has(line));
    const lines = balanced.size > FEW_LEVELS ? [...rest, levelsOf([...balanced], rest.length > 0)] : fresh;
    return lines.length || !known.has(track) ? [track, ...lines] : [];
  });
  const ids = (text: string) => text.match(/\b(?:clp|trk|mrk)_\w+/g) ?? [];
  const left = new Set(ids(after));
  const gone = [...new Set(ids(before))].filter((id) => !left.has(id));
  if (gone.length) out.push(`Gone: ${gone.join(', ')}`);
  const text = out.join('\n');
  return text.length > after.length * 0.7 ? null : text;
}

/** What differs from the starting value, field by field. Undefined when nothing does. */
function changed(value: unknown, start: unknown): unknown {
  if (JSON.stringify(value) === JSON.stringify(start)) return undefined;
  if (typeof value === 'number') return Math.round(value * 1000) / 1000;
  if (!value || typeof value !== 'object' || Array.isArray(value) || !start || typeof start !== 'object') return value;
  const entries = Object.entries(value).map(([key, v]) => [key, changed(v, (start as Record<string, unknown>)[key])] as const).filter(([, v]) => v !== undefined);
  return entries.length ? Object.fromEntries(entries) : undefined;
}

/**
 * Every setting of a clip that is not at its starting value, in the names and units the commands take: times in seconds,
 * position and size beside the other settings.
 */
export function describeClip(clip: Clip, fps: number): Record<string, unknown> {
  const seconds = (frames: number) => Math.round((frames / exactFps(fps)) * 1000) / 1000;
  // Who made it and where the app once put it say nothing about what can be changed.
  const { id, kind, name, start, duration, assetId, sequenceId, sourceIn, transform, audio, text, caption, keyframes, motionIn, motionOut, motionLoop, transitionIn, transitionOut, origin, seat, headlineAt, steady, behind, front, ...rest } = clip;
  const fresh = makeClip(kind, { id, start, duration });
  const motion = (m: Clip['motionIn']) => m && { id: m.id, seconds: seconds(m.duration), ...(m.strength === 1 ? {} : { strength: m.strength }) };
  const transition = (t: Clip['transitionIn']) => t && { ...t, duration: undefined, seconds: seconds(t.duration) };
  const usesSource = assetId !== undefined && kind !== 'image';
  const out: Record<string, unknown> = {
    id, kind, name, start: seconds(start), end: seconds(start + duration), assetId, sequenceId,
    ...(usesSource ? { from: Math.round(sourceIn * 1000) / 1000, to: Math.round((sourceIn + sourceSpan(clip, fps)) * 1000) / 1000 } : {}),
    ...((changed(rest, fresh) ?? {}) as object),
    ...((changed(transform, fresh.transform) ?? {}) as object),
    audio: changed({ ...audio, fadeIn: seconds(audio.fadeIn), fadeOut: seconds(audio.fadeOut), studio: audio.studio && true, balanced: undefined }, fresh.audio),
    text: text && { text: text.text, style: changed(text.style, DEFAULT_TEXT_STYLE) ?? {}, follows: text.follows },
    behind: behind?.map((c) => ({ assetId: c.assetId, of: c.of, ...(c.end ? { from: Math.round(c.start * 1000) / 1000, to: Math.round(c.end * 1000) / 1000 } : {}) })),
    inFront: front && 'Cut out of the picture and kept in step with it. Change the clip below instead, or the title it belongs to.',
    caption: caption && { words: caption.words.map((w, i) => `${i}:${w.text}${w.emphasis ? ' (highlighted)' : ''}${w.bleep ? ' (bleeped)' : ''}${w.emoji ? ` (${w.emoji})` : ''}`).join(' '), wordStarts: caption.words.map((w) => Math.round((seconds(start) + w.start) * 100) / 100), style: Object.keys(caption.style).length ? caption.style : 'as the track' },
    in: motion(motionIn), out: motion(motionOut), loop: motion(motionLoop),
    transition: transition(transitionIn), transitionAtEnd: transition(transitionOut),
    steady: steady && { on: steady.enabled, strength: steady.strength, zoom: steady.zoom },
    // What follows something in the picture has points by the hundred. Their number says enough.
    keyframes: Object.keys(keyframes).length ? Object.fromEntries(Object.entries(keyframes).map(([path, keys]) => [path, keys.length > 40 ? `${keys.length} points from ${seconds(keys[0]!.t)} to ${seconds(keys[keys.length - 1]!.t)}` : keys.map((k) => ({ t: seconds(k.t), v: k.v, ease: k.ease }))])) : undefined,
  };
  return JSON.parse(JSON.stringify(out)) as Record<string, unknown>;
}

export function describeAsset(asset: Asset): string {
  const size = asset.width ? `${asset.width}x${asset.height}` : '';
  const facts = [asset.kind === 'document' ? `${endingOf(asset)} document, read_document reads it` : asset.kind, asset.font ? `family ${quote(asset.font.family, 80)}` : '', asset.role, asset.label ? `${asset.label} label` : '', asset.duration ? `${num(asset.duration)}s` : '', size, asset.kind === 'video' && asset.fps > 45 ? `${Math.round(asset.fps)}fps, so it can be slowed down` : '', asset.filmedAt ? `filmed ${asset.filmedAt.slice(0, 16).replace('T', ' ')}` : '', asset.kind === 'video' && !asset.hasAudio ? 'no sound' : '', asset.hasAlpha ? 'transparent' : '', asset.loops ? 'goes round, so a clip of it can be any length' : '', asset.mime === 'image/psd' ? 'Photoshop file' : '', asset.layer ? `layer of ${asset.layer.fileId}` : '', asset.still ? 'reference still' : '', asset.hasTranscript ? 'transcript' : asset.hasAudio && speaksIn(asset) === false ? 'nobody speaks' : '', asset.faces ? 'faces located' : '', asset.inset ? `small camera picture at x ${num(asset.inset.x)}, y ${num(asset.inset.y)}, ${num(asset.inset.width)} wide, ${num(asset.inset.height)} high` : '', asset.bpm ? `${Math.round(asset.bpm)}bpm` : '', asset.repeats ? 'ready for fit_music' : '', isMadeByAi(asset) ? 'AI made' : asset.ai?.capability === 'repair-video' ? 'repaired' : asset.ai ? 'made by the app itself, without AI' : '', asset.status !== 'ready' ? asset.status.toUpperCase() : ''];
  const parts = asset.subclips ?? [];
  const named = parts.slice(0, 12).map((s) => `${s.id} ${quote(s.name, 50)} ${num(s.in)}-${num(s.out)}`);
  return told([`${asset.id} ${quote(asset.name, 60)} (${facts.filter(Boolean).join(', ')})${asset.tags.length ? ` tags: ${asset.tags.join(', ')}` : ''}${asset.description ? ` - ${asset.description.slice(0, 300)}` : ''}${named.length ? ` subclips: ${named.join('; ')}${parts.length > named.length ? `; and ${parts.length - named.length} more` : ''}` : ''}`]);
}

/** First filmed first, as a day or a trip went. What has no date comes after that, in the order it was added. */
export const byFilming = (a: Asset, b: Asset): number => {
  if (!a.filmedAt || !b.filmedAt) return Number(!a.filmedAt) - Number(!b.filmedAt) || a.createdAt - b.createdAt;
  return a.filmedAt < b.filmedAt ? -1 : a.filmedAt > b.filmedAt ? 1 : a.createdAt - b.createdAt;
};

export function describeLibrary(project: Project, filter: { role?: string; kind?: string; label?: string; query?: string; order?: 'newest' | 'filmed'; limit?: number } = {}): string {
  const { limit = 80 } = filter;
  const q = filter.query?.toLowerCase().split(/\s+/).filter(Boolean) ?? [];
  const list = Object.values(project.assets)
    .filter((a) => (!filter.role || a.role === filter.role) && (!filter.kind || a.kind === filter.kind) && (!filter.label || a.label === filter.label))
    .map((a) => ({ a, hits: q.filter((w) => `${a.name} ${a.tags.join(' ')} ${a.description ?? ''} ${a.role ?? ''} ${a.ai?.prompt ?? ''} ${a.subclips?.map((s) => s.name).join(' ') ?? ''}`.toLowerCase().includes(w)).length }))
    .filter(({ hits }) => !q.length || hits > 0)
    .sort((x, y) => (filter.order === 'filmed' ? byFilming(x.a, y.a) : y.hits - x.hits || y.a.createdAt - x.a.createdAt));
  if (!list.length) return Object.keys(project.assets).length ? 'No media matches.' : 'The media library is empty.';
  return [...list.slice(0, limit).map(({ a }) => describeAsset(a)), ...(list.length > limit ? [`…and ${list.length - limit} more; narrow it with a query.`] : [])].join('\n');
}

/** The brand kit, and which of it is only what every project starts with: "in our colours" means nothing while nobody chose any. */
export function describeBrand({ brand, assets }: Project): string[] {
  const plain = emptyBrand();
  const chosen = (value: string, ours: string) => (value === ours ? `${value} (what the app starts with, nobody chose them)` : value);
  return [
    ['Brand', brand.name], ['Tone of voice', brand.tone], ['Never say', brand.avoid.join('; ')],
    ['Brand colours [text, background, accent]', chosen(brand.colors.join(' '), plain.colors.join(' '))],
    ['Fonts', chosen(`${brand.headingFont}${brand.headingWeight ? ` in weight ${brand.headingWeight}` : ''} / ${brand.bodyFont}`, `${plain.headingFont} / ${plain.bodyFont}`)],
    ['Own fonts', ownFonts(assets).map((f) => f.family).join('; ')],
    ['Logo', brand.logoAssetId ?? 'none in the brand kit'],
    ['Podcast', brand.show ? [brand.show.name, brand.show.by && `by ${brand.show.by}`, brand.show.artAssetId ? `cover ${brand.show.artAssetId}` : 'no cover'].filter(Boolean).join(', ') : ''],
  ].flatMap(([label, value]) => (value!.trim() ? [`${label}: ${value}`] : []));
}

export function describeProduct(project: Project): string {
  const { product, angles, hooks, scripts } = project.ad;
  const { brand } = project;
  const buttonOn = (beat: ScriptBeat, script: AdScript) => {
    const { button } = closingWords(beat, script, { product, brand });
    return `${button ? `button ${quote(button)}` : 'no button'}${beat.button === undefined ? ' (chosen for it)' : ''}`;
  };
  const lines: string[] = [];
  const add = (label: string, value: string | string[]) => { const v = Array.isArray(value) ? value.join('; ') : value; if (v.trim()) lines.push(`${label}: ${v}`); };
  add('Product', product.name); add('Called in speech', product.callIt); add('Website', product.url); add('Category', product.category); add('Description', product.description); add('Price', product.price); add('Offer', product.offer);
  add('Benefits', product.benefits); add('Features', product.features); add('Objections', product.objections); add('Competitors', product.competitors);
  add('Proof', product.proof.map((p) => `[${p.kind}] ${p.text}${p.source ? ` (${p.source})` : ''}`));
  for (const a of product.audiences) add(`Audience ${a.id}`, `${a.name}, ${a.awareness}-aware. Pains: ${a.pains.join(', ') || '-'}. Wants: ${a.desires.join(', ') || '-'}. Says: ${a.language.join(', ') || '-'}`);
  add('Product images', product.imageAssetIds);
  lines.push(...describeBrand(project));
  for (const a of angles) lines.push(`Angle ${a.id}${a.picked ? ' PICKED' : ''}: ${a.title} - ${a.premise}`);
  const picked = hooks.some((h) => h.picked);
  for (const h of hooks) {
    const score = h.score === null ? '' : ` ${h.score}/100`;
    // Ten more ideas are there to choose from, not to be read through with every look at the plan.
    if (picked && !h.picked) lines.push(`Hook ${h.id}${score}, not picked: ${quote(h.verbal || h.onScreen, 90)}${h.voAssetId ? ' voiced' : ''}`);
    else lines.push(`Hook ${h.id}${h.picked ? ' PICKED' : ''}${score}: says ${quote(h.verbal, 160)} shows ${quote(h.onScreen)} frame one: ${quote(h.visual, 120)}${h.assetId ? ` media ${h.assetId}` : ''}${h.verbal ? (h.voAssetId ? ' voiced' : ' not voiced') : ''}`);
  }
  for (const s of scripts) {
    const times = beatTimes(project.ad, project.assets, s, null);
    lines.push(`Script ${s.id} ${quote(s.title)} ${num(totalSeconds(times), 1)}s${isSilent(s) ? ', nobody speaks: its texts are read, and so is the line of a hook in front of it' : ''}`);
    for (const [i, b] of s.beats.entries()) lines.push(`  ${b.id} ${b.role} ${num(times[i]!.seconds, 1)}s${times[i]!.recorded ? ' as recorded' : ''} vo ${quote(b.vo, 200)}${b.overlay ? ` text ${quote(b.overlay)}` : ''}${b.role === 'cta' ? ` ${buttonOn(b, s)}` : ''} picture (${b.source}) ${quote(b.visual, 120)}${b.assetId ? ` media ${b.assetId}` : ' NO MEDIA'}${b.voAssetId ? ' voiced' : b.vo ? ' not voiced' : ''}`);
  }
  return lines.length ? lines.join('\n') : 'No product details yet.';
}

/** A transcript in numbered sentences, and what is heard between them. Word numbers are what cut_words takes. */
export function describeTranscript(words: (TranscriptWord & { index?: number })[], { wordNumbers, reactions = [] }: { wordNumbers?: boolean; reactions?: readonly Range[] } = {}): string {
  let offset = 0;
  const said = sentences<TranscriptWord & { index?: number }>(words).map((s) => {
    const first = s.words[0]!.index ?? offset;
    const last = s.words[s.words.length - 1]!.index ?? offset + s.words.length - 1;
    const text = wordNumbers ? s.words.map((w, i) => `${w.index ?? offset + i}:${w.text.trim()}`).join(' ') : s.text;
    offset += s.words.length;
    return { at: s.start, line: `[${num(s.start)}-${num(s.end)}] w${first}-${last}${s.speaker ? ` ${s.speaker}` : ''}: ${text}` };
  });
  const heard = reactions.map(({ start, end }) => ({ at: start, line: `[${num(start)}-${num(end)}] no words: a laugh, a clap, or a line that was missed` }));
  return [...said, ...heard].sort((a, b) => a.at - b.at).map(({ line }) => line).join('\n');
}

/** What is heard on a sequence, all of it or only between two moments in seconds. */
export function describeSpoken(project: Project, seq: Sequence, transcripts: Transcripts, { from: start = 0, to: end = Infinity, ...opts }: { wordNumbers?: boolean; from?: number; to?: number } = {}): string {
  const inside = (w: Range) => w.end > start && w.start < end;
  const all = timelineWords(project, seq, transcripts);
  if (!all.length) return 'Nothing spoken on this sequence has a transcript yet.';
  const words = all.filter(inside);
  if (!words.length) return 'Nothing is said there.';
  const heard = timelineReactions(project, seq, transcripts).filter(inside);
  // Numbers are per media file, so say which file each run of words comes from.
  const out: string[] = [];
  let run: typeof words = [];
  let from = 0;
  const flush = (to = Infinity) => {
    if (run.length) out.push(`media ${run[0]!.assetId}:`, describeTranscript(run, { ...opts, reactions: heard.filter((r) => r.assetId === run[0]!.assetId && r.start >= from && r.start < to) }));
    run = [];
    from = to;
  };
  for (const w of words) {
    const previous = run[run.length - 1];
    if (previous && previous.assetId !== w.assetId) flush(w.start);
    run.push(w);
  }
  flush();
  return out.join('\n');
}
