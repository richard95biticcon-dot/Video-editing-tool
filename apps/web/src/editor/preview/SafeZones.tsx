import { areaFor, placeName, runsAsAd } from '@cutroom/core';
import { useProject, useSequence } from '../../state/project';
import { useView } from '../../state/view';
import { seenAs, useLookAt } from './lookAt';
import css from './preview.module.css';

/** What the apps draw over the picture. */
export function SafeZones() {
  const project = useProject((p) => p);
  const open = useSequence((s) => s);
  const look = useLookAt();
  // While something is dragged they come up by themselves, and then it counts where the video runs.
  const seq = useView((s) => s.safeZones) ? seenAs(open, look) : open;
  const area = areaFor(project, seq);
  if (!area) return null;
  const [only, more] = area.placements;
  const [top, bottom, left, right] = [area.top, area.bottom, area.left, area.right].map((n) => `${n * 100}%`);
  return (
    <div className={css.zones}>
      <i style={{ top: 0, left: 0, right: 0, height: top }} />
      <i style={{ bottom: 0, left: 0, right: 0, height: bottom }} />
      <i style={{ top, bottom, left: 0, width: left }} />
      <i style={{ top, bottom, right: 0, width: right }} />
      <span>
        {!only ? 'No app covers this shape. Some screens cut the edge off.' : `Covered by ${more ? 'the apps' : placeName(only)}${runsAsAd(project, seq) ? ' when it runs as an ad' : only.posts ? ' as a normal post' : ''}`}
      </span>
    </div>
  );
}
