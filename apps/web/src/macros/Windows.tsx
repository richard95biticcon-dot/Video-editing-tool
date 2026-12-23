/** The windows for macros: choosing the steps of a new one, all there are with their keys, and what does not suit a clip before one runs. */
import { findClip, needsClips, stepWords, type Problem } from '@cutroom/core';
import { ListRestart, MoreHorizontal, Play, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ClientDot } from '../clients/ClientDot';
import { targets } from '../editor/actions';
import { shownKey } from '../keys/store';
import { plural } from '../lib/format';
import { printCombo } from '../lib/shortcuts';
import { itemEntries, useShelf } from '../shelf';
import { macroDraft } from '../shelf/actions';
import { openWindow } from '../shelf/windows';
import { getProject, getSequence, useProjectStore } from '../state/project';
import { Button, Dialog, Empty, IconButton, Menu, Select, Spinner } from '../ui';
import { actionFor, giveNumber, MACRO_KEYS, onNumber, useMacroKeys, type Macro } from './keys';
import css from './macros.module.css';
import { nameFor, rowsOf, stepsOf, suggested, type Row } from './rows';
import { carryOut, closeMacroWindow, countClips, openMacroWindow, runMacro, useMacroWindow, type Plan } from './run';
import { stepsInLine } from './Steps';

