import type { Capability, ModelInfo, ModelParam, Presenter, ProviderId, Voice } from '@cutroom/core';
import { KeyRound, Pause, Play, Search, Sparkles, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { create } from 'zustand';
import { estimate, make, modelsFor, useModels, type Made, type MakeOptions, type MakeRequest } from '../ai/generate';
import { api, type ApiFailure } from '../lib/api';
import { cx, list, money } from '../lib/format';
import { mac } from '../lib/platform';
import { openSettings, showError, toast, useApp } from '../state/app';
import { perProject, placeNow } from '../state/perProject';
import { useProjectStore } from '../state/project';
import { Button, Input, Popover, Row, Segmented, Select, SliderNumber, Spinner, TextArea, Tip, Toggle, type ButtonProps } from '../ui';
import css from './kit.module.css';

export type Settings = Record<string, string | number | boolean>;

export const providerName = (id: ProviderId): string => useApp.getState().settings?.providers.find((p) => p.id === id)?.name ?? id;

/** "23¢ per second", "Free". */
export function priceTag(model: ModelInfo): string {
  if (model.free || !model.price) return model.free ? 'Free' : 'Price not published';
  const { usd, unit } = model.price;
  return `${usd < 0.01 ? `$${usd}` : money(usd)} per ${unit}`;
}
/** With what the price depends on, where there is room for it. */
const wholePrice = (model: ModelInfo): string => [priceTag(model), !model.free && model.price?.note].filter(Boolean).join(' ');

/** Offers the way to a key when nothing for this job has one. */
export function NeedsKey({ capability, children }: { capability: Capability; children?: ReactNode }) {
  const models = useModels(capability);
  const names = [...new Set(models.filter((m) => !m.free).map((m) => providerName(m.provider)))];
  return (
    <div className={css.needsKey}>
      <KeyRound size={14} />
      <p>{children ?? 'This needs a key.'} {names.length > 0 && `Works with ${list(names, 'or')}.`}</p>
      <Button size="sm" variant="ai" onClick={() => openSettings('keys')}>Add a key</Button>
    </div>
  );
}

/** `fits` leaves out models that cannot do the job at hand. Those without a key stand below the others and lead to the place for it. */
export function ModelSelect({ capability, value, onChange, id, fits = () => true }: { capability: Capability; value: string | null; onChange: (modelId: string) => void; id?: string; fits?: ((model: ModelInfo) => boolean) | undefined }) {
  const models = useModels(capability).filter(fits);
  const ready = models.filter((m) => m.available);
  const locked = models.filter((m) => !m.available);
  const about = (m: ModelInfo) => `${m.trouble ? `${m.trouble} ` : ''}${m.about.replace(/\.$/, '')}. ${wholePrice(m)}.`;
  return (
    <Select
      label="Model"
      {...(id ? { id } : {})}
      value={value ?? ready[0]?.id ?? null}
      placeholder="Needs a key"
      onChange={(modelId) => (locked.some((m) => m.id === modelId) ? openSettings('keys') : onChange(modelId))}
      options={[
        ...ready.map((m) => ({ value: m.id, label: m.name, about: about(m), ...(m.trouble && { icon: <TriangleAlert size={13} /> }) })),
        ...locked.map((m) => ({ value: m.id, label: m.name, about: `${about(m)} Needs a key for ${providerName(m.provider)}.`, group: 'Choose one to add its key', icon: <KeyRound size={13} /> })),
      ]}
    />
  );
}

/** Controls for whatever settings a model has. `omit` lists the ones the caller shows itself. */
export function ModelSettings({ model, values, onChange, omit = [] }: { model: ModelInfo; values: Settings; onChange: (values: Settings) => void; omit?: string[] }) {
  const set = (key: string, value: string | number | boolean) => onChange({ ...values, [key]: value });
  return model.params.filter((p) => !omit.includes(p.key)).map((p) => <Setting key={p.key} param={p} model={model} value={values[p.key] ?? p.default} onChange={(v) => set(p.key, v)} />);
}

function Setting({ param: p, model, value, onChange }: { param: ModelParam; model: ModelInfo; value: string | number | boolean; onChange: (value: string | number | boolean) => void }) {
  const title = p.about ? { title: p.about } : {};
  if (p.key === 'avatarId') return <Row label={p.label} {...title}><PresenterPicker value={String(value)} onChange={(someone) => onChange(someone.id)} /></Row>;
  if (p.key === 'voiceId') return <Row label={p.label} {...title}><VoicePicker provider={model.provider} modelId={model.id} value={String(value)} onChange={(v) => onChange(v.id)} /></Row>;
  if (p.type === 'toggle') return <Toggle label={p.label} {...(p.about ? { about: p.about } : {})} checked={value === true} onChange={onChange} />;
  if (p.type === 'number') {
    const { min = 0, max = 100, step = 1 } = p;
    // The unit stands behind the number, and a narrow row has no room for it twice.
    const timed = p.key === 'seconds';
    return <Row label={timed ? 'Length' : p.label} {...title}><SliderNumber label={p.label} min={min} max={max} step={step} value={Number(value)} digits={step < 0.1 ? 2 : step < 1 ? 1 : 0} {...(timed ? { unit: 's' } : {})} onChange={onChange} /></Row>;
  }
  if (p.type === 'select') {
    const options = (p.options ?? []).map((o) => ({ value: String(o.value), label: o.label }));
    const pick = (v: string) => onChange(p.options!.find((o) => String(o.value) === v)!.value);
    const short = options.length <= 4 && options.reduce((n, o) => n + o.label.length, 0) <= 18;
    return <Row label={p.label} {...title}>{short ? <Segmented label={p.label} value={String(value)} options={options} onChange={pick} /> : <Select label={p.label} value={String(value)} options={options} onChange={pick} />}</Row>;
  }
  return <Row label={p.label} {...title}>{String(p.default).length > 60 || p.key.toLowerCase().includes('prompt') ? <TextArea rows={2} aria-label={p.label} value={String(value)} onChange={(e) => onChange(e.target.value)} /> : <Input aria-label={p.label} value={String(value)} onChange={(e) => onChange(e.target.value)} />}</Row>;
}

/** The model that will run for this choice, or null when none can. */
export function useModel(capability: Capability, modelId: string | null, fits: (model: ModelInfo) => boolean = () => true): ModelInfo | null {
  const models = useModels(capability).filter(fits);
  return models.find((m) => m.id === modelId && m.available) ?? models.find((m) => m.available) ?? null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Voices

const useVoiceLists = create<{ lists: Partial<Record<ProviderId | 'all', Voice[]>>; error: string | null; round: number }>(() => ({ lists: {}, error: null, round: 0 }));
// A copied voice carries the name of somebody, who may belong to one client alone.
perProject(useVoiceLists);

/** Loaded once per vendor and project. */
export function useVoices(provider?: ProviderId): Voice[] | null {
  const key = provider ?? 'all';
  const list = useVoiceLists((s) => s.lists[key]);
  const round = useVoiceLists((s) => s.round);
  const settings = useApp((s) => s.settings);
  const projectId = useProjectStore((s) => s.project?.id);
  useEffect(() => {
    const place = placeNow();
    api.voices(provider, projectId).then((voices) => placeNow() === place && useVoiceLists.setState((s) => ({ lists: { ...s.lists, [key]: voices }, error: null })), (error: ApiFailure) => useVoiceLists.setState({ error: error.message }));
    // Again when a key is added.
  }, [provider, key, settings, round, projectId]);
  return list ?? null;
}

/** After a voice was added. */
export const reloadVoices = (): void => useVoiceLists.setState((s) => ({ round: s.round + 1 }));

/** What reads for free as long as nobody has chosen a voice of this computer. */
const FITTING: Voice = { id: '', provider: 'local', name: 'This computer\'s voice', about: 'One that knows the language', labels: {} };

let player: HTMLAudioElement | null = null;

/** Choose a voice by listening to it. */
export function VoicePicker({ provider, modelId, value, onChange }: { provider?: ProviderId; modelId?: string; value: string | null; onChange: (voice: Voice) => void }) {
  // Some vendors have a set of voices per model, and refuse the others.
  const found = useVoices(provider)?.filter((v) => !modelId || !v.labels.model || v.labels.model === modelId) ?? null;
  const own = provider === 'local';
  const voices = own && found ? [FITTING, ...found] : found;
  const keyed = useModels('voiceover').some((m) => m.available && !m.free);
  const error = useVoiceLists((s) => s.error);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [playing, setPlaying] = useState<string | null>(null);
  const stop = () => {
    player?.pause();
    setPlaying(null);
  };
  useEffect(() => stop, []);
  const listen = (voice: Voice) => {
    const again = playing !== voice.id;
    stop();
    if (!again || !voice.previewUrl) return;
    player = new Audio(voice.previewUrl);
    player.onended = () => setPlaying(null);
    player.play().catch((error: DOMException) => {
      // Stopped by the next one.
      if (error.name === 'AbortError') return;
      setPlaying(null);
      toast(`${voice.name} cannot be heard right now.`, { tone: 'error' });
    });
    setPlaying(voice.id);
  };
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = (voices ?? []).filter((v) => words.every((w) => `${v.name} ${v.about} ${Object.values(v.labels).join(' ')} ${v.languages?.join(' ') ?? ''}`.toLowerCase().includes(w)));
  const current = voices?.find((v) => v.id === (own ? (value ?? '') : value));
  const several = new Set(voices?.map((v) => v.provider)).size > 1;
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) stop();
      }}
      width={320}
      trigger={<button type="button" className={css.voiceButton}><span>{current?.name ?? (value ? value : 'Choose a voice')}</span>{(current ?? (own && voices)) && <small>{current?.about ?? 'Not on this computer. Another one reads'}</small>}</button>}
    >
      <div className={css.search}><Search size={14} /><Input placeholder={own ? 'Name or language…' : 'warm, British, male, 40s…'} aria-label="Find a voice" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus /></div>
      <div className={css.voices}>
        {!voices && !error && <Spinner />}
        {!voices && error && <p className={css.quiet}>{error}</p>}
        {voices && !shown.length && <p className={css.quiet}>{voices.length ? 'No voice sounds like that.' : <>No voices yet. They need a key, for example of ElevenLabs or OpenAI. <button type="button" onClick={() => openSettings('keys')}>Add a key</button></>}</p>}
        {shown.slice(0, 80).map((v) => (
          <div key={`${v.provider}/${v.id}`} className={css.voice} data-on={v === current || undefined}>
            <Tip label={v.previewUrl ? (playing === v.id ? 'Stop' : 'Listen') : v === FITTING ? 'Which one reads depends on the words' : 'This voice has no preview'}>
              <button type="button" aria-label={`Listen to ${v.name}`} disabled={!v.previewUrl} onClick={() => listen(v)}>{playing === v.id ? <Pause size={13} /> : <Play size={13} />}</button>
            </Tip>
            <button type="button" onClick={() => { onChange(v); setOpen(false); stop(); }}>
              <b>{v.name}</b>
              <small>{[v.about, several && providerName(v.provider)].filter(Boolean).join(' · ')}</small>
            </button>
          </div>
        ))}
      </div>
      {own && (
        <div className={css.ownVoices}>
          <p>They say every line for free, so the timing is right from the start. They sound like a machine: replace them before you publish.{mac && ' Your Mac has better ones to add for free: in its settings, under Accessibility, open the menu "System voice" and choose "Manage Voices".'}</p>
          {!keyed && <NeedsKey capability="voiceover">Real voices need a key.</NeedsKey>}
        </div>
      )}
    </Popover>
  );
}

