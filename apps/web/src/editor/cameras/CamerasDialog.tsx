import type { Asset } from '@cutroom/core';
import { Plus, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import { cutCameras, speakersIn, sureness, type CameraPlan } from '../../ai/together';
import { Thumb, pickAssets } from '../../kit';
import { clock, plural } from '../../lib/format';
import { showError, toast, useApp } from '../../state/app';
import { useProject, useProjectStore } from '../../state/project';
import { Button, Dialog, IconButton, Input, NumberField, Row, Segmented, Select, Slider, Spinner, Switch } from '../../ui';
import css from './cameras.module.css';
import { EVERYONE, personIn, shownIn, type Person } from './plan';

const useCameras = create<{ open: string[] | null }>(() => ({ open: null }));

/** One cut from several cameras, that shows whoever is speaking. With the recordings to make it from. */
export const openCameras = (assetIds: string[] = []): void => useCameras.setState({ open: assetIds });
const close = () => useCameras.setState({ open: null });

export function CamerasHost() {
  const open = useCameras((s) => s.open);
  return open && <CamerasDialog ids={open} />;
}

type Way = 'microphones' | 'transcript' | 'mouths';
const WAYS: { value: Way; label: string }[] = [{ value: 'microphones', label: 'Their microphone' }, { value: 'transcript', label: 'The transcript' }, { value: 'mouths', label: 'Their mouth' }];
/** Seconds from one wide view to the next. */
const WIDE = [{ value: '0', label: 'Only when needed' }, { value: '30', label: 'Now and then' }, { value: '12', label: 'Often' }] as const;
const ONE = 'one';
const ALL = 'all';

function CamerasDialog({ ids: given }: { ids: string[] }) {
  const project = useProject((p) => p);
  const transcripts = useProjectStore((s) => s.transcripts);
  const [ids, setIds] = useState(given);
  const files = ids.flatMap((id) => project.assets[id] ?? []);
  const cameras = files.filter((a) => a.kind === 'video');
  const sounds = files.filter((a) => a.kind === 'audio');
  const voices = useMemo(() => new Map(ids.map((id) => [id, speakersIn(id)])), [ids, transcripts, project.voices, project.people]);
  const told = files.filter((a) => voices.get(a.id)!.length > 1);

  const [way, setWay] = useState<Way>(() => (sounds.length > 1 ? 'microphones' : told.length ? 'transcript' : 'mouths'));
  const [names, setNames] = useState<Record<string, string>>({});
  const [worn, setWorn] = useState<Record<string, boolean>>({});
  const [shows, setShows] = useState<Record<string, string>>({});
  const [heard, setHeard] = useState(ALL);
  const [shortest, setShortest] = useState(2);
  const [wide, setWide] = useState<(typeof WIDE)[number]['value']>('30');

  // A camera can carry somebody's microphone too. That only matters when there are not enough separate ones.
  const offered = sounds.length > 1 ? sounds : [...sounds, ...cameras.filter((c) => c.hasAudio)];
  const microphones = offered.filter((a) => worn[a.id] ?? a.kind === 'audio');
  const nameOf = (a: Asset): string => names[a.id] ?? personIn(a.name);
  const script = told[0];
  const people: Person[] = way === 'microphones' ? microphones.map((a) => ({ id: a.id, name: nameOf(a) || a.name })) : way === 'transcript' ? (script ? voices.get(script.id)!.map((name) => ({ id: name, name })) : []) : [{ id: ONE, name: 'One person' }];
  const shown = ({ id, name }: Asset): string | null => {
    const chosen = shows[`${way} ${id}`];
    return chosen === EVERYONE || people.some((p) => p.id === chosen) ? chosen! : (shownIn(name, people) ?? (way === 'mouths' ? ONE : null));
  };
  const separate = way === 'microphones' ? microphones : sounds;
  const listened = heard !== ALL && files.some((a) => a.id === heard) ? heard : separate.length ? ALL : (cameras.find((c) => c.hasAudio)?.id ?? null);

  const missing = cameras.length < 2 ? 'Add at least two cameras.'
    : way === 'microphones' && microphones.length < 2 ? 'Add the microphones of at least two people.'
    : way === 'transcript' && !script ? 'None of these recordings has a transcript that tells the speakers apart. Transcribe one under Script and name the voices there.'
    : cameras.some((c) => !shown(c)) ? 'Say whom each camera shows.'
    : cameras.every((c) => shown(c) === EVERYONE) ? 'At least one camera has to show one person.'
    : !listened ? 'None of the recordings has sound.' : null;

  const [busy, setBusy] = useState(false);
  const stop = useRef<AbortController | null>(null);
  useEffect(() => () => stop.current?.abort(), []);
  const doing = useApp((s) => (busy ? Object.values(s.jobs).findLast((j) => j.status === 'running' && j.kind === 'analyze')?.message : undefined));
  const make = async () => {
    const mine = (stop.current = new AbortController());
    setBusy(true);
    const by: CameraPlan['by'] = way === 'mouths' ? 'mouths' : way === 'transcript' ? { transcript: script!.id } : { microphones: microphones.map((a) => a.id) };
    try {
      const made = await cutCameras({
        cameras: cameras.map((c) => ({ assetId: c.id, shows: shown(c) === EVERYONE ? [] : [way === 'mouths' ? c.id : shown(c)!] })),
        by, sounds: listened === ALL ? separate.map((a) => a.id) : [listened!], rhythm: { shortest, wideEvery: Number(wide) },
      }, { signal: mine.signal });
      close();
      toast(`${plural(made.shots, 'shot')} in ${clock(made.seconds)}, on a sequence of their own.`, { tone: 'ok', life: 14_000, detail: `${sureness(made.fits)} Right-click a shot to show another camera.` });
    } catch (error) {
      if (!mine.signal.aborted) showError(error);
    }
    if (stop.current === mine) setBusy(false);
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
          <p className={css.note} data-busy={busy || undefined}>{busy ? <><Spinner size={12} /> {doing ?? 'Working'}</> : missing}</p>
          <Button onClick={close}>Cancel</Button>
          <Button variant="primary" busy={busy} disabled={Boolean(missing)} onClick={() => void make()}>Line up and cut</Button>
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
        <p className={css.about}>
          {way === 'microphones' ? 'Everybody needs a microphone of their own. How loud each one is set does not matter.'
            : way === 'transcript' ? (script ? `Uses the voices in the transcript of ${script.name}: ${people.map((p) => p.name).join(', ')}.` : 'Uses the voices that a transcript tells apart.')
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
        <Row label="Everybody"><Segmented label="How often everybody is shown" value={wide} options={WIDE} onChange={setWide} /></Row>
      </section>
    </Dialog>
  );
}
