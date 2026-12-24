import { aspectOf, exactFps, holdsWork, keepsPlaces, openingEnd, originalShape, sequenceDuration, versionsOf, type Project, type Sequence, type Version } from '@cutroom/core';
import { Check, ChevronRight, TriangleAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { create } from 'zustand';
import { Working } from '../../kit';
import { plural } from '../../lib/format';
import { shortNames } from '../../lib/names';
import { useProject } from '../../state/project';
import { usePoster } from '../../studios/ads/media/posters';
import { Button, Dialog, Tag } from '../../ui';
import { countOf, holds, markOpenings, outcomeOf, takenAnyway, update } from './update';
import css from './versions.module.css';

const useVersions = create<{ fromId: string | null }>(() => ({ fromId: null }));

/** Asks which of the others take over what was changed in this one. */
export const openVersions = (fromId: string): void => useVersions.setState({ fromId });
const close = () => useVersions.setState({ fromId: null });

export function VersionsHost() {
  const fromId = useVersions((s) => s.fromId);
  const from = useProject((p) => (fromId ? p.sequences[fromId] : undefined));
  return from ? <VersionsDialog key={from.id} from={from} /> : null;
}

const toggled = (ids: Set<string>, id: string): Set<string> => {
  const next = new Set(ids);
  if (!next.delete(id)) next.add(id);
  return next;
};

const STAYS = 'What you have moved, resized or hidden there stays like that. Other changes made only there are lost.';
const GROUPS: { title: string; about: (from: Sequence, list: readonly Version[]) => string; of: (v: Version) => boolean }[] = [
  {
    title: 'Other openings', of: (v) => v.part === 'body',
    about: (from, list) => `Each keeps its own opening. Everything after it is replaced${list.some((v) => keepsPlaces(from, v.seq)) ? ', but in another shape what you have moved, resized or hidden there stays like that' : ''}.`,
  },
  { title: 'Other shapes', about: () => `Made again from this one. ${STAYS}`, of: (v) => v.part === 'all' && !v.seq.row },
  { title: 'Filled from the table', about: () => `Filled in again, each with its own row. ${STAYS}`, of: (v) => v.part === 'all' && !!v.seq.row },
];

function whyLeft(from: Sequence, left: readonly Version[]): string {
  const them = left.length > 1 ? 'them' : 'it';
  return `${left.length} not marked: ${left.every((v) => holds(from, v)) ? `there is work of your own in ${them}, which would be replaced.` : `there may be work of your own in ${them}, from before the app noted that. Look at ${them} first.`}`;
}

function VersionsDialog({ from }: { from: Sequence }) {
  const project = useProject((p) => p);
  const versions = useMemo(() => versionsOf(project, from), [project, from]);
  const names = useMemo(() => {
    const seqs = [from, ...versions.filter((v) => v.related).map((v) => v.seq)];
    return new Map(shortNames(seqs.map((s) => s.name)).map((name, i) => [seqs[i]!.id, name]));
  }, [versions, from]);
  /** Those the person decided otherwise about. */
  const [changed, setChanged] = useState<Set<string>>(new Set());
  const [all, setAll] = useState(false);
  /** Set while people are being found in the shots, which takes as long as it takes. */
  const [work, setWork] = useState<AbortController | null>(null);
  const marked = versions.filter((v) => v.part && takenAnyway(from, v) !== changed.has(v.seq.id));
  const chosen = marked.filter((v) => !outcomeOf(project, from, v).problem);
  const main = versions.filter((v) => v.expected || (v.part && changed.has(v.seq.id)));
  const rest = versions.filter((v) => !main.includes(v));
  const bare = [from, ...versions.filter((v) => v.related).map((v) => v.seq)].filter((s) => !openingEnd(s) && s.tracks.some((t) => t.role === 'main' && t.clips.length));
  const original = originalShape(project, from);
  const longest = Math.max(1, ...main.map((v) => outcomeOf(project, from, v).seconds));
  const toggle = (v: Version) => setChanged(toggled(changed, v.seq.id));
  const go = async () => {
    const control = new AbortController();
    setWork(control);
    if (await update(from.id, chosen, control.signal)) close();
    else setWork(null);
  };
  const cancel = () => {
    work?.abort();
    close();
  };
  const nameOf = (seq: Sequence) => names.get(seq.id) ?? seq.name;
  const row = (v: Version) => <Row key={v.seq.id} project={project} from={from} version={v} name={nameOf(v.seq)} on={marked.includes(v)} longest={longest} onToggle={() => toggle(v)} />;
  return (
    <Dialog
      open onClose={cancel} width={860} title="Update the others" about="What is in the one on the left goes into the ones marked on the right."
      footer={<>{work && <div className={css.wait}><Working label="Finding people in the shots, so that they stay in the picture" signal={work.signal} onStop={() => work.abort()} /></div>}<Button onClick={cancel}>Cancel</Button><Button variant="primary" busy={!!work} disabled={!chosen.length} onClick={() => void go()}>{chosen.length ? `Update ${countOf(chosen.map((v) => v.seq))}` : 'Mark at least one'}</Button></>}
    >
      <div className={css.window}>
        <figure className={css.from}>
          <Picture seq={from} />
          <figcaption><b>{nameOf(from)}</b><span>{seconds(sequenceDuration(from) / exactFps(from.fps))}</span></figcaption>
        </figure>
        <div>
          {original && (
            <div className={css.notice}>
              <p><b>This is the {aspectOf(from.width, from.height)} version of "{nameOf(original)}".</b> What all shapes should have is changed there. From here it goes into the others of this shape.</p>
              <Button size="sm" onClick={() => openVersions(original.id)}>Start from that one</Button>
            </div>
          )}
          {bare.length > 0 && (bare.includes(from) || !main.length) && (
            <div className={css.notice}>
              <p><b>Where does the opening end?</b> Only what comes after it can go into the others. Take the first clip of each, or select the clips it is made of and choose Hook under "Part of the story" in their menu.</p>
              <Button size="sm" onClick={() => markOpenings(bare)}>Take the first clip</Button>
            </div>
          )}
          {GROUPS.map(({ title, about, of }) => {
            const list = main.filter(of);
            if (!list.length) return null;
            const on = list.filter((v) => marked.includes(v));
            const left = list.filter((v) => !on.includes(v) && holds(from, v) !== false);
            return (
              <section key={title} className={css.group} aria-label={title}>
                <header>
                  <h3>{title} <small>{on.length === list.length ? list.length : `${on.length} of ${list.length}`}</small></h3>
                  {list.length > 2 && <button type="button" onClick={() => setChanged((c) => (on.length === list.length ? on : list.filter((v) => !on.includes(v))).reduce((ids, v) => toggled(ids, v.seq.id), c))}>{on.length === list.length ? 'Mark none' : 'Mark all'}</button>}
                  <p>{about(from, list)}</p>
                  {left.length > 0 && <p className={css.left}>{whyLeft(from, left)}</p>}
                </header>
                <ul>{list.map(row)}</ul>
              </section>
            );
          })}
          {main.length > 0 && main.every((v) => v.step === 'same') && <p className={css.none}>They all have the last changes of this one already.</p>}
          {!main.length && !bare.length && <p className={css.none}>Nothing else was made from this one yet. Copies in another shape, other openings of the same script and copies filled from a table show up here.</p>}
          {rest.length > 0 && (
            <section className={css.rest}>
              <button type="button" aria-expanded={all} onClick={() => setAll(!all)}><ChevronRight size={13} />{rest.length === 1 ? 'One other stays as it is' : `${rest.length} others stay as they are`}</button>
              {all && <ul>{rest.map((v) => (v.part ? row(v) : <li key={v.seq.id} className={css.still}><b title={v.seq.name}>{nameOf(v.seq)}</b><span>{v.reason}</span></li>))}</ul>}
            </section>
          )}
        </div>
      </div>
    </Dialog>
  );
}

const seconds = (n: number): string => `${n.toFixed(1)} s`;

function Picture({ seq }: { seq: Sequence }) {
  const poster = usePoster(seq.id, seq.tracks);
  return <span className={css.picture}><span data-wide={seq.width > seq.height || undefined} style={{ aspectRatio: `${seq.width} / ${seq.height}` }}>{poster && <img src={poster} alt="" />}</span></span>;
}

function Row({ project, from, version, name, on, longest, onToggle }: { project: Project; from: Sequence; version: Version; name: string; on: boolean; longest: number; onToggle: () => void }) {
  const { kept, places, seconds: whole, notes, problem } = outcomeOf(project, from, version);
  const work = holds(from, version);
  const hook = project.ad.hooks.find((h) => h.id === version.seq.variant?.hookId)?.verbal;
  return (
    <li className={css.row}>
      <button type="button" role="checkbox" aria-checked={on && !problem} aria-label={version.seq.name} disabled={!!problem} onClick={onToggle}>
        <i>{on && !problem && <Check size={11} strokeWidth={3} />}</i>
        <Picture seq={version.seq} />
        <span className={css.name} title={version.seq.name}><b>{name}</b>{hook && <small>{hook}</small>}</span>
        {work ? <Tag tone="warn" title="There is work of your own in it, which an update replaces">Edited</Tag> : version.step === 'same' && <Tag title="It has everything already that is in this one">Up to date</Tag>}
        <span className={css.outcome}>
          <em style={{ width: `${(whole / longest) * 100}%` }}>{kept > 0 && <u style={{ width: `${(kept / whole) * 100}%` }} />}</em>
          <small>{problem ? 'Cannot be updated' : kept ? `${seconds(kept)} stay, ${seconds(whole - kept)} new` : `${seconds(whole)}, all new`}</small>
        </span>
      </button>
      {work && !holdsWork(from, 'all') && <button type="button" className={css.swap} onClick={() => openVersions(version.seq.id)}>Take what is in this one instead</button>}
      {on && places > 0 && <p className={css.stays}>{plural(places, 'thing')} {places > 1 ? 'stay' : 'stays'} where you have put {places > 1 ? 'them' : 'it'} there.</p>}
      {(problem ? [problem] : on ? notes : []).map((note) => <p key={note}><TriangleAlert size={12} />{note}</p>)}
    </li>
  );
}
