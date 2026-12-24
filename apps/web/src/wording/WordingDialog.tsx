/** Finds a wording wherever the project says it, and writes it anew in every place that keeps its tick. */
import { unstarred, writtenPlaces, type WrittenPlace } from '@cutroom/core';
import { ArrowRight, AudioLines, Check, Link, Lock, SearchX, TextSearch, type LucideIcon } from 'lucide-react';
import { Fragment, useDeferredValue, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { clock, plural } from '../lib/format';
import { showError, toast } from '../state/app';
import { run, undo, useProject, useProjectStore } from '../state/project';
import { Button, Dialog, Empty, Input, Segmented, Tag, Toggle } from '../ui';
import { goToPlace } from './going';
import { groupsOf, shownAs, whatIs, type PlaceGroup } from './places';
import { closeWording, useWording } from './store';
import css from './wording.module.css';

/** Rows of one video that are drawn at first. */
const MOST = 30;
const NONE: ReadonlySet<string> = new Set();

/** Why nothing is written in a place. */
const STAYS: Record<NonNullable<WrittenPlace['fixed']>, { icon: LucideIcon; why: string }> = {
  said: { icon: AudioLines, why: 'What a voice says stays. Record or make the line again with other words.' },
  locked: { icon: Lock, why: 'What is on a locked track stays.' },
  address: { icon: Link, why: 'A part of an address stays, because another address leads somewhere else. Look for the whole address to change it.' },
};

export function WordingDialog() {
  const { find, replace } = useWording();
  const project = useProject((p) => p);
  const transcripts = useProjectStore((s) => s.transcripts);
  const [scope, setScope] = useState<'all' | 'open'>('all');
  /** Words that were only misheard. It is said of them alone, and not of whatever is looked for next. */
  const [misheard, setMisheard] = useState('');
  const [asked, setAsked] = useState(false);
  const second = useRef<HTMLInputElement>(null);
  const id = useId();

  const [wanted, by] = [useDeferredValue(find.trim()), useDeferredValue(replace.trim())];
  /** In a large project the list comes a moment later than the letters. */
  const behind = wanted !== find.trim() || by !== replace.trim();
  const found = useMemo(() => writtenPlaces(project, wanted, transcripts, by), [project, wanted, transcripts, by]);
  const { name, id: openId } = project.sequences[project.activeSequenceId]!;
  const places = useMemo(() => (scope === 'all' ? found : found.filter((p) => p.sequenceId === openId)), [found, scope, openId]);
  const groups = useMemo(() => groupsOf(project, places), [project, places]);
  /** Those without a tick, as long as the same words are looked for. */
  const [left, setLeft] = useState({ of: '', ids: NONE });
  const off = left.of === wanted ? left.ids : NONE;
  /** A name that was misheard is written in the transcript, where nothing else is. */
  const canBeName = !!by && /\p{L}/u.test(wanted);
  const heard = canBeName && misheard === wanted;
  const isFixed = (p: WrittenPlace): boolean => !!p.fixed && !(heard && p.fixed === 'said');
  const free = places.filter((p) => !p.fixed);
  const chosen = free.filter((p) => !off.has(p.id));
  const count = chosen.length + (heard ? places.filter((p) => p.fixed === 'said').length : 0);
  const fixed = new Set(places.filter(isFixed).map((p) => p.fixed!));

  const flip = (ids: readonly string[], on: boolean) => {
    const next = new Set(off);
    for (const one of ids) if (on) next.delete(one); else next.add(one);
    setLeft({ of: wanted, ids: next });
  };
  const write = () => {
    try {
      const all = scope === 'all' && chosen.length === free.length;
      const { notes } = run('replace_words', { find: wanted, replace: by, everywhere: true, ...(all ? {} : { only: chosen.map((p) => p.id) }), remember: heard }, { strict: true });
      setMisheard('');
      toast(`${by ? `Written as "${unstarred(by)}"` : `"${wanted}" is gone`} in ${plural(count, 'place')}.`, { tone: 'ok', ...(notes.length ? { detail: notes.join(' ') } : {}), action: { label: 'Undo', run: undo } });
    } catch (error) {
      showError(error);
    }
  };
  /** Only what the list shows is written, so it waits for that. */
  const ask = () => { if (!behind) write(); else if (!by === !replace.trim()) setAsked(true); };
  useEffect(() => {
    if (!asked || behind) return;
    setAsked(false);
    if (count) write();
  }, [asked, behind]);
  const type = (typed: { find: string } | { replace: string }) => {
    setAsked(false);
    useWording.setState(typed);
  };
  const press = (next: () => void) => (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    next();
  };

  return (
    <Dialog
      open onClose={closeWording} title="Find and replace" width={760}
      about="In titles, captions, covers and posts of every video, and in the product, hooks and scripts behind them."
      footer={(
        <>
          {places.length > 0 && <span className={css.sum}>{count < places.length ? `${count} of ${plural(places.length, 'place')}` : plural(count, 'place')}</span>}
          {by || !count
            ? <Button variant="primary" busy={asked} disabled={!by || !count} onClick={ask}>Replace{count > 0 && ` in ${plural(count, 'place')}`}</Button>
            : <Button busy={asked} onClick={ask}>Take {wanted.length > 24 ? 'the words' : `"${wanted}"`} out of {plural(count, 'place')}</Button>}
        </>
      )}
    >
      <div className={css.fields}>
        <label htmlFor={`${id}-find`}>Find</label>
        <label htmlFor={`${id}-by`}>Replace with</label>
        <Input id={`${id}-find`} autoFocus value={find} maxLength={200} spellCheck={false} placeholder="A price, a name, a sentence" onFocus={(e) => e.target.select()} onChange={(e) => type({ find: e.target.value })} onKeyDown={press(() => second.current?.focus())} />
        <Input id={`${id}-by`} ref={second} value={replace} maxLength={200} placeholder="What it says from now on" onChange={(e) => type({ replace: e.target.value })} onKeyDown={press(() => { if (replace.trim() && (behind || count)) ask(); })} />
      </div>
      <div className={css.ways}>
        <Segmented label="Where to look" value={scope} onChange={setScope} options={[{ value: 'all', label: 'Whole project' }, { value: 'open', label: 'This timeline', title: `Only "${name}"` }]} />
        {canBeName && <Toggle checked={heard} onChange={(on) => setMisheard(on ? wanted : '')} label="It was only misheard" about="Corrects the transcripts too, and every new one." />}
      </div>
      <div className={css.list}>
        {groups.map((group) => <Group key={`${group.id} ${wanted}`} group={group} open={group.sequenceId === openId} find={wanted} by={by} off={off} isFixed={isFixed} onFlip={flip} />)}
        {[...fixed].map((why) => {
          const { icon: Icon, why: text } = STAYS[why];
          return <p key={why}><Icon size={13} />{text}</p>;
        })}
        {!places.length && (!wanted
          ? <Empty icon={<TextSearch size={20} />} title="What has changed?">Type a price, a name or a sentence. Every place that says it is listed here before anything is changed.</Empty>
          : by && writtenPlaces(project, wanted, transcripts).length
            ? <Empty icon={<Check size={20} />} title={`"${unstarred(by)}" is written everywhere.`}>Nothing is left to change.</Empty>
            : <Empty icon={<SearchX size={20} />} title={`"${wanted}" is not written ${scope === 'all' ? 'anywhere in this project' : `in "${name}"`}.`} actions={scope === 'open' && found.length > 0 && <Button size="sm" onClick={() => setScope('all')}>Show {plural(found.length, 'place')} elsewhere</Button>}>Whole words and whole numbers count: "$12" is not found in "$12.90".</Empty>)}
      </div>
    </Dialog>
  );
}

interface GroupProps {
  group: PlaceGroup;
  /** It is the timeline that is open. */
  open: boolean;
  find: string;
  by: string;
  off: ReadonlySet<string>;
  isFixed: (place: WrittenPlace) => boolean;
  onFlip: (ids: readonly string[], on: boolean) => void;
}

function Group({ group: { title, places }, open, find, by, off, isFixed, onFlip }: GroupProps) {
  const [all, setAll] = useState(false);
  const free = places.filter((p) => !p.fixed).map((p) => p.id);
  const on = free.filter((one) => !off.has(one)).length;
  const shown = all || places.length <= MOST + 5 ? places : places.slice(0, MOST);
  return (
    <section>
      <header>
        <input type="checkbox" disabled={!free.length} checked={!!free.length && on === free.length} ref={(box) => { if (box) box.indeterminate = on > 0 && on < free.length; }} aria-label={`Everything in ${title}`} onChange={() => onFlip(free, on < free.length)} />
        <h3>{title}</h3>
        {open && <Tag>Open</Tag>}
        <small>{plural(places.length, 'place')}</small>
      </header>
      <ul>
        {shown.map((place) => {
          const { id, fixed, text, at } = place;
          const stays = isFixed(place);
          const ticked = !stays && !off.has(id);
          const what = whatIs(place);
          const Icon = fixed && STAYS[fixed].icon;
          return (
            <li key={id} data-off={!ticked || undefined}>
              {Icon ? <i title={stays ? STAYS[fixed!].why : 'Corrected in the transcript'}><Icon size={13} /></i> : <input type="checkbox" checked={ticked} aria-label={`${what}: ${text}`} onChange={() => onFlip([id], !ticked)} />}
              <button type="button" title={`${text}\nGo there`} onClick={() => goToPlace(place)}>
                <small>{what}</small>
                <span>
                  {shownAs(text, find, by).map((piece, i) => <Fragment key={i}>{i % 2 ? by && ticked ? <><del>{piece}</del> <ins>{unstarred(by)}</ins></> : <mark>{piece}</mark> : piece}</Fragment>)}
                </span>
                {at !== undefined && <time>{clock(at)}</time>}
                <ArrowRight size={12} />
              </button>
            </li>
          );
        })}
      </ul>
      {shown.length < places.length && <Button size="sm" variant="ghost" onClick={() => setAll(true)}>Show the other {places.length - shown.length}</Button>}
    </section>
  );
}
