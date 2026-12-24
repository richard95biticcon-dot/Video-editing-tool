/** What every camera filmed at the playhead, side by side. Pressing one puts it on screen. */
import { clipAt, clipEnd, exactFps, ranWith, sameMoment, sourceTimeAt, type Clip } from '@cutroom/core';
import { useMemo, useState } from 'react';
import { create } from 'zustand';
import { Thumb } from '../../kit';
import { getProject, useProject, useSequence } from '../../state/project';
import { currentFrame, useTransport } from '../../state/transport';
import { Segmented } from '../../ui';
import { Line } from '../inspector/fields';
import { Part, Section } from '../inspector/section';
import { camerasOf, showCamera } from './actions';
import css from './cameras.module.css';
import { bareName } from './plan';

/** Frames between two looks while playing. More would only cost time. */
const EVERY = 8;

const usePlace = (): number => useTransport((s) => (s.playing ? Math.round(s.frame / EVERY) * EVERY : s.frame));

function Views({ clips, onlyRest }: { clips: Clip[]; onlyRest: boolean }) {
  const clip = clips[0]!;
  const [together, assets] = [useProject((p) => p.together), useProject((p) => p.assets)];
  const fps = useSequence((s) => exactFps(s.fps));
  const cameras = useMemo(() => camerasOf(clip), [clip, together, assets]);
  const frame = usePlace();
  const seconds = sourceTimeAt(clip, Math.min(clipEnd(clip) - 1, Math.max(clip.start, frame)) - clip.start, fps);
  const event = ranWith(getProject(), clip.assetId!);
  const own = event.find((r) => r.assetId === clip.assetId);
  return (
    <ul className={css.views}>
      {cameras.map(({ asset, ran }) => {
        const there = event.find((r) => r.assetId === asset.id);
        const on = clips.every((c) => c.assetId === asset.id);
        return (
          <li key={asset.id}>
            <button type="button" aria-pressed={on} disabled={!ran} title={ran ? `Show ${asset.name}` : `${asset.name} did not run at this moment.`} onClick={() => on || showCamera(asset.id, clips.map((c) => c.id), onlyRest ? currentFrame() : undefined)}>
              <Thumb asset={asset} at={own && there ? Math.min(asset.duration, Math.max(0, sameMoment(own, there, seconds))) : 0} badge={false} scrub={false} />
              <span>{bareName(asset.name)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

const Amount = ({ rest, onChange }: { rest: boolean; onChange: (rest: boolean) => void }) => (
  <Line label="Change">
    <Segmented label="How much of the shot changes" value={rest ? 'rest' : 'all'} options={[{ value: 'all', label: 'All of it' }, { value: 'rest', label: 'From here on', title: 'From the playhead on' }]} onChange={(value) => onChange(value === 'rest')} />
  </Line>
);

/** For selected clips: changes them as a whole, or a single one from the playhead on. */
export function CamerasSection({ clips }: { clips: Clip[] }) {
  const together = useProject((p) => p.together);
  const [rest, setRest] = useState(false);
  if (!together?.length || !clips.every((c) => camerasOf(c).length)) return null;
  return (
    <Section id="cameras" title="Cameras" words="multicam angle several switch" about="What the cameras that were lined up with this one filmed at the same moment" open>
      <Part words="angle switch show"><Views clips={clips} onlyRest={rest && clips.length === 1} /></Part>
      {clips.length === 1 && <Amount rest={rest} onChange={setRest} />}
    </Section>
  );
}

/** Kept while clips are selected and the playhead is elsewhere, because somebody goes on cutting the same way. */
const useCutting = create<{ rest: boolean }>(() => ({ rest: true }));

/** For the shot at the playhead while nothing is selected. Works during playback, so a talk can be cut while watching it. */
export function LiveCameras() {
  const together = useProject((p) => p.together);
  const main = useSequence((s) => s.tracks.find((t) => t.role === 'main'));
  const frame = usePlace();
  const rest = useCutting((s) => s.rest);
  const clip = main && clipAt(main, frame);
  if (!together?.length || !clip || !camerasOf(clip).length) return null;
  return (
    <Section id="cameras" title="Cameras" words="multicam angle several switch live" about="Press one, also while it plays. It shows in the shot at the playhead, in all of it or from here on" open>
      <Part words="angle switch show"><Views clips={[clip]} onlyRest={rest} /></Part>
      <Amount rest={rest} onChange={(on) => useCutting.setState({ rest: on })} />
    </Section>
  );
}
