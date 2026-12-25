/** One row for every company whose models can be used, with the way to a key and back. */
import { online } from '../lib/place';
import type { Capability, ProviderId, ProviderStatus, Settings } from '@cutroom/core';
import { CircleAlert, CircleCheck, ExternalLink, KeyRound } from 'lucide-react';
import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { api, type ApiFailure } from '../lib/api';
import { useApp } from '../state/app';
import { Button, Input, Tag } from '../ui';
import { verdict } from './findings';
import css from './settings.module.css';
import type { PageProps } from './SettingsDialog';
import { inWords } from './words';

const FIRST: ProviderId[] = ['anthropic', 'fal'];
const USEFUL: ProviderId[] = ['elevenlabs', 'pexels'];

export function Keys({ go }: PageProps) {
  const providers = useApp((s) => s.settings!.providers);
  const row = (p: ProviderStatus) => <Vendor key={p.id} provider={p} showModels={() => go('models')} />;
  const pick = (ids: ProviderId[]) => ids.flatMap((id) => providers.find((p) => p.id === id) ?? []).map(row);
  const rest = providers.filter((p) => !FIRST.includes(p.id) && !USEFUL.includes(p.id));
  return (
    <div className={css.page}>
      <p className={css.lead}>{online ? 'Keys stay on the server of your Cutroom and work on every computer where you sign in. They are never shown again, not even to you.' : 'Keys stay on this computer, in a file that only you can read.'} Each one is sent to its own company and to nobody else, and that company bills you directly.</p>
      <Free />
      <Group title="Start with these two" about="Claude writes, plans and edits. fal.ai makes videos, pictures, voices and music, all with one key.">{pick(FIRST)}</Group>
      <Group title="Good to have" about="More natural voices, transcripts that know who speaks, and free stock footage.">{pick(USEFUL)}</Group>
      <Group title="If you already have an account">{rest.map(row)}</Group>
    </div>
  );
}

function Group({ title, about, children }: { title: string; about?: string; children: ReactNode[] }) {
  if (!children.length) return null;
  return (
    <section>
      <h4>{title}</h4>
      {about && <p>{about}</p>}
      <ul className={css.vendors}>{children}</ul>
    </section>
  );
}

const FREE: Partial<Record<Capability, string>> = {
  transcribe: 'transcripts', voiceover: 'a computer voice', music: 'background music', 'sound-effect': 'sound effects', 'remove-background': 'cutting out products', 'remove-video-background': 'cutting anything out of a video',
};

/** What can be done before the first key. */
function Free() {
  const models = useApp((s) => s.models);
  const names = useMemo(() => {
    const free = new Set((models ?? []).filter((m) => m.free && m.available).map((m) => m.capability));
    return (Object.keys(FREE) as Capability[]).filter((c) => free.has(c)).map((c) => FREE[c]!);
  }, [models]);
  return (
    <div className={css.free}>
      <CircleCheck size={15} />
      <p><b>Works without any key:</b> the whole editor, exports, and the templates in both studios{names.length > 0 && `. In a simpler form also ${inWords(names)}`}.</p>
    </div>
  );
}

/** `fits`: whether its models take what would be sent, and `doubt` whether one of them does not. */
type Answer = { ok: boolean; message: string; fits?: string; doubt?: boolean };

