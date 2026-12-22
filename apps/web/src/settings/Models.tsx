/** Which model does what when nobody picks one. */
import { CLAUDE_MODELS, type Capability, type ModelInfo } from '@cutroom/core';
import { CAPABILITY_NAMES, useModels } from '../ai/generate';
import { priceTag } from '../kit';
import { money } from '../lib/format';
import { useApp } from '../state/app';
import { Button, Row, Segmented, Select } from '../ui';
import { change } from './change';
import type { PageProps } from './SettingsDialog';
import css from './settings.module.css';

const JOBS: [title: string, capabilities: Capability[]][] = [
  ['Video', ['text-to-video', 'image-to-video', 'avatar', 'lipsync', 'edit-video', 'upscale-video', 'remove-video-background']],
  ['Pictures', ['text-to-image', 'edit-image', 'remove-background', 'upscale-image']],
  ['Sound', ['voiceover', 'clone-voice', 'clean-voice', 'music', 'sound-effect', 'transcribe']],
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
              <small>{money(input)} in, {money(output)} out</small>
            </label>
          ))}
        </div>
        <p className={css.note}>Prices are for a million tokens, which is about 750,000 words. "In" is what Claude reads, "out" is what it writes.</p>
        <Row label="Thinking" title="How hard the copilot thinks before it acts">
          <Segmented label="How hard the copilot thinks" value={copilotEffort} onChange={(next) => void change({ copilotEffort: next })} options={[{ value: 'low', label: 'Little' }, { value: 'medium', label: 'Normal' }, { value: 'high', label: 'A lot' }]} />
          <span className={css.note}>{EFFORT[copilotEffort]}</span>
        </Row>
      </section>
      <section>
        <h4>Everything else</h4>
        <p>What is used when nobody picks a model. You can still choose another one each time.</p>
        {JOBS.map(([title, capabilities]) => (
          <div key={title} className={css.jobs}>
            <h5>{title}</h5>
            {capabilities.map((capability) => <Job key={capability} capability={capability} />)}
          </div>
        ))}
      </section>
    </div>
  );
}

const AUTOMATIC = 'automatic';

function Job({ capability }: { capability: Capability }) {
  const models = useModels(capability);
  const providers = useApp((s) => s.settings!.providers);
  const chosen = useApp((s) => s.settings!.defaults[capability]);
  const companyOf = (m: ModelInfo) => providers.find((p) => p.id === m.provider)?.name ?? 'Built in';
  if (!models.length) return null;
  // The list starts with the favourite, so what would run without one has to be looked up.
  const automatic = [...models].filter((m) => m.available).sort((a, b) => Number(b.isDefault ?? false) - Number(a.isDefault ?? false) || Number(a.free ?? false) - Number(b.free ?? false))[0];
  const current = models.find((m) => m.id === chosen && m.available) ?? automatic;
  const needs = [...new Set(models.map(companyOf))].join(' or ');
  return (
    <div className={css.job}>
      <span title={CAPABILITY_NAMES[capability]}>{CAPABILITY_NAMES[capability]}</span>
      <Select
        label={CAPABILITY_NAMES[capability]}
        placeholder={`Needs a key for ${needs}`}
        value={current ? (chosen && current.id === chosen ? chosen : AUTOMATIC) : null}
        onChange={(id) => void change({ defaults: { [capability]: id === AUTOMATIC ? '' : id } })}
        options={[
          ...(automatic ? [{ value: AUTOMATIC, label: `Automatic: ${automatic.name}`, about: 'Follows our choice, also when better models come out.' }] : []),
          ...models.map((m) => ({ value: m.id, label: m.name, about: `${m.about}. ${m.available ? `${companyOf(m)}, ${priceTag(m).toLowerCase()}` : `Needs a key for ${companyOf(m)}`}.`, disabled: !m.available })),
        ]}
      />
      <small>{current ? priceTag(current) : ''}</small>
    </div>
  );
}
