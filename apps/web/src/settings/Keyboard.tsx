/** Which key does what: a ready-made set, and a person's own changes on top of it. */
import { CircleAlert, ExternalLink, FolderOpen, Info, MoreHorizontal, Plus, RotateCcw, Save, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { ACTIONS, type KeyAction } from '../keys/catalog';
import { foundBy } from '../keys/find';
import { assign, clashes, keptByBrowser, putBack, readKeys, STANDARD, startFrom, suits, writeKeys, type KeyChoice } from '../keys/keymap';
import { KEY_SETS } from '../keys/sets';
import { currentKeys, recording, useKeyChoice } from '../keys/store';
import { plural } from '../lib/format';
import { mac } from '../lib/platform';
import { comboOf, printCombo } from '../lib/shortcuts';
import { showError, toast } from '../state/app';
import { pickFiles } from '../state/uploads';
import { Button, IconButton, Input, Menu, Select, Toggle } from '../ui';
import css from './keyboard.module.css';
import { inWords } from './words';

const NAMES = new Map([['standard', 'Standard'], ...KEY_SETS.map((s) => [s.id, s.name] as const)]);
const SETS = [{ value: 'standard', label: 'Standard', about: 'What this app comes with' }, ...KEY_SETS.map((s) => ({ value: s.id, label: s.name }))];

function change(next: KeyChoice, said?: string, detail?: string): void {
  const before = useKeyChoice.getState();
  useKeyChoice.setState(next, true);
  if (said) toast(said, { tone: 'ok', ...(detail ? { detail } : {}), action: { label: 'Undo', run: () => useKeyChoice.setState(before, true) } });
}

function saveFile(): void {
  const choice = useKeyChoice.getState();
  const url = URL.createObjectURL(new Blob([writeKeys(choice)], { type: 'application/json' }));
  Object.assign(document.createElement('a'), { href: url, download: 'Keyboard.json' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function openFile(): Promise<void> {
  const [picked] = await pickFiles({ multiple: false, accept: '.json,application/json' });
  if (!picked) return;
  try {
    const { choice, unknown } = readKeys(await picked.file.text(), mac);
    const own = Object.keys(choice.own).length;
    change(choice, `The keys are now those of ${picked.file.name}.`, `${NAMES.get(choice.set)!}${own ? `, with ${plural(own, 'change')}` : ''}.${unknown ? ` ${plural(unknown, 'function')} in it ${unknown === 1 ? 'is' : 'are'} not in this version and ${unknown === 1 ? 'was' : 'were'} left out.` : ''}`);
  } catch (error) {
    showError(error);
  }
}

export function Keyboard() {
  const choice = useKeyChoice();
  const map = currentKeys(choice);
  const [query, setQuery] = useState('');
  const [mine, setMine] = useState(false);
  const [asked, setAsked] = useState<Asked | null>(null);
  const changed = Object.keys(choice.own).length;
  const found = ACTIONS.filter((a) => (!mine || choice.own[a.id]) && foundBy(query, a, map));
  const source = KEY_SETS.find((s) => s.id === choice.set)?.source;
  return (
    <div className={css.page}>
      <section>
        <h4>Keys</h4>
        <p>Start with the keys you know, then change any of them. They belong to you and not to a project, and are kept in this browser.</p>
        <div className={css.set}>
          <Select label="Ready-made keys" value={choice.set} options={SETS} onChange={(set) => {
            setAsked(null);
            change(startFrom(choice, set, mac), `The keys are now ${set === 'standard' ? 'the standard ones' : `those of ${NAMES.get(set)!}`}.`, changed ? 'Your own changes stay on top.' : undefined);
          }} />
          {source && <a href={source} target="_blank" rel="noreferrer">The maker's own list <ExternalLink size={12} /></a>}
          <span />
          <Menu align="end" trigger={<IconButton label="Save, open or put back" icon={<MoreHorizontal size={16} />} />} entries={[
            { label: 'Save as a file', icon: <Save size={14} />, run: saveFile },
            { label: 'Open a file…', icon: <FolderOpen size={14} />, run: () => void openFile() },
            'line',
            { label: 'Take back all of your changes', icon: <RotateCcw size={14} />, disabled: !changed, why: 'You have not changed a key', run: () => change({ set: choice.set, own: {} }, 'Your changes are gone.') },
            { label: 'Back to the standard keys', icon: <RotateCcw size={14} />, disabled: choice.set === 'standard' && !changed, why: 'These are the standard keys', run: () => change(STANDARD, 'The keys are the standard ones again.') },
          ]} />
        </div>
        {source && <p className={css.note}>What {NAMES.get(choice.set)} has no key for keeps its standard key, as long as that one is free.</p>}
      </section>
      <div className={css.find}>
        <Input large placeholder="Find a function or a key" aria-label="Find a function or a key" value={query} onChange={(e) => setQuery(e.target.value)} />
        <Toggle label={`Only my changes${changed ? ` (${changed})` : ''}`} checked={mine} onChange={setMine} />
      </div>
      {[...new Set(found.map((a) => a.group))].map((group) => (
        <section key={group}>
          <h5>{group}</h5>
          <ul>{found.filter((a) => a.group === group).map((a) => <Line key={a.id} action={a} choice={choice} asked={asked?.id === a.id ? asked : null} onAsk={setAsked} />)}</ul>
        </section>
      ))}
      {!found.length && <p className={css.none}>{mine && !changed ? 'You have not changed a key yet. Click one to change it.' : `Nothing here matches "${query}".`}</p>}
    </div>
  );
}

/** One function that waits for a key. */
interface Asked {
  id: string;
  /** The key it replaces. Null adds another one. */
  old: string | null;
  /** Pressed, and already taken by something else. */
  taken?: string;
  /** Why the last one cannot be used. */
  trouble?: string;
}

function Line({ action, choice, asked, onAsk }: { action: KeyAction; choice: KeyChoice; asked: Asked | null; onAsk: (next: Asked | null) => void }) {
  const { id, label, fixed } = action;
  const map = currentKeys(choice);
  const keys = map.get(id)!;
  const waiting = asked && !asked.taken;
  const give = (key: string) => {
    change(assign(choice, id, asked!.old ? keys.map((k) => (k === asked!.old ? key : k)) : [...keys, key], mac));
    onAsk(null);
  };
  useEffect(() => {
    if (!waiting) return;
    return record((key) => {
      if (key === null || key === asked.old) return onAsk(null);
      const others = clashes(map, id, key);
      const trouble = refuse(action, key, others);
      if (trouble) onAsk({ ...asked, trouble });
      else if (others.length) onAsk({ id, old: asked.old, taken: key });
      else give(key);
    });
  });
  const press = <button type="button" className={css.wait} autoFocus onClick={() => onAsk(null)}>Press a key</button>;
  return (
    <li data-own={choice.own[id] ? true : undefined} data-waiting={waiting ? true : undefined}>
      <span>{label}</span>
      <span className={css.keys}>
        {fixed ? keys.map((key) => <kbd key={key} title="Lists and text fields work the same everywhere, so this one stays">{printCombo(key)}</kbd>) : (
          <>
            {keys.map((key) => (waiting && asked.old === key ? <span key={key}>{press}</span> : (
              <span key={key} className={css.key}>
                <button type="button" title="Click to change it" aria-label={`Change ${printCombo(key)} for: ${label}`} onClick={() => onAsk({ id, old: key })}>{printCombo(key)}</button>
                <button type="button" title="Take this key away" aria-label={`Take ${printCombo(key)} away from: ${label}`} onClick={() => {
                  change(assign(choice, id, keys.filter((k) => k !== key), mac));
                  onAsk(null);
                }}><X size={11} /></button>
              </span>
            )))}
            {waiting && asked.old === null ? press : keys.length ? <IconButton size="sm" label="Add another key" icon={<Plus size={13} />} aria-label={`Add another key for: ${label}`} onClick={() => onAsk({ id, old: null })} /> : <button type="button" className={css.empty} aria-label={`Set a key for: ${label}`} onClick={() => onAsk({ id, old: null })}>Set a key</button>}
            {choice.own[id] && <IconButton size="sm" label="Take back my change" icon={<RotateCcw size={12} />} aria-label={`Take back my change of: ${label}`} onClick={() => {
              change(putBack(choice, id, mac));
              onAsk(null);
            }} />}
          </>
        )}
      </span>
      {asked && (asked.taken ? (
        <Note warn>
          {printCombo(asked.taken)} is taken by {taken(clashes(map, id, asked.taken), choice, asked.taken)}
          <Button size="sm" variant="primary" autoFocus onClick={() => give(asked.taken!)}>Use it here</Button>
          <Button size="sm" variant="ghost" onClick={() => onAsk(null)}>Leave it</Button>
        </Note>
      ) : <Note warn={Boolean(asked.trouble)}>{asked.trouble ?? 'Press the keys together.'} Esc leaves it as it is.</Note>)}
      {!asked && !fixed && keys.length > 0 && keys.every((key) => keptByBrowser(key, mac)) && <Note>A browser tab keeps {printCombo(keys[0]!)} for itself. Add a second key, or press this one in a window without tabs.</Note>}
    </li>
  );
}

const Note = ({ warn, children }: { warn?: boolean; children: ReactNode }) => <p role="status" data-warn={warn || undefined}>{warn ? <CircleAlert size={13} /> : <Info size={13} />}<span>{children}</span></p>;

/** Why a key cannot be used at all, in words. */
function refuse(action: KeyAction, key: string, others: KeyAction[]): string | null {
  if (/(^|\+)tab$/.test(key)) return 'Tab goes from one button to the next and stays that way. Press another one.';
  if (!suits(action, key)) return `This also works while you type, so it needs ${mac ? '⌘, ⌃ or ⌥' : 'Ctrl or Alt'} with it, or an F key.`;
  const kept = others.find((other) => other.fixed);
  return kept ? `${printCombo(key)} belongs to lists and text fields. Press another one.` : null;
}

function taken(others: KeyAction[], choice: KeyChoice, key: string): string {
  const map = currentKeys(choice);
  const names = others.map((other) => `"${other.label}"${map.get(other.id)!.every((k) => k === key) ? ', which would have no key then' : ''}`);
  return `${inWords(names)}.`;
}

/** Waits for a key and lets it reach nothing else. Null means that the person thought better of it. */
function record(onKey: (key: string | null) => void): () => void {
  const quiet = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  const press = (event: KeyboardEvent) => {
    quiet(event);
    if (event.repeat || event.isComposing || /^(control|shift|alt|altgraph|meta|os|capslock|fn|dead|process|unidentified)$/i.test(event.key)) return;
    // Letting go of the space bar would press the button that has the focus by then.
    window.addEventListener('keyup', quiet, { capture: true, once: true });
    const key = comboOf(event);
    onKey(key === 'esc' ? null : key);
  };
  const elsewhere = (event: PointerEvent) => {
    if (!(event.target as Element).closest('[data-waiting]')) onKey(null);
  };
  recording.on = true;
  window.addEventListener('keydown', press, true);
  window.addEventListener('pointerdown', elsewhere, true);
  return () => {
    recording.on = false;
    window.removeEventListener('keydown', press, true);
    window.removeEventListener('pointerdown', elsewhere, true);
  };
}
