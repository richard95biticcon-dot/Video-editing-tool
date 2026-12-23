import { useView } from '../state/view';
import css from './films.module.css';
import { pixelsNow } from './maker';
import { stretchesOf, type Pace } from './pace';
import { useFilms, useTried } from './state';

const SAYS: Record<Pace, string> = {
  ready: 'Plays smoothly: this section was drawn ahead.',
  light: 'Plays smoothly by itself.',
  heavy: 'Would stutter.',
  unknown: 'Not known yet whether this section plays smoothly.',
  stuck: 'May stutter. It cannot be drawn ahead, because something in it is missing or cannot be read.',
};
/** What becomes of it, when it is left to the app and when somebody has to ask for it. */
const NEXT: Partial<Record<Pace, [alone: string, asked: string]>> = {
  heavy: ['It is drawn ahead once nothing has been touched for a few seconds, or at once with View > Draw heavy sections now.', 'View > Draw heavy sections now draws it ahead.'],
  unknown: ['That is tried once nothing has been touched for a few seconds, or at once with View > Draw heavy sections now.', 'View > Draw heavy sections now finds out.'],
};

/** Under the ruler: which sections play from a film, which ones play by themselves, and which ones would stutter. Only what lies between two places of the timeline, in pixels. */
export function FilmLine({ from, width, ppf }: { from: number; width: number; ppf: number }) {
  const { sections, ready, stuck, drawing } = useFilms();
  const { tried } = useTried();
  const asked = useView((s) => (s.drawAhead ? 0 : 1));
  const inSight = sections.filter((s) => s.to * ppf > from && s.from * ppf < from + width);
  const drawn = drawing && inSight.find((s) => s.key === drawing.key);
  return (
    <div className={css.line}>
      {stretchesOf(inSight, { ready, stuck, tried }, pixelsNow()).map((s) => (
        <i key={s.from} data-pace={s.pace} title={[SAYS[s.pace], NEXT[s.pace]?.[asked]].filter(Boolean).join(' ')} style={{ left: s.from * ppf, width: (s.to - s.from) * ppf }} />
      ))}
      {drawn && <i data-pace="ready" title="This section is being drawn ahead." style={{ left: drawn.from * ppf, width: (drawn.to - drawn.from) * ppf * drawing.share }} />}
    </div>
  );
}
