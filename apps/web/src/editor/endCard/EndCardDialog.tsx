import { exactFps, type Sequence } from '@cutroom/core';
import { Check, ChevronRight, TriangleAlert } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { plural } from '../../lib/format';
import { shortNames } from '../../lib/names';
import { useProject } from '../../state/project';
import { Button, Dialog, Segmented, Toggle } from '../../ui';
import { candidates, cardIn, closeSharing, share, songShort, useEndings, useSharing, type Candidate, type Ending } from './sharing';
import css from './endCard.module.css';

export function EndCardDialog() {
  const fromId = useSharing((s) => s.fromId);
  const from = useProject((p) => (fromId ? p.sequences[fromId] : undefined));
  return from ? <Window key={from.id} from={from} /> : null;
}

const seconds = (n: number): string => `${n.toFixed(1)} s`;

function Window({ from }: { from: Sequence }) {
  const project = useProject((p) => p);
  const [instead, setInstead] = useState(false);
  const all = useMemo(() => candidates(project, from, instead), [project, from, instead]);
  const { card, sure } = useMemo(() => cardIn(project, from), [project, from]);
  const names = useMemo(() => {
    const seqs = [from, ...all.map((c) => c.seq)];
    return new Map(shortNames(seqs.map((s) => s.name)).map((name, i) => [seqs[i]!.id, name]));
  }, [all, from]);
  /** Those the person decided otherwise about: one that ends with a card gets this one, and all others stay as they are. */
  const [changed, setChanged] = useState<ReadonlySet<string>>(new Set());
  const [own, setOwn] = useState(false);
  const [music, setMusic] = useState(true);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);

  const free = all.filter((c) => !c.why);
  const [ended, bare, stuck] = [free.filter((c) => c.card), free.filter((c) => !c.card), all.filter((c) => c.why)];
  const isMarked = (c: Candidate) => !!c.card !== changed.has(c.seq.id);
  const marked = free.filter(isMarked);
  const how = useMemo(() => ({ own, instead: false }), [own]);
  const howBare = useMemo(() => ({ own, instead }), [own, instead]);
  const howOf = (c: Candidate) => (isMarked(c) ? (c.card ? how : howBare) : null);
  const endings = useEndings(project, from.id, [{ seq: from, how: null }, ...free.map((c) => ({ seq: c.seq, how: howOf(c) }))]);
  const shown = (c: Candidate) => endings(c.seq, howOf(c));
  const mark = (some: readonly Candidate[], on: boolean) => setChanged((was) => {
    const next = new Set(was);
    for (const c of some) if (!!c.card === on) next.delete(c.seq.id); else next.add(c.seq.id);
    return next;
  });
  const tiles = (list: readonly Candidate[]) => (
    <ul className={css.tiles}>
      {list.map((c) => <Tile key={c.seq.id} seq={c.seq} name={names.get(c.seq.id)!} on={isMarked(c)} ending={shown(c)} onToggle={() => mark([c], !isMarked(c))} />)}
    </ul>
  );
  const told = new Map<string, number>();
  for (const note of marked.flatMap((c) => shown(c)?.notes ?? [])) told.set(note, (told.get(note) ?? 0) + 1);
  const without = marked.filter((c) => !shown(c)?.same);
  // The music of the first one may not have reached the end of the card either.
  const short = without.length ? [songShort(project, from), ...without.map((c) => shown(c)?.song)].filter((song) => song != null) : [];
  const go = async () => {
    setBusy(true);
    const done = await share(from, marked.map((c) => c.seq.id), howBare, marked.filter((c) => !c.card).map((c) => c.seq.id), music ? [...new Set(short)] : []);
    if (done) closeSharing();
    else setBusy(false);
  };

  return (
    <Dialog
      open onClose={closeSharing} width={900} title="Same end card in other videos" about="The pictures show how each of them will end. Nothing changes before you press the button."
      footer={
        <>
          {short.length > 0 && <div className={css.music}><Toggle checked={music} onChange={setMusic} label="Let the music play until the end" about={`${short.length > 1 ? `In ${short.length} videos` : 'In one video'} its file is over before the card is. A part of it is played again, on the beat.`} /></div>}
          <Button onClick={closeSharing}>Cancel</Button>
          <Button variant="primary" busy={busy} disabled={!without.length} onClick={() => void go()}>{busy && music && short.length ? 'Listening to the music' : without.length ? `Put it into ${plural(marked.length, 'video')}` : marked.length ? (marked.length > 1 ? 'They have it already' : 'It has it already') : 'Put it into the marked ones'}</Button>
        </>
      }
    >
      <div className={css.window}>
        <figure className={css.from}>
          <Picture seq={from} ending={endings(from, null)} />
          <figcaption><b title={from.name}>{names.get(from.id)}</b>{card && <span>{card.end > card.seam ? `The card lasts ${seconds((card.end - card.seam) / exactFps(from.fps))}` : 'The card lies over the film'}</span>}</figcaption>
        </figure>
        <div>
          {!sure && <p className={css.notice}><TriangleAlert size={13} />This one does not seem to end with a card. What the others would get is its last shot, with everything that lies on it.</p>}
          {ended.length > 0 && (
            <div className={css.what}>
              <Segmented label="What the others take over" value={own ? 'look' : 'all'} options={[{ value: 'all', label: 'The whole card' }, { value: 'look', label: 'Only how it looks' }]} onChange={(value) => setOwn(value === 'look')} />
              <p>{own ? 'Every card keeps its own words and pictures.' : 'With its words. A card in another language keeps its own.'}</p>
            </div>
          )}
          {ended.length > 0 && <Group title="End with a card" about="The new one takes its place." list={ended} on={ended.filter(isMarked).length} onAll={(on) => mark(ended, on)}>{tiles(ended)}</Group>}
          {bare.length > 0 && (
            <Group title="End without a card" about={instead ? 'The card takes the place of the last shot.' : 'The card comes after the last shot.'} list={bare} on={bare.filter(isMarked).length} onAll={(on) => mark(bare, on)}>
              {bare.some(isMarked) && <Segmented className={css.place} label="Where the card goes" value={instead ? 'instead' : 'after'} options={[{ value: 'after', label: 'After the last shot' }, { value: 'instead', label: 'Instead of the last shot' }]} onChange={(value) => setInstead(value === 'instead')} />}
              {tiles(bare)}
            </Group>
          )}
          {[...told].map(([note, times]) => <p key={note} className={css.told}><TriangleAlert size={13} /><span>{marked.length > 1 && <b>{times === marked.length ? 'In all of them: ' : `In ${times} of them: `}</b>}{note}</span></p>)}
          {!free.length && <p className={css.none}>{all.length ? 'None of the others can have it.' : 'There is no other video in this project yet.'}</p>}
          {stuck.length > 0 && (
            <section className={css.rest}>
              <button type="button" aria-expanded={more} onClick={() => setMore(!more)}><ChevronRight size={13} />{stuck.length === 1 ? 'One other stays as it is' : `${stuck.length} others stay as they are`}</button>
              {more && <ul>{stuck.map(({ seq, why }) => <li key={seq.id}><b title={seq.name}>{names.get(seq.id)}</b><span>{why}</span></li>)}</ul>}
            </section>
          )}
        </div>
      </div>
    </Dialog>
  );
}

