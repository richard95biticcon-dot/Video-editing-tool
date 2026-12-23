import type { Asset } from '@cutroom/core';
import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { ensureTranscripts } from '../../../ai/actions';
import type { MakeRequest } from '../../../ai/generate';
import { ModelSelect, useEstimate, useModel } from '../../../kit';
import { money, plural } from '../../../lib/format';
import { Button, Progress, Row, Spinner } from '../../../ui';
import { isRunning, OwnTranscript, transcriptName, useListening, VoicesApart, WentWrong } from './Listening';
import css from './script.module.css';

/** Transcribes what is on the timeline and has no words yet. `about` says it for recordings from elsewhere, `files={false}` stands where another button takes .srt files. */
export function GetTimelineWords({ assets, action = 'Get the words', about, files = true, onReady }: { assets: Asset[]; action?: string; about?: string; files?: boolean; onReady?: () => void }) {
  const [modelId, setModelId] = useState<string | null>(null);
  const model = useModel('transcribe', modelId);
  const { job, busy, start } = useListening(assets);
  const one = assets.length === 1 ? assets[0]! : null;
  const { usd, error } = useEstimate(model ? assets.map((a): MakeRequest => ({ capability: 'transcribe', name: transcriptName(a), modelId: model.id, inputs: { audio: a.id } })) : null);
  const listen = () => start(async () => {
    const done = await ensureTranscripts(assets.map((a) => a.id), { quiet: 'also failures', ...(model ? { modelId: model.id } : {}), ...(typeof usd === 'number' ? { approvedUsd: usd } : {}) });
    if (done) onReady?.();
  });
  if (busy || isRunning(job)) return <div className={css.form} role="status"><p className={css.busy}><Spinner size={13} /> {(isRunning(job) && job.message) || 'Listening to the recording'}</p><Progress value={isRunning(job) ? job.progress : null} tone="ai" /></div>;
  return (
    <div className={css.form}>
      <p>{about ?? (one ? `"${one.name}" has no transcript yet.` : `${plural(assets.length, 'file')} on the timeline have no transcript yet.`)}</p>
      <WentWrong job={job} model={model} />
      <Row label="Listen with"><ModelSelect capability="transcribe" value={model?.id ?? null} onChange={setModelId} /></Row>
      <Button variant="ai" block disabled={!model || !!error} icon={<Sparkles size={14} />} onClick={listen}>
        {action}{typeof usd === 'number' && <span className={css.price}>{usd === 0 ? 'free' : money(usd)}</span>}
      </Button>
      {error && <small>{error.message}</small>}
      {one && files && <OwnTranscript asset={one} {...(onReady ? { onDone: onReady } : {})} />}
      <VoicesApart model={model} onPick={setModelId} />
    </div>
  );
}
