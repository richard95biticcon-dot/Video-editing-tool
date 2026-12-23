/** Where the ads run and in which shapes. It is asked when they are built, and before pictures are made for them. */
import { PLATFORMS } from '@cutroom/core/marketing';
import { Check, ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { run, useProject } from '../../../state/project';
import { Popover } from '../../../ui';
import { leadingShape, shapesFor, shapesOf } from '../craft/plan';
import css from './places.module.css';

export const toggled = <T,>(list: readonly T[], item: T): T[] => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

/** What a picture can be made in, with the shape that is wanted now. */
export const shapeOptions = (now: string): { value: string; label: string }[] => [...new Set(['9:16', '4:5', '1:1', '16:9', now])].map((value) => ({ value, label: value }));

export function Pick({ on, label, onChange, children }: { on: boolean; label: string; onChange: () => void; children: ReactNode }) {
  return <button type="button" role="checkbox" className={css.pick} aria-checked={on} aria-label={label} onClick={onChange}><i>{on && <Check size={11} strokeWidth={3} />}</i>{children}</button>;
}

export function Places() {
  const project = useProject((p) => p);
  const { platforms } = project.ad;
  const aspects = shapesOf(project);
  const runOn = (id: string) => {
    const wanted = toggled(platforms, id);
    if (wanted.length) run('set_ad_settings', { platforms: wanted });
  };
  return (
    <>
      <fieldset className={css.group}>
        <legend>Runs on</legend>
        <div className={css.platforms}>{PLATFORMS.map((p) => <button key={p.id} type="button" aria-pressed={platforms.includes(p.id)} onClick={() => runOn(p.id)}>{p.name}</button>)}</div>
      </fieldset>
      <fieldset className={css.group}>
        <legend>Shapes</legend>
        {shapesFor(platforms).map((s) => (
          <Pick key={s.aspect} on={aspects.includes(s.aspect)} onChange={() => run('set_ad_settings', { aspects: toggled(aspects, s.aspect) as '9:16'[] })} label={s.label}>
            <b>{s.aspect}</b><span>{s.places.length ? s.places.join(', ') : 'None of the chosen platforms needs it'}</span>
          </Pick>
        ))}
      </fieldset>
    </>
  );
}

/** The same behind a button that names the shapes. */
export function PlacesMenu() {
  const project = useProject((p) => p);
  const aspects = shapesOf(project);
  return (
    <Popover width={360} trigger={<button type="button" className={css.shapes} aria-label="Where the ads run, and their shapes"><span>{aspects.join(', ') || 'None yet'}</span><ChevronDown size={13} /></button>}>
      <div className={css.places}>
        <Places />
        <p>{aspects.length > 1 ? `Previews and new pictures are ${leadingShape(project)}, the tallest of these. The other ads show a part of each picture.` : 'Previews and new pictures have this shape.'}</p>
      </div>
    </Popover>
  );
}
