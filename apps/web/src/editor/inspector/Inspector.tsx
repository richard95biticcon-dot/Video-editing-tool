import { useEffect, useState } from 'react';
import { cx } from '../../lib/format';
import { useProject, useProjectStore } from '../../state/project';
import { setView } from '../../state/view';
import { useSelectedClips } from '../properties';
import { AnimationSection } from './Animation';
import { CaptionSection, CaptionStyleSection } from './Caption';
import { hasSound, hasSpeed, isMedia } from './clips';
import { ColorSection } from './Color';
import { EffectsSection } from './Effects';
import { CutoutSection, FrameSection } from './Frame';
import css from './inspector.module.css';
import { MotionSection } from './Motion';
import { Searching } from './section';
import { SoundSection } from './Sound';
import { SpeedSection } from './Speed';
import { TextSection } from './Text';

export function Inspector() {
  const clips = useSelectedClips();
  const [query] = useState('');
  const loud = useProject((p) => clips.length > 0 && clips.every((c) => hasSound(p, c)));
  const key = useProjectStore((s) => s.selection.join());
  useEffect(() => () => void setView({ overlay: 'transform' }), [key]);
  const every = (...kinds: string[]) => clips.length > 0 && clips.every((c) => kinds.includes(c.kind));
  const visible = clips.length > 0 && clips.every((c) => c.kind !== 'audio');
  return (
    <div className={css.inspector}>
      <div className={cx(css.scroll, query && css.searching)}>
        <Searching query={query}>
          {every('text') && <TextSection clips={clips} />}
          {every('caption') && <CaptionSection clips={clips} />}
          {every('caption') && <CaptionStyleSection clips={clips} />}
          {visible && <FrameSection clips={clips} open />}
          {clips.length > 0 && clips.every(hasSpeed) && <SpeedSection clips={clips} />}
          {visible && (clips.every((c) => isMedia(c) || c.kind === 'adjustment')) && <ColorSection clips={clips} />}
          {loud && <SoundSection clips={clips} />}
          {visible && <MotionSection clips={clips} />}
          {visible && <EffectsSection clips={clips} />}
          {visible && !every('caption') && <CutoutSection clips={clips} />}
          {clips.length > 0 && <AnimationSection clips={clips} />}
        </Searching>
      </div>
    </div>
  );
}
