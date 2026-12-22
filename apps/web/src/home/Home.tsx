import type { ProjectKind, ProjectSummary, ShelfItemOf } from '@cutroom/core';
import { Copy, MoreHorizontal, Plus, Scissors, Settings, SquarePlay, Target, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState, type DragEvent } from 'react';
import { APP_NAME } from '../brand';
import { api } from '../lib/api';
import { hasFiles } from '../lib/drag';
import { ago, cx, plural } from '../lib/format';
import { FIRST_MODE, go, projectPath } from '../lib/router';
import { OpenButton } from '../pack/OpenButton';
import { isPack, openPack } from '../pack/open';
import { versionEntries } from '../shelf';
import { Logo } from '../shell/Logo';
import { openSettings, showError, toast, useApp } from '../state/app';
import { useProjectStore } from '../state/project';
import { filesFromDrop, importFiles, type PickedFile } from '../state/uploads';
import { Button, Dialog, IconButton, Input, Menu, Spinner } from '../ui';
import css from './home.module.css';
import { Templates } from './Templates';

const KIND: Record<ProjectKind, string> = { ad: 'Ads', clip: 'Clips', edit: 'Edit' };

const STARTS: { kind: ProjectKind; title: string; about: string; steps: string; drop: string; icon: typeof Target }[] = [
  { kind: 'ad', title: 'Make ads', about: 'Start from a product. Get angles, hooks, a script, voiceover and a set of variants to test.', steps: 'Product · Angles · Hooks · Script · Variants', drop: 'Drop product photos or footage', icon: Target },
  { kind: 'clip', title: 'Make clips', about: 'Start from a long video. Get its best moments as captioned vertical clips.', steps: 'Source · Moments · Style · Clips', drop: 'Drop a podcast, talk or stream', icon: Scissors },
  { kind: 'edit', title: 'Edit a video', about: 'Start from a blank timeline, with the AI beside you when you want it.', steps: 'Timeline · Effects · Colour · Sound', drop: 'Drop files or folders', icon: SquarePlay },
];

/** Opens the project first, so uploads land in it and show their progress there. */
async function start(kind: ProjectKind, files?: PickedFile[], template?: ShelfItemOf<'template'>): Promise<void> {
  const day = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const { project } = await api.createProject({ name: `${template?.name ?? KIND[kind]} ${day}`, kind, ...(template ? { template: template.id } : {}) });
  go(projectPath(project.id, FIRST_MODE[project.kind]));
  if (!files?.length) return;
  await new Promise<void>((resolve) => {
    const done = () => useProjectStore.getState().project?.id === project.id;
    if (done()) return resolve();
    const stop = useProjectStore.subscribe(() => {
      if (!done()) return;
      stop();
      resolve();
    });
  });
  await importFiles(files);
}

