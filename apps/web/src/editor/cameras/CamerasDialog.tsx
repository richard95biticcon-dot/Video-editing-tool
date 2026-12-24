import { allClips, FOLLOWS, frameLike, MOST_AT_ONCE, type Asset } from '@cutroom/core';
import { CircleAlert, Plus, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import { cutCameras, speakersIn, sureness, type CameraPlan } from '../../ai/together';
import { Thumb, Working, pickAssets } from '../../kit';
import type { ApiFailure } from '../../lib/api';
import { clock, list, plural } from '../../lib/format';
import { toast } from '../../state/app';
import { getSequence, useProject, useProjectStore } from '../../state/project';
import { Button, Dialog, IconButton, Input, NumberField, Row, Segmented, Select, Slider, Switch } from '../../ui';
import { GetTimelineWords } from '../panels/transcript/GetTimelineWords';
import { TellAgain, TellApart } from '../panels/transcript/TellApart';
import css from './cameras.module.css';
import { frameLater } from './later';
import { EVERYONE, peopleIn, personIn, recordingsFor, shownIn, type Person } from './plan';
import { Voices } from './Voices';

const useCameras = create<{ open: string[] | null }>(() => ({ open: null }));

/** One cut from several cameras, that shows whoever is speaking. With the recordings to make it from. */
export const openCameras = (assetIds: string[] = []): void => useCameras.setState({ open: assetIds });
const close = () => useCameras.setState({ open: null });

export function CamerasHost() {
  const open = useCameras((s) => s.open);
  return open && <CamerasDialog ids={open} />;
}

type Way = 'microphones' | 'transcript' | 'mouths';
const WAYS: { value: Way; label: string }[] = [{ value: 'microphones', label: 'Their microphone' }, { value: 'transcript', label: 'Their voice' }, { value: 'mouths', label: 'Their mouth' }];
/** Seconds from one view of everybody to the next. */
const WIDE = [
  { value: 'never', label: 'Never' }, { value: '0', label: 'Only when needed', title: 'While they talk back and forth, faster than a picture could change' }, { value: '30', label: 'Now and then' }, { value: '12', label: 'Often' },
] as const;
const ENTERS = [
  { value: 'seen', label: 'Seen at once', title: 'The picture changes in the pause before' }, { value: 'heard', label: 'Heard first, then seen', title: `The picture follows ${FOLLOWS} seconds after the first word. It looks less like a machine cut it` },
] as const;
const ONE = 'one';
const ALL = 'all';

function CamerasDialog({ ids: given }: { ids: string[] }) {
  const project = useProject((p) => p);
  const transcripts = useProjectStore((s) => s.transcripts);
  const [ids, setIds] = useState(() => (given.length ? given : recordingsFor(project, new Set(allClips(getSequence()).flatMap(({ clip }) => clip.assetId ?? [])))));
  const files = ids.flatMap((id) => project.assets[id] ?? []);
  const cameras = files.filter((a) => a.kind === 'video');
  const sounds = files.filter((a) => a.kind === 'audio');
  const voices = useMemo(() => new Map(ids.map((id) => [id, speakersIn(id)])), [ids, transcripts, project.voices, project.people]);
  const told = files.filter((a) => voices.get(a.id)!.length > 1);

  const [way, setWay] = useState<Way>(() => (sounds.length > 1 ? 'microphones' : 'transcript'));
  const [names, setNames] = useState<Record<string, string>>({});
  const [worn, setWorn] = useState<Record<string, boolean>>({});
  const [shows, setShows] = useState<Record<string, string>>({});
  const [heard, setHeard] = useState(ALL);
  const [shortest, setShortest] = useState(2);
  const [wide, setWide] = useState<(typeof WIDE)[number]['value'] | null>(null);
  const [enters, setEnters] = useState<(typeof ENTERS)[number]['value']>('seen');

  // A camera can carry somebody's microphone too. That only matters when there are not enough separate ones.
  const offered = sounds.length > 1 ? sounds : [...sounds, ...cameras.filter((c) => c.hasAudio)];
  const microphones = offered.filter((a) => worn[a.id] ?? a.kind === 'audio');
  const nameOf = (a: Asset): string => names[a.id] ?? personIn(a.name);
  const script = told[0];
  /** Where to find out who speaks, when no transcript says it: the sound that was recorded on its own is the clearest. */
  const clearest = sounds[0] ?? cameras.find((c) => c.hasAudio);
  const people: Person[] = way === 'microphones' ? microphones.map((a) => ({ id: a.id, name: nameOf(a) || a.name })) : way === 'transcript' ? (script ? voices.get(script.id)!.map((name) => ({ id: name, name })) : []) : [{ id: ONE, name: 'One person' }];
  const shown = ({ id, name }: Asset): string | null => {
    const chosen = shows[`${way} ${id}`];
    return chosen === EVERYONE || people.some((p) => p.id === chosen) ? chosen! : (shownIn(name, people) ?? (way === 'mouths' ? ONE : null));
  };
  const frame = frameLike(cameras);
  const everybody = cameras.some((c) => shown(c) === EVERYONE);
  /** Without a camera that shows everybody, the closest one of each can be put side by side. */
  const each = way === 'mouths' ? cameras.length : new Set(cameras.map(shown)).size;
  const beside = !everybody && each > 1 && each <= MOST_AT_ONCE;
  const often = (everybody && wide === 'never' ? '0' : wide) ?? (everybody ? '30' : '0');
  const separate = way === 'microphones' ? microphones : sounds;
  const listened = heard !== ALL && files.some((a) => a.id === heard) ? heard : separate.length ? ALL : (cameras.find((c) => c.hasAudio)?.id ?? null);

  const missing = cameras.length < 2 ? 'Add at least two cameras.'
    : way === 'microphones' && microphones.length < 2 ? 'Add the microphones of at least two people.'
    : way === 'transcript' && !script ? 'First find out who says what.'
    : cameras.some((c) => !shown(c)) ? 'Say whom each camera shows.'
    : cameras.every((c) => shown(c) === EVERYONE) ? 'At least one camera has to show one person.'
    : !listened ? 'None of the recordings has sound.' : null;

  const [work, setWork] = useState<AbortController | null>(null);
  useEffect(() => () => work?.abort(), [work]);
  /** What went wrong stays until something is chosen anew or tried again. */
  const [failed, setFailed] = useState<{ message: string; hint?: string | undefined } | null>(null);
  const wrong = useRef<HTMLParagraphElement>(null);
  useEffect(() => wrong.current?.scrollIntoView({ block: 'nearest' }), [failed]);
  useEffect(() => setFailed(null), [way, ids]);
  const make = async () => {
    const mine = new AbortController();
    setWork(mine);
    setFailed(null);
    const how = { group: `cameras ${Date.now()}`, groupTitle: 'Cut between cameras' };
    const by: CameraPlan['by'] = way === 'mouths' ? 'mouths' : way === 'transcript' ? { transcript: script!.id } : { microphones: microphones.map((a) => a.id) };
    try {
      const made = await cutCameras({
        cameras: cameras.map((c) => ({ assetId: c.id, shows: shown(c) === EVERYONE ? [] : [way === 'mouths' ? c.id : shown(c)!] })),
        by, sounds: listened === ALL ? separate.map((a) => a.id) : [listened!], rhythm: { shortest, wideEvery: often === 'never' ? 0 : Number(often) },
        sideBySide: beside && often !== 'never', voiceFirst: enters === 'heard' ? FOLLOWS : 0,
        ...(way === 'microphones' ? { called: Object.fromEntries(people.map((p) => [p.id, p.name])) } : {}),
      }, { run: how, signal: mine.signal });
      close();
      if (made.inTheMiddle) frameLater(made.inTheMiddle, how);
      const { silent } = made;
      const missed = silent.length ? `${list(silent.map((a) => `"${a.name}"`))} ${silent.length > 1 ? 'are' : 'is'} not in the cut, because nobody was ${way === 'mouths' ? 'seen' : 'heard'} to speak there. If that is wrong, choose another way of finding out who speaks. ` : '';
      toast(`${plural(made.shots, 'shot')} in ${clock(made.seconds)}, on a sequence of their own.`, { tone: silent.length ? 'info' : 'ok', life: 14_000, detail: `${missed}${sureness(made.fits)} Right-click a shot to show another camera.` });
    } catch (error) {
      if (!mine.signal.aborted) setFailed(error as ApiFailure);
    }
    setWork((now) => (now === mine ? null : now));
  };

  const add = async () => {
    const more = await pickAssets({ title: 'Recordings of the same event', about: 'Cameras, and the sound that was recorded separately.', kinds: ['video', 'audio'], multiple: true, fits: (a) => a.hasAudio && a.duration > 5 && !ids.includes(a.id) });
    setIds((now) => [...now, ...more]);
  };
  const remove = (a: Asset) => <IconButton size="sm" label={`Leave out ${a.name}`} icon={<X size={13} />} onClick={() => setIds((now) => now.filter((id) => id !== a.id))} />;
  const from = [...(separate.length ? [{ value: ALL, label: separate.length > 2 ? `All ${separate.length} microphones` : separate.length > 1 ? 'Both microphones' : separate[0]!.name }] : []), ...files.filter((a) => a.hasAudio && !(separate.length === 1 && a === separate[0])).map((a) => ({ value: a.id, label: `Only ${a.name}` }))];

  return (
    <Dialog
      open onClose={close} width={620} title="One cut from several cameras" about="The recordings are lined up by their sound, and the picture goes to whoever is speaking. You get ordinary clips, so every cut can be changed."
      footer={
        <>
          <div className={css.note}>{work ? <Working label="Lining up the recordings" signal={work.signal} onStop={() => work.abort()} /> : missing}</div>
          <Button onClick={close}>Cancel</Button>
          <Button variant="primary" busy={work !== null} disabled={Boolean(missing)} onClick={() => void make()}>Line up and cut</Button>
        </>
      }
    >
      <section className={css.part}>
        <h3>Who is speaking, by</h3>
        <Segmented label="How it is found out who speaks" value={way} options={WAYS} onChange={setWay} />
        {way === 'microphones' && (
          <ul className={css.files}>
            {offered.map((a) => (
              <li key={a.id}>
                <Thumb asset={a} className={css.picture} badge={false} scrub={false} />
                <span title={a.name}>{a.name}</span>
                <Input aria-label={`Who wears ${a.name}`} value={names[a.id] ?? personIn(a.name)} disabled={!microphones.includes(a)} onChange={(e) => setNames((now) => ({ ...now, [a.id]: e.target.value }))} />
                {sounds.length > 1 ? remove(a) : <Switch label={`${a.name} is somebody's microphone`} checked={microphones.includes(a)} onChange={(on) => setWorn((now) => ({ ...now, [a.id]: on }))} />}
              </li>
            ))}
          </ul>
        )}
        {way === 'transcript' && (script ? <><Voices asset={script} names={voices.get(script.id)!} known={peopleIn(cameras.map((c) => c.name))} /><TellAgain asset={script} /></> : clearest && (
          <div className={css.words}>
            {transcripts[clearest.id]?.words.length ? <TellApart asset={clearest} /> : <GetTimelineWords assets={[clearest]} action="Get the words and the voices" about={`Listens to "${clearest.name}", writes down what is said, and tells the voices apart.`} files={false} />}
          </div>
        ))}
        <p className={css.about}>
          {way === 'microphones' ? 'Everybody needs a microphone of their own. How loud each one is set does not matter.'
            : way === 'transcript' ? (script ? 'Say who each voice is. The names are used in captions and on name labels as well.' : 'One recording in which everybody is heard is enough. Free, on this computer.')
            : 'Looks at the faces on the cameras that show one person. Free, in this browser. An hour of video takes several minutes.'}
        </p>
      </section>
      <section className={css.part}>
        <h3>Whom each camera shows</h3>
        <ul className={css.files}>
          {cameras.map((a) => (
            <li key={a.id}>
              <Thumb asset={a} className={css.picture} badge={false} />
              <span title={a.name}>{a.name}</span>
              <Select label={`Whom ${a.name} shows`} value={shown(a)} placeholder="Choose" options={[{ value: EVERYONE, label: 'Everybody' }, ...people.map((p) => ({ value: p.id, label: p.name }))]} onChange={(who) => setShows((now) => ({ ...now, [`${way} ${a.id}`]: who }))} />
              {remove(a)}
            </li>
          ))}
        </ul>
        <Button size="sm" variant="ghost" icon={<Plus size={13} />} onClick={() => void add()}>Add a recording</Button>
      </section>
      <section className={css.part}>
        <h3>The cut</h3>
        <Row label="Heard">{from.length ? <Select label="What is heard" value={listened} options={from} onChange={setHeard} /> : <span className={css.about}>Nothing yet</span>}</Row>
        <Row label="Shortest shot">
          <Slider label="Shortest shot" value={shortest} min={1} max={6} step={0.5} onChange={setShortest} />
          <span className={css.seconds}><NumberField label="Shortest shot" value={shortest} min={1} max={20} step={0.5} unit="s" onChange={setShortest} /></span>
        </Row>
        {(everybody || beside) && <Row label="Everybody"><Segmented label="How often everybody is shown" value={often} options={everybody ? WIDE.slice(1) : WIDE} onChange={setWide} /></Row>}
        {beside && often !== 'never' && <p className={css.about}>No camera shows everybody, so their pictures are put side by side for that.</p>}
        <Row label="A new voice"><Segmented label="How somebody comes in who begins to speak" value={enters} options={ENTERS} onChange={setEnters} /></Row>
        {frame && <Row label="Frame"><span className={css.about}>{frame.width} × {frame.height}{frame.fps ? `, ${frame.fps} fps` : ''}, like the cameras. Copy it into another shape later.</span></Row>}
      </section>
      {failed && <p ref={wrong} className={css.wrong} role="alert"><CircleAlert size={14} /><span><b>{failed.message}</b> {failed.hint}</span></p>}
    </Dialog>
  );
}
