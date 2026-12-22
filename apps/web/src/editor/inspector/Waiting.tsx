/** What a clip without media offers: what is being made for it, why nothing came, or which shot is missing. */
import { exactFps, isEmptyPlace, type Clip, type Job } from '@cutroom/core';
import { FolderOpen, RotateCcw, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Made, MakeRequest } from '../../ai/generate';
import { MakeButton, pickAsset } from '../../kit';
import { useApp } from '../../state/app';
import { getProject, run, useSequence } from '../../state/project';
import { openGenerate } from '../../state/view';
import { Button } from '../../ui';
import { fillPlaces } from '../places';
import css from './head.module.css';
import { MakeForm, Making } from './MakeForm';
import { active, fillShot, reserveInstead, spokenOver } from './remake';

export function Waiting({ clip }: { clip: Clip }) {
  if (isEmptyPlace(clip)) return clip.pendingJobId ? <Pending clip={clip} jobId={clip.pendingJobId} /> : <Empty clip={clip} />;
  return clip.note === 'shot-needed' && clip.text ? <MissingShot clip={clip} /> : null;
}

const Block = ({ title, about, children }: { title?: string; about?: string | undefined; children: ReactNode }) => (
  <div className={css.block}>
    {title && <b>{title}</b>}
    {about && <p>{about}</p>}
    {children}
  </div>
);

async function useOwn(clip: Clip): Promise<void> {
  const sound = clip.kind === 'audio';
  const assetId = await pickAsset({ title: sound ? 'Choose a sound for this place' : 'Choose a video or picture for this place', kinds: sound ? ['audio'] : ['video', 'image'] });
  if (assetId) fillPlaces(clip, [assetId]);
}
const OwnButton = ({ clip }: { clip: Clip }) => <Button size="sm" icon={<FolderOpen size={13} />} onClick={() => void useOwn(clip)}>Use my own instead</Button>;

function Pending({ clip, jobId }: { clip: Clip; jobId: string }) {
  const job = useApp((s) => s.jobs[jobId]);
  return (
    <Block>
      {job && active(job) ? <Making job={job}><OwnButton clip={clip} /></Making> : (
        <>
          <p>This is being made. It takes its place here as soon as it is ready.</p>
          <div className={css.row}><OwnButton clip={clip} /></div>
        </>
      )}
    </Block>
  );
}

/** The clip lost its link to the task when that ended, so its name has to do. */
const lastTry = (jobs: Record<string, Job>, name: string): Job | undefined => Object.values(jobs).filter((j) => j.kind === 'generate' && (j.status === 'failed' || j.status === 'cancelled') && (j.request?.name ?? j.title) === name).sort((a, b) => b.updatedAt - a.updatedAt)[0];

function Empty({ clip }: { clip: Clip }) {
  const name = clip.name.replace(/^Failed: /, '');
  const job = useApp((s) => lastTry(s.jobs, name));
  const { request } = job ?? {};
  const again: MakeRequest | null = request ? { ...request, name } : null;
  return (
    <Block title={job?.status === 'cancelled' ? 'Making this was stopped' : job ? 'This could not be made' : 'Nothing is here yet'} about={job ? [job.error?.message, job.error?.hint].filter(Boolean).join(' ') : 'Drop a file on it in the timeline, or pick one here. Places with the same name are filled together.'}>
      <div className={css.row}>
        {again ? <MakeButton size="sm" request={again} onMade={(made) => reserveInstead(clip, name, made)}>Try again</MakeButton>
          : <Button size="sm" variant="ai" icon={<RotateCcw size={13} />} onClick={() => openGenerate({ capability: clip.kind === 'audio' ? 'voiceover' : clip.kind === 'image' ? 'text-to-image' : 'text-to-video' })}>Make it</Button>}
        <OwnButton clip={clip} />
        <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} onClick={() => run('delete_clips', { clipIds: [clip.id] })}>Remove</Button>
      </div>
    </Block>
  );
}

function MissingShot({ clip }: { clip: Clip }) {
  const fps = useSequence((s) => exactFps(s.fps));
  const wanted = clip.text!.text.replace(/^SHOT NEEDED\s*/, '');
  const choose = async () => {
    const assetId = await pickAsset({ title: 'Choose the shot', about: wanted, kinds: ['video', 'image'] });
    const asset = assetId ? getProject().assets[assetId] : undefined;
    if (!asset) return;
    const part = asset.kind === 'video' && spokenOver(clip) ? 'picture' : 'both';
    fillShot(clip, (place, seconds, options) => run('add_clip', { ...place, assetId: asset.id, part, ...(asset.kind === 'image' ? { duration: seconds } : { to: Math.min(seconds, asset.duration) }) }, options).output.clipId);
  };
  const reserve = (made: Made) => fillShot(clip, (place, seconds, options) => run('add_placeholder', { ...place, kind: 'video', duration: seconds, jobId: made.jobId, name: nameOf(wanted) }, options).output.clipId);
  return (
    <Block title="This shot is still missing" about="Film it, pick something you have, or let the AI make it.">
      <div className={css.row}><Button size="sm" variant="primary" icon={<FolderOpen size={13} />} onClick={() => void choose()}>Choose a video or picture</Button></div>
      <MakeForm
        id={`shot ${clip.id}`} target={clip.id} capability="text-to-video" words={{ label: 'What happens in the shot', example: 'A hand slides a fried egg onto a plate.' }} start={{ prompt: wanted }} seconds={clip.duration / fps}
        complete={(request) => ({ ...request, name: nameOf(wanted), role: 'broll' })} action="Make it" onMade={reserve}
      />
    </Block>
  );
}

const nameOf = (wanted: string): string => (wanted.length > 60 ? `${wanted.slice(0, 60).replace(/\s+\S*$/, '')}…` : wanted);
