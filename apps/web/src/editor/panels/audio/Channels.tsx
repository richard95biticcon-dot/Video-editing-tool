/** The lines of the mixer: every sound group, with the tracks that play into it. A line opens to show the rest of what can be set there. */
import { busesOf, busOf, isStanding, soundTracks, TREATMENT, type Bus, type CommandInput, type Track } from '@cutroom/core';
import { ChevronRight, Plus, Trash2 } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { cx } from '../../../lib/format';
import { endLive, getProject, liveEdit, run, runEdits, useProject, useSequence } from '../../../state/project';
import { Button, Input, Row, Select, SliderNumber, Switch, Tip } from '../../../ui';
import { plain, SliderRow, type Bind, type Value } from '../../inspector/fields';
import { Group } from '../../inspector/section';
import { Repair, Tone } from '../../inspector/Sound';
import css from './audio.module.css';
import { newSoundGroup, setAudio, useAudio } from './store';

type TrackFields = Omit<CommandInput<'set_track'>, 'trackId'>;
type BusFields = Omit<CommandInput<'set_sound_group'>, 'groupId'>;

const REPAIR = ['deNoise', 'deEss', 'highpass', 'deHum', 'deReverb'] as const;
const TONE = ['eqLow', 'eqMid', 'eqHigh'] as const;
const NEW = 'new';

export function Channels() {
  const seq = useSequence((s) => s);
  const assets = useProject((p) => p.assets);
  const lines = useMemo(() => {
    const tracks = soundTracks(seq, assets).map((track) => ({ track, busId: busOf(seq, track, assets).id }));
    const stored = new Set(seq.buses?.map((b) => b.id));
    return busesOf(seq).map((bus) => ({ bus, tracks: tracks.filter((t) => t.busId === bus.id).map((t) => t.track) })).filter(({ bus, tracks: own }) => own.length || stored.has(bus.id));
  }, [seq, assets]);
  return (
    <div className={css.desk}>
      <ul>{lines.map(({ bus, tracks }) => <BusCard key={bus.id} bus={bus} tracks={tracks} />)}</ul>
      <Button size="sm" variant="ghost" icon={<Plus size={13} />} title="For tracks that are to be set as one, such as both guests of a talk" onClick={() => newSoundGroup()}>New group</Button>
    </div>
  );
}

interface LineProps {
  id: string;
  name: string;
  about: string;
  volume: number;
  muted: boolean;
  solo: boolean;
  /** Something is set that cannot be seen while the line is closed. */
  more: boolean;
  /** With a `key` it is one step of a drag, without one an edit of its own. */
  set: (fields: { volume?: number; muted?: boolean; solo?: boolean }, key?: string) => void;
  children: ReactNode;
}

function Line({ id, name, about, volume, muted, solo, more, set, children }: LineProps) {
  const open = useAudio((s) => s.channel === id);
  return (
    <>
      <div className={cx(css.strip, muted && css.muted)} data-strip={id}>
        <button type="button" className={css.name} aria-expanded={open} title={`${name}. ${about}`} onClick={() => setAudio({ channel: open ? null : id, naming: false })}>
          <ChevronRight size={12} />
          <span>{name}</span>
          {more && <em title="More is set here" />}
        </button>
        <span className={css.fader} onDoubleClick={(e) => e.target instanceof HTMLInputElement || set({ volume: 0 })}><SliderNumber label={`Level of ${name}`} value={volume} min={-60} max={12} step={0.5} digits={1} unit="dB" onChange={(value) => set({ volume: value }, 'volume')} onDone={endLive} /></span>
        <Tip label={muted ? 'Unmute' : 'Mute'}><button type="button" className={css.key} aria-label={`Mute ${name}`} aria-pressed={muted} data-tone="mute" onClick={() => set({ muted: !muted })}>M</button></Tip>
        <Tip label={solo ? 'Hear everything again' : 'Hear only this (solo)'}><button type="button" className={css.key} aria-label={`Solo ${name}`} aria-pressed={solo} data-tone="solo" onClick={() => set({ solo: !solo })}>S</button></Tip>
        <span className={css.level} role="img" aria-label={`How loud ${name} is`}><i /></span>
      </div>
      {open && <div className={css.more}>{children}</div>}
    </>
  );
}

