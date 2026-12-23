import type { Asset, Job } from '@cutroom/core';
import { Columns2, FolderOpen, MoreHorizontal, Plus, RotateCcw, X } from 'lucide-react';
import { useMemo } from 'react';
import { CAPABILITY_NAMES } from '../../../ai/generate';
import { hears } from '../../../ai/outcome';
import { Thumb } from '../../../kit';
import { endDrag, startDrag } from '../../../lib/drag';
import { ago, clock, cx, money } from '../../../lib/format';
import { showError, useApp } from '../../../state/app';
import { getProject, run, useProject } from '../../../state/project';
import { cancelJob, retryJob } from '../../../state/tasks';
import { showInLibrary, type MakeDraft } from '../../../state/view';
import { takesKnown } from '../../../takes/entries';
import { openTakesOf } from '../../../takes/store';
import { Button, IconButton, Menu, Progress, type MenuEntry } from '../../../ui';
import { addToTimeline } from '../../actions';
import { Section } from '../parts';
import { fill, useBench } from './bench';
import css from './generate.module.css';
import { groupOf, type JobKind } from './jobs';

const MOST = 30;

/** Puts the files something was made from back where they belong. Only their order was kept. */
function draftOf(asset: Asset): MakeDraft | null {
  const { ai } = asset;
  if (!ai || !(ai.capability in CAPABILITY_NAMES)) return null;
  const { assets } = getProject();
  const from = (ai.sourceAssetIds ?? []).flatMap((id) => assets[id] ?? []);
  const capability = ai.capability as MakeDraft['capability'];
  const settings = { ...(ai.prompt ? { prompt: ai.prompt } : {}), params: (ai.params ?? {}) as NonNullable<MakeDraft['params']> };
  if (hears(capability)) return { capability, inputs: from[0] ? { audio: from[0].id } : {}, ...settings };
  const pictures = from.filter((a) => a.kind === 'image').map((a) => a.id);
  const video = from.find((a) => a.kind === 'video')?.id;
  const audio = from.find((a) => a.kind === 'audio')?.id;
  const [image, ...others] = pictures;
  const moving = ai.capability === 'image-to-video';
  const inputs = {
    ...(ai.capability === 'text-to-video' ? (pictures.length ? { references: pictures } : {}) : { ...(image ? { image } : {}), ...(moving && others[0] ? { endImage: others[0] } : {}), ...(!moving && others.length ? { references: others } : {}) }),
    ...(video ? { video } : {}), ...(audio ? { audio } : {}),
  };
  return { capability, inputs, ...settings };
}

/** What a finished piece is usually wanted for next. */
function nextSteps(asset: Asset): MenuEntry[] {
  const { id, kind, hasAudio } = asset;
  const go = (label: string, draft: MakeDraft): MenuEntry => ({ label, tone: 'ai', run: () => fill(draft) });
  return [
    ...(kind === 'image' ? [go('Bring it to life', { capability: 'image-to-video', inputs: { image: id } }), go('Change something in it', { capability: 'edit-image', inputs: { image: id } }), go('Cut it out', { capability: 'remove-background', inputs: { image: id } }), go('Sharpen it', { capability: 'upscale-image', inputs: { image: id } })] : []),
    ...(kind === 'video' ? [go('Change something in it', { capability: 'edit-video', inputs: { video: id } }), go('Take something out', { capability: 'erase-from-video', inputs: { video: id } }), go('Paint beyond the edges', { capability: 'outpaint-video', inputs: { video: id } }), go('Sharpen it', { capability: 'upscale-video', inputs: { video: id } }), go('Cut it out', { capability: 'remove-video-background', inputs: { video: id } })] : []),
    ...(kind === 'audio' && hasAudio ? [go('Let a presenter say it', { capability: 'avatar', inputs: { audio: id } }), go('Clean it up', { capability: 'clean-voice', inputs: { audio: id } }), go('Say it in another voice', { capability: 'change-voice', inputs: { audio: id } }), go('Split voice, music and effects', { capability: 'split-sound', inputs: { audio: id } })] : []),
    'line',
    { label: 'Show in media', icon: <FolderOpen size={14} />, run: () => showInLibrary(id) },
    { label: 'Delete', tone: 'danger', run: () => void run('remove_assets', { assetIds: [id], removeClips: true }) },
  ];
}

