/** Films and photos onto the beat of a song in one go. What would come of it is shown before it is made, and is ordinary clips afterwards. */
import { CommandError, exactFps, mainTrack, soundRole, type Project } from '@cutroom/core';
import { useEffect, useMemo, useState } from 'react';
import { ensureRhythm, unknownIn } from '../../ai/rhythm';
import { AssetSlot } from '../../kit';
import { plural } from '../../lib/format';
import { showError, toast } from '../../state/app';
import { getProject, getSequence, run, select, undo, useProject, useSequence } from '../../state/project';
import { seek } from '../../state/transport';
import { Button, Dialog, NumberField, Row, Segmented, Select, Spinner, Toggle } from '../../ui';
import { lastMusic } from '../musicFit';
import { allFiles } from '../panels/media/actions';
import { useMedia } from '../panels/media/store';
import css from './montage.module.css';
import { useMontage, type Asked } from './open';
import { allShots, heardOf, inputOf, markedOneByOne, moved, planOf, shotsIn, sorted, USUAL, type Order, type Song, type Wishes } from './plan';
import { ShotRow } from './ShotRow';
import { PlanStrip, SongPart } from './Strips';

const close = () => useMontage.setState({ open: null });

export function MontageHost() {
  const open = useMontage((s) => s.open);
  return open && <MontageDialog {...open} />;
}

/** What was chosen for a project the last time. */
const chosenFor = new Map<string, Wishes>();
const LENGTHS = [15, 30, 45, 60];

/** Which shots are meant, and in which order. */
function shotsFor(project: Project, asked: readonly string[] | undefined): { ids: string[]; order: Order } {
  const { assets } = project;
  const { picked, binId, query, filters, sort } = useMedia.getState();
  const marked = shotsIn(assets, asked ?? allFiles(picked), picked);
  const ids = asked || marked.length > 1 ? marked : allShots(assets);
  if (ids === marked && markedOneByOne(project, ids, { binId, query, filters, sort })) return { ids, order: 'given' };
  return { ids, order: ids.some((id) => assets[id]!.filmedAt) ? 'filmed' : 'name' };
}

/** The music on the timeline comes first, then what was added to the library last. */
function songFor({ assets }: Project, asked: string | undefined): Song | null {
  const lies = lastMusic(assets, getSequence())?.asset.id;
  if (lies && (!asked || asked === lies)) return { id: lies, from: null };
  const id = asked ?? Object.values(assets).filter((a) => a.status === 'ready' && (a.role ?? soundRole(a)) === 'music').sort((a, b) => b.createdAt - a.createdAt)[0]?.id;
  return id ? { id, from: 0 } : null;
}

function allLieThere(ids: readonly string[]): boolean {
  const there = new Set(mainTrack(getSequence())?.clips.map((c) => c.assetId));
  return there.size > 0 && ids.every((id) => there.has(id));
}

