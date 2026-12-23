/** Levels of everything that sounds: tracks, the groups they play into, and all of it together. The strips lie on their side, because the panel is narrow. */
import { soundTracks, type CommandInput } from '@cutroom/core';
import { Scale } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { create } from 'zustand';
import { balanceSound } from '../../../ai/sound';
import { showError } from '../../../state/app';
import { liveEdit, run, useProject, useSequence } from '../../../state/project';
import { getPlayer, useTransport } from '../../../state/transport';
import { Button } from '../../../ui';
import { ChoiceRow, SliderRow, plain } from '../../inspector/fields';
import { PanelBody, Section } from '../parts';
import css from './audio.module.css';
import { Channels } from './Channels';
import { offOf } from './level';

const TARGETS = [{ value: '-14', label: 'Social', title: '-14 LUFS, for TikTok, Instagram and YouTube' }, { value: '-16', label: 'Podcast', title: '-16 LUFS' }, { value: '-23', label: 'TV', title: '-23 LUFS, for European television' }];

export function Mixer() {
  const seq = useSequence((s) => s);
  const assets = useProject((p) => p.assets);
  const strips = useRef<HTMLDivElement>(null);
  useMeters(strips);
  const { loudness, masterVolume } = seq;
  const master = (key: string, input: CommandInput<'set_sequence'>) => liveEdit(`mixer ${key}`, [{ name: 'set_sequence', input }]);
  return (
    <PanelBody>
      <Balance able={soundTracks(seq, assets).some((t) => t.clips.length > 0)} />
      <div ref={strips}><Channels /></div>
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
