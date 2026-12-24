/** Where a wording stands in a project: in the pictures, in what is said, beside the videos, and in the facts and scripts they are made from. */
import { swapper, unstarred } from './accents';
import { wordsText } from './captions';
import { rewriteCard } from './cards';
import { LESSON_LENGTH } from './lessons';
import { textsOn } from './readyScenes';
import { exactFps } from './time';
import { timelinesOf } from './timeline';
import { sentences, timelineWords } from './transcripts';
import type { AdHook, Project, ScriptBeat, Sequence, Track, Transcript } from './types';

/** On a timeline or beside one. */
export type WrittenOn = 'title' | 'graphic' | 'caption' | 'spoken' | 'chapter' | 'cover' | 'post';
/** In what the videos are made from. */
export type WrittenIn = 'product' | 'angle' | 'hook' | 'script' | 'moment' | 'brand' | 'rule';

export interface WrittenPlace {
  /** The same for as long as the thing is there, whatever is written on it. */
  id: string;
  kind: WrittenOn | WrittenIn;
  /** The timeline it is on or beside. */
  sequenceId?: string;
  clipId?: string;
  /** Seconds on that timeline. */
  at?: number;
  /** Which of its kind: the platform of a post, the field of the product, the title of a script. */
  of?: string;
  text: string;
  /** How often it says so. */
  count: number;
  /** Why nothing is written there: the track is locked, a voice says it, or it is a part of an address, which would lead somewhere else. */
  fixed?: 'locked' | 'said' | 'address';
}

/** A text that lies in the project itself, and how to give it other words. */
interface Slot extends Omit<WrittenPlace, 'count' | 'fixed'> {
  /** Its words can be picked out with *asterisks*. */
  stars?: true;
  /** Whose spoken line it is. */
  line?: AdHook | ScriptBeat;
  write(text: string): void;
}

/** Everything written beside the timelines. On a project that is being edited, `write` changes it. */
export function writtenBeside(project: Project): Slot[] {
  const slots = (kind: WrittenPlace['kind'], id: string, holder: object, keys: readonly (string | number)[], more: Partial<Slot> = {}): Slot[] => keys.flatMap((key) => {
    const fields = holder as Record<string | number, unknown>;
    const text = fields[key];
    return typeof text === 'string' && text ? [{ id: `${kind}/${id}/${key}`, kind, text, write: (next) => { fields[key] = next; }, ...more }] : [];
  });
  const { ad: { product, angles, hooks, scripts }, clip, brand } = project;
  const facts = ['name', 'callIt', 'price', 'offer', 'occasion', 'description', 'url'].flatMap((key) => slots('product', 'own', product, [key], { of: key }));
  const lists = (['benefits', 'features', 'objections'] as const).flatMap((key) => slots('product', key, product[key], product[key].map((_, i) => i), { of: key }));
  return [
    ...timelinesOf(project).flatMap(({ id: sequenceId, fps, markers, posts = {}, cover }) => [
      ...(cover?.title ? slots('cover', sequenceId, cover.title.text, ['text'], { sequenceId, at: cover.at / exactFps(fps), stars: true }) : []),
      ...markers.filter((m) => m.kind === 'chapter').flatMap((m) => slots('chapter', m.id, m, ['name'], { sequenceId, at: m.at / exactFps(fps) })),
      ...Object.entries(posts).flatMap(([place, post]) => slots('post', `${sequenceId}/${place}`, post, ['title', 'text'], { sequenceId, of: place })),
    ]),
    ...facts, ...lists,
    ...product.proof.flatMap((p) => slots('product', p.id, p, ['text'], { of: 'proof' })),
    ...angles.flatMap((a) => slots('angle', a.id, a, ['title', 'premise', 'proof'], { of: a.title })),
    ...hooks.flatMap((h) => [...slots('hook', h.id, h, ['verbal'], { line: h }), ...slots('hook', h.id, h, ['onScreen'], { stars: true }), ...slots('hook', h.id, h, ['visual'])]),
    ...scripts.flatMap(({ title: of, beats }) => beats.flatMap((b) => [...slots('script', b.id, b, ['vo'], { of, line: b }), ...slots('script', b.id, b, ['overlay'], { of, stars: true }), ...slots('script', b.id, b, ['button', 'visual'], { of })])),
    ...clip.candidates.flatMap((c) => slots('moment', c.id, c, ['headline'], { of: c.title, stars: true })),
    ...slots('brand', 'own', brand, ['name', 'website', 'tone']),
    ...(brand.show ? slots('brand', 'show', brand.show, ['name', 'by'], { of: 'show' }) : []),
    ...(brand.learned ?? []).flatMap((l) => slots('rule', l.id, l, ['text'], { write: (next) => { l.text = next.slice(0, LESSON_LENGTH); } })),
  ];
}

