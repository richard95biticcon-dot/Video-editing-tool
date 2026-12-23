/** Colour by numbers: evens out a shot, or gives it the colours of another one. Both only move the sliders below. */
import { allClips, clockTime, exactFps, secondAt, stillsOf, type Clip } from '@cutroom/core';
import { Activity, Blend, Wand } from 'lucide-react';
import { balance, match, type Recolored, type Reference } from '../../ai/colors';
import { pickAsset, Thumb } from '../../kit';
import { plural } from '../../lib/format';
import { toast } from '../../state/app';
import { getProject, getSequence, undo } from '../../state/project';
import { setView, useView } from '../../state/view';
import { Button, IconButton, Menu, type MenuEntry } from '../../ui';
import { Actions } from './fields';
import { bareName } from './requests';
import { Part } from './section';
import { useWork } from './work';

/** Has colours of its own that can be measured. */
export const filmed = (clip: Clip): boolean => (clip.kind === 'video' || clip.kind === 'image') && clip.assetId !== undefined;

/** Says what was moved, so that nobody has to look for it. */
export function tell(what: string, already: string, done: Recolored[], seen = 'The sliders below show it.'): void {
  const changed = done.filter((d) => d.words);
  if (!changed.length) return void toast(already, { detail: 'Nothing was changed.' });
  toast(done.length > 1 ? `${what}: ${plural(changed.length, 'clip')}.` : `${what}.`, {
    tone: 'ok', life: 9000, action: { label: 'Undo', run: undo },
    detail: changed.length === 1 ? `Now ${changed[0]!.words}. ${seen}` : 'The sliders of every clip show what was done.',
  });
}

export function Matching({ clips }: { clips: Clip[] }) {
  const ids = clips.map((c) => c.id);
  const [busy, start] = useWork(`colour ${ids.join()}`);
  const scopes = useView((s) => s.scopes.length > 0);
  const why = clips.every(filmed) ? undefined : 'Only videos and pictures have colours of their own to measure';

  const even = () => start(async () => {
    const done = await balance(ids);
    if (done) tell('Balanced', 'This is balanced already.', done);
  });
  const like = (to: Reference, name: string) => start(async () => {
    const done = await match(ids, to);
    if (done) tell(`Matched to ${name}`, `It looks like ${name} already.`, done);
  });
  const fromLibrary = async () => {
    const assetId = await pickAsset({ title: 'What should it look like?', about: 'A still or a video with the colours you want.', kinds: ['image', 'video'] });
    if (assetId) like({ assetId }, `"${getProject().assets[assetId]!.name}"`);
  };
  const entries = (): MenuEntry[] => {
    const seq = getSequence();
    const fps = exactFps(seq.fps);
    const all = allClips(seq).filter(({ clip }) => filmed(clip));
    const track = all.find(({ clip }) => clip.id === ids[0])?.track.id;
    const others = all.filter(({ clip }) => !ids.includes(clip.id)).sort((a, b) => a.clip.start - b.clip.start);
    const beside = others.filter((c) => c.track.id === track).map((c) => c.clip);
    const [before, after] = [beside.findLast((c) => c.start < clips[0]!.start), beside.find((c) => c.start > clips[0]!.start)];
    const { assets } = getProject();
    const stills = stillsOf(getProject());
    const nameOf = (clip: Clip): string => assets[clip.assetId!]?.name ?? 'Clip';
    // Names of files say little, so each clip shows the picture in its middle.
    const face = (clip: Clip) => ({ face: <Thumb asset={assets[clip.assetId!]} at={secondAt(clip, clip.duration / 2, seq.fps)} badge={false} scrub={false} /> });
    return [
      { label: 'The clip before', disabled: !before, why: 'There is none on this track', ...(before && face(before)), run: () => like({ clipId: before!.id }, 'the clip before') },
      { label: 'The clip after', disabled: !after, why: 'There is none on this track', ...(after && face(after)), run: () => like({ clipId: after!.id }, 'the clip after') },
      {
        label: 'Another clip', disabled: !others.length,
        items: others.slice(0, 60).map(({ clip }) => ({ label: `${clockTime(clip.start / fps)}  ${nameOf(clip)}`, ...face(clip), run: () => like({ clipId: clip.id }, `"${nameOf(clip)}"`) })),
      },
      {
        label: 'A still', disabled: !stills.length, why: 'Keep a frame first, with the camera under the preview',
        items: stills.slice(0, 60).map((still) => ({ label: bareName(still.name), face: <Thumb asset={still} badge={false} />, run: () => like({ assetId: still.id }, `"${bareName(still.name)}"`) })),
      },
      'line',
      { label: 'A picture or video from your media', run: () => void fromLibrary() },
    ];
  };
  return (
    <Part words="auto automatic balance white exposure match shot same reference scopes waveform histogram vectorscope parade">
      <Actions>
        <Button size="sm" icon={<Wand size={13} />} busy={busy} disabled={!!why} title={why ?? 'White balance, exposure, white and black, from the picture itself'} onClick={even}>Balance</Button>
        <Menu entries={entries} trigger={<Button size="sm" icon={<Blend size={13} />} disabled={!!why || busy} title={why ?? 'Gives it the brightness, contrast and colours of another shot'}>Match to</Button>} />
        <IconButton size="sm" label={scopes ? 'Hide the scopes' : 'Show the scopes beside the picture'} icon={<Activity size={14} />} on={scopes} onClick={() => setView({ scopes: scopes ? [] : ['waveform', 'vectors'] })} />
      </Actions>
    </Part>
  );
}
