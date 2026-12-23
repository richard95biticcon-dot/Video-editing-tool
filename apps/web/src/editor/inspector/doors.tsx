/** The way from where the free means end to what the AI can do with a clip. */
import { cutOutOf, type Asset, type Capability, type Clip } from '@cutroom/core';
import { Sparkles } from 'lucide-react';
import { CHANGES, emptyAround, type Change } from '../../ai/beyond';
import { clickedOut } from '../../ai/cutOut';
import { canMake, modelsFor } from '../../ai/generate';
import { isInSound } from '../../ai/outcome';
import { useApp } from '../../state/app';
import { getProject, getSequence, select, useProject, useSequence } from '../../state/project';
import { setView } from '../../state/view';
import { Button, type MenuEntry } from '../../ui';
import { assetOf } from './clips';
import { aimFor } from './CutOut';
import { Actions } from './fields';
import css from './making.module.css';
import { lineAround } from './remake';
import { openSection, Part } from './section';

/** Shows a recording or a picture, and so can be changed like this. */
const canAsk = ({ kind, assetId }: Clip): boolean => !!assetId && (kind === 'video' || kind === 'image');
const canChange = ({ kind }: Clip, change: Change): boolean => canMake(CHANGES[change][kind === 'image' ? 'image' : 'video']);

const NO_KEY = 'This needs a key. Add one in the settings.';
const NOT_READY = 'Its file is not ready yet.';

/** Brings somebody to a form for this clip, or to where it says which key that takes. The model and the price are there. */
function goToForm(clip: Clip, form: string, able: boolean): void {
  select([clip.id]);
  setView({ rightTab: 'inspector' });
  openSection('ai');
  openSection(able ? `ai.${form}` : 'ai', true);
}
export const askChange = (clip: Clip, change: Change): void => goToForm(clip, change, canChange(clip, change));

/** Cutting somebody out, and the line around them that all of the picture keeps. What shows only the cut-out has nothing left to cut, but can have the line at once. */
function cutOutEntries(clip: Clip, asset: Asset, waits: string | false): MenuEntry[] {
  const { assets } = getProject();
  const able = canMake(clip.kind === 'image' ? 'remove-background' : 'remove-video-background');
  const ask = (goal: 'alone' | 'line') => () => {
    aimFor(goal);
    goToForm(clip, 'cutout', able);
  };
  const [is, from] = [asset.hasAlpha, cutOutOf(asset, assets)];
  const not = waits || (!able && NO_KEY);
  const [alone, line] = [not || (is && !clickedOut(asset, assets) && 'Its background is see-through already.'), is && from ? false : not || (is && 'Nobody knows what it was cut out of.')];
  return [
    { label: 'Cut out the background', tone: 'ai', disabled: !!alone, why: alone || undefined, run: ask('alone') },
    { label: 'Line around a person or thing', tone: 'ai', disabled: !!line, why: line || undefined, run: is ? () => lineAround(clip.id) : ask('line') },
  ];
}

/** What the menu of a clip offers. */
export function changeEntries(clip: Clip): MenuEntry[] {
  const asset = getProject().assets[clip.assetId ?? ''];
  if (!asset || !canAsk(clip)) return [];
  const entry = (label: string, change: Change, not: string | false): MenuEntry => ({
    label, tone: 'ai', disabled: !!not || !canChange(clip, change), why: not || NO_KEY, run: () => askChange(clip, change),
  });
  const waits = asset.status !== 'ready' && NOT_READY;
  return [
    ...cutOutEntries(clip, asset, waits), entry('Paint beyond the edges', 'wider', waits || (!emptyAround(clip, asset, getSequence()) && 'It has the shape of its frame already.')), entry('Take something out', 'erase', waits),
  ];
}

function Door({ clip, change, words, about, children }: { clip: Clip; change: Change; words: string; about: string; children: string }) {
  return (
    <Part words={words} className={css.door}>
      <p className={css.why}>{about}</p>
      <Button size="sm" variant="aiSoft" icon={<Sparkles size={12} />} onClick={() => askChange(clip, change)}>{children}</Button>
    </Part>
  );
}

/** For a clip that leaves a part of its frame empty when all of it is shown. */
export function WiderDoor({ clips: [clip, ...more] }: { clips: Clip[] }) {
  const asset = useProject((p) => p.assets[clip?.assetId ?? '']);
  const gap = useSequence((seq) => !!clip && !!asset && canAsk(clip) && !!emptyAround(clip, asset, seq));
  return clip && gap && !more.length ? <Door clip={clip} change="wider" words="outpaint extend expand uncrop ai generative" about="Or more of the scene, painted around it.">Paint the rest…</Door> : null;
}

/** Where something can only be hidden or repaired. */
export function EraseDoor({ clips: [clip, ...more], about }: { clips: Clip[]; about: string }) {
  return clip && canAsk(clip) && !more.length ? <Door clip={clip} change="erase" words="remove object erase inpaint person logo clean plate ai generative" about={about}>Take it out…</Door> : null;
}

// ---------------------------------------------------------------------------------------------------------------------
// What is heard

const HEARD: { capability: Capability; form: string; label: string; short: string; title: string }[] = [
  { capability: 'clean-voice', form: 'voice', label: 'Clean up this voice', short: 'Clean it up', title: 'Takes away noise, music and echo' },
  { capability: 'change-voice', form: 'another', label: 'Say it in another voice', short: 'Another voice', title: 'The same words with the same feeling, said by somebody else' },
  { capability: 'split-sound', form: 'apart', label: 'Split voice, music and effects', short: 'Split it', title: 'Voice, music and effects, each on a track of its own' },
];

/** What the menu of a clip offers for its sound. */
export function voiceEntries(clip: Clip): MenuEntry[] {
  const asset = assetOf(getProject(), clip);
  if (!asset) return [];
  const waits = asset.status !== 'ready' && NOT_READY;
  return HEARD.filter(({ capability }) => isInSound(capability, asset)).map(({ capability, form, label }) => ({
    label, tone: 'ai', disabled: !!waits || !canMake(capability), why: waits || NO_KEY, run: () => goToForm(clip, form, true),
  }));
}

export function VoiceDoors({ clip }: { clip: Clip }) {
  const asset = useProject((p) => assetOf(p, clip));
  const models = useApp((s) => s.models);
  const known = asset && models ? HEARD.filter(({ capability }) => isInSound(capability, asset) && modelsFor(capability).length > 0) : [];
  if (!known.length) return null;
  return (
    <Part words="clean voice noise echo hum isolate another voice changer split separate stems music effects">
      <Actions>{known.map(({ capability, form, short, title }) => <Button key={form} size="sm" variant="aiSoft" icon={<Sparkles size={13} />} title={title} onClick={() => goToForm(clip, form, canMake(capability))}>{short}</Button>)}</Actions>
    </Part>
  );
}
