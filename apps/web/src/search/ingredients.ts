/** What can be put on clips and on the timeline: effects, looks, moves, transitions, titles, caption styles and elements, and what the person saved. */
import { AIRY, CAPTION_PRESETS, EFFECTS, LOOKS, TITLE_PRESETS, TRANSITIONS, exactFps, findClip, needsClips, type Clip, type ShelfItem } from '@cutroom/core';
import { AudioLines, Blend, Bookmark, Captions, Layers, ListRestart, Move, Music, Palette, Shapes, SplitSquareHorizontal, Type, WandSparkles } from 'lucide-react';
import { modelsFor } from '../ai/generate';
import { targets } from '../editor/actions';
import { addMusic, builtIns, put } from '../editor/panels/audio/adding';
import { meant } from '../editor/pairs';
import { captionTrack } from '../editor/panels/captions/lines';
import { applyLook, applyMotion, hasEffect, hasLook, hasMotion, toggleEffect, wearing } from '../editor/panels/effects/apply';
import { findMoves, missing, SLOTS } from '../editor/panels/effects/find';
import { add, addAdjustment, addColor } from '../editor/panels/elements/apply';
import { COMBINATIONS, LOGO, SHAPES, type Element } from '../editor/panels/elements/build';
import { GRAPHICS } from '../editor/panels/elements/graphics';
import { MARKS } from '../editor/panels/elements/marks';
import { ROUTE } from '../editor/panels/elements/route';
import { SCENES } from '../editor/panels/elements/readyScenes';
import { signOffs } from '../editor/panels/elements/signoffs';
import { stickerGroups } from '../editor/panels/elements/stickers';
import { useElements } from '../editor/panels/elements/store';
import { layersAt } from '../editor/panels/subject';
import { addTitle, startsAs } from '../editor/panels/text/place';
import { choose, hasType } from '../editor/panels/transitions/apply';
import { currentCut, selectedCuts, type Cut } from '../editor/panels/transitions/cuts';
import { sinceChosen } from '../editor/panels/transitions/store';
import { clock } from '../lib/format';
import type { Mode } from '../lib/router';
import { runMacro, stepsInLine, useMacroKeys } from '../macros';
import { actionFor } from '../macros/keys';
import { addPiece, addSavedTitle, applyBrand, applyCaptionStyle, applyProduct, toggleEffects, toggleLook } from '../shelf/actions';
import { wearsEffects, wearsLook } from '../shelf/use';
import { getProject, getSequence, run, useProjectStore } from '../state/project';
import { currentFrame, seek } from '../state/transport';
import { goTo } from '../studios/ads/state';
import { inEditor, on as onPage, under, type Entry, type Row } from './entries';
import { ALSO } from './names';

/** The clips a look or an effect goes on. */
const subjects = (): Clip[] => targets().flatMap((id) => findClip(getSequence(), id)?.clip ?? []).filter((c) => c.kind !== 'audio');

/** The cuts a transition goes on. */
function cuts(): Cut[] {
  const { focus, selection, apart } = useProjectStore.getState();
  if (meant(getProject(), selection, apart).clips.length > 1) return selectedCuts(getSequence(), selection);
  const cut = currentCut(getSequence(), focus, selection, currentFrame(), sinceChosen());
  return cut ? [cut] : [];
}

const OFF = 'Is there already. This takes it off again.';
/** What it does stays there to read, and to be found by, while it is on. */
const state = (on: boolean, about: string): string => (on ? `${OFF} ${about}` : about);
const NOBODY = 'Select a clip with a picture first, or put the playhead on one.';
const SILENT = 'There are no captions on this timeline yet.';

