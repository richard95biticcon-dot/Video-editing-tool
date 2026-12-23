/** Faults of footage that this computer repairs: noise, flickering light, and slow motion that stutters. Choosing one makes the better version, and the clip shows it when it is there. */
import { exactFps, type Clip } from '@cutroom/core';
import { useMemo } from 'react';
import { create } from 'zustand';
import { plural } from '../../lib/format';
import { rateFor, stutters, whyNot, type Change, type Placed, type Repairs } from '../../repairs/plan';
import { othersOf, placesOf, repair, stopRepair, useRepair } from '../../repairs/repair';
import { showError } from '../../state/app';
import { useProject, useSequence } from '../../state/project';
import { Button } from '../../ui';
import { EraseDoor } from './doors';
import { Actions, ChoiceRow, ToggleRow, plain } from './fields';
import { Going } from './following';
import making from './making.module.css';
import { Part, Section } from './section';

const NOISE = [
  { value: 'off' as const, label: 'Off' }, { value: 'light' as const, label: 'Light', title: 'Keeps the finest detail' },
  { value: 'normal' as const, label: 'Normal' }, { value: 'strong' as const, label: 'Strong', title: 'For very dark rooms. Skin and cloth get smoother too' },
];
const BETWEEN = [
  { value: 'off' as const, label: 'Off' }, { value: 'follow' as const, label: 'Follow', title: 'Works out the pictures in between by following what moves' },
  { value: 'blend' as const, label: 'Fade', title: 'Fades from one picture to the next. Better for water, smoke and crowds' },
];

/** Whether the other clips of the same footage are repaired along with those that are selected. */
const useWide = create<{ wide: boolean }>(() => ({ wide: true }));
const still = (): void => {};

/** What clips show, what is done to it or on its way, and how to ask for something else. */
function useRepairs(clips: Clip[]) {
  const assets = useProject((p) => p.assets);
  const places = useMemo(() => placesOf(clips, assets), [clips, assets]);
  const going = useRepair(clips);
  const wishes = places.map(({ clip, version }): Repairs => (going?.on.clipIds.includes(clip.id) ? going.on.wish : version.done));
  /** What all of them have in common, or null. */
  const shared = <T,>(read: (r: Repairs) => T): T | null => (wishes.every((w) => read(w) === read(wishes[0]!)) ? read(wishes[0]!) : null);
  const set = (these: readonly Placed[], change: Change) => {
    try {
      repair(these.map((p) => p.clip.id), change);
    } catch (error) {
      showError(error);
    }
  };
  return { places, assets, going, wishes, shared, set };
}

export function RepairSection({ clips }: { clips: Clip[] }) {
  const { places, assets, going, wishes, shared, set } = useRepairs(clips);
  const seq = useSequence((s) => s);
  const others = useMemo(() => othersOf(places, seq, assets), [places, seq, assets]);
  const { wide } = useWide();
  if (!places.length) return null;
  const why = places.map((p) => whyNot(p.version.root)).find(Boolean);
  const all = wide ? [...places, ...others] : places;
  const touched = wishes.some((w) => w.noise || w.light);
  const summary = going ? 'Being made' : [wishes.some((w) => w.noise) && 'less noise', wishes.some((w) => w.light) && 'steady light'].filter(Boolean).join(', ');
  return (
    <Section
      id="repair" title="Repair the picture" words="fix footage clean" about="Works on this computer. Free, and nothing is uploaded" summary={summary && summary[0]!.toUpperCase() + summary.slice(1)}
      changed={touched} onReset={() => set(all, { noise: null, light: null })}
    >
      {why ? <Part words="noise flicker"><p className={making.why}>{why}</p></Part> : (
        <>
          <ChoiceRow
            label="Less noise" words="denoise grain grainy dark night iso" title="Takes the grain out of footage from dark rooms and keeps edges. A minute of footage takes a few minutes" options={NOISE}
            property={plain(shared((w) => w.noise ?? 'off'), (noise) => set(all, { noise: noise === 'off' ? null : noise }), still)}
          />
          <ToggleRow
            label="No flicker" words="lamp light bands stripes pulse screen led banding deflicker" title="Evens out the pulse and the bands that lamps and screens leave in a picture"
            property={plain(shared((w) => w.light ?? false), (light) => set(all, { light: light || null }), still)}
          />
          {others.length > 0 && (
            <ToggleRow
              label="All its clips" words="other clips same recording" title={`Repairs ${plural(others.length, 'more clip')} of the same recording too, so that it looks the same after every cut`}
              property={plain<boolean>(wide, (next) => {
                useWide.setState({ wide: next });
                const repaired = wishes.find((w) => w.noise || w.light);
                if (next && repaired) set(others, { noise: repaired.noise ?? null, light: repaired.light ?? null });
              }, still)}
            >
              <small className={making.why}>{others.length.toLocaleString('en')} more</small>
            </ToggleRow>
          )}
          {going ? <Going message={going.message} share={going.share} onCancel={() => stopRepair(going.on.id)} />
            : !touched && <Part words="noise flicker"><p className={making.why}>The clip stays as it is until the better version is there. What was filmed is kept, one click away.</p></Part>}
        </>
      )}
      <EraseDoor clips={clips} about="Something in the picture that should not be there?" />
    </Section>
  );
}

/** For clips that play so slowly that each filmed picture stands for a while: pictures in between. */
export function SmoothRow({ clips }: { clips: Clip[] }) {
  const { places, going, shared, set } = useRepairs(clips);
  const fps = useSequence((s) => s.fps);
  const slow = places.filter(({ clip, version }) => !whyNot(version.root) && (version.done.smooth || stutters(clip, version.file, fps)));
  const worst = slow.filter(({ clip, version }) => stutters(clip, version.file, fps));
  if (!slow.length) return null;
  const coming = going?.on.wish.smooth ? going : null;
  const stands = Math.max(0, ...worst.map(({ clip, version }) => Math.round(rateFor(clip, fps) / version.file.fps)));
  const further = worst.find(({ version }) => version.done.smooth);
  return (
    <>
      <ChoiceRow
        label="Smooth" words="slow motion pictures in between interpolate optical flow frames stutter judder" title="Pictures between the filmed ones, worked out on this computer. Free, and it takes a while" options={BETWEEN}
        property={plain(shared((w) => w.smooth ?? 'off'), (way) => set(slow, { smooth: way === 'off' ? null : way }), still)}
      />
      {coming ? <Going message={coming.message} share={coming.share} onCancel={() => stopRepair(coming.on.id)} /> : stands > 1 && (
        <Part words="smooth slow motion stutter">
          <p className={making.why}>{further ? `This was slowed down further, so each picture stands for ${stands} of the video again.` : `Each filmed picture stands for ${stands} of the ${Math.round(exactFps(fps))} a second, so it stutters.`}</p>
          {further && <Actions><Button size="sm" onClick={() => set(worst, { smooth: further.version.done.smooth! })}>Work out more of them</Button></Actions>}
        </Part>
      )}
    </>
  );
}
