/** Music that ends with the video: how the selected music stands, where it should end, and the places where it was cut. */
import { clockTime, exactFps, pictureEnd, type Clip, type CommandInput, type Heard } from '@cutroom/core';
import { Play } from 'lucide-react';
import { useMemo } from 'react';
import { create } from 'zustand';
import { useProject, useSequence } from '../../state/project';
import { getPlayer } from '../../state/transport';
import { Button, IconButton } from '../../ui';
import { cutToFit, endingOf, joinsOf, musicOf, useFitting, type Music } from '../musicFit';
import { ChoiceRow, SelectRow, plain } from './fields';
import css from './making.module.css';
import { Group, Part } from './section';

const ABOUT = 'Leaves out, or plays again, what lies between two places that sound alike, so that the music\u2019s own ending comes last.';
const VIDEO = 'video';
const HEARD: Record<Heard, string> = { no: 'Should not be heard', hardly: 'Hard to hear', maybe: 'Listen: the change may be heard' };

type Begin = NonNullable<CommandInput<'fit_music'>['begin']>;
const BEGINS = [{ value: 'keep' as const, label: 'As now', title: 'Goes on beginning as it does now' }, { value: 'top' as const, label: 'Song start', title: 'From the first note of the song' }, { value: 'free' as const, label: 'Free', title: 'Wherever in the song it fits best, at the start of a bar. That often works without any cut' }];

/** Kept while the app is open, so that the next piece of music is treated the same way. */
const useAsk = create<{ goal: string; begin: Begin }>(() => ({ goal: VIDEO, begin: 'keep' }));
const settled = (): void => {};

export function MusicFitGroup({ clips }: { clips: Clip[] }) {
  const assets = useProject((p) => p.assets);
  const seq = useSequence((s) => s);
  const { goal, begin } = useAsk();
  const music = useMemo(() => musicOf(assets, seq, clips.map((c) => c.id)), [assets, seq, clips]);
  const busy = useFitting((s) => (music ? (s.listening[music.asset.id] ?? false) : false));
  const tried = useFitting((s) => (music ? s.ways[music.run[0]!.id] : undefined));
  if (!music) return null;
  const rate = exactFps(seq.fps);
  const marker = seq.markers.find((m) => m.id === goal);
  const end = marker?.at ?? pictureEnd(seq, music.track);
  const joins = joinsOf(music, seq.fps);
  const { short, words, right } = standing(music, end, seq.fps, marker ? 'the marker' : 'the video');
  const input = { clipId: music.run[0]!.id, begin, ...(marker && { marker: marker.id }) };
  const other = () => void cutToFit({ ...input, way: ((tried?.way ?? 1) % (tried?.ways ?? 6)) + 1 });
  return (
    <Group id="sound.fit" title="Ends with the video" words="music length shorter longer fit loop repeat ending cut" about={ABOUT} summary={busy ? 'Listening' : short}>
      <Part className={css.form}>
        <p className={css.about}>{ABOUT} {words}</p>
      </Part>
      {seq.markers.length > 0 && (
        <SelectRow
          label="Ends on" words="marker" options={[{ value: VIDEO, label: 'The last picture' }, ...seq.markers.map((m) => ({ value: m.id, label: `${m.name || 'Marker'}, ${clockTime(m.at / rate)}` }))]}
          property={plain<string>(marker?.id ?? VIDEO, (next) => useAsk.setState({ goal: next }), settled)}
        />
      )}
      <ChoiceRow label="Begins" words="start intro first note" options={BEGINS} property={plain<Begin>(begin, (next) => useAsk.setState({ begin: next }), settled)} />
      <Part className={css.form}>
        <Button variant={right ? 'secondary' : 'primary'} block busy={busy} disabled={!end} title={!end ? 'Lay some shots on the timeline first' : music.asset.repeats ? undefined : 'Listens to the music once, which is free and takes a few seconds'} onClick={() => void cutToFit(input)}>{busy ? 'Listening to it' : 'Cut it to fit'}</Button>
        {(joins.length > 0 || tried) && (
          <ul className={css.places}>
            {joins.map(({ clipId, at, heard }) => <Place key={clipId} at={at} rate={rate} words={heard ? HEARD[heard] : 'Cut by hand'} warn={heard === 'maybe'} />)}
            <Place at={end} rate={rate} words="How it ends" before={5} after={1} />
          </ul>
        )}
        {(joins.length > 0 || tried) && <Button size="sm" disabled={busy || tried?.ways === 1} title={tried?.ways === 1 ? 'There is only this way for this length' : 'Cuts it in other places, for when a change can be heard'} onClick={other}>Another way{tried && tried.ways > 1 ? ` (${tried.way} of ${tried.ways})` : ''}</Button>}
      </Part>
    </Group>
  );
}

/** One place to listen to, from a little before to a little after. */
function Place({ at, rate, words, warn, before = 2, after = 2 }: { at: number; rate: number; words: string; warn?: boolean; before?: number; after?: number }) {
  const time = clockTime(at / rate);
  return (
    <li data-warn={warn || undefined}>
      <IconButton size="sm" label={`Play around ${time}`} icon={<Play size={12} />} onClick={() => getPlayer()?.play({ from: Math.max(0, Math.round(at - before * rate)), to: Math.round(at + after * rate) })} />
      <b>{time}</b>
      <span>{words}</span>
    </li>
  );
}

/** How things are, in two words and in a sentence, and whether that is how it should be. */
function standing(music: Music, goal: number, fps: number, what: string): { short: string; words: string; right?: boolean } {
  if (!goal) return { short: 'No picture yet', words: 'There is no picture yet that it could end with.' };
  const { own, apart, fades } = endingOf(music, goal, fps);
  const seconds = Math.abs(apart) / exactFps(fps);
  const near = seconds < 0.15;
  const by = `${seconds.toFixed(1)} s`;
  if (own) {
    if (near) return { short: 'Its own ending', words: `Now it ends with ${what}.`, right: true };
    return apart > 0 ? { short: `${by} too early`, words: `Now it is over ${by} before ${what}.` } : { short: `${by} too late`, words: `Now it goes on for ${by} after ${what}.` };
  }
  const cut = fades ? 'fades out' : 'stops';
  return { short: fades ? 'Fades out' : 'Is cut off', words: `Now it ${cut} in the middle of the tune${near ? '' : apart > 0 ? `, ${by} before ${what}` : `, ${by} after ${what}`}.` };
}
