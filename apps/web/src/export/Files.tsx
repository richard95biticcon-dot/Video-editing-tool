/** The files of this project: being made, failed, and done. */
import type { Chapter, Job, Project, ProjectPages, Sequence, SharedPage } from '@cutroom/core';
import { ArrowUpToLine, Check, CircleAlert, Copy, Download, Ellipsis, ExternalLink, FileText, Film, FolderOpen, Image, Inbox, MessageSquareShare, MessageSquareText, PenLine, Play, RotateCw, Table2, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api } from '../lib/api';
import { ago, bytes, clock, plural } from '../lib/format';
import { mac, SHOW_FILE } from '../lib/platform';
import { openArrivals } from '../notes/store';
import { openPosting } from '../posting/store';
import { auditRecord } from '../review';
import { showError, toast, useApp } from '../state/app';
import { useProject } from '../state/project';
import { cancelJob, dismissJob, placeInLine, putNext, retryJob } from '../state/tasks';
import { Button, Empty, IconButton, Menu, Progress, Spinner, Tip, type MenuEntry } from '../ui';
import { isActive, othersOf } from './claims';
import { DeleteFiles, Room } from './DeleteFiles';
import { onDisk, openDeleting, useDeleting, type OnDisk } from './deleting';
import css from './export.module.css';
import { exportFolder } from './facts';
import { endingOf, Look } from './Look';
import { chapterPost, postsOf, printPosts, type Post } from './posts';
import { callOffWaiting, carryOn, drop, forget, startAgain, useKept, useQueue, type Entry, type Facts, type Wish } from './queue';
import { save } from './run';
import { sheetOf } from './sheet';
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
  chapters?: Chapter[] | undefined;
  facts: Partial<Facts>;
  seq: Sequence | undefined;
  entry?: Entry;
}

export function Files({ pages }: { pages: ProjectPages | null }) {
  const server = useServerFiles(useProject((p) => p.id));
  const there = useMemo(() => server.files && onDisk(server.files, pages?.made ?? []), [server.files, pages]);
  return (
    <>
      <List pages={pages} there={there ?? []} {...server} />
      <DeleteFiles files={there} />
    </>
  );
}