/** What the person saved for every project. A brand and a product can be used anywhere; templates are for starting a project, on the page with all of them. */
export function yours(items: readonly ShelfItem[], mode: Mode): Entry[] {
  const clips = subjects();
  const nobody = !clips.length && NOBODY;
  const captioned = captionTrack(getSequence())?.clips.length;
  return items.flatMap((item): Entry[] => {
    const row = (words: string, detail: string, run: () => unknown, blocked: Row['blocked'] = false, more: Partial<Row> = {}): Entry[] =>
      inEditor(item.kind === 'brand' || item.kind === 'product' ? 'edit' : mode, under('Yours', Bookmark, [{ id: `yours.${item.id}`, label: item.name, detail, words: `own saved ${words} ${item.note ?? ''}`, blocked, run: () => void run(), ...more }]));
    if (item.kind === 'title') return row('title text style', 'Your title. Goes to the playhead.', () => addSavedTitle(item));
    if (item.kind === 'piece') return row('piece clips', 'Your piece. Goes to the playhead.', () => addPiece(item));
    if (item.kind === 'caption') return row('caption style subtitles', 'Your caption style.', () => applyCaptionStyle(item), !captioned && SILENT);
    if (item.kind === 'brand') return row('brand kit logo colours colors fonts', 'Your brand. Its logo, colours and fonts come into this project.', () => applyBrand(item));
    if (item.kind === 'product') return row(`product sell advertise ad facts offer price packshot ${item.content!.name} ${item.content!.category}`, 'Your product, with everything you know about it.', () => onPage('ads', () => {
      goTo('product');
      void applyProduct(item);
    }));
    if (item.kind === 'macro') {
      const { steps } = item.content!;
      const number = useMacroKeys.getState().numbers[item.id];
      return row('macro steps automate batch repeat', `Your macro: ${stepsInLine(steps, item.assets)}`, () => runMacro(item), needsClips(steps, 0) && !targets().length && 'Select a clip first, or put the playhead on one.', { icon: ListRestart, ...(number ? { shortcut: actionFor(number) } : {}) });
    }
    if (item.kind === 'template') return [];
    const on = item.kind === 'look' ? wearsLook(clips, item.content!) : wearsEffects(clips, item.content!);
    return item.kind === 'look' ? row('look colour color grade', on ? OFF : 'Your look.', () => toggleLook(item, subjects(), on), nobody)
      : row('effects filter', on ? OFF : 'Your effects, in one go.', () => toggleEffects(item, subjects(), on), nobody);
  });
}

const also = (rows: Row[]): Row[] => rows.map((row) => ({ ...row, words: `${row.words} ${ALSO[row.id] ?? ''}` }));

