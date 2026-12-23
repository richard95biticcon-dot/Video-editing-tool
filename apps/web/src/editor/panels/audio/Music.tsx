import type { Asset } from '@cutroom/core';
import { Plus, Sparkles, Upload } from 'lucide-react';
import { useState } from 'react';
import { FreeSounds } from '../../../sounds/FreeSounds';
import { place } from '../../../sounds/place';
import { useProject, useSequence } from '../../../state/project';
import { pickAndImport, reportImport } from '../../../state/uploads';
import { openGenerate, openLeft } from '../../../state/view';
import { Button, Select } from '../../../ui';
import { cutToFit, lastMusic, useFitting } from '../../musicFit';
import { findBeats, useListening } from '../listen';
import { PanelBody, Section } from '../parts';
import { setCuts } from '../transitions/store';
import css from './audio.module.css';
import { SoundRow } from './SoundRow';
import { addMusic, soundsOf, useBuiltIn } from './sounds';
import { setAudio, useAudio } from './store';

export function Music() {
  const music = soundsOf(useProject((p) => p.assets), 'music');
  return (
    <PanelBody>
      <Section title="In your library" count={music.length} action={<Button size="sm" icon={<Upload size={12} />} onClick={() => void pickAndImport({ accept: 'audio/*', role: 'music' }).catch(reportImport)}>Add a file</Button>}>
        {music.length ? <ul className={css.sounds}>{music.map((asset) => <SoundRow key={asset.id} asset={asset}><Tempo asset={asset} /></SoundRow>)}</ul> : <p className={css.none}>No music yet. Add a file you may use, or take free music below.</p>}
      </Section>
      <Bed />
      <Section title="Free music from the web" about="Pieces their makers let everybody use, also in ads. No key, no account.">
        <FreeSounds use="music" label="Put it under the video" onTake={(sound) => void place(sound, 'music')} onDrop={(sound, spot) => void place(sound, 'music', spot)} />
      </Section>
      <Section title="Made for this video" about="Describe the music you want. The price is shown before anything is made.">
        <Button variant="aiSoft" icon={<Sparkles size={13} />} onClick={() => openGenerate({ capability: 'music' })}>Make music with AI</Button>
      </Section>
      <Section title="Cuts on the beat" about="Moves the cuts of the b-roll or the main track to the nearest beat.">
        <Button onClick={() => { setCuts({ tab: 'rhythm' }); openLeft('transitions'); }}>Fit the cuts to the beat</Button>
      </Section>
      <Ending />
    </PanelBody>
  );
}

/** The other way round: the music follows the video. */
function Ending() {
  const assets = useProject((p) => p.assets);
  const music = useSequence((seq) => lastMusic(assets, seq)?.asset);
  const busy = useFitting((s) => (music ? (s.listening[music.id] ?? false) : false));
  return (
    <Section title="An ending that fits" about="Cuts the music on the timeline where two places of it sound alike, so that its own ending comes with the last picture.">
      <Button busy={busy} disabled={!music} title={music ? `"${music.name}"` : 'Put music on the timeline first'} onClick={() => void cutToFit()}>{busy ? 'Listening to it' : 'Cut the music to fit'}</Button>
    </Section>
  );
}

function Tempo({ asset }: { asset: Asset }) {
  const busy = useListening((s) => s[asset.id] ?? false);
  if (asset.beats?.length) return <small title="Its beats are known, so cuts can be moved onto them">{asset.bpm ? `${Math.round(asset.bpm)} BPM` : 'Beats found'}</small>;
  return <Button size="sm" variant="ghost" busy={busy} disabled={!asset.duration} onClick={() => void findBeats(asset.id)}>Find the beats</Button>;
}

/** Simple music made on this computer, as long as the video. */
function Bed() {
  const { model, choices } = useBuiltIn('music', 'mood');
  const mood = useAudio((s) => s.mood);
  const [busy, setBusy] = useState(false);
  const chosen = choices.find((c) => c.value === mood) ?? choices[0];
  if (!model || !chosen) return null;
  const add = () => {
    setBusy(true);
    void addMusic(model, chosen.value, chosen.label).finally(() => setBusy(false));
  };
  return (
    <Section title="Free beds" about="Simple music that sits well under a voice, made on this computer to the length of your video. Yours to use anywhere.">
      <div className={css.bed}>
        <Select label="Mood" value={chosen.value} options={choices} onChange={(value) => setAudio({ mood: value })} />
        <Button icon={<Plus size={14} />} busy={busy} onClick={add}>Add it</Button>
      </div>
    </Section>
  );
}
