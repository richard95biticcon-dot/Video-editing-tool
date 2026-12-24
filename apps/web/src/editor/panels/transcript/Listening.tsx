/** What every form that asks for the words of a recording shares: the last try and what came of it, a transcript somebody has already, and models that tell voices apart. */
import type { Asset, Job, ModelInfo } from '@cutroom/core';
import { CircleAlert, FileText, Users } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useModels } from '../../../ai/generate';
import { priceTag, providerName } from '../../../kit';
import { openSettings, showError, useApp } from '../../../state/app';
import { cancelJob } from '../../../state/tasks';
import { giveTranscript, pickFiles, TRANSCRIPT_TYPES } from '../../../state/uploads';
import { Button, Progress, Spinner } from '../../../ui';
import css from './listening.module.css';

export const transcriptName = ({ name }: Pick<Asset, 'name'>): string => `Transcript of ${name}`;

export const isRunning = (job: Job | undefined): job is Job & { status: 'running' | 'queued' } => job?.status === 'running' || job?.status === 'queued';

/** The transcription of these recordings that is running, and otherwise the last one. A model in the browser names its task but not the file. */
function lastTry(jobs: Record<string, Job>, assets: Asset[]): Job | undefined {
  const tries = Object.values(jobs).filter((j) => j.kind === 'transcribe' && assets.some((a) => j.assetId === a.id || j.request?.inputs?.audio === a.id || j.title === transcriptName(a)));
  return tries.find(isRunning) ?? tries.sort((a, b) => b.createdAt - a.createdAt)[0];
}
export const useLastTry = (assets: Asset[]): Job | undefined => useApp((s) => lastTry(s.jobs, assets));

/** Runs the work of a form. What goes wrong with the task stays in the form (see WentWrong), and is told in a message only when the form is gone or there never was a task. */
export function useListening(assets: Asset[]): { job: Job | undefined; busy: boolean; start: (work: () => Promise<unknown>) => void } {
  const job = useLastTry(assets);
  const [busy, setBusy] = useState(false);
  const open = useRef(false);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);
  const start = (work: () => Promise<unknown>) => {
    setBusy(true);
    work().catch((error: Error) => {
      if (!open.current || lastTry(useApp.getState().jobs, assets)?.error?.message !== error.message) showError(error);
    }).finally(() => setBusy(false));
  };
  return { job, busy, start };
}

export const KEEPS_ON = 'You can go on with something else. It keeps running while this window is open.';

/** While somebody listens. Before there is a task, there is nothing to stop. */
export function Getting({ job, saying = 'Listening to the recording', children }: { job: Job | undefined; saying?: string; children?: ReactNode }) {
  const now = isRunning(job) ? job : undefined;
  return (
    <div className={css.getting} role="status">
      <span><Spinner size={13} /> {now?.message ?? (now?.status === 'queued' ? 'Waiting for its turn' : saying)}</span>
      {now && <Button size="sm" variant="ghost" onClick={() => void cancelJob(now.id).catch(showError)}>Stop</Button>}
      <Progress value={now ? now.progress : null} tone="ai" />
      {children && <small>{children}</small>}
    </div>
  );
}

/** What went wrong the last time with this model. It stays until somebody tries again or goes another way. */
export function WentWrong({ job, model }: { job: Job | undefined; model: ModelInfo | null }) {
  if (!job?.error || isRunning(job) || job.modelId !== model?.id) return null;
  return <p className={css.wrong} role="alert"><CircleAlert size={14} /><span><b>{job.error.message}</b> {job.error.hint}</span></p>;
}

/** Takes the .srt or .vtt that another program made of the recording. */
export function OwnTranscript({ asset, onDone }: { asset: Asset; onDone?: () => void }) {
  const [busy, setBusy] = useState(false);
  const choose = async () => {
    const [picked] = await pickFiles({ multiple: false, accept: TRANSCRIPT_TYPES });
    if (!picked) return;
    setBusy(true);
    try {
      await giveTranscript(asset.id, picked.file);
      onDone?.();
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  };
  return <Button block busy={busy} icon={<FileText size={14} />} onClick={() => void choose()}>Use a transcript you have <small className={css.kinds}>.srt, .vtt</small></Button>;
}

/** Only some models tell voices apart, and nobody finds that out before all of a talk between two people is said by one. */
export function VoicesApart({ model, onPick }: { model: ModelInfo | null; onPick: (modelId: string) => void }) {
  const able = useModels('transcribe').filter((m) => m.voicesApart);
  const best = able.find((m) => m.available) ?? able[0];
  if (!model || model.voicesApart || !best) return null;
  return (
    <div className={css.apart}>
      <Users size={14} />
      <p>Do several people speak? {best.name} tells their voices apart, for {priceTag(best)}.{!best.available && ` It needs a key for ${providerName(best.provider)}.`}</p>
      {best.available ? <Button size="sm" onClick={() => onPick(best.id)}>Take it</Button> : <Button size="sm" onClick={() => openSettings('keys')}>Add a key</Button>}
    </div>
  );
}
