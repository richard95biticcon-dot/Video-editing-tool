/** Which model does what when nobody picks one. */
import { CLAUDE_MODELS, type Capability, type ModelInfo } from '@cutroom/core';
import { KeyRound, TriangleAlert } from 'lucide-react';
import { CAPABILITY_NAMES, needsClick, useModels } from '../ai/generate';
import { priceTag } from '../kit';
import { useApp } from '../state/app';
import { Button, Row, Segmented, Select } from '../ui';
import { change } from './change';
import { Published } from './Published';
import css from './settings.module.css';
import type { PageProps } from './SettingsDialog';
import { companyName } from './sums';

const JOBS: [title: string, capabilities: Capability[]][] = [
  ['Videos', ['text-to-video', 'image-to-video', 'avatar', 'lipsync', 'edit-video', 'outpaint-video', 'erase-from-video', 'upscale-video', 'remove-video-background']],
  ['Pictures', ['text-to-image', 'edit-image', 'remove-background', 'upscale-image']],
  ['Sound and words', ['voiceover', 'clone-voice', 'clean-voice', 'change-voice', 'split-sound', 'music', 'sound-effect', 'transcribe']],
];

const EFFORT = {
  low: 'Quick and cheap. Fine for single edits.',
  medium: 'A good balance for most work.',
  high: 'Slower and dearer. Worth it for whole ads and long recordings.',
};

export function Models({ go }: PageProps) {
  const { claudeModel, copilotEffort, providers } = useApp((s) => s.settings!);
  const connected = providers.some((p) => p.id === 'anthropic' && p.hasKey);
  return (
    <div className={css.page}>
      <section>
        <h4>Claude</h4>
        <p>Writes hooks and scripts, finds the best moments and does the edits you ask the copilot for.</p>
        {!connected && <div className={css.missing}>Claude is not connected yet.<Button size="sm" onClick={() => go('keys')}>Add a key</Button></div>}
        <div className={css.choices} role="radiogroup" aria-label="Which Claude">
          {CLAUDE_MODELS.map(({ id, name, about, input, output }) => (
            <label key={id}>
              <input type="radio" name="claude" checked={id === claudeModel} onChange={() => void change({ claudeModel: id })} />
              <span><b>{name}</b>{about}</span>
              <small>${input.toFixed(2)} in, ${output.toFixed(2)} out</small>
            </label>
          ))}
        </div>
        <p className={css.note}>Prices are for a million tokens, which is about 750,000 words. "In" is what Claude reads, "out" is what it writes.</p>
        <Row label="Thinking" title="How hard the copilot thinks before it acts">
          <Segmented label="How hard the copilot thinks" value={copilotEffort} onChange={(next) => void change({ copilotEffort: next })} options={[{ value: 'low', label: 'Little' }, { value: 'medium', label: 'Normal' }, { value: 'high', label: 'A lot' }]} />
          <span className={css.note}>{EFFORT[copilotEffort]}</span>
        </Row>
      </section>
      <Published />
      <section>
        <h4>Everything else</h4>
        <p>What is used when nobody picks a model. You can still choose another one each time.</p>
        {JOBS.map(([title, capabilities]) => (
          <div key={title} className={css.jobs}>
            <h5>{title}</h5>
            {capabilities.map((capability) => <Job key={capability} capability={capability} addKey={() => go('keys')} />)}
          </div>
        ))}
      </section>
    </div>
  );
}

const AUTOMATIC = 'automatic';

function Job({ capability, addKey }: { capability: Capability; addKey: () => void }) {
  const models = useModels(capability).filter((m) => !needsClick(m));
  const providers = useApp((s) => s.settings!.providers);
  const chosen = useApp((s) => s.settings!.defaults[capability]);
  const ready = models.filter((m) => m.available);
  const locked = models.filter((m) => !m.available);
  const favourite = ready.find((m) => m.id === chosen);
  // A favourite that its service would refuse does not run by itself.
  const current = ready[0];
  if (!models.length) return null;
  const name = CAPABILITY_NAMES[capability];
  const needs = [...new Set(models.map((m) => companyName(m.provider, providers)))].join(' or ');
  const about = (m: ModelInfo) => `${m.trouble ? `${m.trouble} ` : ''}${m.about.replace(/\.$/, '')}. ${companyName(m.provider, providers)}, ${priceTag(m).toLowerCase()}.`;
  return (
    <div className={css.job}>
      <span title={name}>{name}</span>
      <Select
        label={name}
        placeholder={`Needs a key for ${needs}`}
        value={current ? (favourite?.id ?? AUTOMATIC) : null}
        // An empty one takes the favourite back.
        onChange={(id) => (locked.some((m) => m.id === id) ? addKey() : void change({ defaults: { [capability]: id === AUTOMATIC ? '' : id } }))}
        options={[
          ...(current ? [{ value: AUTOMATIC, label: favourite ? 'Automatic' : `Automatic: ${current.name}`, about: 'The best one you have a key for, also when better ones come out.' }] : []),
          ...ready.map((m) => ({ value: m.id, label: m.name, about: about(m), ...(m.trouble && { icon: <TriangleAlert size={13} /> }) })),
          ...locked.map((m) => ({ value: m.id, label: m.name, about: about(m), group: 'Choose one to add its key', icon: <KeyRound size={13} /> })),
        ]}
      />
      {favourite?.trouble && current !== favourite ? <small data-instead title={`${favourite.trouble} So ${current!.name} is used instead.`}>{current!.name} is used</small> : <small>{current && priceTag(current)}</small>}
    </div>
  );
}
