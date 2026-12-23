/** The controls of the open cut, above those of the player. */
import { FastForward, Play, Rewind, ScissorsLineDashed, SkipBack, SkipForward } from 'lucide-react';
import { shownKey } from '../../keys/store';
import { printCombo } from '../../lib/shortcuts';
import { useSequence } from '../../state/project';
import { Button, IconButton, Segmented, Tip } from '../../ui';
import { cutAt, sidesOf, type Side } from './cut';
import { closeTrim, putHere, runOn, setSide, stepCut, trimBy, useTrim, watchCut, type OfCut } from './store';
import css from './trim.module.css';

const SIDES: { value: Side; label: string; title: string }[] = [
  { value: 'before', label: 'Before', title: 'Trim only the clip before the cut' },
  { value: 'both', label: 'Both', title: 'Trim both: the cut moves and the length stays' },
  { value: 'after', label: 'After', title: 'Trim only the clip after the cut' },
];
const STEPS = [
  { by: -5, label: 'Five frames earlier', key: 'trim.back-five' },
  { by: -1, label: 'One frame earlier', key: 'trim.back' },
  { by: 1, label: 'One frame later', key: 'trim.on' },
  { by: 5, label: 'Five frames later', key: 'trim.on-five' },
];

export function TrimBar() {
  const subject = useTrim((s) => s.open?.subject);
  return subject ? <Bar subject={subject} /> : null;
}

function Bar({ subject }: { subject: OfCut }) {
  const playing = useTrim((s) => s.playing);
  // In words, because a list would be a new one every time.
  const sides = useSequence((seq) => {
    const cut = cutAt(seq, subject);
    return cut ? sidesOf(cut).join() : '';
  }).split(',');
  const running = playing === 'before' || playing === 'after';
  const [back, on, here] = ['trim.run-back', 'trim.run-on', 'trim.here'].map((id) => shownKey(id));
  return (
    <div
      className={css.bar}
      role="toolbar"
      aria-label="Trim this cut"
      onClick={(e) => {
        // The arrows are for the cut, not for walking along the buttons somebody clicked on.
        if (e.detail > 0) (document.activeElement as HTMLElement | null)?.blur();
      }}
    >
      <Segmented label="What is trimmed" value={subject.side} onChange={setSide} options={SIDES.map((s) => (sides.includes(s.value) ? s : { ...s, disabled: true, title: `There is no clip ${subject.side === 'before' ? 'after' : 'before'} this cut` }))} />
      <div className={css.steps}>
        {STEPS.map(({ by, label, key }) => (
          <Tip key={by} label={label} shortcut={key} side="top">
            <Button size="sm" variant="ghost" aria-label={label} onClick={() => trimBy(by)}>{by > 0 ? `+${by}` : `−${-by}`}</Button>
          </Tip>
        ))}
      </div>
      <div>
        <IconButton size="sm" side="top" label="Let the clip run backwards" shortcut="trim.run-back" icon={<Rewind size={14} />} onClick={() => runOn(-1)} />
        <IconButton size="sm" side="top" label={running ? 'Put the cut here' : 'Put the cut where a running clip is now'} shortcut="trim.here" icon={<ScissorsLineDashed size={14} />} variant={running ? 'primary' : 'ghost'} disabled={!running} onClick={putHere} />
        <IconButton size="sm" side="top" label="Let the clip run on" shortcut="trim.run-on" icon={<FastForward size={14} />} onClick={() => runOn(1)} />
      </div>
      <IconButton size="sm" side="top" label="Play around the cut" shortcut="trim.around" icon={<Play size={13} />} on={playing === 'around'} onClick={watchCut} />
      <p>{back && on && here && `${printCombo(back)} and ${printCombo(on)} let a clip run, ${printCombo(here)} puts the cut there`}</p>
      <div className={css.cuts}>
        <IconButton size="sm" side="top" label="Previous cut on this track" shortcut="trim.cut-back" icon={<SkipBack size={13} />} onClick={() => stepCut(-1)} />
        <IconButton size="sm" side="top" label="Next cut on this track" shortcut="trim.cut-on" icon={<SkipForward size={13} />} onClick={() => stepCut(1)} />
      </div>
      <Tip label="Back to the whole picture" shortcut="trim.done" side="top">
        <Button size="sm" onClick={closeTrim}>Done</Button>
      </Tip>
    </div>
  );
}
