/** Beside the lines: who speaks, what becomes of the old voices, and the mouths. */
import { findClip, languageName, type ModelInfo } from '@cutroom/core';
import { Mic } from 'lucide-react';
import { useState } from 'react';
import { canBeTold, isAtHomeIn } from '../../ai/dub';
import { useModels } from '../../ai/generate';
import { speaksAs, spokenBy, type VoiceChoice } from '../../ai/repair';
import { ModelSelect, NeedsKey, VoicePicker, useModel, useVoices } from '../../kit';
import { toast } from '../../state/app';
import { getProject, getSequence } from '../../state/project';
import { Dialog, IconButton, Row, Segmented, Toggle } from '../../ui';
import { CopyVoice } from '../panels/generate/CopyVoice';
import css from './dub.module.css';
import { goesBeside, type Older } from './plan';
import type { LineRow } from './rows';
import type { Draft } from './work';

const OLD: { value: Draft['old']; label: string; about: string }[] = [
  { value: 'gone', label: 'Gone', about: 'Only the new voices are heard. Whatever was recorded together with the old ones goes with them, also music.' },
  { value: 'quiet', label: 'Quiet', about: 'The old ones are heard softly under the new ones, as with an interpreter.' },
  { value: 'stays', label: 'Stay', about: 'Nobody speaks anew. Only the captions and titles change.' },
];

/** The recordings in which somebody is heard here, to copy their voice from. */
function recordingsOf(rows: readonly LineRow[], speaker: string): string[] {
  const seq = getSequence();
  return [...new Set(rows.filter((row) => row.line && (row.speaker ?? '') === speaker).flatMap((row) => row.line!.clipIds.flatMap((id) => findClip(seq, id)?.clip.assetId ?? [])))].slice(0, 10);
}

interface OptionsProps {
  rows: readonly LineRow[];
  draft: Draft;
  onChange: (patch: Partial<Draft>) => void;
  model: ModelInfo | null;
  voices: Record<string, VoiceChoice>;
  captions: boolean;
  /** How many shots have a mouth to match, once that is wanted. */
  mouths: number;
  older: Older | null;
}

export function Options({ rows, draft, onChange, model, voices, captions, mouths, older }: OptionsProps) {
  const [copying, setCopying] = useState<string | null>(null);
  const copies = useModels('clone-voice').length > 0;
  const lips = useModels('lipsync');
  const lip = useModel('lipsync', draft.mouths);
  const language = draft.language ? languageName(draft.language) : 'the new language';
  const speaks = draft.old !== 'stays';
  const installed = useVoices('local');
  const choose = (speaker: string, voice: VoiceChoice) => onChange({ voices: { ...draft.voices, [speaker]: voice } });
  const recordings = copying === null ? [] : recordingsOf(rows, copying);
  const parts = Object.fromEntries(recordings.flatMap((id) => {
    const own = spokenBy(getProject(), id, copying || undefined);
    return own ? [[id, own]] : [];
  }));
  return (
    <aside className={css.options}>
      {older && (
        <section>
          <h3>There is one in {language} already</h3>
          {!older.stays && <Segmented label="The older translation" className={css.wide} value={goesBeside(older, draft) ? 'beside' : 'instead'} options={[{ value: 'instead', label: 'Replace it' }, { value: 'beside', label: 'Keep both' }]} onChange={(where) => onChange({ beside: where === 'beside' })} />}
          <p>{older.stays ? `${older.stays} The new one goes beside it.` : older.lost ?? (goesBeside(older, draft) ? `"${older.seq.name}" stays as it is.` : 'The new one keeps its name, its texts for the post and the notes on it.')}</p>
        </section>
      )}
      <section>
        <h3>The old voices</h3>
        <Segmented label="The old voices" className={css.wide} value={draft.old} options={OLD} onChange={(old) => onChange({ old })} />
        <p>{OLD.find((o) => o.value === draft.old)!.about}</p>
      </section>
      {speaks && (
        <section>
          <h3>The new voices</h3>
          {!model ? <NeedsKey capability="voiceover">New voices need a key.</NeedsKey> : (
            <>
              <Row label="Model"><ModelSelect capability="voiceover" value={model.id} onChange={(modelId) => onChange({ modelId, voices: {} })} /></Row>
              {model.free && installed && <p>{!draft.language || installed.some((v) => isAtHomeIn(v, draft.language!)) ? 'The voices of this computer are for trying out how the timing works. Replace them before you publish.' : `No voice of this computer speaks ${language}, so the lines will sound wrong. Take it only to see how the timing works out.`}</p>}
              {!model.free && draft.language && !canBeTold(model, draft.language) && <p>This model hears from the text which language it is. Listen to short lines and names.</p>}
              {model.params.some((p) => p.key === 'voiceId') && Object.entries(voices).map(([speaker, voice]) => (
                <Row key={speaker} label={speaker || 'Voice'}>
                  <VoicePicker provider={model.provider} modelId={model.id} value={String(voice.params.voiceId ?? '')} onChange={({ id }) => choose(speaker, { modelId: model.id, params: { ...voice.params, voiceId: id } })} />
                  {copies && <IconButton size="sm" label={speaker ? `Copy the voice of ${speaker}` : 'Copy the old voice'} icon={<Mic size={12} />} onClick={() => setCopying(speaker)} />}
                </Row>
              ))}
            </>
          )}
        </section>
      )}
      <section>
        <h3>The picture</h3>
        {speaks && <Toggle label={`Captions in ${language}`} checked={captions} onChange={(on) => onChange({ captions: on })} />}
        {speaks && lip && <Toggle label="Match the mouths" about="New footage of whoever is seen speaking, in which the lips say the new words." checked={draft.mouths !== null} onChange={(on) => onChange({ mouths: on ? lip.id : null })} />}
        {speaks && lip && draft.mouths && <Row label="Model"><ModelSelect capability="lipsync" value={lip.id} onChange={(id) => onChange({ mouths: id })} /></Row>}
        {speaks && draft.mouths && mouths === 0 && <p>No picture was recorded together with these voices, so there is no mouth to match.</p>}
        {speaks && !lip && lips.length > 0 && <NeedsKey capability="lipsync">Matching the mouths needs a key.</NeedsKey>}
        {!speaks && <p>The captions are written in {language}, each line in the time of the original.</p>}
      </section>
      {copying !== null && (
        <Dialog open onClose={() => setCopying(null)} title={copying ? `Copy the voice of ${copying}` : 'Copy the old voice'} width={420}>
          <CopyVoice
            start={{ name: copying, recordings, parts }} onCopied={(voice) => {
              const able = speaksAs(voice, model?.provider === voice.provider ? model.id : undefined);
              // Another maker's voice takes a model of that maker, for everybody.
              if (able) onChange({ modelId: able.modelId, voices: { ...(able.modelId === model?.id ? draft.voices : {}), [copying]: able } });
              setCopying(null);
              toast(`The voice "${voice.name}" is ready.`, { tone: 'ai', detail: copying ? `It speaks for ${copying} now.` : 'It is chosen for these lines.' });
            }}
          />
        </Dialog>
      )}
    </aside>
  );
}