/** How often a text says it, and whether that is only inside of addresses. Null when it does not. */
type Hits = (text: string) => { count: number; fixed?: 'address' } | null;
function hitsOf(find: string, by: string): Hits {
  const seen = { count: 0, left: 0 };
  const read = swapper(find, by, () => seen.count++, () => seen.left++);
  return (text) => {
    Object.assign(seen, { count: 0, left: 0 });
    read(text);
    return seen.count ? { count: seen.count } : seen.left ? { count: seen.left, fixed: 'address' } : null;
  };
}

function onTimeline(project: Project, seq: Sequence, transcripts: Readonly<Record<string, Transcript | undefined>>, hits: Hits, canEdit: (track: Track) => boolean): WrittenPlace[] {
  const rate = exactFps(seq.fps);
  const scenes = new Set<string>();
  const shown = seq.tracks.flatMap((track) => track.clips.flatMap((clip): WrittenPlace[] => {
    const place = (kind: WrittenOn, texts: string[]): WrittenPlace[] => {
      const all = texts.flatMap((text) => { const hit = hits(text); return hit ? [{ text, ...hit }] : []; });
      const found = all.some((t) => !t.fixed) ? all.filter((t) => !t.fixed) : all;
      const fixed = canEdit(track) ? found[0]?.fixed : 'locked' as const;
      return found.length ? [{ id: `${kind}/${seq.id}/${clip.id}`, kind, sequenceId: seq.id, clipId: clip.id, at: clip.start / rate, text: found.map((t) => t.text).join(' / '), count: found.reduce((sum, t) => sum + t.count, 0), ...(fixed && { fixed }) }] : [];
    };
    if (clip.text) return place('title', [clip.text.text]);
    if (clip.caption) return place('caption', [wordsText(clip.caption.words)]);
    if (clip.card) {
      const texts: string[] = [];
      rewriteCard(clip.card, (text) => { texts.push(text); return text; });
      return place('graphic', texts);
    }
    // Both halves of a scene that was cut show the same one.
    if (!clip.sequenceId || scenes.has(clip.sequenceId)) return [];
    scenes.add(clip.sequenceId);
    return place('graphic', textsOn(project, clip).map((t) => t.text));
  }));
  const said = sentences(timelineWords(project, seq, transcripts)).flatMap((s, i): WrittenPlace[] => {
    const hit = hits(s.text);
    return hit ? [{ id: `spoken/${seq.id}/${i}`, kind: 'spoken', sequenceId: seq.id, clipId: s.words[0]!.clipId, at: s.start, text: s.text, count: hit.count, fixed: 'said' }] : [];
  });
  return [...shown, ...said].sort((a, b) => a.at! - b.at!);
}

/**
 * The places that say this, timeline by timeline with the open one first, and then what is written beside them. Capital letters do not matter, whole words
 * do. With `by`, what is to stand there instead, only those that do not say it yet.
 */
export function writtenPlaces(
  project: Project, find: string, transcripts: Readonly<Record<string, Transcript | undefined>>, by = '', canEdit = (track: Track): boolean => !track.locked,
): WrittenPlace[] {
  if (!unstarred(find).trim()) return [];
  const [starred, plain] = [hitsOf(find, by), hitsOf(unstarred(find), unstarred(by))];
  const open = project.activeSequenceId;
  const timelines = timelinesOf(project).toSorted((a, b) => +(b.id === open) - +(a.id === open));
  return [
    ...timelines.flatMap((seq) => onTimeline(project, seq, transcripts, starred, canEdit)),
    ...writtenBeside(project).flatMap(({ write: _write, line: _line, stars, ...slot }): WrittenPlace[] => {
      const hit = (stars ? starred : plain)(slot.text);
      return hit ? [{ ...slot, ...hit }] : [];
    }),
  ];
}
