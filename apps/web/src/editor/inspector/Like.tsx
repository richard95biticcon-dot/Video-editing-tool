/** A video as an example: how it is made beside how this timeline is made, and a button for each of these things to do it the same way. */
import type { Asset, Sequence } from '@cutroom/core';
import { Check, FileVideo, X } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { capitalOf, captionLetters, doLike, known, study, useLiked } from '../../ai/like';
import { compared, ownManner, TRAITS, traits, type Compared, type Manner, type Trait } from '../../ai/manner';
import { pickAsset, Thumb } from '../../kit';
import { clock } from '../../lib/format';
import { showError, toast } from '../../state/app';
import { getProject, getSequence, run, select, undo, useProject } from '../../state/project';
import { setView } from '../../state/view';
import { Button, IconButton, Spinner } from '../../ui';
import css from './like.module.css';
import { bareName } from './requests';
import { openSection, Part, Section } from './section';

const ID = 'seq.like';

/** Puts a film beside the open timeline and measures what is not known of it yet. */
async function likeVideo(assetId: string): Promise<void> {
  const { assets, sequences } = getProject();
  const used = Object.values(sequences).some((s) => s.tracks.some((t) => t.clips.some((c) => c.assetId === assetId)));
  // Or its pictures would soon be proposed as footage.
  if (!assets[assetId]?.role && !used) run('set_asset', { assetIds: [assetId], role: 'reference' });
  useLiked.setState((s) => ({ chosen: { ...s.chosen, [getSequence().id]: assetId }, measuring: assetId }));
  try {
    await study(assetId);
  } catch (error) {
    showError(error, 'This video could not be measured.');
  } finally {
    useLiked.setState((s) => (s.measuring === assetId ? { measuring: null } : s));
  }
}

/** Opens the comparison with this film in it. */
export function openLike(assetId: string): void {
  select([]);
  setView({ rightTab: 'inspector' });
  openSection(ID, true);
  void likeVideo(assetId);
}

const choose = async (): Promise<void> => {
  const assetId = await pickAsset({ title: 'Which video do you like?', about: 'It is measured on this computer, for free. Its pictures, words and music stay out of yours.', kinds: ['video'], role: 'reference' });
  if (assetId) await likeVideo(assetId);
};
const leave = (sequenceId: string): void => useLiked.setState(({ chosen: { [sequenceId]: _, ...chosen } }) => ({ chosen }));

export function LikeSection({ seq }: { seq: Sequence }) {
  const chosen = useLiked((s) => s.chosen[seq.id]);
  const asset = useProject((p) => p.assets[chosen ?? '']);
  return (
    <Section id={ID} title="Like another video" words="reference example inspiration style copy match pace rhythm captions colours loudness" about="Measures how a video you like is made and does the same here" summary={asset && bareName(asset.name)}>
      {asset ? <Example asset={asset} seq={seq} /> : <Choose />}
    </Section>
  );
}

function Choose() {
  const assets = useProject((p) => p.assets);
  const examples = useMemo(() => Object.values(assets).filter((a) => a.kind === 'video' && a.role === 'reference' && a.status === 'ready').sort((a, b) => b.createdAt - a.createdAt).slice(0, 3), [assets]);
  return (
    <Part words="choose video" className={css.choose}>
      <p>Choose a video that is made the way you want yours. Its pace, captions, colours and loudness are measured here, for free. Its pictures, words and music stay out of yours.</p>
      {examples.map((a) => (
        <button key={a.id} type="button" className={css.example} onClick={() => void likeVideo(a.id)}>
          <Thumb asset={a} scrub={false} badge={false} /> <span>{bareName(a.name)}</span> <small>{clock(a.duration)}</small>
        </button>
      ))}
      <Button size="sm" icon={<FileVideo size={13} />} onClick={() => void choose()}>{examples.length ? 'Another video' : 'Choose a video'}</Button>
    </Part>
  );
}