export function Home() {
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [query, setQuery] = useState('');
  /** The kind or the template that is being started. */
  const [busy, setBusy] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<ProjectSummary | null>(null);
  const connected = useApp((s) => s.connected);
  const settings = useApp((s) => s.settings);
  const load = useCallback(() => api.projects().then(setProjects, showError), []);
  useEffect(() => {
    if (connected) void load();
  }, [connected, load]);

  const begin = (kind: ProjectKind, files?: PickedFile[], template?: ShelfItemOf<'template'>) => {
    setBusy(template?.id ?? kind);
    start(kind, files, template).catch(showError).finally(() => setBusy(null));
  };
  const words = query.toLowerCase().trim();
  const shown = projects?.filter((p) => p.name.toLowerCase().includes(words)) ?? [];
  const claude = settings?.providers.find((p) => p.id === 'anthropic');

  return (
    <div className={css.home} onDragOver={(e: DragEvent) => hasFiles(e) && e.preventDefault()} onDrop={(e: DragEvent) => {
      // Only a project can be let go anywhere. Media needs one of the three to start from.
      if (e.defaultPrevented || !e.dataTransfer.files[0]) return;
      e.preventDefault();
      void openPack(e.dataTransfer.files[0]);
    }}>
      <header>
        <span className={css.brand}><Logo size={26} /> {APP_NAME}</span>
        <Button variant="ghost" icon={<Settings size={15} />} onClick={() => openSettings('keys')}>Settings and keys</Button>
      </header>
      <main>
        <h1>What are you making?</h1>
        <div className={css.starts}>
          {STARTS.map((s) => <Start key={s.kind} {...s} busy={busy === s.kind} disabled={busy !== null} onStart={(files) => begin(s.kind, files)} />)}
        </div>

        {settings && claude && !claude.hasKey && (
          <div className={css.notice}>
            <p><strong>The AI writer and copilot need a Claude key.</strong> Everything else works without one: editing, captions on your own computer, background removal, hook templates and export.</p>
            <Button variant="ai" onClick={() => openSettings('keys')}>Add keys</Button>
          </div>
        )}

        <Templates busy={busy} disabled={busy !== null} onStart={(item) => begin(item.facts!.project!, undefined, item)} />

        <section className={css.recent}>
          <div className={css.recentHead}>
            <h2>Your projects</h2>
            {projects && projects.length > 6 && <Input placeholder="Find a project" aria-label="Find a project" value={query} onChange={(e) => setQuery(e.target.value)} />}
            <OpenButton />
          </div>
          {!projects ? <Spinner size={18} /> : !projects.length ? <p className={css.none}>Nothing here yet. Your projects stay on this computer and show up here.</p> : !shown.length ? <p className={css.none}>No project is called "{query}".</p> : (
            <ul className={css.grid}>
              {shown.map((p) => (
                <li key={p.id}>
                  <button type="button" className={css.card} onClick={() => go(projectPath(p.id, FIRST_MODE[p.kind]))}>
                    <span className={css.poster} style={p.posterUrl ? { backgroundImage: `url("${p.posterUrl}")` } : undefined}>
                      {!p.posterUrl && <SquarePlay size={22} />}
                      <em>{KIND[p.kind]}</em>
                    </span>
                    <strong>{p.name}</strong>
                    <small>{ago(p.updatedAt)} · {plural(p.sequenceCount, 'video')} · {plural(p.assetCount, 'file')}</small>
                  </button>
                  <span className={css.more}>
                    <Menu
                      align="end"
                      trigger={<IconButton size="sm" variant="secondary" label={`More for ${p.name}`} icon={<MoreHorizontal size={14} />} />}
                      entries={[
                        { label: 'Duplicate', icon: <Copy size={14} />, run: () => void api.duplicateProject(p.id).then(load, showError) },
                        ...versionEntries(p),
                        'line',
                        { label: 'Delete', icon: <Trash2 size={14} />, tone: 'danger', run: () => setDeleting(p) },
                      ]}
                    />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
      <Dialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title={`Delete "${deleting?.name}"?`}
        footer={
          <>
            <Button onClick={() => setDeleting(null)}>Keep it</Button>
            <Button variant="danger" onClick={() => {
              const { id, name } = deleting!;
              setDeleting(null);
              api.deleteProject(id).then(() => toast(`"${name}" was deleted.`), showError).finally(() => void load());
            }}>Delete project</Button>
          </>
        }
      >
        <p>This removes the project, its {plural(deleting?.assetCount ?? 0, 'file')} and its exports from this computer. Files you linked instead of copying stay where they are.</p>
      </Dialog>
    </div>
  );
}

function Start({ title, about, steps, drop, icon: Icon, kind, busy, disabled, onStart }: (typeof STARTS)[number] & { busy: boolean; disabled: boolean; onStart: (files?: PickedFile[]) => void }) {
  const [over, setOver] = useState(false);
  return (
    <button
      type="button"
      className={cx(css.start, over && css.over)}
      data-kind={kind}
      disabled={disabled}
      onClick={() => onStart()}
      onDragOver={(e: DragEvent) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e: DragEvent) => {
        e.preventDefault();
        setOver(false);
        void filesFromDrop(e.dataTransfer).then(async ([first, ...rest]) => {
          if (!first) return;
          if (await isPack(first.file)) void openPack(first.file);
          else onStart([first, ...rest]);
        });
      }}
    >
      <span className={css.startIcon}>{busy ? <Spinner size={20} /> : <Icon size={22} strokeWidth={1.7} />}</span>
      <strong>{title}</strong>
      <span>{about}</span>
      <small>{over ? 'Let go to start' : steps}</small>
      <em><Plus size={13} /> {drop}, or click to start</em>
    </button>
  );
}
