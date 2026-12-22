/** Levels of everything that sounds. The strips lie on their side, because the panel is narrow. */
import type { CommandInput, Project, Sequence, Track } from '@cutroom/core';
import { Scale } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import { create } from 'zustand';
import { balanceSound } from '../../../ai/sound';
import { cx } from '../../../lib/format';
import { showError } from '../../../state/app';
import { liveEdit, endLive, run, useProject, useSequence } from '../../../state/project';
import { getPlayer, useTransport } from '../../../state/transport';
import { Button, Row, SliderNumber, Switch, Tip } from '../../../ui';
import { ChoiceRow, SliderRow, plain } from '../../inspector/fields';
import { PanelBody, Section } from '../parts';
import css from './audio.module.css';
import { offOf } from './level';

const TARGETS = [{ value: '-14', label: 'Social', title: '-14 LUFS, for TikTok, Instagram and YouTube' }, { value: '-16', label: 'Podcast', title: '-16 LUFS' }, { value: '-23', label: 'TV', title: '-23 LUFS, for European television' }];

/** Sound tracks as they lie in the timeline, then the picture tracks whose clips bring their own sound. */
export function soundTracks(assets: Project['assets'], { tracks }: Pick<Sequence, 'tracks'>): Track[] {
  const sounds = (track: Track) => track.clips.some((c) => c.kind === 'sequence' || (c.assetId && assets[c.assetId]?.hasAudio && !c.audio.muted));
  return [...tracks.filter((t) => t.kind === 'video' && sounds(t)), ...tracks.filter((t) => t.kind === 'audio')];
}

export function Mixer() {
  const seq = useSequence((s) => s);
  const assets = useProject((p) => p.assets);
  const tracks = useMemo(() => soundTracks(assets, seq), [assets, seq]);
  const strips = useRef<HTMLUListElement>(null);
  useMeters(strips);
  const { loudness, masterVolume } = seq;
  const master = (key: string, input: CommandInput<'set_sequence'>) => liveEdit(`mixer ${key}`, [{ name: 'set_sequence', input }]);
  return (
    <PanelBody>
      <Balance able={tracks.some((t) => t.clips.length > 0)} />
      <ul className={css.strips} ref={strips}>{tracks.map((track) => <Strip key={track.id} track={track} />)}</ul>
      <Section title="Everything together">
        <div className={css.lines}>
          <SliderRow label="Volume" title="How loud everything plays together, before the loudness is matched" neutral={0} min={-40} max={12} limits={[-60, 12]} step={0.1} digits={1} unit="dB" property={plain<number>(masterVolume, (value) => master('volume', { masterVolume: value }))} />
          <ChoiceRow label="Made for" options={TARGETS} property={plain<string>(TARGETS.find((t) => Number(t.value) === loudness)?.value ?? null, (value) => void run('set_sequence', { loudness: Number(value) }))} />
          <SliderRow label="Loudness" title="In LUFS. The finished file is brought to this loudness" neutral={-14} min={-24} max={-9} limits={[-30, -6]} step={0.5} digits={1} property={plain<number>(loudness, (value) => master('loudness', { loudness: value }))} />
        </div>
      </Section>
    </PanelBody>
  );
}

/** Listening takes a while, and the panel may be closed meanwhile. */
const useListening = create(() => ({ busy: false }));

export function balanceNow(): void {
  if (useListening.getState().busy) return;
  useListening.setState({ busy: true });
  balanceSound().catch(showError).finally(() => useListening.setState({ busy: false }));
}

function Balance({ able }: { able: boolean }) {
  const { busy } = useListening();
  return (
    <div className={css.balance}>
      <Button block icon={<Scale size={14} />} busy={busy} disabled={!able} onClick={balanceNow}>Balance everything</Button>
      <p>Listens to every sound, then makes voices equally loud, puts music under speech and keeps effects from covering the voice.</p>
    </div>
  );
}

function Strip({ track }: { track: Track }) {
  const { id, name, volume, pan, muted, solo, duck, role, kind } = track;
  const live = (key: string, fields: Omit<CommandInput<'set_track'>, 'trackId'>) => liveEdit(`mixer ${key} ${id}`, [{ name: 'set_track', input: { trackId: id, ...fields } }]);
  const set = (fields: Omit<CommandInput<'set_track'>, 'trackId'>) => void run('set_track', { trackId: id, ...fields });
  return (
    <li className={cx(css.strip, muted && css.muted)} data-strip={id}>
      <header>
        <b title={name}>{name}</b>
        <Tip label={muted ? 'Unmute' : 'Mute'}><button type="button" aria-label={`Mute ${name}`} aria-pressed={muted} data-tone="mute" onClick={() => set({ muted: !muted })}>M</button></Tip>
        <Tip label={solo ? 'Hear everything again' : 'Hear only this (solo)'}><button type="button" aria-label={`Solo ${name}`} aria-pressed={solo} data-tone="solo" onClick={() => set({ solo: !solo })}>S</button></Tip>
      </header>
      <span className={css.level} role="img" aria-label={`Level of ${name}`}><i /></span>
      <Row label="Level"><SliderNumber label={`Level of ${name}`} value={volume} min={-60} max={12} step={0.5} digits={1} unit="dB" onChange={(value) => live('volume', { volume: value })} onDone={endLive} /></Row>
      <Row label="Left, right" title="Pan"><SliderNumber label={`Pan of ${name}`} value={pan} min={-1} max={1} step={0.05} scale={100} onChange={(value) => live('pan', { pan: value })} onDone={endLive} /></Row>
      {/* Voices are what the others make room for. */}
      {kind === 'audio' && role !== 'voice' && (
        <Row label="Under voices" title="Ducking: goes down by this much while somebody talks">
          <Switch checked={duck.enabled} label={`Lower ${name} under voices`} onChange={(enabled) => set({ duck: { enabled } })} />
          {duck.enabled && <SliderNumber label={`How much lower ${name} gets`} value={duck.amount} min={0} max={40} step={1} unit="dB" onChange={(amount) => live('duck', { duck: { amount } })} onDone={endLive} />}
        </Row>
      )}
    </li>
  );
}

/** Drawn straight to the page, because it changes with every frame. */
function useMeters(strips: { current: HTMLElement | null }): void {
  const playing = useTransport((s) => s.playing);
  useEffect(() => {
    if (!playing) return;
    const held: Record<string, number> = {};
    let raf = 0;
    let timer = 0;
    const bars = () => [...(strips.current?.querySelectorAll<HTMLElement>('[data-strip]') ?? [])].map((strip) => ({ id: strip.dataset.strip!, bar: strip.querySelector('i')! }));
    const draw = () => {
      const { tracks } = getPlayer()?.levels() ?? { tracks: {} as Record<string, number> };
      for (const { id, bar } of bars()) {
        held[id] = Math.max(tracks[id] ?? 0, (held[id] ?? 0) * 0.9);
        bar.style.setProperty('--off', `${offOf(held[id])}%`);
      }
    };
    // Reading the levels starts them afresh, so the meter beside the picture goes first in every frame.
    const next = () => {
      timer = window.setTimeout(draw, 0);
      raf = requestAnimationFrame(next);
    };
    next();
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      for (const { bar } of bars()) bar.style.setProperty('--off', '100%');
    };
  }, [playing, strips]);
}
