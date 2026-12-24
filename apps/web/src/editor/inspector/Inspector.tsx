/** The panel on the right: every setting of what is selected, or of the open sequence when nothing is. */
import type { Clip } from '@cutroom/core';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cx } from '../../lib/format';
import { useProject, useProjectStore } from '../../state/project';
import { setView } from '../../state/view';
import { CamerasSection } from '../cameras/CamerasSection';
import type { Meant } from '../pairs';
import { useMeant } from '../properties';
import { AnimationSection } from './Animation';
import { CameraScreenSection } from './CameraScreen';
import { CaptionSection, CaptionStyleSection } from './Caption';
import { hasSpeed, isMedia } from './clips';
import { ColorSection, isGraded } from './Color';
import { CutHead, CutPanel, MarkerHead, MarkerPanel } from './CutPanel';
import { EffectsSection } from './Effects';
import { CutoutSection, FrameSection } from './Frame';
import { GraphicSection } from './Graphic';
import { ClipHead } from './Head';
import css from './inspector.module.css';
import { MotionSection } from './Motion';
import { SceneSection } from './Scene';
import { Searching } from './section';
import { RepairSection } from './PictureRepair';
import { SeeingSection } from './Seeing';
import { SequenceHead, SequencePanel } from './SequencePanel';
import { CardSection, ShapeSection } from './Shape';
import { SoundSection } from './Sound';
import { SourceSection } from './Source';
import { SpeedSection } from './Speed';
import { SplitScreenSection } from './SplitScreen';
import { TakesSection } from './Takes';
import { GroupText, TextSection } from './Text';
import { AiSection } from './WithAi';

export function Inspector() {
  const { clips, heard } = useMeant();
  const focus = useProjectStore((s) => (s.selection.length ? null : s.focus));
  const selected = useProjectStore((s) => s.selection.join());
  const [query, setQuery] = useState<string | null>(null);
  // Cropping and masking on the picture are about one clip, so they end when another one is picked.
  useEffect(() => () => void setView({ overlay: 'transform' }), [selected]);

  const finding = { query, onQuery: setQuery };
  const reading = useReading(clips.length ? 'clips' : (focus?.type ?? 'sequence'), selected);
  const [head, body] = clips.length
    ? [<ClipHead clips={clips} heard={heard} {...finding} />, <ClipSections clips={clips} heard={heard} />]
    : focus?.type === 'transition'
      ? [<CutHead clipId={focus.clipId} where={focus.where} {...finding} />, <CutPanel clipId={focus.clipId} where={focus.where} />]
      : focus?.type === 'marker'
        ? [<MarkerHead id={focus.id} {...finding} />, <MarkerPanel key={focus.id} id={focus.id} />]
        : [<SequenceHead {...finding} />, <SequencePanel />];
  return (
    <div className={css.inspector} data-inspector>
      {head}
      <div className={cx(css.scroll, query?.trim() && css.searching)} {...reading}>
        <Searching query={query ?? ''}>{body}</Searching>
        <p className={css.nothing}>There is no setting called "{query}" here.</p>
      </div>
    </div>
  );
}

/** The section somebody is at stays where it is when they pick the next clip, whatever stands above it there. */
function useReading(what: string, selected: string) {
  const ref = useRef<HTMLDivElement>(null);
  const places = useRef(new Map<string, { fold: string; top: number }>());
  const topOf = (element: Element) => element.getBoundingClientRect().top - ref.current!.getBoundingClientRect().top;
  useLayoutEffect(() => {
    const place = places.current.get(what);
    const section = place && ref.current!.querySelector(`[data-fold="${place.fold}"]`);
    if (section) ref.current!.scrollTop += topOf(section) - place.top;
  }, [what, selected]);
  const onScroll = () => {
    const first = [...ref.current!.querySelectorAll<HTMLElement>('[data-fold]')].find((section) => topOf(section) + section.offsetHeight > 4);
    if (first) places.current.set(what, { fold: first.dataset.fold!, top: topOf(first) });
  };
  return { ref, onScroll };
}

/** What the selected clips have in common, the settings people reach for first at the top. */
function ClipSections({ clips, heard }: Meant) {
  const first = useProjectStore((s) => s.selection[0]);
  const all = (...kinds: Clip['kind'][]) => clips.every((c) => kinds.includes(c.kind));
  const visible = clips.every((c) => c.kind !== 'audio');
  const footage = clips.every(isMedia);
  const titles = clips.filter((c) => c.text);
  const nested = useProject((p) => (clips.length === 1 ? p.sequences[clips[0]!.sequenceId ?? ''] : undefined));
  const scene = nested?.scene && nested;
  const drawn = !!scene || all('text') || all('shape') || all('card') || all('solid') || all('caption');
  // In the first two something can be followed, the others can be stuck to it.
  const seen = all('video', 'image') || all('text', 'shape', 'card', 'image', 'sequence');
  const sounds = heard.flat();
  // Somebody who clicks on the sound of a shot is here for its sound.
  const listening = visible && sounds.some((c) => c.id === first) && !clips.some((c) => c.id === first);
  const sound = heard.every((h) => h.length) && <SoundSection clips={sounds} open={listening || !visible} />;
  return (
    <>
      <AiSection clips={clips} />
      {listening && sound}
      {clips.length === 1 && clips[0]!.kind !== 'sequence' && <TakesSection clip={clips[0]!} />}
      {all('video') && <CamerasSection clips={clips} />}
      {all('text') ? <TextSection clips={clips} /> : titles.length > 0 && <GroupText clips={titles} />}
      {all('caption') && <><CaptionSection clips={clips} /><CaptionStyleSection clips={clips} /></>}
      {all('shape') && <ShapeSection clips={clips} />}
      {all('card') && <GraphicSection clips={clips} />}
      {scene && <SceneSection key={clips[0]!.id} clip={clips[0]!} scene={scene} />}
      {all('solid') && <CardSection clips={clips} />}
      {all('adjustment') && <ColorSection clips={clips} open />}
      {footage && <SplitScreenSection clips={clips} />}
      {visible && <FrameSection clips={clips} open={!drawn && !all('adjustment')} />}
      {!listening && sound}
      {all('video') && <CameraScreenSection key={clips[0]!.assetId} clips={clips} />}
      {clips.every(hasSpeed) && <SpeedSection clips={clips} />}
      {(footage || (visible && !all('adjustment') && clips.some(isGraded))) && <ColorSection clips={clips} />}
      {all('video') && <RepairSection clips={clips} />}
      {visible && <MotionSection clips={clips} />}
      {seen && <SeeingSection clips={clips} />}
      {visible && <EffectsSection clips={clips} />}
      {visible && !all('caption') && <CutoutSection clips={clips} />}
      <AnimationSection clips={clips} />
      {clips.length === 1 && <SourceSection clip={clips[0]!} />}
    </>
  );
}