function Example({ asset, seq }: { asset: Asset; seq: Sequence }) {
  const film = known(asset, useLiked((s) => s.seen[asset.id]));
  const measuring = useLiked((s) => s.measuring === asset.id);
  return (
    <>
      <Part className={css.chosen}>
        <Thumb asset={asset} badge={false} />
        <div>
          <b title={asset.name}>{bareName(asset.name)}</b>
          <small>{clock(asset.duration)}, {asset.width} × {asset.height}</small>
          <button type="button" onClick={() => void choose()}>Another video</button>
        </div>
        <IconButton size="sm" label="Stop comparing" icon={<X size={13} />} onClick={() => leave(seq.id)} />
      </Part>
      {film ? <Traits film={film} name={bareName(asset.name)} seq={seq} /> : (
        <Part className={css.wait}>
          {measuring ? <><Spinner size={14} /> <span>Measuring how it is made. That takes a few seconds.</span></> : <Button size="sm" onClick={() => void likeVideo(asset.id)}>Measure it</Button>}
        </Part>
      )}
    </>
  );
}

/** The film beside the timeline as it is now. Nothing until the font of the captions is there. */
function useCompared(film: Manner, seq: Sequence) {
  const project = useProject((p) => p);
  const own = useMemo(() => ownManner(project, seq), [project, seq]);
  const { font, weight, italic } = captionLetters(own);
  const [capital, setCapital] = useState(0);
  useEffect(() => {
    let here = true;
    void capitalOf({ font, weight, italic }).then((high) => here && setCapital(high));
    return () => void (here = false);
  }, [font, weight, italic]);
  return { own, rows: capital ? compared(film, own, capital) : [] };
}

/** Seconds that are drawn of both, so that a long recording does not press a short film together. */
const DRAWN = 60;

function Traits({ film, name, seq }: { film: Manner; name: string; seq: Sequence }) {
  const { own, rows } = useCompared(film, seq);
  const doing = useLiked((s) => s.doing);
  const open = rows.filter((r) => !r.alike && !r.why);
  const work = (what: Trait | 'all') => {
    useLiked.setState({ doing: what });
    doLike(film, what === 'all' ? traits : [what]).then((told) => {
      if (told.length) toast(what === 'all' ? `Made like “${name}”.` : `${TRAITS[what]} like in “${name}”.`, { tone: 'ok', life: 12000, detail: told.map((t) => t.words).join(' '), action: { label: 'Undo', run: undo } });
    }, showError).finally(() => useLiked.setState({ doing: null }));
  };
  const longest = Math.min(DRAWN, Math.max(film.seconds, own.seconds));
  return (
    <>
      {rows.map((row) => (
        <TraitRow key={row.trait} row={row} busy={doing === row.trait} waits={doing !== null} onDo={() => work(row.trait)} bars={row.trait === 'pace' && own.seconds > 0 ? [film, own].map((v) => <Shots key={v === film ? 'there' : 'here'} {...v} longest={longest} />) : []} />
      ))}
      {open.length > 1 && <Part className={css.all}><Button block variant="primary" busy={doing === 'all'} disabled={doing !== null} title="One step to undo" onClick={() => work('all')}>Do all of it like this</Button></Part>}
    </>
  );
}

function TraitRow({ row: { trait, theirs, ours, alike, why, note }, busy, waits, bars, onDo }: { row: Compared; busy: boolean; waits: boolean; bars: ReactNode[]; onDo: () => void }) {
  return (
    <Part words={TRAITS[trait]} className={css.trait}>
      <header>
        <b>{TRAITS[trait]}</b>
        {alike ? <span className={css.alike}><Check size={12} /> Like this already</span> : !why && <Button size="sm" busy={busy} disabled={waits} aria-label={`${TRAITS[trait]}: do it like this`} onClick={onDo}>Do it like this</Button>}
      </header>
      <dl>
        <dt>There</dt><dd>{theirs}{bars[0]}</dd>
        {ours && <><dt>Here</dt><dd>{ours}{bars[1]}</dd></>}
      </dl>
      {(why ?? note) && <p>{why ?? note}</p>}
    </Part>
  );
}

/** The shots of a video, one after the other, as wide as they are long. */
function Shots({ cuts, seconds, longest }: Pick<Manner, 'cuts' | 'seconds'> & { longest: number }) {
  const end = Math.min(seconds, longest);
  const edges = [0, ...cuts.filter((at) => at > 0 && at < end), end];
  return <span className={css.shots} title={seconds > end ? `The shots of the first ${Math.round(end)} seconds` : 'Its shots, as wide as they are long'} style={{ width: `${(end / longest) * 100}%` }}>{edges.slice(1).map((at, i) => <i key={i} style={{ flexGrow: at - edges[i]! }} />)}</span>;
}
