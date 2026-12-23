/** The files of this project: being made, failed, and done. */
import type { Job, Project, ProjectPages, Sequence, SharedPage } from '@cutroom/core';
import { Check, CircleAlert, Copy, Download, Ellipsis, ExternalLink, FileText, Film, Image, Inbox, MessageSquareShare, MessageSquareText, RotateCw, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../lib/api';
import { ago, bytes, clock, plural } from '../lib/format';
import { openArrivals } from '../notes/store';
import { auditRecord } from '../review';
import { showError, toast, useApp } from '../state/app';
import { useProject } from '../state/project';
import { cancelJob, dismissJob, retryJob } from '../state/tasks';
import { Button, Empty, IconButton, Menu, Progress, Spinner, Tip } from '../ui';
import css from './export.module.css';
import { exportFolder } from './facts';
import { endingOf, Look } from './Look';
import { postsOf, printPosts, type Post } from './posts';
import { forget, useKept, useQueue, type Entry, type Facts } from './queue';
import { save } from './run';
import { openPage } from './showing';

interface Finished {
  key: string;
  fileName: string;
  url: string;
  sizeBytes: number;
  at: number;
  /** Where it lies on this computer. Null for what went to the downloads of the browser. */
  path: string | null;
  subtitles: string | null;
  facts: Partial<Facts>;
  seq: Sequence | undefined;
  entry?: Entry;
}

export function Files({ pages }: { pages: ProjectPages | null }) {
  const project = useProject((p) => p);
  const jobs = useApp((s) => s.jobs);
  const entries = useQueue((s) => s.entries).filter((e) => e.projectId === project.id);
  const facts = useKept((s) => s.facts);
  const folder = exportFolder(useApp((s) => s.settings?.dataDir ?? ''), project.id);
  const { files, error, reload } = useServerFiles(project.id);
  const [shown, setShown] = useState(PAGE);
  const open = entries.filter((e) => jobs[e.id] && !e.made);
  const done = [
    ...entries.flatMap((entry) => (entry.made && !entry.made.jobId ? [fromHere(project, entry)] : [])),
    ...(files ?? []).map((job) => fromServer(project, folder, job, facts[job.id])),
  ].sort((a, b) => b.at - a.at);
  const making = Object.values(jobs).filter((j) => j.kind === 'page' && j.projectId === project.id && j.status !== 'done').sort((a, b) => b.createdAt - a.createdAt);
  const rows = [
    ...done.map((file) => ({ at: file.at, row: <Ready key={file.key} file={file} canShow={pages?.videos.some((v) => v.jobId === file.key) ?? false} /> })),
    ...(pages?.made ?? []).map((job) => ({ at: job.updatedAt, row: <ReadyPage key={job.id} job={job} page={pages!.pages[job.id]} folder={folder} /> })),
  ].sort((a, b) => b.at - a.at);
  const written = useMemo(() => [...new Map(done.flatMap((f) => (f.seq && postsOf(f.seq).length ? [[f.seq.id, { file: f, posts: postsOf(f.seq) }] as const] : []))).values()], [done]);

  if (!open.length && !making.length && !rows.length) {
    if (error) return <Empty icon={<CircleAlert size={22} />} title="The list of your exports did not load" actions={<Button onClick={reload}>Try again</Button>}>{error.message}</Empty>;
    return files ? <Empty icon={<Film size={22} />} title="Nothing exported yet">What you export from this project is listed here, to play, download and post.</Empty> : <div className={css.waiting}><Spinner size={18} /></div>;
  }
  return (
    <div className={css.files}>
      {making.map((job) => <Making key={job.id} name={job.title} job={job} onForget={() => void dismissJob(job.id).catch(showError)} />)}
      {open.map((entry) => <Making key={entry.id} name={entry.fileName} job={jobs[entry.id]!} onForget={() => forget(entry)} />)}
      {written.length > 1 && (
        <div className={css.together}>
          <p>{plural(written.length, 'video')} here come with a text for the post.</p>
          <Button size="sm" icon={<FileText size={13} />} onClick={() => save(new Blob([written.map(({ file, posts }) => `${file.fileName}\n\n${printPosts(posts)}`).join('\n\n\n')], { type: 'text/plain' }), `${project.name} posts.txt`)}>Save them as one file</Button>
        </div>
      )}
      {rows.slice(0, shown).map(({ row }) => row)}
      {rows.length > shown && <button type="button" className={css.more} onClick={() => setShown(shown + PAGE)}>Show {Math.min(PAGE, rows.length - shown)} more</button>}
    </div>
  );
}

const PAGE = 12;

/** What the server has, asked for again whenever another one is finished. */
function useServerFiles(projectId: string): { files: Job[] | null; error: Error | null; reload: () => void } {
  const finished = useApp((s) => Object.values(s.jobs).filter((j) => j.projectId === projectId && j.kind === 'export' && j.status === 'done').length);
  const [state, setState] = useState<{ files: Job[] | null; error: Error | null }>({ files: null, error: null });
  const [again, setAgain] = useState(0);
  useEffect(() => {
    let current = true;
    api.exports(projectId).then((files) => current && setState({ files, error: null }), (error: Error) => current && setState((s) => ({ ...s, error })));
    return () => void (current = false);
  }, [projectId, finished, again]);
  return { ...state, reload: () => setAgain((n) => n + 1) };
}

function fromServer(project: Project, folder: string, job: Job, facts: Partial<Facts> = {}): Finished {
  const fileName = job.fileName ?? job.title;
  const beside = facts.settings?.captions === 'file' || facts.settings?.captions === 'both';
  return {
    key: job.id, fileName, url: job.downloadUrl ?? '', sizeBytes: job.sizeBytes ?? 0, at: job.updatedAt, facts, seq: project.sequences[facts.sequenceId ?? ''],
    path: `${folder}${fileName}`, subtitles: beside ? `/api/exports/${job.id}/subtitles` : null,
  };
}

const fromHere = (project: Project, entry: Entry): Finished => ({
  key: entry.id, fileName: entry.made!.fileName, url: entry.made!.url, sizeBytes: entry.made!.sizeBytes, at: entry.startedAt, path: null, subtitles: null,
  facts: { ...entry.made!, settings: entry.settings, sequenceId: entry.sequenceId }, seq: project.sequences[entry.sequenceId], entry,
});

// ---------------------------------------------------------------------------------------------------------------------

function Making({ name, job, onForget }: { name: string; job: Job; onForget: () => void }) {
  const busy = job.status === 'queued' || job.status === 'running';
  const act = (work: Promise<unknown>) => void work.catch(showError);
  return (
    <article className={css.making} data-bad={job.status === 'failed' || undefined}>
      <div>
        <b title={name}>{name}</b>
        {busy ? <Button size="sm" variant="ghost" onClick={() => act(cancelJob(job.id))}>Cancel</Button> : (
          <>
            <Button size="sm" icon={<RotateCw size={12} />} onClick={() => act(retryJob(job.id))}>{job.status === 'failed' ? 'Try again' : 'Start again'}</Button>
            <IconButton size="sm" label="Remove from this list" icon={<X size={13} />} onClick={onForget} />
          </>
        )}
      </div>
      {busy && <Progress value={job.status === 'queued' ? 0 : job.progress} />}
      <p>
        {job.status === 'failed' ? <><CircleAlert size={13} />{[job.error?.message, job.error?.hint].filter(Boolean).join(' ')}</>
          : job.status === 'cancelled' ? 'Cancelled'
          : job.status === 'queued' ? 'Waiting for its turn' : (job.message ?? 'Starting')}
      </p>
    </article>
  );
}

const PLAYABLE = ['mp4', 'webm', 'mov', 'gif', 'jpg', 'png', 'mp3', 'wav'];

function Ready({ file, canShow }: { file: Finished; canShow: boolean }) {
  const { fileName, url, facts, seq, path } = file;
  const [open, setOpen] = useState(false);
  const project = useProject((p) => p);
  const models = useApp((s) => s.models);
  const ext = endingOf(fileName);
  const stem = fileName.replace(/\.\w+$/, '');
  const record = () => save(new Blob([auditRecord(project, seq!.id, (id) => models?.find((m) => m.id === id)?.name ?? id)], { type: 'text/plain' }), `${stem} record.txt`);
  // Exports from another browser say nothing about themselves, but the file does.
  const [seen, setSeen] = useState<Pick<Facts, 'width' | 'height' | 'seconds'>>({});
  const { width, height, seconds, loudness, lost } = { ...seen, ...facts };
  const size = [width && height ? `${width} × ${height}` : null, seconds ? clock(seconds) : null, bytes(file.sizeBytes)].filter(Boolean).join(', ');
  return (
    <article className={css.ready}>
      <button type="button" className={css.poster} disabled={!PLAYABLE.includes(ext)} aria-expanded={open} aria-label={`${open ? 'Close' : 'Play'} ${fileName}`} onClick={() => setOpen(!open)}>
        <Look url={url} name={fileName} onFacts={setSeen} />
      </button>
      <div className={css.about}>
        <b title={fileName}>{fileName}</b>
        <small>
          {size}
          {loudness && Number.isFinite(loudness.integrated) && (
            <Tip label={`Loudness ${loudness.integrated.toFixed(1)} LUFS, loudest peak ${loudness.truePeak.toFixed(1)} dBTP. Most platforms play at about −14 LUFS and turn louder videos down.`}>
              <span tabIndex={0}>, {loudness.integrated.toFixed(1).replace('-', '−')} LUFS</span>
            </Tip>
          )}
          {`, ${ago(file.at)}`}
        </small>
        {!path && <small>In your downloads</small>}
        {lost && lost.length > 0 && <small>Left behind: {lost.join(', ')}</small>}
      </div>
      <a className={css.download} href={url} download={fileName}><Download size={13} />{path ? 'Download' : 'Save again'}</a>
      <Menu align="end" trigger={<IconButton label="More" icon={<Ellipsis size={14} />} />} entries={[
        canShow ? { label: 'Show it to someone', icon: <MessageSquareShare size={14} />, run: () => openPage([file.key]) } : null,
        path ? { label: 'Copy where the file is', icon: <Copy size={14} />, run: () => void copy(path, 'The path of the file is copied.') } : null,
        file.subtitles ? { label: 'Save the captions (.srt)', icon: <FileText size={14} />, run: () => fetchAndSave(file.subtitles!, `${stem}.srt`) } : null,
        facts.cover ? { label: 'Save the cover (.jpg)', icon: <Image size={14} />, run: () => fetchAndSave(`/api/exports/${file.key}/cover`, `${stem}.jpg`) } : null,
        seq ? { label: 'Save a record of AI and sources', icon: <FileText size={14} />, run: record } : null,
        file.entry ? 'line' : null,
        file.entry ? { label: 'Remove from this list', icon: <X size={14} />, run: () => forget(file.entry!) } : null,
      ]} />
      {open && <Player url={url} ext={ext} name={fileName} />}
      {seq && <Posts seq={seq} />}
    </article>
  );
}

/** A page to show to someone. */
function ReadyPage({ job, page, folder }: { job: Job; page: SharedPage | undefined; folder: string }) {
  const name = job.fileName!;
  const answers = useProject((p) => p.pages?.[page?.id ?? '']?.answers);
  return (
    <article className={css.ready}>
      <span className={css.poster}><MessageSquareText size={18} /></span>
      <div className={css.about}>
        <b title={name}>{name}</b>
        <small>A page to send, {[page && plural(page.videos.length, 'video'), bytes(job.sizeBytes ?? 0), ago(job.updatedAt)].filter(Boolean).join(', ')}</small>
        {answers?.length ? <small>Notes came back from {answers.map((a) => a.by || 'someone').join(', ')}</small> : null}
      </div>
      <span className={css.both}>
        <a className={css.download} href={`${job.downloadUrl}?show=1`} target="_blank" rel="noreferrer"><ExternalLink size={13} />Look at it</a>
        <a className={css.download} href={job.downloadUrl} download={name}><Download size={13} />Download</a>
      </span>
      <Menu align="end" trigger={<IconButton label="More" icon={<Ellipsis size={14} />} />} entries={[
        { label: 'Add notes that came back', icon: <Inbox size={14} />, run: () => openArrivals() },
        { label: 'Copy where the file is', icon: <Copy size={14} />, run: () => void copy(`${folder}${name}`, 'The path of the file is copied.') },
      ]} />
    </article>
  );
}

const fetchAndSave = (url: string, name: string): void => void fetch(url).then(async (r) => {
  if (!r.ok) throw new Error(`"${name}" is not there any more. Export again to get a new one.`);
  save(await r.blob(), name);
}).catch(showError);

const copy = (text: string, said: string): Promise<void> => navigator.clipboard.writeText(text).then(() => void toast(said, { tone: 'ok' }), () => void toast('Your browser did not let us copy it.', { tone: 'error', detail: text }));

function Player({ url, ext, name }: { url: string; ext: string; name: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <p className={css.player}>Your browser cannot play this kind of file. Other players and editors can: download it, or open it where it lies.</p>;
  return (
    <div className={css.player}>
      {ext === 'gif' || ext === 'jpg' || ext === 'png' ? <img src={url} alt={name} /> : ext === 'mp3' || ext === 'wav' ? <audio src={url} controls autoPlay onError={() => setFailed(true)} /> : <video src={url} controls autoPlay playsInline onError={() => setFailed(true)} />}
    </div>
  );
}

/** The text that goes with the video, one button for each platform that has one. */
function Posts({ seq }: { seq: Sequence }) {
  const posts = postsOf(seq);
  if (!posts.length) return null;
  return (
    <div className={css.posts}>
      <span>Copy post text</span>
      {posts.map((post) => <CopyPost key={post.id} post={post} />)}
    </div>
  );
}

function CopyPost({ post }: { post: Post }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const text = [post.title, post.text].filter(Boolean).join('\n');
  const click = () => void navigator.clipboard.writeText(text).then(() => {
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 1600);
  }, () => void toast('Your browser did not let us copy it.', { tone: 'error', detail: text }));
  return (
    <Tip label={<span className={css.preview}>{text}</span>}>
      <Button size="sm" icon={copied ? <Check size={12} /> : <Copy size={12} />} onClick={click}>{copied ? 'Copied' : post.name}</Button>
    </Tip>
  );
}

export function FolderLine() {
  const folder = exportFolder(useApp((s) => s.settings?.dataDir ?? ''), useProject((p) => p.id));
  return (
    <span className={css.folder}>
      <span title={folder}>Kept in {folder}</span>
      <IconButton size="sm" label="Copy the folder" icon={<Copy size={13} />} onClick={() => void copy(folder, 'The folder is copied.')} />
    </span>
  );
}
