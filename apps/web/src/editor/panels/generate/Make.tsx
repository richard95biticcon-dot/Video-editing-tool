import { exactFps, speakingSeconds, type Asset, type ModelInfo } from '@cutroom/core';
import { CornerUpLeft, Sparkles } from 'lucide-react';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { fittingSettings, videoSeconds } from '../../../ai/fitting';
import { bestFor, needsClick, secondsSent, useModels } from '../../../ai/generate';
import type { Params } from '../../../ai/outcome';
import { writePrompt } from '../../../ai/prompts';
import { peopleShown } from '../../../casting/consent';
import { openCasting } from '../../../casting/open';
import { asPerson } from '../../../casting/mark';
import { Agreement } from '../../../casting/People';
import { AssetRow, AssetSlot, ModelSelect, ModelSettings, NeedsKey, useEstimate, useModel } from '../../../kit';
import { clock, money } from '../../../lib/format';
import { hasKey, openSettings, showError, useApp } from '../../../state/app';
import { getProject, useProject, useSequence } from '../../../state/project';
import { useTransport } from '../../../state/transport';
import { Button, Row, Segmented, TextArea, Toggle } from '../../../ui';
import { PanelBody, Section } from '../parts';
import { begin, setForm, useBench, useForm } from './bench';
import css from './generate.module.css';
import type { JobKind, Slot } from './jobs';
import { capabilityOf, prepare, presentInputs, settingsFor, wordless, type Form } from './prepare';
import { Results } from './Results';
import { Shots } from './Shots';

/** What people change most. The rest is folded away. */
const FIRST = ['avatarId', 'voiceId', 'aspect', 'seconds', 'mood', 'sound', 'speed'];
const SLOTS: Slot[] = ['image', 'endImage', 'video', 'audio', 'references'];

/** Music is as long as the video unless somebody says otherwise, and what is painted around a video cuts nothing off it. */
const fittingFor = (model: ModelInfo, { video }: Form['inputs']): Params =>
  fittingSettings(model, model.capability === 'music' ? videoSeconds() || undefined : undefined, model.capability === 'outpaint-video' ? getProject().assets[video ?? ''] : undefined);
const typed = (model: ModelInfo): boolean => !needsClick(model);

export function Make({ job }: { job: JobKind }) {
  const form = useForm(job.id);
  const assets = useProject((p) => p.assets);
  const capability = capabilityOf(job, form.inputs, assets);
  return capability ? <WithModel key={capability} job={job} form={form} assets={assets} capability={capability} /> : (
    <>
      <PanelBody>
        <div className={css.form}><Slots job={job} form={form} assets={assets} model={null} /></div>
        <Results job={job} />
      </PanelBody>
      <footer className={css.foot}><Button variant="ai" block disabled icon={<Sparkles size={14} />}>Choose a picture or video first</Button></footer>
    </>
  );
}

