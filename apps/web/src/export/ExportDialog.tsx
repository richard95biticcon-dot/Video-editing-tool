/** The export window: ready-made settings on the left, what will be made on the right, and the files that were made. */
import { FolderOutput } from 'lucide-react';
import { useEffect } from 'react';
import { bytes, plural } from '../lib/format';
import { openSettings, useApp } from '../state/app';
import { useProject } from '../state/project';
import { Button, Dialog, Tip } from '../ui';
import css from './export.module.css';
import { Files, FolderLine } from './Files';
import { pickPreset, useForm, type Form } from './form';
import { NewExport } from './NewExport';
import { PRESETS } from './presets';
import { startExports, useExportPage, useKept, useQueue } from './queue';
import { kindOf } from './settings';

const GROUPS = [['video', 'Video'], ['platform', 'For a platform'], ['part', 'Parts of it']] as const;
const FORM = 'export-form';

/** `sequenceIds` are ticked when it opens. Left out: the open sequence. */
export function ExportDialog({ open, onClose, sequenceIds }: { open: boolean; onClose: () => void; sequenceIds?: string[] }) {
  return open ? <ExportWindow key={sequenceIds?.join()} onClose={onClose} wanted={sequenceIds} /> : null;
}

function ExportWindow({ onClose, wanted }: { onClose: () => void; wanted: string[] | undefined }) {
  const page = useExportPage((s) => s.page);
  const form = useForm(wanted);
  // The next time it opens, it is for something new.
  useEffect(() => () => useExportPage.setState({ page: 'new' }), []);
  const go = (next: 'new' | 'files') => useExportPage.setState({ page: next });
  const start = () => {
    const ready = form.files.filter((f) => !f.stop);
    if (!ready.length || form.impossible) return;
    startExports(ready.map(({ seq, name }) => ({ sequenceId: seq.id, name, settings: form.settings })));
    go('files');
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title="Export"
      width={980}
      footer={page === 'new' ? <Start form={form} /> : <><FolderLine /><Button size="lg" onClick={() => go('new')}>Export something else</Button></>}
    >
      <div className={css.window}>
        <nav className={css.rail} aria-label="What to export">
          <FilesEntry on={page === 'files'} onClick={() => go('files')} />
          {GROUPS.map(([group, title]) => (
            <div key={group}>
              <h3>{title}</h3>
              {PRESETS.filter((p) => p.group === group).map((p) => (
                <button key={p.id} type="button" aria-current={(page === 'new' && p.id === form.preset.id) || undefined} onClick={() => { pickPreset(p.id); go('new'); }}>{p.name}</button>
              ))}
            </div>
          ))}
        </nav>
        <main className={css.page}>
          {page === 'files' ? <Files /> : (
            <form id={FORM} onSubmit={(e) => { e.preventDefault(); start(); }}>
              <NewExport form={form} onClose={onClose} />
            </form>
          )}
        </main>
      </div>
    </Dialog>
  );
}

function FilesEntry({ on, onClick }: { on: boolean; onClick: () => void }) {
  const projectId = useProject((p) => p.id);
  const entries = useQueue((s) => s.entries);
  const running = useApp((s) => entries.filter((e) => e.projectId === projectId && ['queued', 'running'].includes(s.jobs[e.id]?.status ?? '')).length);
  return (
    <button type="button" aria-current={on || undefined} onClick={onClick}>
      <FolderOutput size={14} />
      Your exports
      {running > 0 && <b title={`${plural(running, 'file')} being made`}>{running}</b>}
    </button>
  );
}

/** What to expect, and the button that starts it. */
function Start({ form: { files, impossible, settings } }: { form: Form }) {
  const known = useKept((s) => !!s.experience[kindOf(settings)]);
  const ready = files.filter((f) => !f.stop);
  const size = ready.reduce((sum, f) => sum + (f.expected?.bytes ?? 0), 0);
  const seconds = ready.reduce((sum, f) => sum + (f.expected?.seconds ?? 0), 0);
  const reason = impossible ?? (files.length ? (ready.length ? null : files.length > 1 ? 'None of these can be exported yet.' : files[0]!.stop) : 'Tick at least one sequence.');
  return (
    <>
      <span className={css.expect}>
        {reason ?? (size > 0 && (
          <Tip side="top" label={known ? 'Going by your last exports of this kind.' : 'A first guess. It gets better once you have exported something like this.'}>
            <span tabIndex={0}>About {bytes(size)}{seconds > 0 && `, ready in about ${wait(seconds)}`}</span>
          </Tip>
        ))}
      </span>
      {impossible && <Button size="lg" variant="ghost" onClick={() => openSettings('general')}>How to get it</Button>}
      <Button type="submit" form={FORM} variant="primary" size="lg" disabled={!!reason}>{ready.length > 1 ? `Export ${ready.length} files` : 'Export'}</Button>
    </>
  );
}

const wait = (seconds: number): string => (seconds < 8 ? 'a few seconds' : seconds < 55 ? `${Math.ceil(seconds / 10) * 10} seconds` : plural(Math.max(1, Math.round(seconds / 60)), 'minute'));
