/** The controls of the open cut, above those of the player. */
import { exactFps, type Project } from '@cutroom/core';
import { FastForward, Play, Rewind, ScissorsLineDashed, SkipBack, SkipForward } from 'lucide-react';
import { shownKey } from '../../keys/store';
import { plural } from '../../lib/format';
import { printCombo } from '../../lib/shortcuts';
import { useProject } from '../../state/project';
import { Button, IconButton, Segmented, Tip } from '../../ui';
import type { Cut } from '../panels/transitions/cuts';
import { cutAt, leadAt, sidesOf, type Side } from './cut';
import { bringTogether, closeTrim, putHere, runOn, setSide, stepCut, trimBy, useTrim, watchCut, type OfCut } from './store';
import css from './trim.module.css';

const SIDES: { value: Side; label: string; title: string }[] = [
  { value: 'before', label: 'Before', title: 'Trim only the clip before the cut' },
  { value: 'both', label: 'Both', title: 'Trim both: the cut moves and the length stays' },
  { value: 'after', label: 'After', title: 'Trim only the clip after the cut' },
];
const ALONE = {
  video: { label: 'Picture only', title: 'Move the cut of the picture alone. The sound stays where it is (J and L cuts)' },
  audio: { label: 'Sound only', title: 'Move the cut of the sound alone. The picture stays where it is (J and L cuts)' },
};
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
  const about = <T,>(tell: (project: Project, cut: Cut) => T) => (project: Project): T | null => {
    const cut = cutAt(project.sequences[project.activeSequenceId]!, subject);
    return cut && tell(project, cut);
  };
  // In words, because a list would be a new one every time.
  const sides = (useProject(about((project, cut) => sidesOf(project, cut).join())) ?? '').split(',');
  const kind = useProject(about((_, cut) => cut.track.kind)) ?? 'video';
  const options = SIDES.map((s) => (sides.includes(s.value) ? s : { ...s, disabled: true, title: `There is no clip ${sides.includes('before') ? 'after' : 'before'} this cut` }));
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
      <Segmented label="What is trimmed" value={subject.side} onChange={setSide} options={sides.includes('alone') ? [...options, { value: 'alone', ...ALONE[kind] }] : options} />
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
      <Lead subject={subject} hint={(back && on && here && `${printCombo(back)} and ${printCombo(on)} let a clip run, ${printCombo(here)} puts the cut there`) || ''} />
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

/** How far picture and sound change apart from one another here. While they do not there is room for a hint about the keys. */
function Lead({ subject, hint }: { subject: OfCut; hint: string }) {
  const lead = useProject((project) => {
    const cut = cutAt(project.sequences[project.activeSequenceId]!, subject);
    return cut ? leadAt(project, cut) : 0;
  });
  const fps = useProject((project) => exactFps(project.sequences[project.activeSequenceId]!.fps));
  if (!lead) return <p>{hint}</p>;
  const [frames, long] = [Math.abs(lead), Math.abs(lead) >= 2 * fps];
  const length = long ? `${(frames / fps).toFixed(1)} s` : plural(frames, 'frame');
  return (
    <div className={css.lead}>
      <span title={lead > 0 ? `The next shot is heard ${length} before it is seen` : `The shot before is still heard ${length} after the cut`}>{lead > 0 ? 'J' : 'L'} cut, {length}</span>
      <Button size="sm" variant="ghost" title="Picture and sound change at the same moment again" onClick={bringTogether}>Bring together</Button>
    </div>
  );
}
