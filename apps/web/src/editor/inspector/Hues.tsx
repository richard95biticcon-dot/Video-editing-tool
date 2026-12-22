/** Changes one range of hues and leaves the others alone. */
import { makeId, type Clip, type HueBand } from '@cutroom/core';
import { Pipette } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { liveEdit, runEdits, type Edit } from '../../state/project';
import { pickColor } from '../../state/view';
import { Tip } from '../../ui';
import { SliderRow, plain } from './fields';
import css from './graphs.module.css';
import { Part } from './section';

const HUES = [
  { hue: 0, range: 26, name: 'Reds' }, { hue: 30, range: 22, name: 'Oranges and skin' }, { hue: 60, range: 26, name: 'Yellows' }, { hue: 120, range: 42, name: 'Greens' },
  { hue: 180, range: 32, name: 'Cyans' }, { hue: 220, range: 32, name: 'Blues' }, { hue: 275, range: 34, name: 'Purples' }, { hue: 315, range: 30, name: 'Pinks' },
];
const MOST = 8;
const NEUTRAL = { hueShift: 0, saturation: 0, luminance: 0 };

const inUse = (band: HueBand): boolean => band.hueShift !== 0 || band.saturation !== 0 || band.luminance !== 0;

/** Hue of a colour in degrees, or null for greys. */
function hueOf(hex: string): number | null {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d < 12) return null;
  const sixth = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return Math.round(sixth * 60);
}

export function Hues({ clips }: { clips: Clip[] }) {
  const [hue, setHue] = useState(30);
  const bands = clips[0]!.color.bands;
  const picked = bands.filter((b) => !HUES.some((h) => h.hue === b.hue));
  const all = [...HUES, ...picked.map((b) => ({ hue: b.hue, range: b.range, name: `Picked, ${b.hue}°` }))];
  const chosen = all.find((h) => h.hue === hue) ?? { hue, range: 24, name: `Picked, ${hue}°` };
  const band = bands.find((b) => b.hue === hue);
  const full = !band && bands.length >= MOST;

  const write = (change: Partial<HueBand>): Edit[] => clips.map((clip) => {
    const { bands: own } = clip.color;
    const next: HueBand = { id: makeId('bnd'), hue, range: chosen.range, ...NEUTRAL, ...own.find((b) => b.hue === hue), ...change };
    return { name: 'set_color', input: { clipIds: [clip.id], bands: [...own.filter((b) => b.hue !== hue), ...(inUse(next) ? [next] : [])] } };
  });
  const row = (key: 'hueShift' | 'saturation' | 'luminance') => ({
    property: plain<number>(band?.[key] ?? 0, (value) => liveEdit(`hue ${hue} ${key}`, write({ [key]: value }))), neutral: 0, disabled: full,
  });
  const pick = () => pickColor((hex) => {
    const found = hueOf(hex);
    if (found !== null) setHue(HUES.find((h) => Math.abs(h.hue - found) < 6)?.hue ?? found);
  });

  return (
    <>
      <Part words="hue saturation luminance hsl colour range secondary" className={css.hues}>
        {(all.includes(chosen) ? all : [...all, chosen]).map((h) => (
          <Tip key={h.hue} label={h.name}>
            <button type="button" aria-label={h.name} aria-pressed={h.hue === hue} data-used={bands.some((b) => b.hue === h.hue) || undefined} style={{ '--hue': h.hue } as CSSProperties} onClick={() => setHue(h.hue)} />
          </Tip>
        ))}
        <Tip label="Pick a colour from the picture"><button type="button" aria-label="Pick a colour from the picture" onClick={pick}><Pipette size={13} /></button></Tip>
      </Part>
      <SliderRow {...row('hueShift')} label="Hue" words="shift" title={`Turns ${chosen.name.toLowerCase()} into another hue`} min={-60} max={60} limits={[-180, 180]} step={1} unit="°" />
      <SliderRow {...row('saturation')} label="Saturation" words="colourful" min={-1} max={1} scale={100} />
      <SliderRow {...row('luminance')} label="Lightness" words="luminance bright" min={-1} max={1} scale={100} />
      {full && <Part><p className={css.hint}>Eight ranges are in use. Reset one before you start another.</p></Part>}
    </>
  );
}

export const resetHues = (clips: Clip[]) => runEdits('Reset hues', [{ name: 'set_color', input: { clipIds: clips.map((c) => c.id), bands: [] } }]);