function List({ pages, there, files, error, reload }: { pages: ProjectPages | null; there: OnDisk[] } & ReturnType<typeof useServerFiles>) {
  const project = useProject((p) => p);
  const jobs = useApp((s) => s.jobs);
  const all = useQueue((s) => s.entries);
  const entries = all.filter((e) => e.projectId === project.id);
  const others = othersOf(jobs, all, project.id);
  const facts = useKept((s) => s.facts);
  const folder = exportFolder(useApp((s) => s.settings?.dataDir ?? ''), project.id);
  const [shown, setShown] = useState(PAGE);
  // In the order in which they will be made.
  const open = entries.filter((e) => jobs[e.id] && !e.made).sort((a, b) => placeInLine(a.id) - placeInLine(b.id));
  const waiting = open.filter((e) => jobs[e.id]!.status === 'queued');
  const done = [
    ...entries.flatMap((entry) => (entry.made && !entry.made.jobId ? [fromHere(project, entry)] : [])),
    ...(files ?? []).map((job) => fromServer(project, folder, job, facts[job.id])),
  ].sort((a, b) => b.at - a.at);
  const making = Object.values(jobs).filter((j) => j.kind === 'page' && j.projectId === project.id && j.status !== 'done').sort((a, b) => b.createdAt - a.createdAt);
  const rows = [
    ...done.map((file) => ({ at: file.at, row: <Ready key={file.key} file={file} canShow={pages?.videos.some((v) => v.jobId === file.key) ?? false} there={there} /> })),
    ...(pages?.made ?? []).map((job) => ({ at: job.updatedAt, row: <ReadyPage key={job.id} job={job} page={pages!.pages[job.id]} folder={folder} there={there} /> })),
  ].sort((a, b) => b.at - a.at);
  const written = useMemo(() => [...new Map(done.flatMap((f) => (f.seq && postsOf(f.seq).length ? [[f.seq.id, { file: f, posts: postsOf(f.seq) }] as const] : []))).values()], [done]);
  // A video without a word beside it is rarely meant that way.
  const silent = useMemo(() => [...new Set(done.flatMap((f) => (f.seq && VIDEOS.includes(endingOf(f.fileName)) && !postsOf(f.seq).length ? [f.seq] : [])))], [done]);

  if (!open.length && !others.length && !making.length && !rows.length) {
    if (error) return <Empty icon={<CircleAlert size={22} />} title="The list of your exports did not load" actions={<Button onClick={reload}>Try again</Button>}>{error.message}</Empty>;
    return files ? <Empty icon={<Film size={22} />} title="Nothing exported yet">What you export from this project is listed here, to play, download and post.</Empty> : <div className={css.waiting}><Spinner size={18} /></div>;
  }
  return (
    <div className={css.files}>
      {making.map((job) => <Making key={job.id} name={job.title} job={job} ways={[{ ...(job.status === 'failed' ? TRY_AGAIN : START_AGAIN), run: () => retryJob(job.id) }]} onForget={() => dismissJob(job.id)} />)}
      {waiting.length > 1 && (
        <div className={css.together}>
          <p>{waiting.length} files wait for their turn.</p>
          <Button size="sm" onClick={() => callOffWaiting(waiting)}>Cancel those that wait</Button>
        </div>
      )}
      {open.map((entry) => <Mine key={entry.id} entry={entry} job={jobs[entry.id]!} />)}
      {open.some((e) => e.jobId && isActive(jobs[e.id])) && <p className={css.meanwhile}>{MEANWHILE}</p>}
      {others.map((job) => <Other key={job.id} job={job} facts={facts[job.id]} />)}
      <Room files={there}>
        {done.length > 1 && (
          <Tip label="A row for each file: its length and shape, the hook, script and button of an ad, the texts for the posts, and whom to name. For whoever uploads them.">
            <Button size="sm" variant="ghost" icon={<Table2 size={13} />} onClick={() => save(new Blob([sheetOf(project, done.map((f) => ({ ...f.facts, fileName: f.fileName, seq: f.seq })))], { type: 'text/csv' }), `${project.name} files.csv`)}>Save a table</Button>
          </Tip>
        )}
      </Room>
      {written.length > 1 && (
        <div className={css.together}>
          <p>{plural(written.length, 'video')} here come with a text for the post.</p>
          <Button size="sm" icon={<FileText size={13} />} onClick={() => save(new Blob([written.map(({ file, posts }) => `${file.fileName}\n\n${printPosts(posts)}`).join('\n\n\n')], { type: 'text/plain' }), `${project.name} posts.txt`)}>Save them as one file</Button>
        </div>
      )}
      {silent.length > 0 && (
        <div className={css.together}>
          <p>{silent.length === 1 ? `"${silent[0]!.name}" has no text for the post yet.` : `${silent.length} videos here have no text for the post yet.`}</p>
          <Button size="sm" icon={<PenLine size={13} />} onClick={() => openPosting(silent[0]!.id)}>Write {silent.length > 1 ? 'them' : 'it'}</Button>
        </div>
      )}
      {rows.slice(0, shown).map(({ row }) => row)}
      {rows.length > shown && <button type="button" className={css.more} onClick={() => setShown(shown + PAGE)}>Show {Math.min(PAGE, rows.length - shown)} more</button>}
    </div>
  );
}

const PAGE = 12;
const MEANWHILE = `Work on meanwhile, here or in other windows. If this page is closed, the export goes on when you open the project again. ${mac ? 'The Mac stays awake until it is done.' : 'Only the computer must not go to sleep.'}`;

/** What the server has, asked for again whenever another one is finished or some are deleted. */
function useServerFiles(projectId: string): { files: Job[] | null; error: Error | null; reload: () => void } {
  const finished = useApp((s) => Object.values(s.jobs).filter((j) => j.projectId === projectId && j.kind === 'export' && j.status === 'done').length);
  const deleted = useDeleting((s) => s.times);
  const [state, setState] = useState<{ files: Job[] | null; error: Error | null }>({ files: null, error: null });
  const [again, setAgain] = useState(0);
  useEffect(() => {
    let current = true;
    api.exports(projectId).then((files) => current && setState({ files, error: null }), (error: Error) => current && setState((s) => ({ ...s, error })));
    return () => void (current = false);
  }, [projectId, finished, deleted, again]);
  return { ...state, reload: () => setAgain((n) => n + 1) };
}

function fromServer(project: Project, folder: string, job: Job, facts: Partial<Facts> = {}): Finished {
  const fileName = job.fileName ?? job.title;
  const beside = facts.settings?.captions === 'file' || facts.settings?.captions === 'both';
  return {
    key: job.id, fileName, url: job.downloadUrl ?? '', sizeBytes: job.sizeBytes ?? 0, at: job.updatedAt, facts, seq: project.sequences[facts.sequenceId ?? job.sequenceId ?? ''],
    path: `${folder}${fileName}`, subtitles: beside ? `/api/exports/${job.id}/subtitles` : null, chapters: job.chapters,
  };
}

