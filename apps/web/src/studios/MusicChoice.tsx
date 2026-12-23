/** The music under everything that a studio makes: built in, composed, from the library or from the web. */
import { Globe, LibraryBig, Music, X } from 'lucide-react';
import { useState } from 'react';
import { make, type MakeOptions } from '../ai/generate';
import { pickAsset, PlayAsset, PricedButton, useModel } from '../kit';
import { showError } from '../state/app';
import { getProject, useProject } from '../state/project';
import { Button, IconButton, Popover } from '../ui';
import { MOODS, musicRequest, type Mood } from './music';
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
  const compose = async (mood: Mood, modelId: string, agreed: Pick<MakeOptions, 'approvedUsd'> = {}) => {
    setBusy(`${mood} ${modelId}`);
    try {
      const { id } = getProject();
      const made = await make(musicRequest(mood, seconds + 1, modelId, use), { ...agreed, quiet: true });
      if (!made) return;
      const track = await made.done;
      if (getProject().id === id) set(track.id);
    } catch (error) {
      showError(error);
    } finally {
      setBusy(null);
    }
  };
  const row = (mood: (typeof MOODS)[number]) => (
    <li key={mood.id}>
      <div><b>{mood.name}</b><small>{mood.about}</small></div>
      {free && <Button size="sm" busy={busy === `${mood.id} ${free.id}`} disabled={!!busy} onClick={() => void compose(mood.id, free.id)}>Built in</Button>}
      {composer && composer.id !== free?.id && <PricedButton size="sm" variant="aiSoft" requests={[musicRequest(mood.id, seconds + 1, composer.id, use)]} disabled={!!busy} start={(agreed) => compose(mood.id, composer.id, agreed)}>Compose</PricedButton>}
    </li>
  );
  return (
    <>
      {asset && <PlayAsset asset={asset} />}
      <Popover open={open} onOpenChange={setOpen} width={380} trigger={<button type="button" className={css.music} aria-label={`Music: ${asset?.name ?? 'none'}`}><Music size={13} /><span>{asset?.name ?? 'None'}</span></button>}>
        <div className={css.moods}>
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
