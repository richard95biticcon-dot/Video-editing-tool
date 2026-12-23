/** Colour correction and grading. */
import { LOOKS, allClips, findClip, look, neutralGrade, type Clip, type ColorGrade } from '@cutroom/core';
import { Contrast, FolderOpen, SquareDashedMousePointer, SquareStack } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { pickAsset } from '../../kit';
import { plural } from '../../lib/format';
import { SaveThis } from '../../shelf';
import { toast } from '../../state/app';
import { getProject, getSequence, run, runEdits, useProject, type Edit } from '../../state/project';
import { getPlayer } from '../../state/transport';
import { Button, IconButton, Menu, Tip, Toggle, type MenuEntry } from '../../ui';
import { addEffect } from '../preview/place';
import { useProperty } from '../properties';
import { Curves, isStraight } from './Curves';
import { Actions, SelectRow, SliderRow } from './fields';
import { Hues, resetHues } from './Hues';
import css from './inspector.module.css';
import { Kept, resetKept } from './Kept';
import { Matching } from './Matching';
import { Group, Part, Section } from './section';
import { Wheels, wheelChanged } from './Wheels';

const NEUTRAL = JSON.stringify(neutralGrade());
export const isGraded = (clip: Clip): boolean => JSON.stringify(clip.color) !== NEUTRAL;

const BASICS = [
  { key: 'exposure', label: 'Exposure', words: 'brightness light stops', min: -3, max: 3, digits: 2 },
  { key: 'contrast', label: 'Contrast' },
  { key: 'highlights', label: 'Highlights', words: 'light tone' },
  { key: 'shadows', label: 'Shadows', words: 'dark tone' },
  { key: 'whites', label: 'Whites', words: 'clip tone' },
  { key: 'blacks', label: 'Blacks', words: 'crush fade tone' },
  { key: 'temperature', label: 'Temperature', words: 'white balance warm cool', track: 'warmth' },
  { key: 'tint', label: 'Tint', words: 'white balance green magenta', track: 'tint' },
  { key: 'vibrance', label: 'Vibrance', words: 'colourful', title: 'Lifts dull colours first and spares skin' },
  { key: 'saturation', label: 'Saturation', words: 'colourful', track: 'saturation' },
  { key: 'hue', label: 'Hue', words: 'turn colours', min: -180, max: 180, unit: '°', scale: 1, step: 1 },
];

export function ColorSection({ clips, open }: { clips: Clip[]; open?: boolean }) {
  const ids = clips.map((c) => c.id);
  const first = clips[0]!.color;
  const graded = clips.some(isGraded);
  const set = (title: string, fields: Partial<ColorGrade>) => runEdits(title, [{ name: 'set_color', input: { clipIds: ids, ...fields } as Extract<Edit, { name: 'set_color' }>['input'] }]);
  const neutral = neutralGrade();
  const wheels = clips.some((c) => [c.color.lift, c.color.gamma, c.color.gain].some(wheelChanged));
  const curves = clips.some((c) => Object.values(c.color.curves).some((points) => !isStraight(points)));
  return (
    <Section
      id="color" title="Colour" words="color grade lumetri correct" open={open} changed={graded} onReset={() => run('set_color', { clipIds: ids, reset: true })} summary={<LookName grade={first} graded={graded} />}
      aside={<>{graded && <SaveThis small kind="look" />}<Compare clips={clips} /></>}
    >
      <Matching clips={clips} />
      <LookRows clips={clips} />
      {BASICS.map(({ key, label, words, title, track, min = -1, max = 1, digits, unit, scale = key === 'exposure' ? 1 : 100, step = 0.01 }) => (
        <SliderRow key={key} clips={clips} path={`color.${key}`} label={label} words={words} title={title} track={track} min={min} max={max} step={step} digits={digits} unit={unit} scale={scale} />
      ))}
      <Part words="power window secondary local only one place face sky vignette">
        <Button size="sm" variant="ghost" icon={<SquareDashedMousePointer size={13} />} onClick={() => addEffect(ids, 'local-color', true)}>Change only one place</Button>
      </Part>
      <Group id="color.wheels" title="Colour wheels" words="lift gamma gain shadows midtones highlights" changed={wheels} onReset={() => set('Reset colour wheels', { lift: neutral.lift, gamma: neutral.gamma, gain: neutral.gain })}>
        <Wheels clips={clips} />
      </Group>
      <Group id="color.curves" title="Curves" words="rgb luma" changed={curves} onReset={() => set('Reset curves', { curves: neutral.curves })}>
        <Curves clips={clips} />
      </Group>
      <Group id="color.hues" title="Hues" words="hsl secondary range" changed={clips.some((c) => c.color.bands.length > 0)} onReset={() => resetHues(clips)}>
        <Hues clips={clips} />
      </Group>
      <Group id="color.kept" title="Colours that stay" words="product packaging brand protect keep true guard" changed={clips.some((c) => !!c.color.keep?.length)} onReset={() => resetKept(clips)}>
        <Kept clips={clips} />
      </Group>
      <Part words="copy grade paste other clips on off">
        <Actions className={css.ends}>
          <OnOff clips={clips} />
          <CopyGrade clip={clips[0]!} disabled={!graded || clips.length > 1} />
        </Actions>
      </Part>
    </Section>
  );
}

