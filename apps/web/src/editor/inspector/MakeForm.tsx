/** The form behind everything the AI can make for a clip: the words, the model, its settings and the price. */
import type { Asset, Capability, Job, ModelInfo } from '@cutroom/core';
import { useMemo, useState, type ReactNode } from 'react';
import { create } from 'zustand';
import { fittingSettings } from '../../ai/fitting';
import { takesClicks, type Made, type MakeOptions, type MakeRequest } from '../../ai/generate';
import { MakeButton, ModelSelect, ModelSettings, NeedsKey, useModel, type Settings } from '../../kit';
import { showError } from '../../state/app';
import { perProject } from '../../state/perProject';
import { cancelJob } from '../../state/tasks';
import { Button, Progress, Row, TextArea } from '../../ui';
import css from './making.module.css';
import { hasClicks, Points, type Shown } from './Points';
import { follow, useStartedJob } from './remake';

/** Which part of a recording to use follows from the clip, points are clicked on the picture, and a seed is for another day. */
const NOT_SHOWN = ['from', 'to', 'seed', 'points'];

interface Draft {
  /** Null: the best one there is a key for. */
  modelId: string | null;
  prompt: string;
  /** Only what the person has set. */
  values: Settings;
}
const EMPTY: Draft = { modelId: null, prompt: '', values: {} };

/** Kept while the project is open, so that the next clip can get the same treatment. */
const useDrafts = create<Record<string, Draft>>(() => ({}));
perProject(useDrafts);

export interface Words {
  label: string;
  example: string;
  /** Starting points, a click away: what the button says and what it writes. */
  ideas?: readonly (readonly [name: string, text: string])[];
}

interface MakeFormProps {
  /** Tells the forms apart. */
  id: string;
  /** What it is made for, so that a running task shows up in the right place again. */
  target: string;
  capability: Capability;
  /** What to write. As a function: only for models that read it. */
  words?: Words | ((model: ModelInfo) => Words | undefined) | undefined;
  /** Filled in until somebody changes it. */
  start?: Partial<Draft>;
  /** Settings that follow from the clip, for the chosen model. */
  fitting?: (model: ModelInfo) => Settings;
  /** Seconds the result should cover. */
  seconds?: number;
  /** The picture it works on, for models that have to be shown what to keep. */
  picture?: Asset;
  /** The clip in which a film is shown, to click on what it shows at the playhead. */
  shown?: Shown;
  /** Second of the film whose picture is clicked on to show what should go. */
  goesAt?: number;
  /** What was clicked on before. */
  points?: string | undefined;
  /** Adds what it works on and what it is called. */
  complete: (request: MakeRequest) => MakeRequest;
  /** What is still to do before it can start. */
  missing?: string | undefined;
  /** Leaves out models that cannot do this. */
  fits?: (model: ModelInfo) => boolean;
  /** Settings that are not for the person to choose here. */
  omit?: readonly string[];
  /** Makes what the request still needs, once the price is agreed. */
  prepare?: MakeOptions['prepare'];
  /** What the person should know about what they are asking for. */
  note?: (request: MakeRequest) => string | null;
  action: string;
  onMade: (made: Made, request: MakeRequest) => void;
  /** Whatever else has to be chosen. */
  children?: ReactNode;
}

export function MakeForm({ id, target, capability, words: wanted, start, fitting, seconds, picture, shown: place, goesAt, points: before = '', complete, missing, fits, omit = [], prepare, note, action, onMade, children }: MakeFormProps) {
  const draft = useDrafts((s) => s[id]) ?? { ...EMPTY, ...start };
  const change = (patch: Partial<Draft>) => useDrafts.setState({ [id]: { ...draft, ...patch } });
  const model = useModel(capability, draft.modelId, fits);
  const [points, setPoints] = useState(before);
  const key = `${target} ${id}`;
  const job = useStartedJob(key);
  const base = useMemo(() => (model ? { ...fittingSettings(model, seconds), ...fitting?.(model) } : {}), [model, seconds, fitting]);
  if (!model) return <NeedsKey capability={capability} />;

  const words = typeof wanted === 'function' ? wanted(model) : wanted;
  const prompt = words ? draft.prompt.trim() : '';
  const known = Object.fromEntries(Object.entries(draft.values).filter(([name]) => model.params.some((p) => p.key === name)));
  const shown: Settings = { ...base, ...known };
  const pointing = picture && takesClicks(model);
  const why = missing ?? (words && model.needsPrompt && !prompt ? 'Write what it should be first' : pointing && !hasClicks(points) ? 'Click on the picture first' : undefined);
  const request = why ? null : complete({ capability, modelId: model.id, params: { ...shown, ...(pointing ? { points } : {}) }, ...(prompt ? { prompt } : {}) });
  const told = request && note?.(request);
  return (
    <div className={css.form}>
      {words && (
        <>
          <TextArea rows={3} aria-label={words.label} placeholder={words.example} value={draft.prompt} onChange={(e) => change({ prompt: e.target.value })} onKeyDown={(e) => e.stopPropagation()} />
          {words.ideas && <div className={css.ideas}>{words.ideas.map(([name, text]) => <button key={name} type="button" title={text} onClick={() => change({ prompt: text })}>{name}</button>)}</div>}
        </>
      )}
      {children}
      <Row label="Model"><ModelSelect capability={capability} value={model.id} onChange={(modelId) => change({ modelId, values: {} })} fits={fits} /></Row>
      {pointing && !job && <Points asset={picture} value={points} onChange={setPoints} shown={place} goesAt={goesAt} look={model.inBrowser} />}
      <ModelSettings model={model} values={shown} omit={[...NOT_SHOWN, ...omit]} onChange={(next) => change({ values: Object.fromEntries(Object.entries(next).filter(([name, value]) => name in known || value !== base[name])) })} />
      {told && <p className={css.why}>{told}</p>}
      {job ? <Making job={job} /> : (
        <MakeButton
          block request={request} prepare={prepare} why={why} onMade={(made) => {
            follow(key, made.jobId);
            onMade(made, request!);
          }}
        >
          {action}
        </MakeButton>
      )}
    </div>
  );
}

/** Something on its way, with the way out. */
export function Making({ job, children }: { job: Job; children?: ReactNode }) {
  const queued = job.status === 'queued';
  return (
    <div className={css.making}>
      <p><span>{queued ? 'Waiting for its turn' : (job.message ?? 'Being made')}</span>{!queued && job.progress !== null && <b>{Math.round(job.progress * 100)}%</b>}</p>
      <Progress value={queued ? 0 : job.progress} tone="ai" />
      <div>
        <Button size="sm" onClick={() => void cancelJob(job.id).catch(showError)}>Cancel</Button>
        {children}
      </div>
    </div>
  );
}