const fromHere = (project: Project, entry: Entry): Finished => ({
  key: entry.id, fileName: entry.made!.fileName, url: entry.made!.url, sizeBytes: entry.made!.sizeBytes, at: entry.startedAt, path: null, subtitles: null,
  facts: { ...entry.made!, settings: entry.settings, sequenceId: entry.sequenceId }, seq: project.sequences[entry.sequenceId], entry,
});

// ---------------------------------------------------------------------------------------------------------------------

interface Way {
  label: string;
  tip?: string;
  icon: ReactNode;
  run: () => Promise<unknown>;
}
const CARRY_ON = { label: 'Carry on', tip: 'Goes on where it stopped, with the project as it was when you exported it.', icon: <Play size={12} /> };
const START_AGAIN = { label: 'Start again', icon: <RotateCw size={12} /> };
const TRY_AGAIN = { ...START_AGAIN, label: 'Try again' };
const AS_IT_IS = { ...START_AGAIN, tip: 'From the beginning, with the project as it is now.' };

/** An export in the line of this window. */
function Mine({ entry, job }: { entry: Entry; job: Job }) {
  const there = useProject((p) => !!p.sequences[entry.sequenceId]);
  const again = () => retryJob(job.id);
  const ways: Way[] = job.status === 'cancelled' ? [{ ...START_AGAIN, run: again }]
    : entry.jobId ? [{ ...CARRY_ON, run: again }, ...(there ? [{ ...AS_IT_IS, run: () => startAgain(entry, forget(entry)) }] : [])]
    : [{ ...TRY_AGAIN, run: again }];
  return <Making name={entry.fileName} job={job} ways={ways} onForget={() => forget(entry)} />;
}

/** An export that another window draws, or that failed before this page was opened. */
function Other({ job, facts }: { job: Job; facts: Facts | undefined }) {
  const seq = useProject((p) => p.sequences[facts?.sequenceId ?? '']);
  const name = job.fileName ?? job.title;
  const wish: Wish | null = facts && seq ? { sequenceId: seq.id, settings: facts.settings, name: name.replace(/\.\w+$/, '') } : null;
  const ways: Way[] = [
    ...(job.idle ? [{ ...CARRY_ON, run: () => carryOn(job.id) }] : []),
    ...(wish ? [{ ...AS_IT_IS, run: () => startAgain(wish, drop(job.id)) }] : []),
  ];
  const elsewhere = job.idle ? 'Waits for its turn in another window' : `Another window is making it${job.message ? `. ${job.message}` : ''}`;
  const end = () => drop(job.id);
  return <Making name={name} job={{ ...job, message: elsewhere }} ways={ways} onCancel={end} onForget={end} />;
}

function Making({ name, job, ways, onCancel = () => cancelJob(job.id), onForget }: { name: string; job: Job; ways: Way[]; onCancel?: () => Promise<unknown>; onForget: () => Promise<unknown> }) {
  const busy = isActive(job);
  const failed = job.status === 'failed';
  const act = (work: Promise<unknown>) => void work.catch(showError);
  const kept = ways.some((way) => way.label === CARRY_ON.label) && Math.floor((job.progress ?? 0) * 100);
  return (
    <article className={css.making} data-bad={failed || undefined}>
      <div>
        <b title={name}>{name}</b>
        {busy ? (
          <>
            {placeInLine(job.id) > 1 && <Button size="sm" variant="ghost" icon={<ArrowUpToLine size={13} />} onClick={() => putNext(job.id)}>Make this next</Button>}
            <Button size="sm" variant="ghost" onClick={() => act(onCancel())}>Cancel</Button>
          </>
        ) : (
          <>
            {ways.map(({ label, tip, icon, run }) => {
              const button = <Button key={label} size="sm" icon={icon} onClick={() => act(run())}>{label}</Button>;
              return tip ? <Tip key={label} label={tip}>{button}</Tip> : button;
            })}
            <IconButton size="sm" label="Remove from this list" icon={<X size={13} />} onClick={() => act(onForget())} />
          </>
        )}
      </div>
      {busy && <Progress value={job.status === 'queued' ? 0 : job.progress} />}
      <p>
        {failed ? <><CircleAlert size={13} />{[kept && `Stopped at ${kept}%.`, job.error?.message, job.error?.hint].filter(Boolean).join(' ')}</>
          : job.status === 'cancelled' ? 'Cancelled'
          : (job.message ?? (job.status === 'queued' ? 'Waiting for its turn' : 'Starting'))}
      </p>
    </article>
  );
}

