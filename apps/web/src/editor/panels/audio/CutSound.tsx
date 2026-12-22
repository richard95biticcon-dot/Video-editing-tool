/** The line that gives cuts a sound: a whoosh, a click or a hit whose loudest moment sits on them. */
import { exactFps, loudestMoment, soundsOnCut, type Loudest } from '@cutroom/core';
import { useMemo, useState } from 'react';
import { CUT_SOUNDS, builtIn, cutSounds, soundOnCuts, type CutSound } from '../../../ai/sound';
import { usePeaks } from '../../../lib/media';
import { showError } from '../../../state/app';
import { getSequence, useProject, useSequence } from '../../../state/project';
import { ChoiceRow, plain } from '../../inspector/fields';

type Choice = CutSound | 'none';
const OPTIONS: { value: Choice; label: string }[] = [{ value: 'none', label: 'None' }, ...cutSounds.map((value) => ({ value, label: CUT_SOUNDS[value] }))];

/** One of the sounds, once it has been made in this project. */
function useMade(sound: CutSound): { sound: CutSound; id: string; at: number } | null {
  const id = useProject((p) => builtIn(p, sound)?.id);
  const peaks = usePeaks(useProject((p) => (id ? p.assets[id] : undefined)));
  return useMemo(() => (id && peaks ? { sound, id, at: loudestMoment(peaks) } : null), [sound, id, peaks]);
}

const done = () => {};

/** `at` holds the frames of the cuts that are meant. */
export function CutSoundRow({ at }: { at: number[] }) {
  const made = [useMade('whoosh'), useMade('click'), useMade('impact')].flatMap((s) => s ?? []);
  const loudest: Loudest = Object.fromEntries(made.map((s) => [s.id, s.at]));
  const there = useSequence((seq): Choice | null => {
    const each = at.map((frame) => made.find((s) => s.id === soundsOnCut(seq, frame, loudest)[0]?.clip.assetId)?.sound ?? 'none');
    return each.every((s) => s === each[0]) ? (each[0] ?? null) : null;
  });
  // A sound that is used for the first time takes a moment to be made.
  const [coming, setComing] = useState<Choice | null>(null);
  const choose = (choice: Choice) => {
    const rate = exactFps(getSequence().fps);
    setComing(choice);
    soundOnCuts(at.map((frame) => frame / rate), choice === 'none' ? null : choice).catch((error) => showError(error, 'The sound could not be made.')).finally(() => setComing(null));
  };
  return <ChoiceRow label="Sound" words="whoosh click hit impact effect" title="A sound on the sound effects track, with its loudest moment on the cut" options={OPTIONS} property={plain<Choice>(coming ?? there, choose, done)} />;
}
