import { ChevronDown, History, Keyboard, Redo2, Search, Settings, Sparkles, Undo2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { BrandKitDialog, closeBrandKit, useBrandKit } from '../brandkit';
import { ExportDialog } from '../export/ExportDialog';
import { ago, money, plural } from '../lib/format';
import { go, projectPath, type Mode } from '../lib/router';
import { listen } from '../lib/shortcuts';
import { APP_SHORTCUTS } from '../editor/shortcuts';
import { CommandSearch } from '../search/CommandSearch';
import { openSearch } from '../search/store';
import { ProjectMenu } from '../shelf';
import { openSettings, useApp } from '../state/app';
import { redo, run, undo, undoTo, useProject, useProjectStore, type SaveState } from '../state/project';
import { closeExport, openExport, setView, useExport, useView } from '../state/view';
import { Button, IconButton, Popover, Segmented, Tip } from '../ui';
import { JobsButton } from './Jobs';
import { Logo } from './Logo';
import css from './shell.module.css';

const MODES = [
  { value: 'ads', label: 'Ads', title: 'Ads: product, angles, hooks, script, variants' },
  { value: 'clips', label: 'Clips', title: 'Clips: find the best moments of a long video' },
  { value: 'edit', label: 'Edit', title: 'Edit: the full timeline' },
] as const;

export function TopBar({ mode }: { mode: Mode }) {
  const id = useProject((p) => p.id);
  const exporting = useExport();
  const branding = useBrandKit((s) => s.open);
  useEffect(() => listen(APP_SHORTCUTS), []);
  // A window about this project does not stay open for the next one.
  useEffect(() => closeBrandKit, []);
  return (
    <header className={css.bar}>
      <div>
        <Tip label="All projects">
          <button type="button" className={css.home} aria-label="All projects" onClick={() => go('/')}><Logo size={22} /></button>
        </Tip>
        <ProjectName />
        <ProjectMenu className={css.caret} />
        <SaveStatus />
      </div>
      <Segmented<Mode> className={css.modes} label="Where you are working" value={mode} options={MODES} onChange={(next) => go(projectPath(id, next))} />
      <div>
        <UndoButtons />
        <JobsButton />
        <Spend />
        <IconButton label="Find anything the app can do" shortcut="app.search" icon={<Search size={16} />} onClick={openSearch} />
        <IconButton label="Keyboard shortcuts" shortcut="app.keys" icon={<Keyboard size={16} />} onClick={() => useApp.setState({ shortcutsOpen: true })} />
        <IconButton label="Settings" icon={<Settings size={16} />} onClick={() => openSettings('keys')} />
        <CopilotButton mode={mode} />
        <Button variant="primary" icon={<Upload size={14} />} onClick={() => openExport()}>Export</Button>
      </div>
      <ExportDialog {...exporting} onClose={closeExport} />
      <BrandKitDialog open={branding} onClose={closeBrandKit} />
      <CommandSearch mode={mode} />
    </header>
  );
}

function CopilotButton({ mode }: { mode: Mode }) {
  const on = useView((s) => (mode === 'edit' ? s.rightTab === 'copilot' : s.copilotOpen));
  return (
    <Tip label="Ask the AI to edit, write or generate" shortcut="app.ask">
      <button type="button" className={css.copilot} aria-pressed={on} onClick={() => setView(mode === 'edit' ? { rightTab: on ? 'inspector' : 'copilot' } : { copilotOpen: !on })}>
        <Sparkles size={14} /> Copilot
      </button>
    </Tip>
  );
}

function ProjectName() {
  const name = useProject((p) => p.name);
  const [draft, setDraft] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  return (
    <span className={css.name} data-value={draft ?? name}>
      <input
        ref={field}
        aria-label="Project name"
        value={draft ?? name}
        size={1}
        spellCheck={false}
        onFocus={(e) => {
          setDraft(name);
          e.target.select();
        }}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          const next = draft?.trim();
          if (next && next !== name) run('rename_project', { name: next });
          setDraft(null);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setDraft(name);
            requestAnimationFrame(() => field.current?.blur());
          } else if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
    </span>
  );
}

const SAVE: Record<SaveState, string> = { saved: 'Saved', dirty: 'Saving…', saving: 'Saving…', retrying: 'Not saved yet, retrying', conflict: 'Changed in another window' };

function SaveStatus() {
  const save = useProjectStore((s) => s.save);
  return <span className={css.save} data-bad={save === 'retrying' || save === 'conflict' || undefined} role="status">{SAVE[save]}</span>;
}

function UndoButtons() {
  const history = useProjectStore((s) => s.history);
  const [open, setOpen] = useState(false);
  const last = history.past[history.past.length - 1];
  const next = history.future[0];
  return (
    <div className={css.undo}>
      <IconButton label={last ? `Undo: ${last.title}` : 'Nothing to undo'} shortcut="app.undo" icon={<Undo2 size={16} />} disabled={!last} onClick={undo} />
      <IconButton label={next ? `Redo: ${next.title}` : 'Nothing to redo'} shortcut="app.redo" icon={<Redo2 size={16} />} disabled={!next} onClick={redo} />
      <Popover
        open={open}
        onOpenChange={setOpen}
        align="end"
        width={300}
        trigger={<button type="button" className={css.caret} aria-label="History" disabled={!last}><ChevronDown size={13} /></button>}
      >
        <div className={css.history}>
          <h3><History size={13} /> History</h3>
          <ol>
            {[...history.past].reverse().map((entry, i) => (
              <li key={entry.id}>
                <button type="button" aria-current={i === 0} onClick={() => undoTo(entry.id)}>
                  {entry.actor === 'ai' ? <Sparkles size={12} /> : <i />}
                  <span>{entry.title}</span>
                  <small>{entry.count > 1 ? `${plural(entry.count, 'change')}, ` : ''}{ago(entry.at)}</small>
                </button>
              </li>
            ))}
            <li>
              <button type="button" onClick={() => undoTo(0)}><i /><span>As it was when you opened it</span></button>
            </li>
          </ol>
          <p>Click a line to go back to just after it. AI changes have a star and undo as one step.</p>
        </div>
      </Popover>
    </div>
  );
}

function Spend() {
  const spend = useApp((s) => s.spend);
  if (!spend || (spend.month === 0 && !spend.monthlyBudget)) return null;
  const near = spend.monthlyBudget !== null && spend.month > spend.monthlyBudget * 0.8;
  return (
    <Tip label={`Spent on AI this month${spend.monthlyBudget === null ? '' : `, of your ${money(spend.monthlyBudget)} limit`}`}>
      <button type="button" className={css.spend} data-near={near || undefined} onClick={() => openSettings('spend')}>{money(spend.month)}</button>
    </Tip>
  );
}

