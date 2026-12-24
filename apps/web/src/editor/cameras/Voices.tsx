import { isNumbered, sameName, type Asset } from '@cutroom/core';
import { Play, Square } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { spokenIn } from '../../ai/who';
import { audition, stopAudition, useAudition } from '../../state/audition';
import { run, useProject, useProjectStore } from '../../state/project';
import { Button, IconButton, Input } from '../../ui';
import { sampleOf } from '../panels/transcript/voices';
import css from './cameras.module.css';

/** The voices that a transcript tells apart, each with something it says, so that whoever knows these people can say who is who. `known` are names to choose from. */
export function Voices({ asset, names, known }: { asset: Asset; names: string[]; known: string[] }) {
  const said = useProjectStore((s) => s.transcripts[asset.id]);
  const given = useProject((p) => p.voices?.[asset.id]);
  const playing = useAudition((s) => s.id);
  useEffect(() => stopAudition, []);
  const left = known.filter((name) => !names.some((n) => sameName(n, name)));
  const samples = useMemo(() => {
    const words = spokenIn(asset.id);
    return names.map((name) => {
      const part = sampleOf(words, name);
      return { name, part, text: part ? words.filter((w) => w.speaker === name && w.start >= part.start && w.end <= part.end).map((w) => w.text).join(' ') : '' };
    });
  }, [asset.id, names, said, given]);
  return (
    <ul className={css.voices}>
      {samples.map(({ name, part, text }) => {
        const id = `voice ${name}`;
        const on = playing === `${asset.id} ${id}`;
        return (
          <li key={name}>
            <IconButton size="sm" label={on ? 'Stop' : `Hear ${name}`} disabled={!part} icon={on ? <Square size={11} fill="currentColor" /> : <Play size={11} fill="currentColor" />} onClick={() => audition(asset, { ...part!, id })} />
            <span title={text}>{text}</span>
            <Name name={name} assetId={asset.id} />
            {isNumbered(name) && left.length > 0 && <p>{left.map((who) => <Button key={who} size="sm" onClick={() => give(name, who, asset.id)}>{who}</Button>)}</p>}
          </li>
        );
      })}
    </ul>
  );
}

/** The same number is somebody else in another recording. */
const give = (voice: string, name: string, assetId: string) => run('name_speaker', { speaker: voice, name, ...(isNumbered(voice) ? { assetId } : {}) });

function Name({ name, assetId }: { name: string; assetId: string }) {
  const [typed, setTyped] = useState(isNumbered(name) ? '' : name);
  const save = () => {
    const wanted = typed.trim();
    if (wanted && wanted !== name) give(name, wanted, assetId);
  };
  return <Input aria-label={`Who ${name} is`} placeholder={`${name}: who is it?`} value={typed} maxLength={80} onChange={(e) => setTyped(e.target.value)} onBlur={save} onKeyDown={(e) => e.key === 'Enter' && save()} />;
}
