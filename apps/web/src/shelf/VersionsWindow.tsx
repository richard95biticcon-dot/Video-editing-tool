/** Earlier versions of a project. One can be looked at while the project stays as it is, brought back, or opened as a project of its own. */
import { exactFps, sequenceDuration, timelinesOf, type Project, type ProjectBackup } from '@cutroom/core';
import { Bookmark, Copy, GitCompareArrows, Pencil, Trash2, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { openCompare } from '../compare/store';
import { api } from '../lib/api';
import { ago, clock, plural } from '../lib/format';
import { showError } from '../state/app';
import { fontsBeside } from '../state/fonts';
import { useProjectStore } from '../state/project';
import { Screen } from '../studios/ads/parts/Screen';
import { Button, Dialog, Empty, IconButton, Segmented, Select, Spinner } from '../ui';
import css from './versions.module.css';
import { bringBack, dayAndTime, openAsCopy, versionName } from './versions';
import { closeWindow, openWindow, type OfProject } from './windows';

const NOW = 'now';
/** From here on it helps to see only those with a name. */
const MANY = 12;

export function Versions({ project, chosen: first }: { project: OfProject; chosen?: string }) {
  const now = useProjectStore((s) => (s.project?.id === project.id ? s.project : null));
  const [list, setList] = useState<ProjectBackup[] | null>(null);
  const [chosen, setChosen] = useState<string | null>(first ?? null);
  const [named, setNamed] = useState(false);
  const [busy, setBusy] = useState<'back' | 'copy' | null>(null);
  const load = useCallback(() => api.backups(project.id).then((all) => {
    setList(all);
    setChosen((id) => (id && (id === NOW || all.some((v) => v.id === id)) ? id : (all[0]?.id ?? null)));
  }, (error: unknown) => {
    showError(error);
    closeWindow();
  }), [project.id]);
  useEffect(() => void load(), [load]);

  const version = list?.find((v) => v.id === chosen) ?? null;
  const shown = useVersion(project.id, version);
  const rows = list?.filter((v) => !named || v.name) ?? [];
  const work = (what: 'back' | 'copy', run: typeof bringBack) => {
    setBusy(what);
    run(project, version!).then(closeWindow, (error: unknown) => {
      showError(error);
      setBusy(null);
    });
  };
  const ask = (type: 'name version' | 'delete version') => openWindow({ type, projectId: project.id, version: version!, done: () => openWindow({ type: 'versions', project, chosen: version!.id }) });
  return (
    <Dialog
      open onClose={closeWindow} width={980} title={`Versions of "${project.name}"`} about="One is kept every few minutes while you work. Those with a name stay until you delete them."
      footer={version && (
        <>
          <span className={css.tools}>
            <Button icon={version.name ? <Pencil size={13} /> : <Bookmark size={13} />} title={version.name ? undefined : 'With a name it is kept until you delete it'} onClick={() => ask('name version')}>{version.name ? 'Rename…' : 'Name it…'}</Button>
            {version.name && <IconButton label="Delete this version" icon={<Trash2 size={14} />} onClick={() => ask('delete version')} />}
          </span>
          {now && <Button icon={<GitCompareArrows size={13} />} title="Lists what is different now, with both pictures. Single changes can be taken back." onClick={() => { closeWindow(); openCompare({ type: 'version', id: version.id }); }}>What changed</Button>}
          <Button icon={<Copy size={13} />} busy={busy === 'copy'} disabled={!!busy} onClick={() => work('copy', openAsCopy)}>Open as a copy</Button>
          <Button variant="primary" icon={<Undo2 size={13} />} busy={busy === 'back'} disabled={!!busy} title="What you have now is kept in this list" onClick={() => work('back', bringBack)}>Bring it back</Button>
        </>
      )}
    >
      {!list ? <Spinner /> : !list.length ? <Empty title="No earlier versions yet">One is kept every few minutes while you work.</Empty> : (
        <div className={css.versions}>
          <div className={css.side}>
            {list.length > MANY && list.some((v) => v.name) && <Segmented label="Which versions" value={named ? 'named' : 'all'} options={[{ value: 'all', label: 'All' }, { value: 'named', label: 'With a name' }]} onChange={(value) => setNamed(value === 'named')} />}
            <ul>
              {now && <Row on={chosen === NOW} title="Now" about="As it is on the timeline" onPick={() => setChosen(NOW)} />}
              {rows.map((v) => <Row key={v.id} on={v.id === chosen} named={!!v.name} title={versionName(v)} about={v.name ? dayAndTime(v.savedAt) : ago(v.savedAt)} onPick={() => setChosen(v.id)} />)}
            </ul>
          </div>
          <Look key={project.id} name={version ? versionName(version) : 'Now'} note={version?.note} shown={chosen === NOW ? now : shown} now={chosen === NOW ? null : now} />
        </div>
      )}
    </Dialog>
  );
}

const Row = ({ on, named, title, about, onPick }: { on: boolean; named?: boolean; title: string; about: string; onPick: () => void }) => (
  <li>
    <button type="button" aria-current={on || undefined} data-named={named || undefined} title={title} onClick={onPick}><b>{title}</b><small>{about}</small></button>
  </li>
);

/** The version as a project. Null while it loads. */
function useVersion(projectId: string, version: ProjectBackup | null): Project | null {
  const [loaded, setLoaded] = useState<{ id: string; project: Project } | null>(null);
  const id = version?.id;
  useEffect(() => {
    if (!id) return;
    let live = true;
    let done = () => {};
    api.version(projectId, id).then(({ project }) => {
      if (!live) return;
      done = fontsBeside(project.assets);
      setLoaded({ id, project });
    }, showError);
    return () => {
      live = false;
      done();
    };
  }, [projectId, id]);
  return loaded && loaded.id === id ? loaded.project : null;
}

const facts = (project: Project, sequenceId: string): string => {
  const seq = project.sequences[sequenceId]!;
  return `${clock(sequenceDuration(seq) / exactFps(seq.fps))}, ${plural(seq.tracks.reduce((n, t) => n + t.clips.length, 0), 'clip')}`;
};

function Look({ name, note, shown, now }: { name: string; note: string | undefined; shown: Project | null; now: Project | null }) {
  const [wanted, setWanted] = useState<string | null>(null);
  const sequenceId = shown && (wanted && shown.sequences[wanted] ? wanted : shown.activeSequenceId);
  const draft = useMemo(() => (shown && sequenceId ? { project: shown, sequenceId } : null), [shown, sequenceId]);
  const sequences = shown ? timelinesOf(shown, sequenceId) : [];
  return (
    <div className={css.look}>
      <div className={css.head}>
        <div>
          <h3 title={name}>{name}</h3>
          {draft && <small>{facts(draft.project, draft.sequenceId)}{now?.sequences[draft.sequenceId] && `. Now it is ${facts(now, draft.sequenceId)}`}</small>}
        </div>
        {sequences.length > 1 && <Select label="Which timeline" className={css.which} value={sequenceId} options={sequences.map((s) => ({ value: s.id, label: s.name }))} onChange={setWanted} />}
      </div>
      <div className={css.screen}>{draft ? <Screen draft={draft} subject={`${name} ${draft.sequenceId}`} bar /> : <Spinner size={20} />}</div>
      {note && <p className={css.note}>{note}</p>}
    </div>
  );
}
