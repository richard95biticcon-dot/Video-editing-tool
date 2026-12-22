import type { Clip } from '@cutroom/core';
import { plural } from '../../lib/format';
import { useProjectStore } from '../../state/project';
import css from './parts.module.css';

/** Says which clips a click will change. */
export function SubjectLine({ clips }: { clips: Clip[] }) {
  const chosen = useProjectStore((s) => s.selection.length > 0);
  if (!clips.length) return <p className={css.subject}>{chosen ? 'Sound cannot carry these. Select a clip with a picture.' : 'Select a clip, or put the playhead on one.'}</p>;
  return <p className={css.subject}>On <b title={clips[0]!.name}>{clips.length === 1 ? clips[0]!.name : plural(clips.length, 'clip')}</b>{!chosen && ', under the playhead'}</p>;
}
