import { useEffect, useState } from 'react';
import { setView } from '../../state/view';
import { useSelectedClips } from '../properties';
import { CutoutSection, FrameSection } from './Frame';
import css from './inspector.module.css';
import { Searching } from './section';
import { cx } from '../../lib/format';

export function Inspector() {
  const clips = useSelectedClips();
  const [query] = useState('');
  const key = clips.map((c) => c.id).join();
  useEffect(() => () => void setView({ overlay: 'transform' }), [key]);
  return (
    <div className={css.inspector}>
      <div className={cx(css.scroll, query && css.searching)}>
        <Searching query={query}>
          {clips.length > 0 && <FrameSection clips={clips} open />}
          {clips.length > 0 && <CutoutSection clips={clips} />}
        </Searching>
      </div>
    </div>
  );
}
