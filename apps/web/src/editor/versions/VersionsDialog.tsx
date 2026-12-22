import { openingEnd, versionsOf, type Project, type Sequence, type Version } from '@cutroom/core';
import { Check, ChevronRight, TriangleAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { create } from 'zustand';
import { shortNames } from '../../lib/names';
import { useProject } from '../../state/project';
import { Button, Dialog } from '../../ui';
import { countOf, markOpenings, outcomeOf, update } from './update';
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

const GROUPS: { title: string; about: string; of: (v: Version) => boolean }[] = [
  { title: 'Other openings', about: 'Each keeps its own opening. Everything after it is replaced.', of: (v) => v.part === 'body' },
  { title: 'Other shapes', about: 'Made again from this one. What was changed only there is lost.', of: (v) => v.part === 'all' && !v.seq.row },
  { title: 'Filled from the table', about: 'Filled in again, each with its own row. What was changed only there is lost.', of: (v) => v.part === 'all' && !!v.seq.row },
];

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
  const marked = versions.filter((v) => v.part && v.expected !== changed.has(v.seq.id));
  const chosen = marked.filter((v) => !outcomeOf(project, from, v).problem);
  const main = versions.filter((v) => v.expected || (v.part && changed.has(v.seq.id)));
  const rest = versions.filter((v) => !main.includes(v));
  const bare = [from, ...versions.filter((v) => v.related).map((v) => v.seq)].filter((s) => !openingEnd(s) && s.tracks.some((t) => t.role === 'main' && t.clips.length));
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
  const row = (v: Version) => <Row key={v.seq.id} project={project} from={from} version={v} name={names.get(v.seq.id) ?? v.seq.name} on={marked.includes(v)} longest={longest} onToggle={() => toggle(v)} />;
  return (
    <Dialog
      open onClose={cancel} width={720} title="Update the others" about={<>What is in "{from.name}" goes into the ones marked here.</>}
      footer={<>{work && <span className={css.wait}>Finding people in the shots, so that they stay in the picture.</span>}<Button onClick={cancel}>Cancel</Button><Button variant="primary" busy={!!work} disabled={!chosen.length} onClick={() => void go()}>{chosen.length ? `Update ${countOf(chosen.map((v) => v.seq))}` : 'Mark at least one'}</Button></>}
    >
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
        return (
          <section key={title} className={css.group} aria-label={title}>
            <header>
              <h3>{title} <small>{on.length === list.length ? list.length : `${on.length} of ${list.length}`}</small></h3>
              {list.length > 2 && <button type="button" onClick={() => setChanged((c) => (on.length === list.length ? on : list.filter((v) => !on.includes(v))).reduce((ids, v) => toggled(ids, v.seq.id), c))}>{on.length === list.length ? 'Mark none' : 'Mark all'}</button>}
              <p>{about}</p>
            </header>
            <ul>{list.map(row)}</ul>
          </section>
        );
      })}
      {!main.length && !bare.length && <p className={css.none}>Nothing else was made from this one yet. Copies in another shape, other openings of the same script and copies filled from a table show up here.</p>}
      {rest.length > 0 && (
        <section className={css.rest}>
          <button type="button" aria-expanded={all} onClick={() => setAll(!all)}><ChevronRight size={13} />{rest.length === 1 ? 'One other stays as it is' : `${rest.length} others stay as they are`}</button>
          {all && <ul>{rest.map((v) => (v.part ? row(v) : <li key={v.seq.id} className={css.still}><b title={v.seq.name}>{names.get(v.seq.id) ?? v.seq.name}</b><span>{v.reason}</span></li>))}</ul>}
        </section>
      )}
    </Dialog>
  );
}

const seconds = (n: number): string => `${n.toFixed(1)} s`;

function Row({ project, from, version, name, on, longest, onToggle }: { project: Project; from: Sequence; version: Version; name: string; on: boolean; longest: number; onToggle: () => void }) {
  const { kept, seconds: whole, notes, problem } = outcomeOf(project, from, version);
  const hook = project.ad.hooks.find((h) => h.id === version.seq.variant?.hookId)?.verbal;
  return (
    <li className={css.row}>
      <button type="button" role="checkbox" aria-checked={on && !problem} aria-label={version.seq.name} disabled={!!problem} onClick={onToggle}>
        <i>{on && !problem && <Check size={11} strokeWidth={3} />}</i>
        <span title={version.seq.name}><b>{name}</b>{hook && <small>{hook}</small>}</span>
        <em style={{ width: `${(whole / longest) * 100}%` }}>{kept > 0 && <u style={{ width: `${(kept / whole) * 100}%` }} />}</em>
        <small>{problem ? 'Cannot be updated' : kept ? `${seconds(kept)} stay, ${seconds(whole - kept)} new` : `${seconds(whole)}, all new`}</small>
      </button>
      {(problem ? [problem] : on ? notes : []).map((note) => <p key={note}><TriangleAlert size={12} />{note}</p>)}
    </li>
  );
}