export function ingredients(): Entry[] {
  const clips = subjects();
  const aimed = cuts();
  const seq = getSequence();
  const nobody = !clips.length && NOBODY;
  const [layers, chosen] = [layersAt(currentFrame()), useProjectStore.getState().selection.length > 0];
  const where = aimed.length > 1 ? `on ${aimed.length} cuts` : `at ${clock((aimed[0]?.at ?? 0) / exactFps(seq.fps))}`;
  const sounds = builtIns(modelsFor('sound-effect'), 'sound');
  const music = builtIns(modelsFor('music'), 'mood');
  const element = (words: string) => ({ id, name, about, words: more = '' }: Element): Row => ({ id: `element.${id}`, label: name, detail: about, words: `${words} ${more}`, run: () => void add({ ...ALL.get(id)! }) });
  return [
    ...under('Transitions', SplitSquareHorizontal, TRANSITIONS.map((t) => ({
      id: `transition.${t.id}`, label: t.name, detail: `${hasType(aimed, t.id) ? `Is ${where} already. This takes it off again.` : `Goes ${where}.`} ${t.about}`, words: `transition ${t.group} cut`, blocked: !aimed.length && 'There is no cut to put it on yet. Split a clip first.', run: () => choose('cut', cuts(), t.id),
    }))),
    ...under('Effects', WandSparkles, also(EFFECTS.map((e) => ({ id: `effect.${e.id}`, label: e.name, detail: state(hasEffect(wearing(e.id, clips, layers, chosen), e.id), e.about), words: `effect filter ${e.group}`, blocked: !AIRY.has(e.id) && nobody, run: () => toggleEffect(e.id, subjects()) })))),
    ...under('Looks', Palette, also(LOOKS.map((l) => ({ id: `look.${l.id}`, label: l.name, detail: state(hasLook(clips, l.id), l.use), words: 'look lut colour color grade filter', blocked: nobody, run: () => applyLook(subjects(), l.id) })))),
    ...under('Motion', Move, also(SLOTS.flatMap(({ value, title }) => findMoves('', value).map((m) => ({
      id: `motion.${value}.${m.id}`, label: `${m.name}: ${title.toLowerCase()}`, detail: state(hasMotion(clips, value, m.id), m.about), words: 'motion animation animate move entrance exit', blocked: nobody || missing(m, clips), run: () => applyMotion(subjects(), value, m.id),
    }))))),
    ...under('Titles', Type, also([
      ...TITLE_PRESETS.map((t) => ({ id: `title.${t.id}`, label: `Title: ${t.name}`, detail: `"${startsAs(t).replace(/\*/g, '').replace(/\n/g, ' ')}"`, words: `add text title headline ${t.group}`, run: () => addTitle(startsAs(t), t.id) })),
      { id: 'title.first', label: 'Title at the beginning', detail: 'Over the first seconds, whatever the playhead stands on. Write yours in its settings.', words: 'add text opening opener intro start first name episode show', run: () => {
        seek(0);
        addTitle(TITLE_PRESETS.find((t) => t.id === 'editorial')!.sample, 'editorial');
      } },
    ])),
    ...under('Captions', Captions, CAPTION_PRESETS.map((c) => ({ id: `captions.${c.id}`, label: `Captions: ${c.name}`, detail: c.use, words: 'caption style subtitles look karaoke word by word', blocked: !captionTrack(seq)?.clips.length && SILENT, run: () => void run('set_caption_style', { preset: c.id }) }))),
    ...under('Sounds', AudioLines, [
      ...sounds.choices.map((sound): Row => ({ id: `sound.${sound.value}`, label: `Sound: ${sound.label}`, detail: sound.about ?? 'Built in and free. Goes to the playhead.', words: 'sound effect sfx built in', run: () => put(sound) })),
      ...music.choices.map(({ value, label, about }): Row => ({ id: `music.${value}`, label: `Music: ${label}`, detail: about ?? 'Built in and free. As long as the video.', words: 'music song beat background built in', icon: Music, run: () => void addMusic(music.model!, value, label) })),
    ]),
    ...under('Elements', Shapes, [
      ...GRAPHICS.map(element('graphic card overlay')), ...MARKS.map(element('mark drawn by hand draw annotate')), element('draw')(ROUTE), ...SCENES.map(element('overlay')), ...COMBINATIONS.map(element('layout combination')), ...also(SHAPES.map(element('shape'))),
      ...stickerGroups(useElements.getState()).flatMap((g) => g.all).map((sticker): Row => ({ ...element('emoji')(sticker), label: `Sticker: ${sticker.name}`, run: () => void add(sticker) })),
      ...signOffs(useElements.getState()).map((way): Row => ({ ...element('ending closing brand end screen card outro last')(way), label: `Sign-off: ${way.name}`, run: () => void add(way) })),
      { ...element('brand watermark')(LOGO), blocked: !getProject().brand.logoAssetId && 'Put your logo in the brand kit first.' },
      { id: 'element.adjustment', label: 'Adjustment layer', detail: 'A look or an effect on it changes everything below.', words: 'empty clip grade everything', icon: Layers, run: addAdjustment },
      { id: 'element.color', label: 'Colour card', detail: 'A full frame of one colour.', words: 'solid background black color matte', icon: Blend, run: () => addColor(getProject().brand.colors[0] ?? '#000000') },
    ]),
  ];
}

const ALL = new Map([...GRAPHICS, ...MARKS, ROUTE, ...SCENES, ...COMBINATIONS, ...SHAPES, LOGO].map((e) => [e.id, e]));
