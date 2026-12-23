/** The export window: ready-made settings on the left, what will be made on the right, and the files that were made. */
import { FolderOutput, Megaphone, MessageSquareShare } from 'lucide-react';
import { useEffect } from 'react';
import { bytes, plural } from '../lib/format';
import { PagedDialog } from '../settings/PagedDialog';
import { openSettings, useApp } from '../state/app';
import { useProject } from '../state/project';
import { Button, Tip } from '../ui';
import { AccountPage, StartAccount } from './AccountPage';
import { othersOf } from './claims';
import { ClientPage, StartPage } from './ClientPage';
import css from './export.module.css';
import { Files, FolderLine } from './Files';
import { useAccountForm } from './filling';
import { pickPreset, useForm, type Form } from './form';
import { NewExport, ToLookAt } from './NewExport';
import { PRESETS } from './presets';
import { startExports, useExportPage, useKept, useQueue } from './queue';
import { kindOf } from './settings';
import { usePageForm } from './showing';

const GROUPS = [['video', 'Video'], ['platform', 'For a platform'], ['part', 'Parts of it']] as const;
const FORM = 'export-form';

/** `sequenceIds` are ticked when it opens. Left out: the open sequence. */
export function ExportDialog({ open, onClose, sequenceIds }: { open: boolean; onClose: () => void; sequenceIds?: string[] }) {
  return open ? <ExportWindow key={sequenceIds?.join()} onClose={onClose} wanted={sequenceIds} /> : null;
}

function ExportWindow({ onClose, wanted }: { onClose: () => void; wanted: string[] | undefined }) {
  const page = useExportPage((s) => s.page);
  const form = useForm(wanted);
  const toShow = usePageForm();
  const account = useAccountForm(toShow.found?.videos);
  const hasAds = useProject((p) => p.kind === 'ad' || Object.values(p.sequences).some((s) => s.variant)) || page === 'account';
  // The next time it opens, it is for something new.
  useEffect(() => () => useExportPage.setState({ page: 'new' }), []);
  const go = (next: typeof page) => useExportPage.setState({ page: next });
  const start = () => {
    const ready = form.files.filter((f) => !f.stop);
    if (!ready.length || form.impossible) return;
    startExports(ready.map(({ seq, name, settings }) => ({ sequenceId: seq.id, name, settings })));
    go('files');
  };
  return (
    <PagedDialog
      title="Export"
      width={980}
      page={page}
      onClose={onClose}
      footer={page === 'new' ? <Start form={form} /> : page === 'show' ? <StartPage form={toShow} formId={FORM} /> : page === 'account' ? <StartAccount form={account} /> : <><FolderLine /><Button size="lg" onClick={() => go('new')}>Export something else</Button></>}
      list={<>
        <div>
          <FilesEntry on={page === 'files'} onClick={() => go('files')} />
          <button type="button" aria-current={page === 'show' || undefined} onClick={() => go('show')}><MessageSquareShare size={14} />Show it to someone</button>
          {hasAds && <button type="button" aria-current={page === 'account' || undefined} onClick={() => go('account')}><Megaphone size={14} />For your ad account</button>}
        </div>
        {GROUPS.map(([group, title]) => (
          <div key={group}>
            <h3>{title}</h3>
            {PRESETS.filter((p) => p.group === group).map((p) => (
              <button key={p.id} type="button" aria-current={(page === 'new' && p.id === form.preset.id) || undefined} onClick={() => { pickPreset(p.id); go('new'); }}>{p.name}</button>
            ))}
          </div>
        ))}
      </>}
    >
      {page === 'files' ? <Files pages={toShow.found} /> : page === 'account' ? (
        <div className={css.form}><AccountPage form={account} found={toShow.found} error={toShow.error} reload={toShow.reload} onExport={() => go('new')} /></div>
      ) : page === 'show' ? (
        <form key="show" id={FORM} className={css.form} onSubmit={(e) => { e.preventDefault(); void toShow.start().then((made) => made && go('files')); }}>
          <ClientPage form={toShow} onExport={() => go('new')} />
        </form>
      ) : (
        <form key="new" id={FORM} className={css.form} onSubmit={(e) => { e.preventDefault(); start(); }}>
          <NewExport form={form} onClose={onClose} />
        </form>
      )}
    </PagedDialog>
  );
}

function FilesEntry({ on, onClick }: { on: boolean; onClick: () => void }) {
  const projectId = useProject((p) => p.id);
  const entries = useQueue((s) => s.entries);
  const running = useApp(({ jobs }) => [...entries.filter((e) => e.projectId === projectId).map((e) => jobs[e.id]), ...othersOf(jobs, entries, projectId), ...Object.values(jobs).filter((j) => j.kind === 'page' && j.projectId === projectId)].filter((j) => j?.status === 'queued' || j?.status === 'running').length);
  return (
    <button type="button" aria-current={on || undefined} onClick={onClick}>
      <FolderOutput size={14} />
      Your exports
      {running > 0 && <b title={`${plural(running, 'file')} being made`}>{running}</b>}
    </button>
  );
}

/** What to expect, and the button that starts it. */
function Start({ form: { files, impossible, settings, format } }: { form: Form }) {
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
            <span tabIndex={0}>About {bytes(size)}{seconds > 0 && (known ? `, ready in ${wait(seconds)}` : `, ${wait(seconds)} on a fast computer`)}</span>
          </Tip>
        ))}
      </span>
      {format.part === 'video' && !reason && <ToLookAt files={ready} />}
      {impossible && <Button size="lg" variant="ghost" onClick={() => openSettings('general')}>How to get it</Button>}
      <Button type="submit" form={FORM} variant="primary" size="lg" disabled={!!reason}>{ready.length > 1 ? `Export ${ready.length} files` : 'Export'}</Button>
    </>
  );
}

const wait = (seconds: number): string => (seconds < 8 ? 'a few seconds' : `about ${seconds < 55 ? `${Math.ceil(seconds / 10) * 10} seconds` : plural(Math.max(1, Math.round(seconds / 60)), 'minute')}`);
