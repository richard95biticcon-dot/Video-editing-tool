import { wasHeard, type Asset } from '@cutroom/core';
import { Cpu, KeyRound, ScanText, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { SpokenWord } from '../../editor/panels/transcript/text';
import { clock, cx, money, plural } from '../../lib/format';
import { listen, type Shortcut } from '../../lib/shortcuts';
import { openSettings } from '../../state/app';
import { run, useProject } from '../../state/project';
import { Button, Empty, NumberField, Row, Segmented } from '../../ui';
import { ByHand } from './ByHand';
import { endOf, playedOf, secondsToRead, useCutOf } from './cuts';
import { decide, setEdge } from './edits';
import { findMoments, searchCost, useSearch, type Finder } from './find';
import { usualCount } from './finder';
import { MomentList, useClaude } from './MomentList';
import { MomentPanel } from './MomentPanel';
import { placesOf, snapTo, type Line } from './moments';
import { MomentWords } from './MomentWords';
import { playStage, seekStage, toggleStage, useStage } from './playback';
import source from './source.module.css';
import { SourcePlayer } from './SourcePlayer';
import { WordsCard } from './SourceWords';
import { goTo, listed, setClips, useClips, useLines, useSource, useSpoken } from './state';
import css from './studio.module.css';

export function MomentsStep() {
  const asset = useSource();
  const words = useSpoken(asset);
  const lines = useLines(asset);
  if (!asset) return <Empty icon={<ScanText size={24} strokeWidth={1.6} />} title="Pick a recording first." actions={<Button variant="primary" onClick={() => goTo('source')}>To the source</Button>}>Moments are found by what is said in it.</Empty>;
  if (wasHeard(asset) && !words) return <Empty title="Loading the words…" />;
  return <Moments key={asset.id} asset={asset} words={words ?? NOTHING} lines={lines ?? NOTHING} />;
}

const NOTHING: never[] = [];

/** With words, moments are found and marked in what is said. Without any, they are marked on the recording itself. */
function Moments({ asset, words, lines }: { asset: Asset; words: SpokenWord[]; lines: Line[] }) {
  const heard = lines.length > 0;
  const candidates = useProject((p) => p.clip.candidates);
  const { chosen, show, sort } = useClips();
  const cut = useCutOf(asset);
  const searching = useSearch((s) => s.now?.assetId === asset.id);
  const all = useMemo(() => candidates.filter((c) => c.assetId === asset.id), [candidates, asset.id]);
  const shown = useMemo(() => listed(all, asset.id, show, sort), [all, asset.id, show, sort]);
  const moment = shown.find((c) => c.id === chosen);

  // Something is always open: the one chosen, or the first on the list when that one is gone.
  useEffect(() => {
    if (!moment && shown[0]) setClips({ chosen: shown[0].id });
  }, [moment, shown]);

  useEffect(() => {
    const step = (by: 1 | -1) => {
      const at = shown.findIndex((c) => c.id === moment?.id);
      const next = shown[Math.max(0, Math.min(shown.length - 1, at + by))];
      if (next) setClips({ chosen: next.id });
    };
    const edge = (side: 'start' | 'end') => moment && setEdge(moment.id, side, snapTo(placesOf(words, lines), side, useStage.getState().time), lines);
    const open = (work: (id: string) => void) => () => moment && work(moment.id);
    const table: Shortcut[] = [
      { id: 'edit.play', run: () => toggleStage(moment ? playedOf(moment, cut) : cut && cut.toPlay) },
      { id: 'moments.keep', run: open((id) => decide(id, 'kept')) },
      { id: 'moments.reject', run: open((id) => decide(id, 'rejected')) },
      { id: 'moments.previous', run: () => step(-1) },
      { id: 'moments.next', run: () => step(1) },
      { id: 'moments.back', run: () => seekStage(useStage.getState().time - 1) },
      { id: 'moments.on', run: () => seekStage(Math.min(asset.duration, useStage.getState().time + 1)) },
      { id: 'moments.start', run: () => edge('start') },
      { id: 'moments.end', run: () => edge('end') },
      { id: 'moments.hear-end', run: () => moment && playStage(endOf(playedOf(moment, cut), 4)) },
    ];
    return listen(table);
  }, [shown, moment, cut, words, lines, asset.duration]);

  const none = !all.length && !searching;
  return (
    <div className={css.moments} data-none={none || undefined}>
      {none ? (heard ? <Start asset={asset} lines={lines} /> : <Watching asset={asset}><ByHand asset={asset} /></Watching>) : (
        <>
          <MomentList asset={asset} all={all} shown={shown} lines={lines} />
          {moment ? <MomentPanel asset={asset} moment={moment} words={words} lines={lines} />
            : heard ? <div className={css.blank}>{searching && !shown.length && <Empty icon={<ScanText size={22} />} title="Reading what was said">The first moments appear as soon as they are found. You can start going through them while the rest is read.</Empty>}</div>
              : <Watching asset={asset} />}
        </>
      )}
      {heard ? <MomentWords asset={asset} moment={moment} words={words} lines={lines} className={css.column} /> : (
        <aside className={cx(source.side, css.column)}>
          {!none && <section className={source.card}><h3>The whole recording</h3><ByHand asset={asset} /></section>}
          <WordsCard asset={asset} words={wasHeard(asset) ? words : null} />
        </aside>
      )}
    </div>
  );
}

/** The recording to look at while there is no moment to show. */
const Watching = ({ asset, children }: { asset: Asset; children?: ReactNode }) => (
  <section className={source.main} aria-label={asset.name}><div className={source.screen}><SourcePlayer asset={asset} /></div>{children}</section>
);

const LENGTHS = [{ value: '15-35', label: '15–35 s', title: 'Quick: one strong point' }, { value: '20-60', label: '20–60 s', title: 'Usual: a point and how it came about' }, { value: '45-90', label: '45–90 s', title: 'Story: needs a strong opening' }] as const;

/** Before the first search: who looks, how long, how many. */
function Start({ asset, lines }: { asset: Asset; lines: Line[] }) {
  const claude = useClaude();
  const [by, setBy] = useState<Finder>(claude ? 'claude' : 'local');
  const cut = useCutOf(asset);
  const seconds = secondsToRead(asset, cut);
  const [count, setCount] = useState(() => usualCount(seconds));
  const { minSeconds, maxSeconds } = useProject((p) => p.clip.recipe);
  const topic = useProject((p) => p.clip.topic);
  useEffect(() => setBy(claude ? 'claude' : 'local'), [claude]);
  const words = useMemo(() => lines.reduce((n, l) => n + l.words, 0), [lines]);
  const cost = by === 'claude' ? searchCost(lines, count) : 0;
  const setLength = (recipe: { minSeconds?: number; maxSeconds?: number }) => run('set_clip_settings', { recipe }, { coalesce: 'length' });
  const preset = `${minSeconds}-${maxSeconds}`;
  return (
    <div className={css.gate}>
      <section>
        <h2>Find the best moments</h2>
        <p>{plural(words, 'word')} in {clock(seconds)}{cut ? <>, out of "{cut.seq.name}"</> : ''}{topic ? '' : <>. <button type="button" className={css.link} onClick={() => goTo('source')}>Say what it is about</button> for better results</>}.</p>
        <Segmented<Finder>
          label="Who looks"
          className={css.who}
          value={by}
          onChange={setBy}
          options={[{ value: 'claude', label: <><Sparkles size={13} /> Claude</> }, { value: 'local', label: <><Cpu size={13} /> This computer</> }]}
        />
        <p className={css.quiet}>
          {by === 'claude' ? 'Reads everything and judges by meaning: is the first line strong, does it make sense alone, does it pay off.' : 'Goes by wording, numbers, questions, pauses and loudness. Free and instant. Claude understands what is said, so it finds better ones.'}
        </p>
        <Row label="How long">
          <Segmented label="How long" value={LENGTHS.some((l) => l.value === preset) ? preset : null} options={LENGTHS} onChange={(value) => {
            const [min, max] = value.split('-').map(Number);
            setLength({ minSeconds: min!, maxSeconds: max! });
          }} />
        </Row>
        <Row label="Or exactly">
          <span className={css.range}>
            <NumberField label="Shortest, in seconds" value={minSeconds} min={3} max={Math.min(600, maxSeconds - 2)} step={1} unit="s" onChange={(value) => setLength({ minSeconds: value })} />
            to
            <NumberField label="Longest, in seconds" value={maxSeconds} min={Math.max(5, minSeconds + 2)} max={900} step={1} unit="s" onChange={(value) => setLength({ maxSeconds: value })} />
          </span>
        </Row>
        <Row label="How many"><span className={css.range}><NumberField label="How many at most" value={count} min={1} max={40} step={1} onChange={setCount} /> at most</span></Row>
        {by === 'claude' && !claude ? (
          <Button variant="ai" size="lg" block icon={<KeyRound size={15} />} onClick={() => openSettings('keys')}>Add a Claude key</Button>
        ) : (
          <Button variant={by === 'claude' ? 'ai' : 'primary'} size="lg" block icon={by === 'claude' ? <Sparkles size={15} /> : <ScanText size={15} />} onClick={() => void findMoments(asset.id, { by, count })}>
            Find moments{by === 'claude' && <small>about {money(cost)}</small>}
          </Button>
        )}
        <p className={css.quiet}>Or mark them yourself: drag over words in the transcript.</p>
      </section>
    </div>
  );
}
