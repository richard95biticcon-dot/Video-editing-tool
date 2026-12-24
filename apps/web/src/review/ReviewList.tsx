/** What the check found, with a way to the spot and a button that puts it right. */
import { CircleCheck, Lightbulb, OctagonX, Sparkles, TriangleAlert, Undo2, X } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { clock, plural } from '../lib/format';
import { showError } from '../state/app';
import { undo, useProjectStore } from '../state/project';
import { Button, IconButton, Popover, Tip } from '../ui';
import { alike, applyFix, applyToOthers, chooseCover, othersWith, showFinding, writeCaptions } from './act';
import { ruleOf, type Finding, type Severity } from './finding';
import css from './review.module.css';
import { NO_CAPTIONS } from './rules/captions';
import { LOST_COVER } from './rules/media';
import { leaveAsItIs, showAgain, useReview } from './useReview';

const ICONS = { blocker: OctagonX, problem: TriangleAlert, tip: Lightbulb };
const MEANING: Record<Severity, string> = { blocker: 'The export cannot work like this', problem: 'People will notice this', tip: 'Worth a look' };

export function SeverityIcon({ severity, size = 14 }: { severity: Severity; size?: number }) {
  const Icon = ICONS[severity];
  return <Icon size={size} className={css.icon} data-severity={severity} aria-label={MEANING[severity]} />;
}

/** The same fault in several places reads better as one entry. */
function grouped(findings: Finding[]): Finding[][] {
  const groups: Finding[][] = [];
  for (const finding of findings) {
    const group = groups.find(([first]) => alike(first!, finding));
    if (group) group.push(finding);
    else groups.push([finding]);
  }
  return groups;
}

const SHOWN = 3;

/** `onJump` is called when the person goes to a spot on the timeline, so a window around the list can close. `runsOn` is the one platform to go by. */
export function ReviewList({ sequenceId, runsOn, onJump }: { sequenceId: string; runsOn?: string | undefined; onJump?: () => void }) {
  const { open, left } = useReview(sequenceId, runsOn);
  const [fixed, setFixed] = useState<{ finding: Finding; entry: number | undefined; others: string[] } | null>(null);
  const newest = useProjectStore((s) => s.history.past.at(-1)?.id);
  const done = (finding: Finding, others: string[]) => setFixed({ finding, others, entry: useProjectStore.getState().history.past.at(-1)?.id });
  const fix = (finding: Finding, everywhere: boolean) => {
    if (applyFix(sequenceId, finding, everywhere, runsOn)) done(finding, othersWith(sequenceId, finding, runsOn));
  };
  return (
    <div className={css.list}>
      {fixed && fixed.entry === newest && (
        <div className={css.fixed} role="status">
          <CircleCheck size={14} />
          <span>Done: {fixed.finding.fix!.label}</span>
          {fixed.others.length > 0 && (
            <Button size="sm" onClick={() => { if (applyToOthers(fixed.others, fixed.finding, runsOn)) done(fixed.finding, []); }}>Also in {plural(fixed.others.length, 'other version')}</Button>
          )}
          <Button size="sm" variant="ghost" icon={<Undo2 size={13} />} onClick={undo}>Undo</Button>
        </div>
      )}
      {!open.length && (
        <div className={css.clean}>
          <CircleCheck size={18} />
          <div>
            <strong>Nothing to fix</strong>
            <p>Media, picture, text, sound, opening, platforms, claims and rights were checked. The check cannot see the pictures themselves, so watch the video once before it goes out.</p>
          </div>
        </div>
      )}
      {grouped(open).map((group) => (
        <Group key={group[0]!.id} group={group} onFix={fix} onLeave={() => leaveAsItIs(sequenceId, group)} onShow={(finding) => { showFinding(sequenceId, finding); onJump?.(); }} onCaptions={() => writeCaptions(sequenceId)} onCover={() => chooseCover(sequenceId)} />
      ))}
      {left > 0 && (
        <button type="button" className={css.more} onClick={() => showAgain(sequenceId)}>{plural(left, 'finding')} left as {left === 1 ? 'it is' : 'they are'}. Show again</button>
      )}
    </div>
  );
}

