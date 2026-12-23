/** Studio voice: one switch that sets the sound of a voice from what is heard in the recording, and what it has set. */
import { changedSince, isBalanced, otherwiseSet, spokenLevels, STUDIO_PARTS, studioFindings, studioNow, studioValue, voicesAmong, type Clip, type VoiceClip } from '@cutroom/core';
import { useMemo } from 'react';
import { plural } from '../../lib/format';
import { useProject, useSequence } from '../../state/project';
import { Button, Switch } from '../../ui';
import { studioVoice, useHearing } from '../studioVoice';
import { Part, openSection } from './section';
import css from './studio.module.css';

const ABOUT = 'Takes out noise, hum and echo, softens S sounds, evens out sentences and words and sets a normal volume, each only as far as this recording needs it.';
const WORDS = 'studio voice enhance speech improve automatic clean noise hiss hum rumble echo room sibilance even passages loudness podcast microphone phone';

export function StudioVoice({ clips }: { clips: Clip[] }) {
  const assets = useProject((p) => p.assets);
  const seq = useSequence((s) => s);
  const voices = useMemo(() => voicesAmong(assets, seq, clips.map((c) => c.id)), [assets, seq, clips]);
  const busy = useHearing((s) => voices.some(({ asset }) => s[asset.id]));
  if (!voices.length) return null;
  const ids = voices.map(({ clip }) => clip.id);
  const on = voices.every(({ clip }) => clip.audio.studio);
  return (
    <Part className={css.studio} words={WORDS}>
      <label className={css.head}>
        <b>Studio voice</b>
        <Switch label="Studio voice" checked={on || busy} disabled={busy} onChange={(next) => void studioVoice(ids, next)} />
        {!on && !busy && <p>{ABOUT}</p>}
      </label>
      {busy ? <p className={css.listening} role="status">Listening to the {voices.length > 1 ? 'recordings' : 'recording'}. That takes a few seconds and is free.</p> : on && <WhatIsSet voices={voices} />}
      {!busy && <Others ids={otherwiseSet(seq, voices, on)} on={on} />}
    </Part>
  );
}

/** What was set and why, with what was changed by hand since. A line leads to its slider. */
function WhatIsSet({ voices }: { voices: VoiceClip[] }) {
  const assets = useProject((p) => p.assets);
  const [{ clip, asset }] = voices as [VoiceClip, ...VoiceClip[]];
  const other = voices.filter((v) => v.clip.audio.studio!.assetId !== v.asset.id);
  if (other.length) {
    return (
      <div className={css.offer}>
        <p>This was set for another recording than the one that is heard now.</p>
        <Button size="sm" onClick={() => void studioVoice(other.map((v) => v.clip.id))}>Set it again</Button>
      </div>
    );
  }
  const now = studioNow(clip);
  if (voices.some((v) => v.asset !== asset || JSON.stringify(studioNow(v.clip)) !== JSON.stringify(now))) return <p>Set for {voices.length} clips, each by its own recording. Choose one of them to see what.</p>;
  const levels = spokenLevels(assets, asset);
  const balanced = isBalanced(assets, clip);
  const own = changedSince(clip).filter((key) => key !== 'volume' || !balanced);
  const found = asset.voice && asset.loudness !== undefined ? { ...studioFindings(asset.voice, asset.loudness, levels), ...(balanced && { volume: 'balanced with the rest' }) } : undefined;
  const set = STUDIO_PARTS.filter(({ key }) => now[key] || own.includes(key));
  // Of passages that nobody compared, nothing can be said.
  const fine = STUDIO_PARTS.filter((part) => !set.includes(part) && (part.key !== 'even' || levels)).map(({ noun }) => noun);
  return (
    <>
      {set.length > 0 && (
        <ul className={css.set}>
          {set.map(({ key, name }) => (
            <li key={key} data-own={own.includes(key) || undefined}>
              <button type="button" title={own.includes(key) ? 'You changed this after Studio voice had set it, so it stays when Studio voice is switched off' : 'Change it by hand'} onClick={() => openSection(key === 'volume' || key === 'compress' ? 'sound' : 'sound.repair', true)}>
                <b>{name}</b>
                <span>{own.includes(key) ? 'changed by you' : found?.[key]}</span>
                <b>{studioValue(key, now[key])}</b>
              </button>
            </li>
          ))}
        </ul>
      )}
      {fine.length > 0 && <p>Fine as recorded: {fine.join(', ')}.</p>}
    </>
  );
}

function Others({ ids, on }: { ids: string[]; on: boolean }) {
  if (!ids.length) return null;
  const many = ids.length > 1;
  return (
    <div className={css.offer}>
      <p>{plural(ids.length, 'more clip')} of this recording {on ? `${many ? 'sound' : 'sounds'} as before` : `${many ? 'have' : 'has'} it on`}.</p>
      <Button size="sm" title={on ? 'So that the voice sounds the same after every cut' : undefined} onClick={() => void studioVoice(ids, on)}>{on ? 'Set it there too' : 'Turn it off there too'}</Button>
    </div>
  );
}
