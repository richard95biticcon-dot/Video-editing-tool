/** The sound of clips and of the track they are on. */
import { VOICE_LEVEL, exactFps, findClip, studioFindings, type Asset, type Clip, type Sequence, type Track } from '@cutroom/core';
import { Gauge, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { useApp } from '../../state/app';
import { getSequence, liveEdit, run, runEdits, useProject, useSequence, type Edit } from '../../state/project';
import { Button, IconButton } from '../../ui';
import { useProperty } from '../properties';
import { hear, useHearing } from '../studioVoice';
import { assetOf } from './clips';
import { Actions, ChoiceRow, PairRow, SliderRow, ToggleRow, plain, resettable, useSource, type Bind } from './fields';
import css from './graphs.module.css';
import { EQ_BANDS, clamp, curvePath, hzToX, toneResponse, xToHz, type Point } from './maths';
import { MusicFitGroup } from './MusicFit';
import { Plot } from './Plot';
import { Group, Part, Section, openSection } from './section';
import { StudioVoice } from './StudioVoice';

const TONE = ['audio.eqLow', 'audio.eqMid', 'audio.eqHigh'];
const REPAIR = ['audio.deNoise', 'audio.deEss', 'audio.highpass', 'audio.deHum', 'audio.humHz', 'audio.deReverb'];
const PATHS = ['audio.studio', 'audio.volume', 'audio.pan', 'audio.channels', 'audio.muted', 'audio.fadeIn', 'audio.fadeOut', 'audio.compress', ...TONE, ...REPAIR];

const CHANNELS = [
  { value: 'stereo' as const, label: 'Stereo' }, { value: 'left' as const, label: 'Left', title: 'The left side in both ears' },
  { value: 'right' as const, label: 'Right', title: 'The right side in both ears' }, { value: 'mono' as const, label: 'Mono', title: 'Both sides mixed' },
];

const signed = (db: number): string => `${db > 0 ? '+' : ''}${Math.round(db * 10) / 10} dB`;

export function SoundSection({ clips, open }: { clips: Clip[]; open?: boolean }) {
  const ids = clips.map((c) => c.id);
  const muted = useProperty<boolean>(clips, 'audio.muted');
  const volume = useProperty(clips, 'audio.volume');
  const studio = clips.filter((c) => c.audio.studio).map((c) => c.id);
  const flip = () => {
    muted.set(!muted.value);
    muted.done();
  };
  const bind: Bind = (key) => ({ clips, path: `audio.${key}` });
  const cleaned = (seq: Sequence) => ids.flatMap((id) => findClip(seq, id)?.clip ?? []).filter((clip) => clip.audio.deNoise);
  const summary = [studio.length === clips.length && 'Studio voice', !!volume.value && signed(volume.value)].filter(Boolean).join(', ');
  return (
    <Section
      id="sound" title="Sound" words="audio volume" open={open} summary={muted.value ? 'Muted' : summary || undefined} {...resettable('Sound', clips, PATHS)}
      onReset={() => runEdits('Reset sound', [
        ...(studio.length ? [{ name: 'studio_voice', input: { clipIds: studio, on: false } } satisfies Edit] : []),
        { name: 'set_audio', input: { clipIds: ids, volume: 0, pan: 0, channels: 'stereo', muted: false, fadeIn: 0, fadeOut: 0, eqLow: 0, eqMid: 0, eqHigh: 0, highpass: 0, compress: 0, deNoise: 0, deEss: 0, deHum: 0, humHz: 50, deReverb: 0 } },
      ])}
      aside={<IconButton size="sm" label={muted.value ? 'Unmute' : 'Mute'} icon={muted.value ? <VolumeX size={13} /> : <Volume2 size={13} />} on={!!muted.value} onClick={flip} />}
    >
      <StudioVoice clips={clips} />
      <SliderRow clips={clips} path="audio.volume" label="Volume" words="level gain loud db" min={-40} max={12} limits={[-60, 12]} step={0.1} digits={1} unit="dB" />
      <SliderRow clips={clips} path="audio.pan" label="Pan" words="left right balance" title="Left is negative, right is positive" min={-1} max={1} scale={100} />
      <Fades clips={clips} />
      {clips.every((c) => c.kind === 'audio') && <Loop clips={clips} />}
      <ChoiceRow clips={clips} path="audio.channels" label="Channels" words="stereo mono left right" options={CHANNELS} />
      <SliderRow clips={clips} path="audio.compress" label="Even out" words="compressor compress voice dynamics" title="Compressor: brings quiet and loud words closer together. 40 to 60% suits a phone recording." min={0} max={1} scale={100} unit="%" />
      <Leveller clips={clips} />
      {clips.length === 1 && <CleanVoice clip={clips[0]!} />}
      <MusicFitGroup clips={clips} />
      <Group id="sound.repair" title="Repair" words="voice fix noise clean" about="Common faults of a recording, each with its own amount. Works on this computer, without a key." {...resettable('Repair', clips, REPAIR)}><Repair bind={bind} cleaned={cleaned} /></Group>
      <Group id="sound.tone" title="Equaliser" words="eq bass treble tone" {...resettable('Equaliser', clips, TONE)}><Tone audio={clips[0]!.audio} bind={bind} edit={(band) => ({ name: 'set_audio', input: { clipIds: ids, ...band } })} /></Group>
      <TrackGroup clips={clips} />
    </Section>
  );
}

/** Fades are stored in frames and set in seconds. */
function Fades({ clips }: { clips: Clip[] }) {
  const fps = useSequence((s) => exactFps(s.fps));
  const ids = clips.map((c) => c.id);
  const fade = (key: 'fadeIn' | 'fadeOut', prefix: string, label: string) => {
    const frames = clips.map((c) => c.audio[key]);
    const same = frames.every((f) => f === frames[0]);
    return { prefix, label, min: 0, max: 30, step: 0.05, digits: 2, unit: 's', property: plain<number>(same ? frames[0]! / fps : null, (seconds) => liveEdit(`${key} ${ids.join()}`, [{ name: 'set_audio', input: { clipIds: ids, [key]: seconds } }])) };
  };
  return <PairRow label="Fade" words="fade in out" items={[fade('fadeIn', 'In', 'Fade in'), fade('fadeOut', 'Out', 'Fade out')]} />;
}

/** Goes round instead of ending with its file. */
function Loop({ clips }: { clips: Clip[] }) {
  const ids = clips.map((c) => c.id);
  const [{ loop }] = clips as [Clip];
  const same = clips.every((c) => c.loop === loop);
  const on = plain<boolean>(clips.every((c) => c.loop !== undefined), (value) => run('loop_sound', { clipIds: ids, on: value }));
  const blend = plain<number>(same ? loop! : null, (seconds) => liveEdit(`blend ${ids.join()}`, [{ name: 'loop_sound', input: { clipIds: ids, blend: seconds } }]));
  return (
    <>
      <ToggleRow property={on} label="Loop" words="repeat endless again round" title="Begins again when its file is over, so that you can draw the clip out as far as you like" />
      {on.value && <SliderRow property={blend} label="Blend" words="loop crossfade seam overlap" title="How long the end of one round lies over the beginning of the next, so that nobody hears where it begins again. 0 for music that has to stay in time." min={0} max={5} limits={[0, 10]} step={0.05} digits={2} unit="s" />}
    </>
  );
}

function Leveller({ clips }: { clips: Clip[] }) {
  const assets = useProject((p) => p.assets);
  const measured = clips.flatMap((clip) => {
    const loudness = clip.assetId ? assets[clip.assetId]?.loudness : undefined;
    return loudness === undefined ? [] : [{ clip, loudness }];
  });
  if (!measured.length) return null;
  const [one] = measured;
  const level = () => runEdits('Level the volume', measured.map(({ clip, loudness }): Edit => ({ name: 'set_audio', input: { clipIds: [clip.id], volume: Math.round(clamp(VOICE_LEVEL - loudness, -60, 12) * 10) / 10 } })));
  return (
    <Part words="loudness lufs normalise match level">
      <Actions className={css.level}>
        <span>{clips.length === 1 ? `Recorded at ${one!.loudness.toFixed(1)} LUFS` : `${measured.length} recordings`}</span>
        <Button size="sm" icon={<Gauge size={13} />} title={`Sets the volume so that ${clips.length > 1 ? 'they all measure' : 'it measures'} ${VOICE_LEVEL} LUFS, a normal level for a voice`} onClick={level}>{clips.length > 1 ? 'Make equally loud' : 'To voice level'}</Button>
      </Actions>
    </Part>
  );
}

/** The form for it, with the model and the price, is with everything else the AI can do. */
function CleanVoice({ clip }: { clip: Clip }) {
  const speech = useProject((p) => {
    const asset = assetOf(p, clip);
    return !!asset?.hasAudio && asset.role !== 'music' && asset.role !== 'sfx';
  });
  const known = useApp((s) => s.models?.some((m) => m.capability === 'clean-voice') ?? false);
  if (!speech || !known) return null;
  const show = () => {
    openSection('ai.voice');
    openSection('ai', true);
  };
  return <Part words="clean voice noise echo hum isolate"><Actions><Button size="sm" variant="aiSoft" icon={<Sparkles size={13} />} title="Takes away noise, music and echo" onClick={show}>Clean up this voice</Button></Actions></Part>;
}

const GAIN = 24;
const BANDS = [
  { key: 'eqLow' as const, name: 'Bass', title: 'Bass, 120 Hz and below' }, { key: 'eqMid' as const, name: 'Middle', title: 'Middle, around 1.8 kHz, where speech is understood' }, { key: 'eqHigh' as const, name: 'Treble', title: 'Treble, 7 kHz and above' },
];

type Bands = Record<(typeof BANDS)[number]['key'], number>;

/** The equaliser of clips or of a sound group. `bind` says where a band is kept, `edit` sets one. */
export function Tone({ audio, bind, edit }: { audio: Parameters<typeof toneResponse>[0] & Bands; bind: Bind; edit: (band: Partial<Bands>) => Edit }) {
  const respond = toneResponse(audio);
  const toY = (db: number) => clamp(0.5 + db / (GAIN * 2), 0, 1);
  const move = (i: number, to: Point | null): Edit[] => [edit({ [BANDS[i]!.key]: to ? Math.round((to.y - 0.5) * GAIN * 2 * 2) / 2 : 0 })];
  return (
    <>
      <Part words="curve graph">
        <Plot
          label="Equaliser. Drag a point up or down, double-click to flatten it" points={BANDS.map(({ key }) => ({ x: hzToX(EQ_BANDS[key]), y: toY(audio[key]) }))}
          name={(i) => `${BANDS[i]!.title}: ${signed(audio[BANDS[i]!.key])}`} move={move}
        >
          <path className={css.grid} d={[100, 1000, 10000].map((hz) => `M${hzToX(hz) * 100} 0V100`).join('') + 'M0 25H100M0 75H100'} />
          <path className={css.axis} d="M0 50H100" />
          <path d={curvePath((x) => toY(respond(xToHz(x))), 120)} />
        </Plot>
        <div className={css.scale}>{[['100 Hz', 100], ['1 kHz', 1000], ['10 kHz', 10000]].map(([text, hz]) => <span key={text} style={{ left: `calc(7px + ${hzToX(Number(hz))} * (100% - 14px))` }}>{text}</span>)}</div>
      </Part>
      {BANDS.map(({ key, name, title }) => <SliderRow key={key} {...bind<number>(key)} label={name} words="eq" title={title} min={-GAIN / 2} max={GAIN / 2} limits={[-GAIN, GAIN]} step={0.5} digits={1} unit="dB" />)}
    </>
  );
}

const MAINS = [{ value: '50' as const, label: '50 Hz', title: '50 Hz: Europe, Asia, Africa, Australia' }, { value: '60' as const, label: '60 Hz', title: '60 Hz: North America, parts of South America and Japan' }];

interface RepairProps {
  /** Where each amount is kept. */
  bind: Bind;
  /** The clips whose noise is to go, as things are then. */
  cleaned: (seq: Sequence) => Clip[];
}

/** Common faults of a recording, for clips and for a sound group. */
export function Repair({ bind, cleaned }: RepairProps) {
  const hum = useSource(bind<number>('deHum'));
  const pitch = useSource(bind<number>('humHz'));
  const mains = plain<'50' | '60'>(pitch.value === null ? null : pitch.value > 55 ? '60' : '50', (hz) => pitch.set(Number(hz)), pitch.done);
  return (
    <>
      <Noise bind={bind} cleaned={cleaned} />
      <SliderRow {...bind<number>('deEss')} label="S sounds" words="de-ess deess sibilance sharp" title="Softens sharp S sounds, and leaves everything between them alone. 30 to 60% is enough for most voices." min={0} max={1} scale={100} unit="%" />
      <SliderRow {...bind<number>('highpass')} label="Rumble" words="high-pass highpass low cut wind traffic" title="High-pass: takes away everything below this pitch. 80 to 100 Hz frees a voice from rumble." min={0} max={400} limits={[0, 1000]} step={5} unit="Hz" />
      <SliderRow {...bind<number>('deHum')} label="Hum" words="de-hum buzz mains electricity 50 60 hz" title="Takes out the steady tone that mains current leaves in a recording, with everything above it" min={0} max={1} scale={100} unit="%" />
      {hum.value !== 0 && <ChoiceRow property={mains} label="Mains" words="hum 50 60 hz" title="The pitch of the hum: that of the current where it was recorded" options={MAINS} />}
      <SliderRow
        {...bind<number>('deReverb')} label="Room" words="de-reverb dereverb echo hall reverb"
        title="Turns down what rings on after each word: 3 to 5 dB at 30%, 6 to 15 dB at 100%, least in rooms that echo long. The echo within words stays, and high amounts sound processed. For more, use Clean up this voice." min={0} max={1} scale={100} unit="%"
      />
    </>
  );
}

/** A noise has to be known before it can be taken out, so somebody listens to the recording the first time. */
function Noise({ bind, cleaned }: RepairProps) {
  const assets = useProject((p) => p.assets);
  const wanted = (seq: Sequence) => [...new Set(cleaned(seq).flatMap(({ assetId = '' }) => assets[assetId] ?? []))].filter((asset) => asset.hasAudio);
  const files = wanted(useSequence((s) => s));
  const busy = useHearing((s) => files.some(({ id }) => s[id]));
  const amount = useSource(bind<number>('deNoise'));
  const done = () => {
    amount.done();
    void hear(wanted(getSequence()));
  };
  const why = files.map(noNoise).find(Boolean);
  const unknown = files.filter((a) => !a.voice).length;
  return (
    <>
      <SliderRow
        {...bind<number>('deNoise')} property={{ ...amount, done }} label="Noise" words="de-noise denoise hiss fan air conditioning wind background steady"
        title="Less of a steady noise such as hiss, a fan or traffic far away: 10 dB at 40%, 17 dB at 70%. Listens to the recording first. People talking or music behind the voice stay; for those, use Clean up this voice." min={0} max={1} scale={100} unit="%"
      />
      {busy ? <Part><p className={css.hint} role="status">Listening to {files.length > 1 ? 'the recordings, to learn their' : 'the recording, to learn its'} noise.</p></Part>
        : unknown ? <Part><Actions className={css.level}><span>{unknown > 1 ? `The noise of ${unknown} recordings is not known yet.` : 'Its noise is not known yet.'}</span><Button size="sm" onClick={() => void hear(files)}>Listen{unknown > 1 ? '' : ' to it'}</Button></Actions></Part>
          : why && <Part><p className={css.hint}>{why}</p></Part>}
    </>
  );
}

/** Why nothing is heard of taking the noise out. */
const noNoise = ({ name, voice, loudness = 0 }: Asset): string | undefined =>
  voice && (!voice.noise.length ? `Nobody pauses in "${name}", so its noise cannot be told from the voice.` : studioFindings(voice, loudness).deNoise === 'none' ? `There is next to no steady noise in "${name}".` : undefined);

function TrackGroup({ clips }: { clips: Clip[] }) {
  const track = useSequence((seq): Track | null => {
    const tracks = clips.map((c) => findClip(seq, c.id)?.track);
    return tracks.every((t) => t === tracks[0]) ? (tracks[0] ?? null) : null;
  });
  const speaks = useProject((p) => clips.some((c) => assetOf(p, c)?.role === 'voiceover')) || track?.role === 'voice';
  if (!track) return null;
  const { duck } = track;
  const set = <T extends number | boolean>(value: T, change: (value: T) => Omit<Extract<Edit, { name: 'set_track' }>['input'], 'trackId'>, key: string) => ({
    property: plain<T>(value, (next) => liveEdit(`track ${track.id} ${key}`, [{ name: 'set_track', input: { trackId: track.id, ...change(next) } }])),
  });
  return (
    <Group id="sound.track" title={`Whole track: ${track.name}`} words="track volume pan duck" changed={track.volume !== 0 || track.pan !== 0} onReset={() => run('set_track', { trackId: track.id, volume: 0, pan: 0 })}>
      <SliderRow {...set(track.volume, (volume) => ({ volume }), 'volume')} label="Volume" words="track level" neutral={0} min={-40} max={12} limits={[-60, 12]} step={0.1} digits={1} unit="dB" />
      <SliderRow {...set(track.pan, (pan) => ({ pan }), 'pan')} label="Pan" words="track balance" neutral={0} min={-1} max={1} scale={100} />
      {!speaks && (
        <>
          <ToggleRow {...set(duck.enabled, (enabled) => ({ duck: { enabled } }), 'duck')} label="Duck" words="ducking music voice lower" title="Gets quieter by itself whenever someone speaks" />
          {duck.enabled && (
            <>
              <SliderRow {...set(duck.amount, (amount) => ({ duck: { amount } }), 'amount')} label="By" words="ducking amount" min={0} max={30} limits={[0, 40]} step={0.5} digits={1} unit="dB" />
              <PairRow
                label="Speed" words="ducking attack release" title="How fast it goes down and comes back"
                items={[
                  { ...set(duck.attack, (attack) => ({ duck: { attack } }), 'attack'), prefix: 'Down', label: 'Goes down in', min: 0.01, max: 2, step: 0.01, unit: 's' },
                  { ...set(duck.release, (release) => ({ duck: { release } }), 'release'), prefix: 'Up', label: 'Comes back in', min: 0.01, max: 4, step: 0.01, unit: 's' },
                ]}
              />
            </>
          )}
        </>
      )}
    </Group>
  );
}