export function MacroWindows() {
  const open = useMacroWindow((s) => s.open);
  // Read once for the keys and the menu of a clip, which cannot wait.
  useShelf('macro');
  if (open?.type === 'problems') return <Problems plan={open.plan} problems={open.tried.problems} some={open.tried.patches.length > 0} />;
  return open?.type === 'make' ? <Make /> : open ? <All /> : null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Before it runs

const clipName = (id: string | undefined): string => (id && findClip(getSequence(), id)?.clip.name) || 'a clip';

/** What goes wrong in the same way is said once, with every clip it is about. */
function byReason(problems: readonly Problem[]): { key: string; step: string; why: string; clips: string[] }[] {
  const found = new Map<string, { key: string; step: string; why: string; clips: string[] }>();
  for (const { step, why, clipId } of problems) {
    const { title, detail } = stepWords(step, getProject().assets);
    const key = `${title} ${detail} ${why}`;
    const line = found.get(key) ?? { key, step: detail ? `${title} (${detail})` : title, why, clips: [] };
    found.set(key, { ...line, clips: clipId ? [...line.clips, clipName(clipId)] : line.clips });
  }
  return [...found.values()];
}
const SHOWN = 4;
const listed = (names: readonly string[]): string => (names.length > SHOWN + 1 ? `${names.slice(0, SHOWN).join(', ')} and ${names.length - SHOWN} more` : names.join(', '));

function Problems({ plan, problems, some }: { plan: Plan; problems: Problem[]; some: boolean }) {
  const all = countClips(plan.clipIds);
  const left = countClips(problems.flatMap((p) => p.clipId ?? []));
  const go = () => {
    closeMacroWindow();
    carryOut(plan, true);
  };
  return (
    <Dialog
      open onClose={closeMacroWindow} width={520} title={some ? 'Not everything can be done here' : 'This cannot be done here'}
      about={`${plan.title}. ${some ? `Nothing has changed yet.${left && all > left ? ` It suits ${all - left} of ${plural(all, 'clip')} completely.` : ''}` : 'Nothing has changed.'}`}
      footer={some ? <><Button onClick={closeMacroWindow}>Cancel</Button><Button variant="primary" onClick={go}>Do the rest</Button></> : <Button onClick={closeMacroWindow}>Close</Button>}
    >
      <ul className={css.problems}>
        {byReason(problems).map(({ key, step, why, clips }) => (
          <li key={key}>
            <b>{step}</b>
            <span>{why}</span>
            {clips.length > 0 && <small title={clips.length > SHOWN + 1 ? clips.join(', ') : undefined}>{listed(clips)}</small>}
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// A new one

function Make() {
  const past = useProjectStore((s) => s.history.past);
  const rows = useMemo(() => rowsOf(past), [past]);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set(suggested(rows)));
  const { steps, why } = useMemo(() => stepsOf(rows, chosen), [rows, chosen]);
  const list = useRef<HTMLOListElement>(null);
  // The newest steps are at the bottom, as in every list of steps that are done one after the other.
  useEffect(() => void list.current?.lastElementChild?.scrollIntoView({ block: 'end' }), []);
  const flip = (key: string) => setChosen((now) => new Set(now.has(key) ? [...now].filter((k) => k !== key) : [...now, key]));
  const good = steps.length > 0 && !why.size;
  const name = () => {
    closeMacroWindow();
    openWindow({ type: 'save', draft: macroDraft(nameFor(steps), { steps }) });
  };
  const missing = why.size ? 'Untick the steps that do not go together' : 'Tick at least one step';
  return (
    <Dialog
      open onClose={closeMacroWindow} width={620} title="Make a macro from your last steps" about="Tick what it should do, on any clip and in any project. The steps run from top to bottom."
      footer={rows.length > 0 &&
        <>
          <span className={css.push}>{good ? `${plural(steps.length, 'step')}${needsClips(steps, 0) ? ', done on the clips that are selected when it runs' : ', done without a clip'}` : null}</span>
          <Button onClick={closeMacroWindow}>Cancel</Button>
          <Button variant="primary" disabled={!good} title={good ? undefined : missing} onClick={name}>Name it…</Button>
        </>
      }
    >
      {rows.length === 0 ? (
        <Empty icon={<ListRestart size={20} />} title="Nothing has been changed yet">Do the steps by hand on one clip, then come back. This list holds what you did since you opened the project.</Empty>
      ) : (
        <ol className={css.choose} ref={list}>
          {rows.map((row, i) => (
            <li key={row.key}>
              {row.within && rows[i - 1]?.within !== row.within && <p>{row.ai && <Sparkles size={12} />} {row.within}</p>}
              <Line row={row} on={chosen.has(row.key)} why={why.get(row.key)} onFlip={() => flip(row.key)} />
            </li>
          ))}
        </ol>
      )}
    </Dialog>
  );
}

function Line({ row, on, why, onFlip }: { row: Row; on: boolean; why: string | undefined; onFlip: () => void }) {
  const reason = row.why ?? why;
  return (
    <label className={css.line} data-off={row.why ? true : undefined} data-inner={row.within ? true : undefined}>
      <input type="checkbox" checked={on} disabled={!!row.why} onChange={onFlip} />
      <span>
        <b>{row.ai && !row.within && <Sparkles size={12} aria-label="Done by the AI" />}{row.title}</b>
        {reason ? <small data-bad={why ? true : undefined}>{reason}</small> : row.detail && <small title={row.detail}>{row.detail}</small>}
      </span>
      <small title={row.on}>{row.on}</small>
    </label>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// All of them

const NONE = 'none';
const printed = (number: number): string => {
  const key = shownKey(actionFor(number));
  return key ? printCombo(key) : `Macro key ${number}`;
};

function All() {
  const macros = useShelf('macro');
  const make = <Button variant="primary" icon={<ListRestart size={14} />} onClick={() => openMacroWindow({ type: 'make' })}>Make one from your last steps…</Button>;
  return (
    <Dialog open onClose={closeMacroWindow} width={720} title="Macros" about="Several edits under one name, done on the clips you have selected and undone as one step. They only edit: nothing in them costs money." footer={macros?.length ? make : undefined}>
      {!macros ? <Spinner /> : macros.length ? (
        <ul className={css.all}>{macros.map((macro) => <One key={macro.id} macro={macro} macros={macros} />)}</ul>
      ) : (
        <Empty icon={<ListRestart size={20} />} title="No macros yet" actions={make}>Do some steps by hand on one clip, for example a colour, a slow zoom and a trim. Then keep them as a macro and run it on any other clip.</Empty>
      )}
    </Dialog>
  );
}

function One({ macro, macros }: { macro: Macro; macros: Macro[] }) {
  const numbers = useMacroKeys((s) => s.numbers);
  const client = useProjectStore((s) => s.client);
  const steps = macro.content?.steps ?? [];
  const words = stepsInLine(steps, macro.assets);
  const nowhere = needsClips(steps, 0) && !targets().length;
  const run = () => {
    closeMacroWindow();
    void runMacro(macro);
  };
  const keys = Array.from({ length: MACRO_KEYS }, (_, i) => {
    const holder = onNumber(macros, i + 1);
    return { value: String(i + 1), label: printed(i + 1), ...(holder && holder !== macro ? { about: `Now on "${holder.name}"` } : {}) };
  });
  return (
    <li>
      <div>
        <b title={macro.name}>{macro.name}{macro.clientId && client && <ClientDot client={client} />}</b>
        <small title={words}>{words}</small>
        {macro.note && <small title={macro.note}>{macro.note}</small>}
      </div>
      <Select className={css.key} label={`Key for ${macro.name}`} value={String(numbers[macro.id] ?? NONE)} options={[{ value: NONE, label: 'No key' }, ...keys]} onChange={(value) => giveNumber(macro.id, value === NONE ? null : Number(value), macros)} />
      <Button size="sm" icon={<Play size={12} />} disabled={nowhere} title={nowhere ? 'Select a clip first, or put the playhead on one.' : undefined} onClick={run}>Run</Button>
      <Menu align="end" trigger={<IconButton size="sm" label={`More for ${macro.name}`} icon={<MoreHorizontal size={14} />} />} entries={() => itemEntries(macro)} />
    </li>
  );
}