function BusCard({ bus, tracks }: { bus: Bus; tracks: Track[] }) {
  const { id, name } = bus;
  const naming = useAudio((s) => s.naming);
  const live = (key: string, fields: BusFields) => liveEdit(`mixer ${key} ${id}`, [{ name: 'set_sound_group', input: { groupId: id, ...fields } }]);
  const edit = (fields: BusFields) => ({ name: 'set_sound_group' as const, input: { groupId: id, ...fields } });
  const bind: Bind = <T extends Value>(key: string) => ({ property: plain<T>(bus[key as keyof Bus] as T, (value) => live(key, { [key]: value })), neutral: (key === 'humHz' ? 50 : 0) as T });
  /** The dot and the reset of a part, for the settings it is about. */
  const part = (title: string, keys: readonly (keyof Bus)[]) => ({ changed: keys.some((key) => bus[key] !== 0), onReset: () => void runEdits(`Reset ${title}`, [edit(Object.fromEntries(keys.map((key) => [key, 0])))]) });
  const rename = (value: string) => {
    // Undoing the name later must not put the cursor back in here.
    setAudio({ naming: false });
    if (value.trim() && value.trim() !== name) run('set_sound_group', { groupId: id, name: value.trim() });
  };
  return (
    <li className={cx(css.bus, bus.muted && css.muted)} data-bus={id}>
      <Line {...bus} about="A sound group: what is set here is done to everything that plays into it." more={bus.pan !== 0 || TREATMENT.some((key) => bus[key] !== 0)} set={(fields, key) => (key ? live(key, fields) : void run('set_sound_group', { groupId: id, ...fields }))}>
        {!isStanding(id) && (
          <Row label="Name">
            <Input key={name} defaultValue={name} aria-label="Name of the group" autoFocus={naming} maxLength={60} onFocus={(e) => naming && e.target.select()} onBlur={(e) => rename(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur(); }} />
          </Row>
        )}
        <SliderRow {...bind<number>('pan')} label="Left, right" title="Pan of the whole group" min={-1} max={1} step={0.05} scale={100} />
        <SliderRow {...bind<number>('compress')} label="Even out" title="Compressor for the sum of the group: brings loud and quiet moments closer together, so that several voices sit as one. 20 to 40% is plenty." min={0} max={1} scale={100} unit="%" />
        <Group id="mixer.repair" title="Repair" about="Common faults of a recording, for every track in this group. Noise and room are taken out of each recording on its own." {...part('repair', REPAIR)}>
          <Repair bind={bind} cleaned={(seq) => (busesOf(seq).some((b) => b.id === id && b.deNoise) ? soundTracks(seq, getProject().assets).filter((t) => busOf(seq, t, getProject().assets).id === id).flatMap((t) => t.clips) : [])} />
        </Group>
        <Group id="mixer.tone" title="Equaliser" {...part('equaliser', TONE)}><Tone audio={bus} bind={bind} edit={edit} /></Group>
        {!isStanding(id) && <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} title="Its tracks play into voice, music or effects again" onClick={() => void run('remove_sound_group', { groupId: id })}>Remove this group</Button>}
      </Line>
      {tracks.length > 0 ? <ul>{tracks.map((track) => <TrackLine key={track.id} track={track} busId={id} />)}</ul> : <p className={css.none}>Nothing plays into it yet. Open a track and choose this group under "Plays into".</p>}
    </li>
  );
}

function TrackLine({ track, busId }: { track: Track; busId: string }) {
  const { id, name, pan, duck, role, kind, bus: chosen } = track;
  const buses = useSequence((s) => s.buses);
  const live = (key: string, fields: TrackFields) => liveEdit(`mixer ${key} ${id}`, [{ name: 'set_track', input: { trackId: id, ...fields } }]);
  const set = (fields: TrackFields) => void run('set_track', { trackId: id, ...fields });
  const ducks = kind === 'audio' && role !== 'voice';
  const groups = [...busesOf(buses ? { buses } : {}).map((b) => ({ value: b.id, label: b.name })), { value: NEW, label: 'New group…' }];
  return (
    <li>
      <Line {...track} about="Click for its balance, ducking and group." more={pan !== 0 || (ducks && duck.enabled !== (role === 'music')) || Boolean(chosen)} set={(fields, key) => (key ? live(key, fields) : set(fields))}>
        <Row label="Left, right" title="Pan"><SliderNumber label={`Pan of ${name}`} value={pan} min={-1} max={1} step={0.05} scale={100} onChange={(value) => live('pan', { pan: value })} onDone={endLive} /></Row>
        {/* Voices are what the others make room for. */}
        {ducks && (
          <Row label="Under voices" title="Ducking: goes down by this much while somebody talks">
            <Switch checked={duck.enabled} label={`Lower ${name} under voices`} onChange={(enabled) => set({ duck: { enabled } })} />
            {duck.enabled && <SliderNumber label={`How much lower ${name} gets`} value={duck.amount} min={0} max={40} step={1} unit="dB" onChange={(amount) => live('duck', { duck: { amount } })} onDone={endLive} />}
          </Row>
        )}
        <Row label="Plays into" title="The sound group of this track. What is set on the group is done to it as well.">
          <Select label={`Group of ${name}`} value={busId} options={groups} onChange={(value) => (value === NEW ? newSoundGroup(name, [id]) : set({ group: value }))} />
        </Row>
      </Line>
    </li>
  );
}
