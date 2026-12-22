import type { CloneVoiceBody, Voice } from '@cutroom/core';
import { Mic } from 'lucide-react';
import { useState } from 'react';
import { useModels } from '../../../ai/generate';
import { AssetRow, NeedsKey, reloadVoices } from '../../../kit';
import { api } from '../../../lib/api';
import { clock } from '../../../lib/format';
import { showError, toast } from '../../../state/app';
import { run, useProject } from '../../../state/project';
import { Button, Field, Input, Toggle } from '../../../ui';
import { PanelBody, Section } from '../parts';
import { setForm, useBench } from './bench';
import css from './generate.module.css';

type Parts = NonNullable<CloneVoiceBody['parts']>;

/** Less than this and the copy does not sound like the person. The server refuses under ten seconds. */
const ENOUGH = 60;

/** Makes a voice out of recordings, for people who agreed to it. It then appears wherever voices are chosen. `onCopied` is for whoever needs it right away. */
export function CopyVoice({ start, onCopied }: { start?: { name: string; recordings: string[]; parts?: Parts }; onCopied?: (voice: Voice) => void }) {
  const projectId = useProject((p) => p.id);
  const assets = useProject((p) => p.assets);
  const model = useModels('clone-voice').find((m) => m.available);
  const [recordings, setRecordings] = useState<string[]>(start?.recordings ?? []);
  const [name, setName] = useState(start?.name ?? '');
  const [agreed, setAgreed] = useState(false);
  const [clean, setClean] = useState(false);
  const [busy, setBusy] = useState(false);
  // Where others speak as well, only what this person says is used.
  const parts = Object.fromEntries(Object.entries(start?.parts ?? {}).filter(([id]) => recordings.includes(id)));
  const shared = Object.keys(parts).length > 0;
  const seconds = recordings.reduce((sum, id) => sum + (parts[id]?.reduce((all, [from, to]) => all + to - from, 0) ?? assets[id]?.duration ?? 0), 0);
  const missing = !recordings.length ? 'Add a recording first' : !name.trim() ? 'Give the voice a name' : !agreed ? 'The person has to agree' : null;
  const copy = () => {
    setBusy(true);
    api.cloneVoice({ projectId, name: name.trim(), assetIds: recordings, consent: agreed, removeNoise: clean, ...(shared ? { parts } : {}) })
      .then((voice) => {
        reloadVoices();
        if (onCopied) return onCopied(voice);
        setForm('voiceover', { modelId: null, values: { voiceId: voice.id } });
        useBench.setState({ job: 'voiceover' });
        toast(`The voice "${voice.name}" is ready.`, { tone: 'ai', detail: 'It is chosen for your next voiceover.', action: { label: 'Use it for the whole project', run: () => void run('set_brand', { voiceId: voice.id }) } });
      })
      .catch(showError)
      .finally(() => setBusy(false));
  };
  if (!model) return <PanelBody><Section title="Copy a voice"><NeedsKey capability="clone-voice" /></Section></PanelBody>;
  return (
    <>
      <PanelBody>
        <Section title="Copy a voice" about="Use one or two minutes in which only this person speaks, without music. They must have agreed to it.">
          <AssetRow label="Recordings" kinds={['audio', 'video']} fits={(a) => a.hasAudio} max={10} hint="Recordings of this person" value={recordings} onChange={setRecordings} />
          {recordings.length > 0 && <p className={css.hint}>{clock(seconds)} together{shared && `, only what ${start!.name} says`}. {seconds < ENOUGH ? 'More would sound closer to the person.' : 'That is enough.'}</p>}
          <Field label="Name of the voice">{(id) => <Input id={id} value={name} maxLength={100} placeholder="Anna, calm" onChange={(e) => setName(e.target.value)} />}</Field>
          <Toggle label="Take out background noise" checked={clean} onChange={setClean} />
          <Toggle label="This person agreed to have their voice copied" checked={agreed} onChange={setAgreed} />
        </Section>
      </PanelBody>
      <footer className={css.foot}><Button variant="ai" block icon={<Mic size={14} />} busy={busy} disabled={missing !== null} onClick={copy}>{missing ?? 'Copy this voice'}</Button></footer>
    </>
  );
}