/** Everything made here for this kind of job, the newest or the chosen one large. */
export function Results({ job }: { job: JobKind }) {
  const assets = useProject((p) => p.assets);
  const shown = useBench((s) => s.shown);
  const group = groupOf(job.id);
  const made = useMemo(() => {
    const kinds = new Set<string>(group.jobs.flatMap((j) => j.does));
    // Cutouts made in this browser come in as ordinary files.
    return Object.values(assets).filter((a) => (a.ai ? kinds.has(a.ai.capability) : group.id === 'improve' && a.role === 'cutout')).sort((a, b) => b.createdAt - a.createdAt);
  }, [assets, group]);
  const current = made.find((a) => a.id === shown) ?? made[0];
  const splits = job.does[0] === 'split-sound';
  const jobs = useApp((s) => s.jobs);
  const projectId = useProject((p) => p.id);
  const splitting = splits ? Object.values(jobs).filter((j) => j.kind === 'split' && j.projectId === projectId && active(j)) : [];
  if (!current && !splitting.length) return null;
  return (
    <Section title="Made so far" count={made.length} fold={`made-${group.id}`}>
      {splitting.map((j) => <Splitting key={j.id} job={j} />)}
      {current && <Result asset={current} />}
      {made.length > 1 && (
        <div className={css.made}>
          {made.slice(0, MOST).map((asset) => (
            <button
              key={asset.id}
              type="button"
              title={asset.name}
              aria-label={asset.name}
              data-on={asset.id === current?.id || undefined}
              draggable
              onDragStart={(e) => startDrag(e, { type: 'assets', ids: [asset.id] }, asset.name)}
              onDragEnd={endDrag}
              onClick={() => useBench.setState({ shown: asset.id })}
              onDoubleClick={() => addToTimeline([asset.id])}
            >
              <Thumb asset={asset} className={css.tile} />
            </button>
          ))}
        </div>
      )}
    </Section>
  );
}

const active = (job: Job | undefined): boolean => job?.status === 'queued' || job?.status === 'running';

/** Nobody knows how many files will come out of it, so it has none until they are there. */
function Splitting({ job }: { job: Job }) {
  return (
    <article className={css.result}>
      <Progress value={job.status === 'queued' ? 0 : job.progress} tone="ai" />
      <b title={job.title}>{job.title}</b>
      <small>{job.message ?? (job.status === 'queued' ? 'Waiting for its turn' : 'Being made')}</small>
      <div className={css.actions}><Button size="sm" variant="ghost" icon={<X size={13} />} onClick={() => void cancelJob(job.id).catch(showError)}>Stop</Button></div>
    </article>
  );
}

function Result({ asset }: { asset: Asset }) {
  const { ai } = asset;
  const job = useApp((s) => Object.values(s.jobs).find((j) => j.kind === 'generate' && j.assetId === asset.id));
  const model = useApp((s) => s.models?.find((m) => m.id === ai?.model)?.name) ?? ai?.model;
  const ready = asset.status === 'ready';
  const draft = draftOf(asset);
  const takes = takesKnown(asset);
  const facts = [model, asset.duration > 0 && clock(asset.duration), ai?.costUsd ? money(ai.costUsd) : null, ago(asset.createdAt)].filter(Boolean).join(' · ');
  return (
    <article className={css.result}>
      <div className={cx(css.stage, asset.kind === 'audio' && css.heard)} draggable={ready} onDragStart={(e) => startDrag(e, { type: 'assets', ids: [asset.id] }, asset.name)} onDragEnd={endDrag}>
        {!ready || asset.kind === 'audio' ? <Thumb asset={asset} className={css.wait} scrub={false} badge={false} /> : asset.kind === 'image' ? <img src={asset.files.original} alt={ai?.prompt ?? asset.name} data-clear={asset.hasAlpha || undefined} draggable={false} /> : (
          <video key={asset.id} src={asset.files.proxy ?? asset.files.original} poster={asset.files.poster} data-clear={asset.hasAlpha || undefined} controls loop playsInline />
        )}
      </div>
      {ready && asset.kind === 'audio' && <audio key={asset.id} src={asset.files.original} controls />}
      {active(job) && <Progress value={job!.status === 'queued' ? 0 : job!.progress} tone="ai" />}
      <b title={asset.name}>{asset.name}</b>
      <small>{active(job) ? (job!.message ?? 'Being made') : facts}</small>
      {asset.status === 'error' && <p data-bad>{asset.error ?? 'This did not work.'}</p>}
      <div className={css.actions}>
        {ready && <Button size="sm" icon={<Plus size={13} />} onClick={() => addToTimeline([asset.id])}>Add to timeline</Button>}
        {active(job) && <Button size="sm" variant="ghost" icon={<X size={13} />} onClick={() => void cancelJob(job!.id).catch(showError)}>Stop</Button>}
        {job && (job.status === 'failed' || job.status === 'cancelled') && <Button size="sm" icon={<RotateCcw size={13} />} onClick={() => void retryJob(job.id).catch(showError)}>Try again</Button>}
        {draft && <Button size="sm" variant="ghost" onClick={() => fill(draft, ai!.model)}>Use as a start</Button>}
        <span />
        {ready && <Menu align="end" trigger={<IconButton size="sm" label="What next" icon={<MoreHorizontal size={15} />} />} entries={() => nextSteps(asset)} />}
      </div>
      {takes > 1 && <Button size="sm" block icon={<Columns2 size={13} />} title="Side by side, playing together. Keep the best one." onClick={() => openTakesOf(asset)}>Compare {takes} takes</Button>}
    </article>
  );
}
