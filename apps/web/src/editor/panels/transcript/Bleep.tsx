import { bleepedOnce, NO_BLEEP, swearingHeard } from '@cutroom/core';
import { VolumeX, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { plural } from '../../../lib/format';
import { toast } from '../../../state/app';
import { run, undo, useProject, useProjectStore } from '../../../state/project';
import { Button, Input, Popover, Row, Segmented, Switch } from '../../../ui';
import css from './script.module.css';
import type { SpokenWord } from './text';

/** Words nobody should hear or read: finds them, says how they are covered, and switches all of it off again. */
export function Bleep({ words, onShow }: { words: SpokenWord[]; onShow: (text: string) => void }) {
  const bleep = useProject((p) => p.bleep) ?? NO_BLEEP;
  const assets = useProject((p) => p.assets);
  const bleeped = useMemo(() => bleepedOnce({ assets, bleep }), [assets, bleep]);
  const transcripts = useProjectStore((s) => s.transcripts);
  const [also, setAlso] = useState('');
  const swearing = useMemo(() => swearingHeard(words, transcripts, bleep), [words, transcripts, bleep]);
  const covered = useMemo(() => {
    const groups = new Map<string, { text: string; times: number }>();
    for (const { text } of bleeped) {
      const bare = text.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
      const group = groups.get(bare.toLowerCase());
      if (group) group.times++;
      else groups.set(bare.toLowerCase(), { text: bare, times: 1 });
    }
    return [...groups.values()];
  }, [bleeped]);
  const others = also.split(/[,;\n]/).map((w) => w.trim()).filter(Boolean);
  const cover = (input: { swearing?: boolean; also?: string[] }) => {
    const done = run('bleep_words', input);
    if (!done?.output.changed) return false;
    toast(`${plural(done.output.changed, 'word')} bleeped.`, { tone: 'ok', detail: 'In the sound and in the captions, wherever these recordings are used.', action: { label: 'Undo', run: undo } });
    return true;
  };
  return (
    <Popover width={290} align="center" trigger={<Button size="sm" variant="ghost" icon={<VolumeX size={13} />}>Bleep{swearing.length > 0 && <small className={css.count}>{swearing.length}</small>}</Button>}>
      <div className={css.form}>
        <section>
          <div><b>Bleeped words</b><small>{bleeped.length ? `${plural(bleeped.length, 'word')}, ${bleep.on ? 'covered' : 'heard, because this is off'}` : 'None yet'}</small></div>
          <Switch label="Cover bleeped words" checked={bleep.on} disabled={!bleep.words.length && !bleep.on} onChange={(on) => void run('set_bleep', { on })} />
        </section>
        <section>
          <div><b>{swearing.length ? `${plural(swearing.length, 'swear word')} can be heard` : 'No swear words heard'}</b><small>{swearing.length ? 'Ad platforms turn them down.' : 'Add other words or names below.'}</small></div>
          <Button size="sm" disabled={!swearing.length} onClick={() => cover({ swearing: true })}>Bleep</Button>
        </section>
        <form className={css.who} onSubmit={(e) => { e.preventDefault(); if (others.length && cover({ also: others })) setAlso(''); }}>
          <Input value={also} aria-label="Other words or names to bleep" placeholder="Other words, a name" onChange={(e) => setAlso(e.target.value)} />
          <Button type="submit" disabled={!others.length}>Bleep</Button>
        </form>
        {bleep.words.length > 0 && (
          <>
            <Row label="Sound"><Segmented label="What is heard instead" value={bleep.sound} options={[{ value: 'tone', label: 'Tone' }, { value: 'silence', label: 'Silence' }]} onChange={(sound) => void run('set_bleep', { sound })} /></Row>
            <Row label="Captions"><Segmented label="How captions write them" value={bleep.mask} options={[{ value: 'letters', label: 'sh*t' }, { value: 'stars', label: '****' }]} onChange={(mask) => void run('set_bleep', { mask })} /></Row>
          </>
        )}
        {covered.length > 0 && (
          <ul className={css.covered} aria-label="Bleeped words">
            {covered.map(({ text, times }) => (
              <li key={text}>
                <button type="button" title={`Find "${text}" in the script`} onClick={() => onShow(text)}>{text}{times > 1 && <small>{times}</small>}</button>
                <button type="button" aria-label={`Let "${text}" be heard again`} title="Let it be heard again" onClick={() => void run('bleep_words', { also: [text], hear: true })}><X size={11} /></button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Popover>
  );
}