/** Choose somebody ready-made to read a script on camera. */
export function PresenterPicker({ value, onChange }: { value: string; onChange: (someone: Presenter) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [people, setPeople] = useState<Presenter[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const wanted = open || value !== '';
  useEffect(() => {
    if (!wanted || people) return;
    api.presenters().then(setPeople, (failure: ApiFailure) => setError([failure.message, failure.hint].filter(Boolean).join(' ')));
  }, [wanted, people]);
  const current = people?.find((p) => p.id === value);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = (people ?? []).filter((p) => words.every((w) => `${p.name} ${p.about} ${p.orientation ?? ''}`.toLowerCase().includes(w)));
  return (
    <Popover open={open} onOpenChange={setOpen} width={340} trigger={<button type="button" className={css.voiceButton}><span>{current?.name ?? (value || 'Choose a presenter')}</span>{current && <small>{current.about}</small>}</button>}>
      <div className={css.search}><Search size={14} /><Input placeholder="Name, look, setting…" aria-label="Find a presenter" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus /></div>
      <div className={css.faces}>
        {!people && !error && <Spinner />}
        {error && <p className={css.quiet}>{error}</p>}
        {people && !shown.length && <p className={css.quiet}>{people.length ? 'Nobody fits these words.' : 'This account has no presenters yet.'}</p>}
        {shown.slice(0, 60).map((p) => (
          <button key={p.id} type="button" data-on={p.id === value || undefined} onClick={() => { onChange(p); setOpen(false); }}>
            <span className={css.face}>{p.previewUrl && <img src={p.previewUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />}</span>
            <b>{p.name}</b>
            <small>{p.about}</small>
          </button>
        ))}
      </div>
    </Popover>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Prices on buttons

export interface Quote {
  /** null: the vendor does not publish it. undefined: not known yet. */
  usd: number | null | undefined;
  explain: string;
  error: ApiFailure | null;
}

/** The price of a request, or of several together, kept up to date while it is being written. */
export function useEstimate(request: MakeRequest | MakeRequest[] | null): Quote {
  const [quote, setQuote] = useState<Quote>({ usd: undefined, explain: '', error: null });
  const all = request ? [request].flat() : [];
  const key = all.length ? JSON.stringify(all) : '';
  const settings = useApp((s) => s.settings);
  useEffect(() => {
    if (!key) {
      setQuote({ usd: undefined, explain: '', error: null });
      return;
    }
    let live = true;
    const timer = setTimeout(() => {
      Promise.all((JSON.parse(key) as MakeRequest[]).map(estimate)).then(
        (each) => live && setQuote({ usd: each.some((e) => e.usd === null) ? null : each.reduce((sum, e) => sum + e.usd!, 0), explain: [...new Set(each.map((e) => e.explain))].join(' '), error: (each.find((e) => e.blocked)?.blocked as ApiFailure | undefined) ?? null }),
        (error: ApiFailure) => live && setQuote({ usd: undefined, explain: '', error }),
      );
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [key, settings]);
  return quote;
}

/** The main button of everything that costs money: it shows the price, and hands it on as what whoever pressed it has agreed to. */
export function PricedButton({ requests, start, children, disabled, why, ...rest }: Omit<ButtonProps, 'onClick' | 'busy' | 'icon'> & { requests: MakeRequest[] | null; start: (agreed: Pick<MakeOptions, 'approvedUsd'>) => Promise<unknown>; why?: string | undefined }) {
  const quote = useEstimate(requests);
  const [busy, setBusy] = useState(false);
  const press = () => {
    setBusy(true);
    start(typeof quote.usd === 'number' ? { approvedUsd: quote.usd } : {}).catch(showError).finally(() => setBusy(false));
  };
  // Without a key for it, the way to one is shown elsewhere.
  const known = requests?.every(({ capability }) => modelsFor(capability).some((m) => m.available));
  const reason = why ?? (quote.error && known ? quote.error.message : undefined);
  const button = (
    <Button variant="ai" {...rest} icon={<Sparkles size={14} />} busy={busy} disabled={disabled || !requests || !!why} onClick={press}>
      {children}
      {quote.usd !== undefined && <span className={css.price}>{quote.usd === null ? 'price unknown' : quote.usd === 0 ? 'free' : money(quote.usd)}</span>}
    </Button>
  );
  const tip = reason ?? quote.explain;
  return tip ? <Tip label={tip}><span className={cx(css.tipWrap, rest.block && css.wide)}>{button}</span></Tip> : button;
}

/** "about 3¢": what Claude costs for something, worked out again when another model is chosen. The exact sum is known afterwards. Empty when there is nothing to do. */
export function useClaudePrice(cost: () => number): string {
  useApp((s) => s.settings?.claudeModel);
  const usd = cost();
  return !usd ? '' : usd < 0.01 ? money(usd) : `about ${money(usd)}`;
}

/** Lets Claude do something. Pressing it is the go-ahead for the price on it. */
export function ClaudeButton({ cost, children, ...rest }: ButtonProps & { cost: () => number }) {
  const price = useClaudePrice(cost);
  return <Button variant="ai" icon={<Sparkles size={rest.size === 'sm' ? 13 : 14} />} title={price ? `Costs ${price} with your Claude key` : undefined} {...rest}>{children}{price && <span className={css.price}>{price}</span>}</Button>;
}

/** Starts a generation. Shows what it will cost, and pressing it is the go-ahead for that price. */
export function MakeButton({ request, prepare, quiet, onMade, ...rest }: Omit<ComponentProps<typeof PricedButton>, 'requests' | 'start'> & Pick<MakeOptions, 'prepare' | 'quiet'> & { request: MakeRequest | null; onMade?: (made: Made) => void }) {
  const latest = useRef(onMade);
  latest.current = onMade;
  return <PricedButton {...rest} requests={request && [request]} start={(agreed) => make(request!, { ...agreed, ...(prepare ? { prepare } : {}), ...(quiet ? { quiet } : {}) }).then((made) => made && latest.current?.(made))} />;
}