function MontageDialog(asked: Asked) {
  const project = useProject((p) => p);
  const occupied = useSequence((seq) => !!mainTrack(seq)?.clips.length);
  const { assets } = project;
  const [first] = useState(() => shotsFor(getProject(), asked.ids));
  const [{ given, own, order }, setShots] = useState<{ given: string[]; own: string[]; order: Order }>({ given: first.ids, own: first.ids, order: first.order });
  const [song, setSong] = useState(() => songFor(getProject(), asked.songId));
  // Shots that all lie there already are wanted in another way, not a second time.
  const [wishes, setWishes] = useState(() => ({ ...(chosenFor.get(project.id) ?? USUAL), replace: allLieThere(first.ids) }));
  const change = (more: Partial<Wishes>) => {
    const next = { ...wishes, ...more };
    chosenFor.set(project.id, next);
    setWishes(next);
  };

  // Media can be deleted in another window while it is listed here.
  const ids = useMemo(() => sorted(assets, order === 'own' ? own : given, order).filter((id) => assets[id]), [assets, given, own, order]);
  const tune = song ? assets[song.id] : undefined;
  const input = useMemo(() => inputOf(ids, song, { ...wishes, replace: occupied && wishes.replace }), [ids, song, wishes, occupied]);
  const plan = useMemo(() => (ids.length && tune?.beats ? planOf(project, input) : null), [project, input, tune?.beats]);
  const made = plan instanceof CommandError ? null : plan;
  const long = made ? (made.end - made.start) / exactFps(made.fps) : 0;
  const left = useMemo(() => new Set(made?.left), [made]);

  const [looking, setLooking] = useState(0);
  const about = [...(song ? [song.id] : []), ...ids].join(' ');
  useEffect(() => {
    const stop = new AbortController();
    const now = getProject().assets;
    const unknown = about.split(' ').filter((id) => now[id] && unknownIn(now[id]).length);
    setLooking(unknown.length);
    if (unknown.length) void ensureRhythm(unknown, { signal: stop.signal, onDone: () => setLooking((n) => Math.max(0, n - 1)) }).then(() => setLooking(0), () => {});
    return () => stop.abort();
  }, [about]);

  const add = (more: readonly string[]) => setShots((s) => ({ ...s, given: [...new Set([...s.given, ...more])], own: [...new Set([...s.own, ...more])] }));
  const remove = (id: string) => setShots((s) => ({ ...s, given: s.given.filter((x) => x !== id), own: s.own.filter((x) => x !== id) }));
  const make = () => {
    try {
      const { output: { cuts, start, end }, notes } = run('cut_to_music', input, { strict: true });
      close();
      select([]);
      seek(Math.round(start * exactFps(getSequence().fps)));
      toast(`${plural(cuts.length, 'shot')} on the beat, ${(end - start).toFixed(1)} s.`, { tone: 'ok', life: 12_000, detail: notes.join(' ') || 'They are clips like all others: swap them, slip them, move their cuts.', action: { label: 'Undo', run: undo } });
    } catch (error) {
      showError(error);
    }
  };

  const missing = !ids.length ? 'Choose films or photos first.' : !song ? 'Choose a song first.' : null;
  const listening = !!tune && !tune.beats && looking > 0;
  const orders = [
    ...(ids.some((id) => assets[id]!.filmedAt) ? [{ value: 'filmed', label: 'When they were filmed' }] : []), { value: 'name', label: 'By name' },
    { value: 'given', label: first.order === 'given' ? 'As you marked them' : 'As in the library' }, ...(order === 'own' ? [{ value: 'own', label: 'As you put them' }] : []),
  ];
  return (
    <Dialog
      open onClose={close} width={920} title="Cut to music" about="Every cut lies on a beat: long shots where the song is quiet, short ones where it is full. Of each film the best seconds are taken, or the parts you marked."
      footer={
        <>
          <p className={css.total}>
            {made && <b>{plural(made.cuts.length, 'shot')} in {long.toFixed(1)} s</b>}
            {made && input.seconds !== undefined && long < input.seconds - 1 && <span>The music is over then</span>}
            {made && input.replace && <span>In place of what is there</span>}
            {looking > 0 && <span><Spinner size={12} />{listening ? 'Listening for the beat' : `Looking for the best seconds, ${plural(looking, 'file')} to go`}</span>}
          </p>
          <Button onClick={close}>Cancel</Button>
          <Button variant="primary" disabled={!made} title={made ? undefined : (missing ?? (plan ? (plan as CommandError).message : 'The song has to be heard first'))} onClick={make}>Make the cut</Button>
        </>
      }
    >
      <div className={css.top}>
        <AssetSlot label="Song" kinds={['audio']} role="music" needed value={song?.id ?? null} hint="Choose one, or drop a file" onChange={(id) => id && setSong({ id, from: 0 })} />
        {tune && <SongPart key={tune.id} asset={tune} part={made && heardOf(made, tune.id)} onFrom={(from) => setSong({ id: tune.id, from })} />}
        {tune && <label className={css.from}>Begins at <NumberField label="Second of the song at which it begins" value={(made && heardOf(made, tune.id)?.from) ?? song!.from ?? 0} min={0} max={Math.max(0, tune.duration - 1)} step={0.1} digits={1} unit="s" onChange={(from) => setSong({ id: tune.id, from })} /></label>}
      </div>

      <div className={css.head}>
        <h3>Shots</h3>
        <span>{ids.length}</span>
        <Select label="Order of the shots" className={css.order} value={order} options={orders} onChange={(value) => setShots((s) => ({ ...s, order: value as Order }))} />
      </div>
      <ShotRow assets={assets} ids={ids} left={left} onAdd={add} onRemove={remove} onMove={(from, to) => setShots((s) => ({ ...s, own: moved(ids, from, to), order: 'own' }))} />

      <div className={css.how}>
        <Row label="Pace">
          <Segmented label="Pace" value={wishes.pace} onChange={(pace) => change({ pace })} options={[
            { value: 'calm', label: 'Calm', title: 'Half as many cuts' }, { value: 'music', label: 'With the music', title: 'About four seconds a shot where the song is quiet, one where it is full' },
            { value: 'fast', label: 'Fast', title: 'Twice as many cuts' }, { value: 'beats', label: 'Even', title: 'The same number of beats for every shot' },
          ]} />
          {wishes.pace === 'beats' && <NumberField label="Beats for every shot" value={wishes.beats} min={1} max={32} unit={wishes.beats === 1 ? 'beat' : 'beats'} onChange={(beats) => change({ beats })} />}
        </Row>
        <Row label="Length">
          <Segmented label="Length" value={wishes.length === 'seconds' ? (LENGTHS.includes(wishes.seconds) ? String(wishes.seconds) : null) : wishes.length} onChange={(value) => change(value === 'once' || value === 'end' ? { length: value } : { length: 'seconds', seconds: Number(value) })} options={[
            { value: 'once', label: 'Each shot once', title: 'As long as the shots last' }, ...LENGTHS.map((n) => ({ value: String(n), label: `${n} s`, title: 'Shots come back with other seconds of them until it is full' })), { value: 'end', label: 'Whole song', title: 'Until the music ends' },
          ]} />
          <NumberField label="Length in seconds" value={wishes.length === 'seconds' ? wishes.seconds : null} min={1} max={3600} unit="s" onChange={(seconds) => change({ length: 'seconds', seconds })} />
        </Row>
        {occupied && (
          <Row label="Where">
            <Segmented label="Where" value={wishes.replace ? 'replace' : 'after'} onChange={(value) => change({ replace: value === 'replace' })} options={[{ value: 'after', label: 'After what is there' }, { value: 'replace', label: 'In its place', title: 'What is on the main track now goes. Undo brings it back.' }]} />
          </Row>
        )}
        <div className={css.toggles}>
          <Toggle checked={wishes.slow} onChange={(slow) => change({ slow })} label="Slow motion" about="For films with 90 pictures a second or more" />
          <Toggle checked={wishes.quiet} onChange={(quiet) => change({ quiet })} label="Sound of the shots" about="Quietly under the music, else off" />
        </div>
      </div>

      {made ? <PlanStrip plan={made} assets={assets} /> : (
        <p className={css.none}>{missing ?? (listening ? <><Spinner size={13} /> Listening for the beat of the song</> : plan instanceof CommandError ? <span>{plan.message} {plan.hint}</span> : <span>Nobody could hear the beat of this song. Take another one.</span>)}</p>
      )}
    </Dialog>
  );
}