function Group({ title, about, list, on, onAll, children }: { title: string; about: string; list: readonly Candidate[]; on: number; onAll: (on: boolean) => void; children: ReactNode }) {
  return (
    <section className={css.group} aria-label={title}>
      <header>
        <h3>{title} <small>{on === list.length ? on : `${on} of ${list.length}`}</small></h3>
        {list.length > 2 && <button type="button" onClick={() => onAll(on < list.length)}>{on < list.length ? 'Mark all' : 'Mark none'}</button>}
        <p>{about}</p>
      </header>
      {children}
    </section>
  );
}

function Picture({ seq, ending }: { seq: Sequence; ending: Ending | undefined }) {
  return <span className={css.picture}><span data-wide={seq.width > seq.height || undefined} style={{ aspectRatio: `${seq.width} / ${seq.height}` }}>{ending?.picture && <img src={ending.picture} alt="" />}</span></span>;
}

function Tile({ seq, name, on, ending, onToggle }: { seq: Sequence; name: string; on: boolean; ending: Ending | undefined; onToggle: () => void }) {
  const now = seconds(seq.tracks.reduce((end, t) => Math.max(end, ...t.clips.map((c) => c.start + c.duration)), 0) / exactFps(seq.fps));
  const then = on && ending ? seconds(ending.seconds) : now;
  return (
    <li>
      <button type="button" role="checkbox" aria-checked={on} aria-label={seq.name} onClick={onToggle}>
        <Picture seq={seq} ending={ending} />
        <i>{on && <Check size={11} strokeWidth={3} />}</i>
        <b title={seq.name}>{name}</b>
        {on && !!ending?.notes.length && <TriangleAlert size={12} aria-label="There is something to know, see below" />}
        <small>{on && ending?.same ? 'Has it already' : then === now ? now : `${now} → ${then}`}</small>
      </button>
    </li>
  );
}