function LookName({ grade, graded }: { grade: ColorGrade; graded: boolean }) {
  const file = useProject((p) => (grade.lut ? p.assets[grade.lut]?.name : undefined));
  if (!grade.enabled) return 'Off';
  const name = look(grade.lut)?.name ?? file;
  return name ? `${name}${grade.lutMix < 1 ? `, ${Math.round(grade.lutMix * 100)}%` : ''}` : graded ? 'Graded' : null;
}

function LookRows({ clips }: { clips: Clip[] }) {
  const p = useProperty<string | null>(clips, 'color.lut');
  const assets = useProject((project) => project.assets);
  const files = useMemo(() => Object.values(assets).filter((a) => a.kind === 'lut'), [assets]);
  const same = clips.every((c) => c.color.lut === clips[0]!.color.lut);
  const choose = (value: string | null) => {
    p.set(value);
    p.done();
  };
  const options = [
    { value: 'none', label: 'No look' }, ...LOOKS.map((l) => ({ value: l.id, label: l.name, about: l.use })), ...files.map((a) => ({ value: a.id, label: a.name, about: 'LUT file' })),
  ];
  const open = async () => {
    const id = await pickAsset({ title: 'Choose a LUT', about: 'A .cube file from your library, or a new one from this computer.', kinds: ['lut'] });
    if (id) choose(id);
  };
  return (
    <>
      <SelectRow
        label="Look" words="lut filter preset cube" options={options}
        property={{ ...p, value: same ? (p.value ?? 'none') : null, set: (value: string) => p.set(value === 'none' ? null : value), canAnimate: false }} onReset={() => choose(null)}
      >
        <IconButton size="sm" label="Use a .cube file (LUT)" icon={<FolderOpen size={13} />} onClick={() => void open()} />
      </SelectRow>
      {clips.some((c) => c.color.lut) && <SliderRow clips={clips} path="color.lutMix" label="Strength" words="look lut mix" min={0} max={1} scale={100} unit="%" />}
    </>
  );
}

/** Shows the picture without its colour and effects for as long as it is held. */
function Compare({ clips }: { clips: Clip[] }) {
  const [before, setBefore] = useState(false);
  const show = (on: boolean) => {
    if (on && !getPlayer()) toast('The preview is still starting. Try again in a moment.');
    setBefore(on);
    getPlayer()?.setBypass(new Set(on ? clips.map((c) => c.id) : []));
  };
  useEffect(() => () => getPlayer()?.setBypass(new Set()), []);
  return (
    <IconButton
      size="sm" label="Hold to see it without colour and effects" icon={<Contrast size={13} />} on={before}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        show(true);
      }}
      onLostPointerCapture={() => show(false)} onKeyDown={(e) => {
        if (e.key !== ' ' && e.key !== 'Enter') return;
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) show(true);
      }}
      onKeyUp={() => before && show(false)} onBlur={() => before && show(false)}
    />
  );
}

function OnOff({ clips }: { clips: Clip[] }) {
  const p = useProperty<boolean>(clips, 'color.enabled');
  return <Tip label="Off keeps the settings but shows the picture as it was filmed"><span><Toggle label="Use these colours" checked={p.value ?? true} onChange={(on) => { p.set(on); p.done(); }} /></span></Tip>;
}

function CopyGrade({ clip, disabled }: { clip: Clip; disabled: boolean }) {
  const entries = (): MenuEntry[] => {
    const seq = getSequence();
    const found = findClip(seq, clip.id);
    if (!found) return [];
    const others = allClips(seq).filter((c) => c.clip.id !== clip.id && ['video', 'image', 'sequence'].includes(c.clip.kind));
    const to = (label: string, clips: typeof others): MenuEntry => ({
      label: `${label} (${clips.length})`, disabled: !clips.length,
      run: () => {
        if (run('paste_attributes', { fromClipId: clip.id, clipIds: clips.map((c) => c.clip.id), what: ['color'] })) toast(`Colour copied to ${plural(clips.length, 'clip')}.`);
      },
    });
    const name = clip.assetId ? getProject().assets[clip.assetId]?.name : undefined;
    return [
      ...(name ? [to('Other clips of the same file', others.filter((c) => c.clip.assetId === clip.assetId))] : []),
      to('The next clip on this track', others.filter((c) => c.track.id === found.track.id && c.clip.start > clip.start).slice(0, 1)), to('Every clip on this track', others.filter((c) => c.track.id === found.track.id)), to('Every picture in this sequence', others),
    ];
  };
  return <Menu entries={entries} trigger={<Button size="sm" icon={<SquareStack size={13} />} disabled={disabled} title={disabled ? 'Select one clip whose colour was changed' : undefined}>Copy to</Button>} />;
}