/** What the menu of a finished file offers for getting rid of it. */
function deletions(there: OnDisk[], jobId: string, at: number): MenuEntry[] {
  const older = there.filter((f) => f.at < at).map((f) => f.jobId);
  return [
    'line',
    { label: 'Delete…', icon: <Trash2 size={14} />, tone: 'danger', run: () => openDeleting({ jobIds: [jobId] }) },
    older.length > 0 && { label: `Delete the ${older.length > 1 ? `${older.length} that are` : 'one that is'} older…`, icon: <Trash2 size={14} />, tone: 'danger', run: () => openDeleting({ jobIds: older }) },
  ];
}

const VIDEOS = ['mp4', 'webm', 'mov'];
const PLAYABLE = ['mp4', 'webm', 'mov', 'gif', 'jpg', 'png', 'mp3', 'wav'];

function Ready({ file, canShow, there }: { file: Finished; canShow: boolean; there: OnDisk[] }) {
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
        {lost && lost.length > 0 && <small>Left behind: {lost.join('; ')}</small>}
      </div>
      <a className={css.download} href={url} download={fileName}><Download size={13} />{path ? 'Download' : 'Save again'}</a>
      <Menu align="end" trigger={<IconButton label="More" icon={<Ellipsis size={14} />} />} entries={[
        path ? { label: SHOW_FILE, icon: <FolderOpen size={14} />, run: () => showFile(file.key) } : null,
        canShow ? { label: 'Show it to someone', icon: <MessageSquareShare size={14} />, run: () => openPage([file.key]) } : null,
        path ? { label: 'Copy where the file is', icon: <Copy size={14} />, run: () => void copy(path, 'The path of the file is copied.') } : null,
        file.subtitles ? { label: 'Save the captions (.srt)', icon: <FileText size={14} />, run: () => fetchAndSave(file.subtitles!, `${stem}.srt`) } : null,
        facts.cover ? { label: 'Save the cover (.jpg)', icon: <Image size={14} />, run: () => fetchAndSave(`/api/exports/${file.key}/cover`, `${stem}.jpg`) } : null,
        seq ? { label: postsOf(seq).length ? 'Change the texts for the post' : 'Write a text for the post', icon: <PenLine size={14} />, run: () => openPosting(seq.id) } : null,
        seq ? { label: 'Save a record of AI and sources', icon: <FileText size={14} />, run: record } : null,
        file.entry ? 'line' : null,
        file.entry ? { label: 'Remove from this list', icon: <X size={14} />, run: () => void forget(file.entry!) } : null,
        ...(path ? deletions(there, file.key, file.at) : []),
      ]} />
      {open && <Player url={url} ext={ext} name={fileName} />}
      <Posts seq={seq} chapters={file.chapters} />
    </article>
  );
}

/** A page to show to someone. */
function ReadyPage({ job, page, folder, there }: { job: Job; page: SharedPage | undefined; folder: string; there: OnDisk[] }) {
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
        { label: SHOW_FILE, icon: <FolderOpen size={14} />, run: () => showFile(job.id) },
        { label: 'Add notes that came back', icon: <Inbox size={14} />, run: () => openArrivals() },
        { label: 'Copy where the file is', icon: <Copy size={14} />, run: () => void copy(`${folder}${name}`, 'The path of the file is copied.') },
        ...deletions(there, job.id, job.updatedAt),
      ]} />
    </article>
  );
}

const showFile = (jobId: string): void => void api.showExport(jobId).catch(showError);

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
function Posts({ seq, chapters }: Pick<Finished, 'seq' | 'chapters'>) {
  const posts = [...(seq ? postsOf(seq) : []), ...(chapters ? [chapterPost(chapters)] : [])];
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
  const projectId = useProject((p) => p.id);
  const folder = exportFolder(useApp((s) => s.settings?.dataDir ?? ''), projectId);
  return (
    <>
      <span className={css.folder}>
        <span title={folder}>Kept in {folder}</span>
        <IconButton size="sm" label="Copy where the folder is" icon={<Copy size={13} />} onClick={() => void copy(folder, 'The path of the folder is copied.')} />
      </span>
      <Button size="lg" icon={<FolderOpen size={15} />} onClick={() => void api.showExports(projectId).catch(showError)}>Open the folder</Button>
    </>
  );
}
