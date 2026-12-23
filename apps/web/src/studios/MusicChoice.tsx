/** The music under everything that a studio makes: built in, composed, from the library or from the web. */
import type { Asset } from '@cutroom/core';
import { Check, Globe, LibraryBig, Music, Play, X } from 'lucide-react';
import { useState } from 'react';
import { make, type MakeOptions } from '../ai/generate';
import { pickAsset, PlayAsset, PricedButton, useModel } from '../kit';
import { showError } from '../state/app';
import { audition } from '../state/audition';
import { getProject, useProject } from '../state/project';
import { Button, IconButton, Popover, Spinner } from '../ui';
import { builtIn, moodOf, MOODS, musicRequest, type Mood } from './music';
import css from './musicChoice.module.css';

const RIGHTS = {
  ad: "Only use music you may advertise with. Songs from the apps' own libraries are not cleared for ads.",
  clip: "Only use music you may publish. A song from an app's own library is added there, when you post.",
};

export function MusicChoice({ use, value, seconds, onChange }: { use: 'ad' | 'clip'; value: string | null; seconds: number; onChange: (id: string | null) => void }) {
  const asset = useProject((p) => p.assets[value ?? '']);
  const free = useModel('music', 'local/music');
  const composer = useModel('music', null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const set = (id: string) => {
    onChange(id);
    setOpen(false);
  };
  const choose = (from: 'library' | 'web') => void pickAsset({ title: `Music for the ${use}s`, kinds: ['audio'], role: 'music', from }).then((id) => id && set(id));
  const compose = async (mood: Mood, modelId: string, then: (track: Asset) => void, agreed: Pick<MakeOptions, 'approvedUsd'> = {}) => {
    setBusy(`${mood} ${modelId}`);
    try {
      const { id } = getProject();
      const made = await make(musicRequest(mood, seconds + 1, modelId, use), { ...agreed, quiet: true });
      if (!made) return;
      const track = await made.done;
      if (getProject().id === id) then(track);
    } catch (error) {
      showError(error);
    } finally {
      setBusy(null);
    }
  };
  /** Takes the built-in piece and plays it. The list stays open, so that the next one is a click away. */
  const hear = (track: Asset) => {
    if (track.id !== value) onChange(track.id);
    audition(track);
  };
  const row = ({ id: mood, name, about }: (typeof MOODS)[number]) => {
    const chosen = moodOf(asset) === mood;
    const making = busy === `${mood} ${free?.id}`;
    return (
      <li key={mood}>
        {free && (
          <button type="button" aria-pressed={chosen} disabled={!!busy} title={chosen ? 'This one is used. Click to hear it.' : 'Takes this one and plays it'} onClick={() => {
            const there = builtIn(getProject().assets, mood, seconds + 1);
            if (there) hear(there);
            else void compose(mood, free.id, hear);
          }}>
            <span><b>{name}</b><small>{about}</small></span>
            {making ? <Spinner size={13} /> : chosen ? <Check size={14} /> : <Play size={12} fill="currentColor" />}
          </button>
        )}
        {composer && composer.id !== free?.id && <PricedButton size="sm" variant="aiSoft" requests={[musicRequest(mood, seconds + 1, composer.id, use)]} disabled={!!busy} start={(agreed) => compose(mood, composer.id, ({ id }) => set(id), agreed)}>Compose</PricedButton>}
      </li>
    );
  };
  return (
    <>
      {asset && <PlayAsset asset={asset} />}
      <Popover open={open} onOpenChange={setOpen} width={380} trigger={<button type="button" className={css.music} aria-label={`Music: ${asset?.name ?? 'none'}`}><Music size={13} /><span>{asset?.name ?? 'None'}</span></button>}>
        <div className={css.moods}>
          <p>Built in and free. The one you click plays, and is used.</p>
          <ul>{MOODS.map(row)}</ul>
          <div>
            <Button size="sm" icon={<LibraryBig size={13} />} onClick={() => choose('library')}>Library or upload</Button>
            <Button size="sm" icon={<Globe size={13} />} onClick={() => choose('web')}>Free music from the web</Button>
          </div>
          <p>{RIGHTS[use]}</p>
        </div>
      </Popover>
      {asset && <IconButton size="sm" label="No music" icon={<X size={13} />} onClick={() => onChange(null)} />}
    </>
  );
}
