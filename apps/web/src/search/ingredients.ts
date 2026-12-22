/** What can be put on clips and on the timeline: effects, looks, moves, transitions, titles, caption styles and elements. */
import { CAPTION_PRESETS, EFFECTS, LOOKS, TITLE_PRESETS, TRANSITIONS, exactFps, findClip, type Clip } from '@cutroom/core';
import { AudioLines, Blend, Captions, Layers, Move, Music, Palette, Shapes, SplitSquareHorizontal, Type, WandSparkles } from 'lucide-react';
import { modelsFor } from '../ai/generate';
import { targets } from '../editor/actions';
import { addMusic, builtIns, put } from '../editor/panels/audio/sounds';
import { restyle } from '../editor/panels/captions/edits';
import { captionTrack } from '../editor/panels/captions/lines';
import { applyEffect, applyLook, applyMotion, hasEffect, hasLook, hasMotion } from '../editor/panels/effects/apply';
import { findMoves, SLOTS } from '../editor/panels/effects/find';
import { add, addAdjustment, addColor } from '../editor/panels/elements/apply';
import { COMBINATIONS, LOGO, SHAPES, type Element } from '../editor/panels/elements/build';
import { GRAPHICS } from '../editor/panels/elements/graphics';
import { addTitle } from '../editor/panels/text/place';
import { choose, hasType } from '../editor/panels/transitions/apply';
import { currentCut, selectedCuts, type Cut } from '../editor/panels/transitions/cuts';
import { clock } from '../lib/format';
import { getProject, getSequence, useProjectStore } from '../state/project';
import { currentFrame } from '../state/transport';
import { under, type Entry, type Row } from './entries';

/** The clips a look or an effect goes on. */
const subjects = (): Clip[] => targets().flatMap((id) => findClip(getSequence(), id)?.clip ?? []).filter((c) => c.kind !== 'audio');

/** The cuts a transition goes on. */
function cuts(): Cut[] {
  const { focus, selection } = useProjectStore.getState();
  const cut = selection.length > 1 ? null : currentCut(getSequence(), focus, selection, currentFrame());
  return selection.length > 1 ? selectedCuts(getSequence(), selection) : cut ? [cut] : [];
}

const OFF = 'Is there already. This takes it off again.';

export function ingredients(): Entry[] {
  const clips = subjects();
  const aimed = cuts();
  const seq = getSequence();
  const nobody = !clips.length && 'Select a clip with a picture first, or put the playhead on one.';
  const where = aimed.length > 1 ? `on ${aimed.length} cuts` : `at ${clock((aimed[0]?.at ?? 0) / exactFps(seq.fps))}`;
  const sounds = builtIns(modelsFor('sound-effect'), 'sound');
  const music = builtIns(modelsFor('music'), 'mood');
  const element = (words: string) => ({ id, name, about }: Element): Row => ({ id: `element.${id}`, label: name, detail: about, words, run: () => void add({ ...ALL.get(id)! }) });
  return [
    ...under('Transitions', SplitSquareHorizontal, TRANSITIONS.map((t) => ({
      id: `transition.${t.id}`, label: t.name, detail: hasType(aimed, t.id) ? `Is ${where} already. This takes it off again.` : `Goes ${where}. ${t.about}`, words: `transition ${t.group} cut`, blocked: !aimed.length && 'There is no cut to put it on yet. Split a clip first.', run: () => choose('cut', cuts(), t.id),
    }))),
    ...under('Effects', WandSparkles, EFFECTS.map((e) => ({ id: `effect.${e.id}`, label: e.name, detail: hasEffect(clips, e.id) ? OFF : e.about, words: `effect filter ${e.group}`, blocked: nobody, run: () => applyEffect(subjects(), e.id) }))),
    ...under('Looks', Palette, LOOKS.map((l) => ({ id: `look.${l.id}`, label: l.name, detail: hasLook(clips, l.id) ? OFF : l.use, words: 'look lut colour color grade filter', blocked: nobody, run: () => applyLook(subjects(), l.id) }))),
    ...under('Motion', Move, SLOTS.flatMap(({ value, title }) => findMoves('', value).map((m) => ({
      id: `motion.${value}.${m.id}`, label: `${m.name}: ${title.toLowerCase()}`, detail: hasMotion(clips, value, m.id) ? OFF : m.about, words: 'motion animation animate move entrance exit', blocked: nobody, run: () => applyMotion(subjects(), value, m.id),
    })))),
    ...under('Titles', Type, TITLE_PRESETS.map((t) => ({ id: `title.${t.id}`, label: `Title: ${t.name}`, detail: `"${t.sample.replace(/\*/g, '').replace(/\n/g, ' ')}"`, words: `add text title headline ${t.group}`, run: () => addTitle(t.sample, t.id) }))),
    ...under('Captions', Captions, CAPTION_PRESETS.map((c) => ({ id: `captions.${c.id}`, label: `Captions: ${c.name}`, detail: c.use, words: 'caption style subtitles look', blocked: !captionTrack(seq)?.clips.length && 'There are no captions on this timeline yet.', run: () => restyle(c.id) }))),
    ...under('Sounds', AudioLines, [
      ...sounds.choices.map((sound): Row => ({ id: `sound.${sound.value}`, label: `Sound: ${sound.label}`, detail: sound.about ?? 'Built in and free. Goes to the playhead.', words: 'sound effect sfx built in', run: () => put(sound) })),
      ...music.choices.map(({ value, label, about }): Row => ({ id: `music.${value}`, label: `Music: ${label}`, detail: about ?? 'Built in and free. As long as the video.', words: 'music song beat background built in', icon: Music, run: () => void addMusic(music.model!, value, label) })),
    ]),
    ...under('Elements', Shapes, [
      ...GRAPHICS.map(element('graphic card overlay')), ...COMBINATIONS.map(element('layout combination')), ...SHAPES.map(element('shape')),
      { ...element('brand watermark')(LOGO), blocked: !getProject().brand.logoAssetId && 'Put your logo in the brand kit first.' },
      { id: 'element.adjustment', label: 'Adjustment layer', detail: 'A look or an effect on it changes everything below.', words: 'empty clip grade everything', icon: Layers, run: addAdjustment },
      { id: 'element.color', label: 'Colour card', detail: 'A full frame of one colour.', words: 'solid background black color matte', icon: Blend, run: () => addColor(getProject().brand.colors[0] ?? '#000000') },
    ]),
  ];
}

const ALL = new Map([...GRAPHICS, ...COMBINATIONS, ...SHAPES, LOGO].map((e) => [e.id, e]));