function Vendor({ provider: { id, name, unlocks, keyUrl, keyHint, hasKey, source, last4, refused = false }, showModels }: { provider: ProviderStatus; showModels: () => void }) {
  const [step, setStep] = useState<'typing' | 'removing' | null>(null);
  const [busy, setBusy] = useState<'save' | 'test' | 'remove' | null>(null);
  const [key, setKey] = useState('');
  const [answer, setAnswer] = useState<Answer | null>(null);
  const during = async (what: NonNullable<typeof busy>, work: () => Promise<Answer | null>) => {
    setBusy(what);
    setAnswer(null);
    setAnswer(await work().catch(({ message, hint }: ApiFailure) => ({ ok: false, message: [message, hint].filter(Boolean).join(' ') })));
    setBusy(null);
  };
  const store = async (value: string | null): Promise<Settings> => {
    const settings = await api.setKey(id, value);
    useApp.setState({ settings });
    setKey('');
    setStep(null);
    return settings;
  };
  const test = () => during('test', () => api.testKey(id));
  /** A new key is the moment to see whether its models still take what would be sent. It is free, and nothing is said when it cannot be known. */
  const compare = async (answer: Answer) => {
    if (!useApp.getState().models?.some((m) => m.provider === id)) return;
    const service = (await api.checkModels(id).catch(() => null))?.services.find((s) => s.id === id);
    if (service && service.depth !== 'nothing') setAnswer((now) => (now === answer ? { ...answer, fits: verdict(service), doubt: service.findings.length > 0 } : now));
  };
  const save = (event: FormEvent) => {
    event.preventDefault();
    if (key.trim()) void during('save', async () => {
      await store(key);
      const tested: Answer = await api.testKey(id);
      if (tested.ok) void compare(tested);
      return tested;
    });
  };
  return (
    <li data-connected={(hasKey && !refused) || undefined}>
      <div className={css.vendor}>
        <div>
          <b>{name}</b>
          <State source={source} last4={last4} refused={refused} name={name} />
        </div>
        <p>{unlocks}</p>
      </div>
      <div className={css.actions}>
        {hasKey ? (
          <>
            <Button size="sm" busy={busy === 'test'} disabled={busy !== null} onClick={() => void test()}>Test</Button>
            {step !== 'typing' && <Button size="sm" variant={refused ? 'primary' : 'secondary'} onClick={() => setStep('typing')}>{source === 'saved' ? 'Change' : 'Use another key'}</Button>}
            {source === 'saved' && step !== 'removing' && <Button size="sm" variant="ghost" onClick={() => setStep('removing')}>Remove</Button>}
          </>
        ) : step !== 'typing' && (
          <>
            <KeyLink url={keyUrl} />
            <Button size="sm" variant={FIRST.includes(id) ? 'primary' : 'secondary'} icon={<KeyRound size={13} />} onClick={() => setStep('typing')}>Add key</Button>
          </>
        )}
      </div>
      {step === 'typing' && (
        <form className={css.typing} onSubmit={save}>
          <Input type="password" autoFocus autoComplete="off" aria-label={`Key for ${name}`} placeholder={`Paste the key, ${keyHint}`} value={key} invalid={answer?.ok === false} onChange={(e) => setKey(e.target.value)} />
          <Button type="submit" variant="primary" busy={busy === 'save'} disabled={!key.trim()}>Save</Button>
          <Button variant="ghost" onClick={() => { setStep(null); setKey(''); setAnswer(null); }}>Cancel</Button>
          <KeyLink url={keyUrl} />
        </form>
      )}
      {step === 'removing' && (
        <div className={css.typing}>
          <span>Remove the key for {name}{online ? '' : ' from this computer'}? To use it again you have to paste it again.</span>
          <Button variant="danger" busy={busy === 'remove'} onClick={() => void during('remove', async () => (await store(null), null))}>Remove</Button>
          <Button variant="ghost" onClick={() => setStep(null)}>Keep it</Button>
        </div>
      )}
      {answer && <p className={css.answer} data-ok={answer.ok || undefined} role="status">{answer.ok ? <CircleCheck size={14} /> : <CircleAlert size={14} />}<span>{[answer.message, answer.fits].filter(Boolean).join(' ')}{answer.doubt && <button type="button" onClick={showModels}>Show which</button>}</span></p>}
    </li>
  );
}

const KeyLink = ({ url }: { url: string }) => <a className={css.link} href={url} target="_blank" rel="noreferrer">Get a key <ExternalLink size={12} /></a>;

function State({ source, last4, refused, name }: Pick<ProviderStatus, 'source' | 'last4' | 'name'> & { refused: boolean }): ReactNode {
  if (!source) return null;
  const said = { saved: 'Connected', environment: 'Set in the environment', login: 'Signed in on this computer' }[source];
  return <>{refused ? <Tag tone="danger" title={`${name} did not accept this key when it was last used`}>Key not accepted</Tag> : <Tag tone="accent">{said}</Tag>}{last4 && <small title="The last four characters of the key">ends in {last4}</small>}</>;
}
