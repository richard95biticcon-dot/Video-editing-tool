/** Who is heard in a recording, and which face goes with the voice. Clips follow these people, show both of them, and put their names on the picture. */
import { isNumbered, mainVoices, type Asset } from '@cutroom/core';
import { Play, ScanFace, UserRound, Users } from 'lucide-react';
import { useMemo, useState, type CSSProperties } from 'react';
import { filmOfMany, useWho } from '../../ai/who';
import { SpeakerForm } from '../../editor/panels/transcript/Speakers';
import { TellAgain, TellApart } from '../../editor/panels/transcript/TellApart';
import type { SpokenWord } from '../../editor/panels/transcript/text';
import { sampleOf, voicesIn, type Voice } from '../../editor/panels/transcript/voices';
import { portraitOf, sureness } from '../../editor/who/faces';
import { openWho } from '../../editor/who/WhoDialog';
import { Still, useMoments } from '../../kit';
import { list } from '../../lib/format';
import { useApp } from '../../state/app';
import { useProject } from '../../state/project';
import { Button, IconButton, Popover, Spinner } from '../../ui';
import { useCutOf } from './cuts';
import { playStage } from './playback';
import css from './source.module.css';
import { goTo, useSpoken } from './state';

export function SpeakersCard({ asset, words }: { asset: Asset; words: SpokenWord[] }) {
  const people = useProject((p) => p.people);
  const voices = useMemo(() => voicesIn(people ? { people } : {}, words), [people, words]);
  const seen = useFilmOf(asset);
  const who = useWho(seen.id);
  const film = seen.kind === 'video';
  const all = voices.reduce((sum, v) => sum + v.seconds, 0) || 1;
  const portraits = useMemo(() => voices.map((v) => (film ? portraitOf(who, v.name, (seen.width || 16) / (seen.height || 9)) : null)), [voices, who, film]);
  const stills = useMoments(seen, [...new Set(portraits.flatMap((p) => p?.at ?? []))], Math.min(640, seen.width));
  const known = sureness(who);
  const looking = useApp((s) => film && Object.values(s.jobs).some((j) => j.kind === 'analyze' && j.assetId === seen.id && j.provider === 'local' && (j.status === 'running' || j.status === 'queued')));
  return (
    <section className={css.card}>
      <header>
        <h3><Users size={14} /> Who speaks</h3>
        {film && voices.length > 0 && <Button size="sm" variant="ghost" icon={<ScanFace size={12} />} onClick={() => openWho(seen.id)}>Who is who</Button>}
      </header>
      {voices.length ? (
        <ul className={css.speakers}>
          {voices.map((voice, i) => {
            const portrait = portraits[i];
            return (
              <li key={voice.name}>
                <button type="button" className={css.portrait} disabled={!film} title={!film ? undefined : portrait ? 'Look at who is who' : `Show which face is ${voice.name}`} aria-label={`Face of ${voice.name}`} onClick={() => openWho(seen.id, portrait ? null : voice.name)}>
                  {portrait && stills.has(portrait.at) ? <Still image={stills.get(portrait.at)} part={portrait.part} /> : <UserRound size={17} />}
                </button>
                <Name voice={voice} others={voices.filter((v) => v !== voice)} assetId={asset.id} share={voice.seconds / all} />
                <IconButton size="sm" label={`Hear ${voice.name}`} icon={<Play size={11} fill="currentColor" />} onClick={() => playStage([sampleOf(words, voice.name)!])} />
              </li>
            );
          })}
        </ul>
      ) : <Nobody asset={asset} />}
      {voices.length > 0 && <TellAgain asset={asset} />}
      {film && voices.length > 1 && (known ? (
        <p className={css.known}>{known.text}{known.open && <button type="button" onClick={() => openWho(seen.id)}>Check it</button>}</p>
      ) : looking && <p className={css.known}><Spinner size={12} /> Looking for their faces</p>)}
    </section>
  );
}

function Name({ voice, others, assetId, share }: { voice: Voice; others: Voice[]; assetId: string; share: number }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen} width={270} trigger={
      <button type="button" className={css.speaker} title="Change the name or the colour">
        <b style={{ '--c': voice.color } as CSSProperties}>{voice.name}</b>
        <small>{Math.max(1, Math.round(share * 100))}% of what is said{isNumbered(voice.name) && <em>Say who it is</em>}</small>
      </button>
    }>
      <SpeakerForm voice={voice} assetId={assetId} others={others} onDone={() => setOpen(false)} />
    </Popover>
  );
}

/** The film to look for faces in: the recording, or of a finished cut the camera that shows more than one of them. */
function useFilmOf(asset: Asset): Asset {
  const assets = useProject((p) => p.assets);
  const cut = useCutOf(asset);
  return useMemo(() => assets[filmOfMany([...new Set(cut?.shots.map((s) => s.assetId))].filter((id) => assets[id]?.kind === 'video')) ?? asset.id] ?? asset, [cut, assets, asset]);
}

/** The people a recording is about, as far as its words tell them apart. */
export function useMainVoices(asset: Asset | undefined): Voice[] {
  const words = useSpoken(asset);
  const people = useProject((p) => p.people);
  return useMemo(() => {
    const main = new Set(words ? mainVoices(words) : []);
    return main.size ? voicesIn(people ? { people } : {}, words!).filter((v) => main.has(v.name)) : [];
  }, [words, people]);
}

/** Whom the picture follows, for the places where somebody is seen who does not speak. What is put right there holds for all clips of the recording. */
export function WhoRow({ asset }: { asset: Asset }) {
  const voices = useMainVoices(asset);
  const film = useFilmOf(asset);
  const known = sureness(useWho(film.id));
  // With one person there is nobody to mix up.
  if (film.kind !== 'video' || !asset.hasTranscript || voices.length === 1) return null;
  const several = voices.length > 1;
  return (
    <div className={css.whoRow}>
      <ScanFace size={15} />
      <p>
        {several ? `Goes by who speaks: ${list(voices.map((v) => v.name))}.` : 'The words do not say who speaks, so it goes by whose mouth moves.'}
        {several && known?.open && <small>{known.text}</small>}
      </p>
      {several ? <Button size="sm" onClick={() => openWho(film.id)}>Who is who</Button> : <Button size="sm" onClick={() => goTo('source')}>To the source</Button>}
    </div>
  );
}

/** The transcript has words without voices. */
function Nobody({ asset }: { asset: Asset }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={css.form}>
      <p>The words do not say who speaks. If it is one person, give them a name.</p>
      <Popover open={open} onOpenChange={setOpen} width={270} trigger={<Button block>One person speaks</Button>}>
        <SpeakerForm assetId={asset.id} others={[]} onDone={() => setOpen(false)} />
      </Popover>
      <TellApart asset={asset} />
    </div>
  );
}