function WithModel({ job, form, assets, capability }: { job: JobKind; form: Form; assets: Record<string, Asset>; capability: ModelInfo['capability'] }) {
  const models = useModels(capability);
  const model = useModel(capability, form.modelId ?? bestFor(models, secondsSent({ inputs: form.inputs, params: form.values }))?.id ?? null, typed);
  const results = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const chosen = useBench((s) => s.places[job.id]);
  const places = chosen ?? job.places;
  // The open sequence decides about shapes and lengths, so a change there has to reach the form.
  const { width, height } = useSequence((s) => s);
  const { request, missing } = useMemo(() => (model ? prepare(job, model, form, assets, fittingFor(model, form.inputs)) : { request: null, missing: null }), [job, model, form, assets, width, height]);
  const quote = useEstimate(request);
  const versions = job.versions ? form.versions : 1;
  const start = () => {
    if (!request || busy) return;
    setBusy(true);
    begin(request, versions, quote.usd, places)
      .then(() => results.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
      .catch(showError)
      .finally(() => setBusy(false));
  };
  const total = typeof quote.usd === 'number' ? quote.usd * versions : quote.usd;
  const wrong = quote.error?.message;
  return (
    <>
      <PanelBody>
        <div className={css.form}>
          <Slots job={job} form={form} assets={assets} model={model ?? models[0] ?? null} />
          {job.prompt && !(model && wordless(model)) && !(model?.script && model.capability === 'avatar' && form.inputs.audio) && <Words job={job} form={form} model={model} onStart={start} />}
          {job.tip && <p className={css.hint}>{job.tip}</p>}
        </div>
        <Section title="Model">
          {model ? <Choices job={job} form={form} model={model} models={models} /> : <NeedsKey capability={capability} />}
        </Section>
        <div ref={results}><Results job={job} /></div>
      </PanelBody>
      <footer className={css.foot}>
        {!job.shelved && <PlaceToggle job={job} on={places} versions={versions} />}
        <Button variant="ai" block busy={busy} disabled={!request} icon={<Sparkles size={14} />} onClick={start}>
          {missing ?? (versions > 1 ? `Make ${versions} versions` : 'Make it')}
          {!missing && total !== undefined && <span className={css.price}>{total === null ? 'price unknown' : total === 0 ? 'free' : money(total)}</span>}
        </Button>
        {!missing && (wrong || quote.explain) && <p data-bad={wrong ? true : undefined}>{wrong ? [wrong, quote.error?.hint].filter(Boolean).join(' ') : quote.explain}</p>}
      </footer>
    </>
  );
}

function PlaceToggle({ job, on, versions }: { job: JobKind; on: boolean; versions: number }) {
  const fps = useSequence((s) => s.fps);
  const at = useTransport((s) => Math.floor(s.frame / exactFps(fps)));
  return <Toggle label={`Put ${versions > 1 ? 'them' : 'it'} on the timeline${on ? ` at ${clock(at)}` : ''}${versions > 1 ? ', in one clip' : ''}`} checked={on} onChange={(next) => useBench.setState((s) => ({ places: { ...s.places, [job.id]: next } }))} />;
}

/** The files it works from. Only those the model takes. */
function Slots({ job, form, assets, model }: { job: JobKind; form: Form; assets: Record<string, Asset>; model: ModelInfo | null }) {
  const both = job.does.length === 2;
  const taken = new Set<string>(both || !model ? Object.keys(job.slots ?? {}) : [...model.inputs.required, ...model.inputs.optional]);
  const files = presentInputs(form.inputs, assets);
  const set = (slot: Slot, value: string | string[] | null) => {
    const { [slot]: _old, ...rest } = form.inputs;
    setForm(job.id, { inputs: value === null ? rest : { ...rest, [slot]: value } });
  };
  const people = model ? peopleShown({ capability: model.capability, inputs: files }, assets) : [];
  const answers = (slot: Slot) => people.filter(({ id }) => [files[slot]].flat().includes(id)).map((a) => <Agreement key={a.id} asset={a} />);
  return SLOTS.map((slot) => {
    const info = job.slots?.[slot];
    if (!info || !taken.has(slot)) return null;
    const { label, kinds, hint, role, sound, cast } = info;
    const optional = !both && model && !model.inputs.required.includes(slot);
    const shared = { label, kinds, ...(role ? { role } : {}), ...(sound ? { fits: (a: Asset) => a.hasAudio } : {}), hint: [hint, optional && 'optional'].filter(Boolean).join(', ') };
    if (slot === 'references') {
      return (
        <div key={slot} className={css.references}>
          <span>{label}</span>
          <AssetRow {...shared} value={files.references ?? []} max={model?.inputs.maxReferences ?? 10} onChange={(ids) => set(slot, ids)} />
          {answers(slot)}
        </div>
      );
    }
    const choose = (id: string | null) => {
      if (cast && id) asPerson(id);
      set(slot, id);
    };
    return (
      <Fragment key={slot}>
        <AssetSlot {...shared} value={files[slot] ?? null} onChange={choose} />
        {answers(slot)}
        {cast && !files[slot] && <Button size="sm" variant="aiSoft" className={css.cast} icon={<Sparkles size={13} />} onClick={() => void openCasting().then((made) => made && choose(made.id))}>Make somebody up</Button>}
      </Fragment>
    );
  });
}

/** The description, with ways to a good one: the shot library, starting points and Claude. */
function Words({ job, form, model, onStart }: { job: JobKind; form: Form; model: ModelInfo | null; onStart: () => void }) {
  const { prompt } = form;
  const claude = useApp(() => hasKey('anthropic'));
  const [work, setWork] = useState<AbortController | null>(null);
  const [before, setBefore] = useState<string | null>(null);
  useEffect(() => () => work?.abort(), [work]);
  const write = (text: string) => setForm(job.id, { prompt: text });
  const script = model?.script ?? job.id === 'voiceover';
  const { label, example, rows } = script && job.id !== 'voiceover' ? { label: 'What they say', example: 'Three things I wish I had known before I bought one.', rows: 4 } : job.prompt!;
  const improve = () => {
    if (!model) return;
    const controller = new AbortController();
    setWork(controller);
    writePrompt({ model, prompt, params: { ...Object.fromEntries(model.params.map((p) => [p.key, p.default])), ...settingsFor(model, form.values, fittingFor(model, form.inputs)) }, signal: controller.signal })
      .then((text) => {
        setBefore(prompt);
        write(text);
      })
      .catch((error: Error) => error.name !== 'AbortError' && showError(error))
      .finally(() => setWork(null));
  };
  const gaps = /\[[^\]\n]+\]/.test(prompt);
  return (
    <div className={css.words}>
      <span>{label}</span>
      <TextArea
        aria-label={label}
        placeholder={example}
        rows={rows ?? 4}
        value={prompt}
        onChange={(e) => write(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) onStart();
          e.stopPropagation();
        }}
      />
      <div className={css.tools}>
        {job.shots && <Shots onPick={(text, seconds) => setForm(job.id, { prompt: text, values: { seconds, ...form.values } })} />}
        {claude && model && !job.prompt?.names && <Button size="sm" variant="aiSoft" icon={<Sparkles size={13} />} busy={work !== null} onClick={improve}>{prompt.trim() ? 'Improve it' : 'Write it for me'}</Button>}
        {before !== null && !work && <Button size="sm" variant="ghost" icon={<CornerUpLeft size={13} />} onClick={() => { write(before); setBefore(null); }}>Mine again</Button>}
        {script && prompt.trim() && <small>About {Math.round(speakingSeconds(prompt, Number(form.values.speed) || 1))} s spoken</small>}
      </div>
      {gaps && !script && <p className={css.hint}>Replace the words in [brackets] with yours{claude ? ', or let Claude fill them in' : ''}.</p>}
      {job.ideas && !prompt.trim() && <div className={css.ideas}>{job.ideas.map(([name, text]) => <button key={name} type="button" title={text} onClick={() => write(text)}>{name}</button>)}</div>}
    </div>
  );
}

