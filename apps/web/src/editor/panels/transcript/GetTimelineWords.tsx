import type { Asset } from '@cutroom/core';
import { Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ensureTranscripts } from '../../../ai/actions';
import type { MakeRequest } from '../../../ai/generate';
import { ModelSelect, useEstimate, useModel } from '../../../kit';
import { money, plural } from '../../../lib/format';
import { showError, useApp } from '../../../state/app';
import { Button, Progress, Row, Spinner } from '../../../ui';
import css from './script.module.css';

/** Transcribes what is on the timeline and has no words yet. For several files the price of all of them is asked first. */
export function GetTimelineWords({ assets, action = 'Get the words', onReady }: { assets: Asset[]; action?: string; onReady?: () => void }) {
  const [modelId, setModelId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const model = useModel('transcribe', modelId);
  const job = useApp((s) => Object.values(s.jobs).find((j) => j.kind === 'transcribe' && (j.status === 'running' || j.status === 'queued') && assets.some((a) => j.assetId === a.id || j.request?.inputs?.audio === a.id || j.title === `Transcript of ${a.name}`)));
  const one = assets.length === 1 ? assets[0]! : null;
  const request = useMemo((): MakeRequest | null => (model && one ? { capability: 'transcribe', name: `Transcript of ${one.name}`, modelId: model.id, inputs: { audio: one.id } } : null), [model?.id, one?.id, one?.name]);
  const { usd, error } = useEstimate(request);
  const start = async () => {
    setBusy(true);
    try {
      const done = await ensureTranscripts(assets.map((a) => a.id), { ...(model ? { modelId: model.id } : {}), ...(typeof usd === 'number' ? { approvedUsd: usd } : {}) });
      if (done) onReady?.();
    } catch (e) {
      showError(e);
    } finally {
      setBusy(false);
    }
  };
  if (job || busy) return <div className={css.form} role="status"><p className={css.busy}><Spinner size={13} /> {job?.message ?? 'Listening to the recording'}</p><Progress value={job?.progress ?? null} tone="ai" /></div>;
  return (
    <div className={css.form}>
      <p>{one ? `"${one.name}" has no transcript yet.` : `${plural(assets.length, 'file')} on the timeline have no transcript yet.`}</p>
      <Row label="Listen with"><ModelSelect capability="transcribe" value={model?.id ?? null} onChange={setModelId} /></Row>
      <Button variant="ai" block disabled={!model || !!error} icon={<Sparkles size={14} />} onClick={() => void start()}>
        {action}{typeof usd === 'number' && <span className={css.price}>{usd === 0 ? 'free' : money(usd)}</span>}
      </Button>
      {error && <small>{error.message}</small>}
    </div>
  );
}