function Group({ group, onFix, onLeave, onShow, onCaptions, onCover }: { group: Finding[]; onFix: (finding: Finding, everywhere: boolean) => void; onLeave: () => void; onShow: (finding: Finding) => void; onCaptions: () => Promise<unknown>; onCover: () => void }) {
  const [all, setAll] = useState(false);
  const [first] = group as [Finding, ...Finding[]];
  const fixable = group.filter((f) => f.fix);
  return (
    <section className={css.group}>
      <div className={css.head}>
        <SeverityIcon severity={first.severity} />
        <h4>{first.title}{group.length > 1 && <span>{group.length}</span>}</h4>
        {fixable.length > 1 && <Button size="sm" onClick={() => onFix(fixable[0]!, true)}>Fix all {fixable.length}</Button>}
        {first.severity !== 'blocker' && <IconButton size="sm" label={group.length > 1 ? 'Leave them as they are' : 'Leave it as it is'} icon={<X size={13} />} className={css.leave} onClick={onLeave} />}
      </div>
      <ul>
        {(all ? group : group.slice(0, SHOWN)).map((finding) => (
          <li key={finding.id}>
            {finding.at !== undefined && (
              <Tip label="Go there on the timeline">
                <button type="button" className={css.time} onClick={() => onShow(finding)}>{clock(finding.at)}</button>
              </Tip>
            )}
            <p>{finding.detail}</p>
            {finding.fix ? <Button size="sm" variant={fixable.length > 1 ? 'ghost' : 'secondary'} onClick={() => onFix(finding, false)}>{finding.fix.label}</Button> : ruleOf(finding) === NO_CAPTIONS ? <WriteCaptions onWrite={onCaptions} /> : ruleOf(finding) === LOST_COVER && <Button size="sm" onClick={onCover}>Choose another</Button>}
          </li>
        ))}
      </ul>
      {!all && group.length > SHOWN && <button type="button" className={css.more} onClick={() => setAll(true)}>Show {group.length - SHOWN} more</button>}
    </section>
  );
}

function WriteCaptions({ onWrite }: { onWrite: () => Promise<unknown> }) {
  const [busy, setBusy] = useState(false);
  const write = () => {
    setBusy(true);
    onWrite().catch(showError).finally(() => setBusy(false));
  };
  return <Button size="sm" variant="aiSoft" busy={busy} icon={<Sparkles size={13} />} onClick={write}>Write captions</Button>;
}

const count = (findings: Finding[], severity: Severity): number => findings.filter((f) => f.severity === severity).length;

/** "2 problems, 1 tip" with the icon of the worst. */
export function ReviewSummary({ sequenceId, runsOn }: { sequenceId: string; runsOn?: string | undefined }) {
  const { open } = useReview(sequenceId, runsOn);
  const [blockers, problems, tips] = [count(open, 'blocker'), count(open, 'problem'), count(open, 'tip')];
  const parts = [blockers && `${blockers} to fix first`, problems && plural(problems, 'problem'), tips && plural(tips, 'tip')].filter(Boolean);
  return (
    <span className={css.summary}>
      {open[0] ? <SeverityIcon severity={open[0].severity} /> : <CircleCheck size={14} className={css.ok} />}
      {parts.length ? parts.join(', ') : 'Nothing to fix'}
    </span>
  );
}

/** For cards and toolbars: the summary, or the button that is given, which opens the whole list. */
export function ReviewButton({ sequenceId, button }: { sequenceId: string; button?: ReactElement }) {
  return (
    <Popover align="end" width={440} trigger={button ?? <button type="button" className={css.open} aria-label="What the check found"><ReviewSummary sequenceId={sequenceId} /></button>}>
      <div className={css.popover}><ReviewList sequenceId={sequenceId} /></div>
    </Popover>
  );
}
