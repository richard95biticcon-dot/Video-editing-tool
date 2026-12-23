/** What sets a timeline apart from the one here that it is another cut of, before it is opened: mostly it was in another program and comes back. */
import { clockTime, exactFps, type Difference, type Project } from '@cutroom/core';
import { useMemo, useState } from 'react';
import { plural } from '../lib/format';
import { Button } from '../ui';
import css from './foreign.module.css';
import { anotherCut, type Made } from './outcome';

/** Rows that are shown at first. */
const FEW = 5;
const hasPlace = ({ kind }: Difference): boolean => kind !== 'frame' && kind !== 'track';

export function Different({ project, made }: { project: Project; made: Made }) {
  const found = useMemo(() => anotherCut(project, made), [project, made]);
  const [all, setAll] = useState(false);
  if (!found) return null;
  const { of: { name }, seq, differences } = found;
  const fps = exactFps(seq.fps);
  return (
    <section>
      <h3>{differences.length ? <>What is different from "{name}"<small>{plural(differences.length, 'change')}</small></> : <>Nothing is different from "{name}"</>}</h3>
      {differences.length > 0 && (
        <ul className={css.lost}>
          {(all ? differences : differences.slice(0, FEW)).map((d) => <li key={d.id}><b>{d.what}</b><span>{d.how}</span>{hasPlace(d) && <small>At {clockTime(d.now.at / fps)}</small>}</li>)}
        </ul>
      )}
      {differences.length > FEW && <Button size="sm" variant="ghost" className={css.all} aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show less' : `Show all ${differences.length.toLocaleString('en')} changes`}</Button>}
      <p className={css.quiet}>What its file cannot hold of "{name}" is not listed.{differences.length > 0 && ' Once it is open, "What changed" shows both side by side.'}</p>
    </section>
  );
}
