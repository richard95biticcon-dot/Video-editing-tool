/** For recordings of a screen with a small camera picture in it: where that picture is, and how the two share the frame. */
import { ASPECTS, CAMERA_SCREEN, turned, type Area, type Asset, type CameraScreen, type ClipCandidate, type ClipRecipe } from '@cutroom/core';
import { ScanSearch } from 'lucide-react';
import { useState } from 'react';
import { create } from 'zustand';
import { AreaPicker } from '../../kit';
import { showError } from '../../state/app';
import { endLive, getProject, liveEdit, run, useProject } from '../../state/project';
import { Button, Progress, Segmented, SliderNumber } from '../../ui';
import { usedBy, usePictureAt } from './cuts';
import { findCameras, withoutCamera } from './produce';
import css from './style.module.css';

type Shared = Omit<CameraScreen, 'show' | 'focus'>;
const SIDES = { top: 'Top', bottom: 'Bottom', left: 'Left', right: 'Right' } as const;
/** Where it is most often, for somebody who marks it by hand. */
const CORNER: Area = { x: 0.74, y: 0.7, width: 0.24, height: 0.27 };

/** Recordings that are being looked at, and those in which nothing was found. */
const useSearching = create<{ busy: boolean; missed: string[] }>(() => ({ busy: false, missed: [] }));

export async function lookForCamera(moments: ClipCandidate[]): Promise<void> {
  if (useSearching.getState().busy) return;
  const ids = usedBy(getProject(), moments).films.map((f) => f.assetId);
  useSearching.setState((s) => ({ busy: true, missed: s.missed.filter((id) => !ids.includes(id)) }));
  try {
    if (!(await findCameras(moments))) useSearching.setState((s) => ({ missed: [...s.missed, ...ids] }));
  } catch (error) {
    if ((error as Error).name !== 'AbortError') showError(error);
  } finally {
    useSearching.setState({ busy: false });
  }
}

export function CameraPart({ asset: recording, moment, moments, recipe }: { asset: Asset; moment: ClipCandidate; moments: ClipCandidate[]; recipe: ClipRecipe }) {
  const { busy, missed } = useSearching();
  const { asset, at } = usePictureAt(recording)((moment.start + moment.end) / 2);
  const missing = useProject((p) => withoutCamera(p, moments).length > 0);
  // The recording changes with the moment on screen, the frame only when somebody looks at another one.
  const [byHand, setByHand] = useState('');
  const look = turned({ ...CAMERA_SCREEN, ...recipe.camera }, ASPECTS[recipe.aspect]!);
  const set = (camera: Partial<Shared>, live = false) => {
    const edit = { name: 'set_clip_settings' as const, input: { recipe: { camera: { side: look.side, share: look.share, screen: look.screen, ...camera } } } };
    if (live) liveEdit('camera share', [edit]);
    else run(edit.name, edit.input);
  };
  const mark = (inset: Area) => liveEdit(`camera ${asset.id}`, [{ name: 'set_asset', input: { assetIds: [asset.id], inset } }]);
  const takeOff = () => {
    setByHand('');
    if (asset.inset) run('set_asset', { assetIds: [asset.id], inset: null });
    useSearching.setState((s) => ({ missed: [...s.missed, asset.id] }));
  };

  if (busy) return <div className={css.people}><ScanSearch size={15} /><p>Looking for the camera picture</p><Progress value={null} tone="ai" /></div>;
  const none = missed.includes(asset.id);
  return (
    <>
      {asset.inset || byHand === asset.id ? (
        <>
          <AreaPicker asset={asset} at={at} what="the camera picture" value={asset.inset ?? CORNER} onChange={mark} onDone={endLive} />
          <div className={css.choice}>
            <p className={css.note}>{asset.inset ? 'The box belongs around the camera picture, inside its border.' : 'Put the box around the camera picture, inside its border.'}</p>
            <Button size="sm" title="Takes the box off this recording" onClick={takeOff}>There is none</Button>
          </div>
        </>
      ) : (
        <div className={css.people}>
          <ScanSearch size={15} />
          <p>{none ? 'No small camera picture was found here. Mark it yourself, or choose another framing.' : 'This needs to know where the camera picture is in the recording. It runs on this computer and is free.'}</p>
          <span>
            {!none && <Button size="sm" onClick={() => void lookForCamera(moments)}>Find it</Button>}
            <Button size="sm" variant={none ? 'secondary' : 'ghost'} onClick={() => setByHand(asset.id)}>Mark it myself</Button>
          </span>
        </div>
      )}
      {asset.inset && missing && !none && <Button size="sm" onClick={() => void lookForCamera(moments)}>Find it in the other recordings</Button>}
      <div className={css.choice}>
        <span>Camera</span>
        <Segmented label="Where the camera goes" value={look.side} onChange={(side) => set({ side })} options={(recipe.aspect === '16:9' ? ['left', 'right'] as const : ['top', 'bottom'] as const).map((side) => ({ value: side, label: SIDES[side] }))} />
      </div>
      <div className={css.slider}>
        <span>Its size</span>
        <SliderNumber label="Size of the camera" min={20} max={70} step={1} digits={0} unit="%" value={Math.round(look.share * 100)} disabled={look.screen === 'whole'} onChange={(value) => set({ share: value / 100 }, true)} onDone={endLive} />
      </div>
      <div className={css.choice}>
        <span>Screen</span>
        <Segmented label="How the screen is shown" value={look.screen} onChange={(screen) => set({ screen })} options={[{ value: 'fill', label: 'Fill', title: 'Fills its part, and the sides are cut off' }, { value: 'whole', label: 'All of it', title: 'Shows the whole screen, smaller' }]} />
      </div>
    </>
  );
}
