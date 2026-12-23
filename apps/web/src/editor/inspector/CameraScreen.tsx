/** For a recording of a screen with a small camera picture in it: shows the two apart, or only one of them. */
import { bothParts, clipEnd, exactFps, findClip, middleOf, pieceShown, sourceTimeAt, type Area, type CameraScreen, type Clip } from '@cutroom/core';
import { useMemo, useState } from 'react';
import { findCamera } from '../../ai/inset';
import { AreaPicker } from '../../kit';
import { showError } from '../../state/app';
import { endLive, getSequence, liveEdit, run, useProject, useSequence } from '../../state/project';
import { currentFrame } from '../../state/transport';
import { Button } from '../../ui';
import { layOutClips, lookOf, PARTS, SECTION, type Part as Shown } from '../cameraScreen';
import { ChoiceRow, plain, SliderRow } from './fields';
import css from './inspector.module.css';
import { Part, Section } from './section';

const SIDES = { top: 'Top', bottom: 'Bottom', left: 'Left', right: 'Right' } as const;
/** Where it is most often, for somebody who marks it by hand. */
const CORNER: Area = { x: 0.74, y: 0.7, width: 0.24, height: 0.27 };

/** The moment at the playhead, or the middle of a clip that is not on screen. */
function momentOf(clip: Clip): number {
  const fps = exactFps(getSequence().fps);
  const at = currentFrame();
  const frame = at >= clip.start && at < clipEnd(clip) ? at : clip.start + clip.duration / 2;
  return Math.max(0, sourceTimeAt(clip, Math.floor(frame) - clip.start, fps));
}

export function CameraScreenSection({ clips }: { clips: Clip[] }) {
  const clip = clips[0]!;
  const asset = useProject((p) => p.assets[clip.assetId ?? '']);
  const wide = useSequence((s) => s.width > s.height);
  const [busy, setBusy] = useState(false);
  const [missed, setMissed] = useState(false);
  const [byHand, setByHand] = useState(false);
  const at = useMemo(() => momentOf(clip), [clip.id, clip.start, clip.duration, clip.sourceIn]);
  if (!asset || asset.width <= asset.height || clips.some((c) => c.assetId !== asset.id)) return null;

  const look = lookOf(clip);
  const part: Shown = look?.show ?? 'recorded';
  const put = (change: Partial<CameraScreen>, live = false) => layOutClips(clips, part, change, live);
  const mark = (inset: Area) => liveEdit(`${SECTION} ${asset.id}`, [{ name: 'set_asset', input: { assetIds: [asset.id], inset } }]);
  const seek = () => {
    setBusy(true);
    findCamera(asset.id).then((found) => setMissed(!found), (error: Error) => error.name === 'AbortError' || showError(error)).finally(() => setBusy(false));
  };
  const takeOff = () => {
    setByHand(false);
    setMissed(true);
    if (asset.inset) run('set_asset', { assetIds: [asset.id], inset: null });
  };
  // The piece of the screen that is cut out can be dragged to what matters.
  const base = bothParts(getSequence(), findClip(getSequence(), clip.id)!).base.clip;
  const cut = look && part !== 'camera' && look.screen === 'fill' ? { what: 'the piece of the screen that is shown', area: pieceShown(base), onMove: (area: Area) => put({ focus: middleOf(area) }, true) } : undefined;

  return (
    <Section id={SECTION} title="Camera and screen" words="facecam webcam stream gaming tutorial picture in picture split reaction" about="For a recording of a screen, a game or a call with a small camera picture in it: shows the two apart" summary={look ? PARTS.find((p) => p.value === part)!.label : undefined}>
      {asset.inset || byHand ? (
        <Part words="mark box camera">
          <AreaPicker asset={asset} at={at} what="the camera picture" value={asset.inset ?? CORNER} onChange={mark} onDone={endLive} other={cut} />
          <p className={css.note}>{cut ? 'The white box is the camera. Drag the dashed one to what matters on the screen.' : 'The box belongs around the camera picture, inside its border.'}</p>
          {!look && <div className={css.actions}><Button size="sm" variant="ghost" title="Takes the box off this recording" onClick={takeOff}>There is none</Button></div>}
        </Part>
      ) : (
        <Part words="mark box find camera">
          <p className={css.note}>{missed ? 'No small camera picture was found. You can mark it yourself.' : 'Works for recordings with a small picture of the person in them. First it has to be known where that is.'}</p>
          <div className={css.actions}>
            <Button size="sm" busy={busy} onClick={seek}>Find the camera picture</Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setByHand(true)}>Mark it myself</Button>
          </div>
        </Part>
      )}
      {asset.inset && (
        <>
          <ChoiceRow label="Show" property={plain<Shown>(part, (value) => layOutClips(clips, value))} options={PARTS.map(({ value, label, menu }) => ({ value, label, title: menu }))} />
          {part === 'both' && <ChoiceRow label="Camera" words="side place" property={plain(look!.side, (side) => put({ side }))} options={(wide ? ['left', 'right'] as const : ['top', 'bottom'] as const).map((side) => ({ value: side, label: SIDES[side] }))} />}
          {part === 'both' && <SliderRow label="Its size" words="camera share" min={0.2} max={0.7} step={0.01} scale={100} unit="%" disabled={look!.screen === 'whole'} property={plain(look!.share, (share) => put({ share }, true))} />}
          {part === 'both' && <ChoiceRow label="Screen" words="fill whole" property={plain(look!.screen, (screen) => put({ screen }))} options={[{ value: 'fill', label: 'Fill', title: 'Fills its part, and the sides are cut off' }, { value: 'whole', label: 'All of it', title: 'Shows the whole screen, smaller' }]} />}
        </>
      )}
    </Section>
  );
}