function Choices({ job, form, model, models }: { job: JobKind; form: Form; model: ModelInfo; models: ModelInfo[] }) {
  const [more, setMore] = useState(false);
  const values = settingsFor(model, form.values, fittingFor(model, form.inputs));
  const names = useApp((s) => s.settings?.providers);
  // Points are clicked on the picture, not typed.
  const keys = model.params.map((p) => p.key).filter((key) => key !== 'points');
  const later = keys.filter((key) => !FIRST.includes(key));
  const folded = later.length > 1 ? later : [];
  const change = (next: Form['values']) => {
    const changed = Object.entries(next).filter(([key, value]) => values[key] !== value);
    setForm(job.id, { values: { ...form.values, ...Object.fromEntries(changed) } });
  };
  const better = [...new Set(models.filter((m) => !m.available && !m.free).map((m) => names?.find((p) => p.id === m.provider)?.name ?? m.provider))];
  return (
    <div className={css.choices}>
      <ModelSelect capability={model.capability} value={model.id} onChange={(modelId) => setForm(job.id, { modelId })} fits={typed} />
      <p className={css.about} title={model.about}>{model.about.split(/(?<=[.!?])\s/)[0]}</p>
      {model.free && better.length > 0 && <p className={css.hint}>Better results need a key for {better.length > 2 ? `${better.slice(0, 2).join(', ')} or another service` : better.join(' or ')}. <button type="button" onClick={() => openSettings('keys')}>Add a key</button></p>}
      <ModelSettings model={model} values={values} onChange={change} omit={['points', ...folded]} />
      {folded.length > 0 && (more ? <ModelSettings model={model} values={values} onChange={change} omit={['points', ...keys.filter((key) => !folded.includes(key))]} /> : <button type="button" className={css.more} onClick={() => setMore(true)}>{folded.length} more settings</button>)}
      {job.versions && <Row label="Versions"><Segmented label="Versions" value={String(form.versions)} options={['1', '2', '3', '4'].map((value) => ({ value, label: value }))} onChange={(v) => setForm(job.id, { versions: Number(v) })} /></Row>}
    </div>
  );
}
