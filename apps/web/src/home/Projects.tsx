/** Every project on this computer: by client, and found by its name or by what is said, written and shown in it. */
import { online } from '../lib/place';
import type { Client, Found, ProjectFound, ProjectKind, ProjectSummary } from '@cutroom/core';
import { Archive, ArchiveRestore, ChevronRight, Copy, MoreHorizontal, Pencil, SquarePlay, Trash2, UserPlus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { belongsEntry, ClientDot, openClientWindow, putAway, putClientAway } from '../clients';
import { api } from '../lib/api';
import { ago, plural } from '../lib/format';
import { FIRST_MODE, go, projectPath } from '../lib/router';
import { OpenButton } from '../pack/OpenButton';
import { versionEntries } from '../shelf';
import { showError, toast } from '../state/app';
import { forgetSteps } from '../state/steps';
import { Button, Dialog, IconButton, Input, Menu, Spinner, type MenuEntry } from '../ui';
import css from './home.module.css';
import { byClient, hits, sorted, type Group, type Hit, type Shown } from './lists';
import { show } from './shown';

export const KIND: Record<ProjectKind, string> = { ad: 'Ads', clip: 'Clips', edit: 'Edit' };
const WHERE: Record<Found['where'], string> = { video: 'Video', file: 'File', title: 'On screen', said: 'Said', product: 'Product', idea: 'Idea', moment: 'Moment', post: 'Post', note: 'Note' };
/** Fewer than this are seen at a glance. */
const WORTH_FINDING = 3;
/** One line of a group on a wide page. */
const IN_GROUP = 5;

/** Looks through everything in the projects, a moment after the last letter. */
function useInside(query: string): { inside: ProjectFound[]; looking: boolean } {
  const [answer, setAnswer] = useState<{ to: string; found: ProjectFound[] }>({ to: '', found: [] });
  const words = query.trim();
  const worth = words.length > 1;
  useEffect(() => {
    if (!worth) return;
    const abort = new AbortController();
    const later = setTimeout(() => api.findProjects(words, abort.signal).then((found) => setAnswer({ to: words, found }), (error: unknown) => {
      if (abort.signal.aborted) return;
      setAnswer({ to: words, found: [] });
      showError(error);
    }), 220);
    return () => {
      clearTimeout(later);
      abort.abort();
    };
  }, [words, worth]);
  const current = answer.to === words;
  return { inside: current ? answer.found : [], looking: worth && !current };
}

interface ProjectsProps {
  projects: ProjectSummary[];
  clients: Client[];
  of: Shown;
  /** The one whose projects are shown. */
  client: Client | null;
  onChange: () => void;
}
export function Projects({ projects, clients, of, client, onChange }: ProjectsProps) {
  const [query, setQuery] = useState('');
  const [deleting, setDeleting] = useState<ProjectSummary | null>(null);
  const { here, away } = useMemo(() => sorted(projects, clients, of), [projects, clients, of]);
  const { inside, looking } = useInside(query);
  const found = useMemo(() => (query.trim() ? hits(projects, clients, query, inside) : []), [projects, clients, query, inside]);
  const [ours, others] = [found.filter(({ project }) => of === 'all' || (project.clientId ?? 'none') === of), found.filter(({ project }) => of !== 'all' && (project.clientId ?? 'none') !== of)];
  const gone = of === 'all' ? clients.filter((c) => c.away) : [];
  const nameOf = (id: string | undefined) => clients.find((c) => c.id === id) ?? null;
  const entries = (p: ProjectSummary) => (): MenuEntry[] => [
    { label: 'Rename…', icon: <Pencil size={14} />, run: () => openClientWindow({ type: 'rename', project: p }) },
    belongsEntry(p),
    { label: 'Duplicate', icon: <Copy size={14} />, run: () => void api.duplicateProject(p.id).then(onChange, showError) },
    ...versionEntries(p),
    'line',
    { label: p.away ? 'Take back' : 'Put away', icon: p.away ? <ArchiveRestore size={14} /> : <Archive size={14} />, run: () => putAway(p, !p.away) },
    { label: 'Delete', icon: <Trash2 size={14} />, tone: 'danger', run: () => setDeleting(p) },
  ];
  const card = (p: ProjectSummary, more: Partial<Pick<CardProps, 'found' | 'client'>> = {}) => <Card key={p.id} project={p} entries={entries(p)} {...more} />;
  const grid = (list: ProjectSummary[]) => <ul className={css.grid}>{list.map((p) => card(p))}</ul>;

  return (
    <section className={css.recent}>
      <div className={css.recentHead}>
        <h2>{client ? `Projects for ${client.name}` : of === 'none' ? 'Projects without a client' : 'Your projects'}</h2>
        {projects.length >= WORTH_FINDING && <Input type="search" placeholder="Name, or words in the video" aria-label="Find a project by its name or by what is in it" value={query} onChange={(e) => setQuery(e.target.value)} />}
        {!clients.length && <Button variant="ghost" icon={<UserPlus size={14} />} title="Keeps the projects, brand kits and products of the people you work for apart" onClick={() => openClientWindow({ type: 'client', done: (made) => show(made.id) })}>Add a client</Button>}
        <OpenButton clientId={client?.id} />
      </div>
      {query.trim() ? (
        <Results hits={ours} others={others} looking={looking} query={query.trim()} whose={client?.name ?? (of === 'none' ? 'nobody in particular' : null)} draw={(hit) => card(hit.project, { found: hit.found, client: of === 'all' ? nameOf(hit.project.clientId) : null })} />
      ) : !projects.length ? <p className={css.none}>Nothing here yet. {online ? 'Your projects show up here, on every computer where you sign in.' : 'Your projects stay on this computer and show up here.'}</p>
        : !here.length ? <p className={css.none}>{of === 'all' ? 'Every project is put away.' : `Nothing here yet. Start something above${of === 'none' ? '' : `, or give ${client?.name ?? 'this client'} a project you have: "Belongs to" in its menu`}.`}</p>
          : of === 'all' && clients.length ? byClient(here, clients).map((group) => <OfClient key={group.client?.id ?? ''} {...group} draw={grid} />) : grid(here)}
      {!query.trim() && (away.length > 0 || gone.length > 0) && <Away projects={away} clients={gone} counts={projects} draw={grid} />}
      <Delete project={deleting} onClose={() => setDeleting(null)} onDone={onChange} />
    </section>
  );
}

interface CardProps {
  project: ProjectSummary;
  entries: () => MenuEntry[];
  found?: Hit['found'];
  client?: Client | null;
}
function Card({ project: p, entries, found = [], client }: CardProps) {
  return (
    <li>
      <button type="button" className={css.card} title={p.name} onClick={() => go(projectPath(p.id, FIRST_MODE[p.kind]))}>
        <span className={css.poster} style={p.posterUrl ? { backgroundImage: `url("${p.posterUrl}")` } : undefined}>
          {!p.posterUrl && <SquarePlay size={22} />}
          <em>{KIND[p.kind]}</em>
        </span>
        <strong>{p.name}</strong>
        <small>{p.away ? 'Put away · ' : ''}{ago(p.updatedAt)} · {plural(p.sequenceCount, 'video')} · {plural(p.assetCount, 'file')}</small>
        {client && <small className={css.whose}><ClientDot client={client} /> {client.name}</small>}
        {found.map(({ where, text }, i) => <small key={i} className={css.found}><b>{WHERE[where]}</b> {text}</small>)}
      </button>
      <span className={css.more}><Menu align="end" trigger={<IconButton size="sm" variant="secondary" label={`More for ${p.name}`} icon={<MoreHorizontal size={14} />} />} entries={entries} /></span>
    </li>
  );
}

function OfClient({ client, projects, draw }: Group & { draw: (projects: ProjectSummary[]) => React.ReactNode }) {
  const [all, setAll] = useState(false);
  return (
    <div className={css.group}>
      <h3>
        {client ? <button type="button" title={`Only ${client.name}`} onClick={() => show(client.id)}><ClientDot client={client} /> <span>{client.name}</span> <ChevronRight size={14} /></button> : <span>No client</span>}
        <small>{plural(projects.length, 'project')}</small>
        {projects.length > IN_GROUP && <Button size="sm" variant="ghost" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${projects.length}`}</Button>}
      </h3>
      {draw(all ? projects : projects.slice(0, IN_GROUP))}
    </div>
  );
}

interface ResultsProps {
  hits: Hit[];
  /** Those of other clients than the one that is shown. */
  others: Hit[];
  looking: boolean;
  query: string;
  whose: string | null;
  draw: (hit: Hit) => React.ReactNode;
}
function Results({ hits: list, others, looking, query, whose, draw }: ResultsProps) {
  return (
    <>
      {list.length > 0 && <ul className={css.grid}>{list.map(draw)}</ul>}
      <p className={css.none} role="status">
        {looking ? <><Spinner size={13} /> Looking through what is said and written in the videos</> : !list.length ? `Nothing${whose ? ` for ${whose}` : ''} is called "${query}" or has it said, written or filed in it.` : null}
        {!looking && others.length > 0 && <Button size="sm" variant="ghost" onClick={() => show('all')}>Show {plural(others.length, 'project')} of others</Button>}
      </p>
    </>
  );
}

function Away({ projects, clients, counts, draw }: { projects: ProjectSummary[]; clients: Client[]; counts: ProjectSummary[]; draw: (projects: ProjectSummary[]) => React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={css.away}>
      <Button variant="ghost" icon={<Archive size={14} />} aria-expanded={open} onClick={() => setOpen(!open)}>Put away: {[projects.length && plural(projects.length, 'project'), clients.length && plural(clients.length, 'client')].filter(Boolean).join(' and ')}</Button>
      {open && clients.length > 0 && (
        <ul className={css.gone}>
          {clients.map((client) => (
            <li key={client.id}>
              <button type="button" title={`Show what there is for ${client.name}`} onClick={() => show(client.id)}><ClientDot client={client} /> <span>{client.name}</span> <small>{plural(counts.filter((p) => p.clientId === client.id).length, 'project')}</small></button>
              <Button size="sm" onClick={() => putClientAway(client, false)}>Take back</Button>
            </li>
          ))}
        </ul>
      )}
      {open && projects.length > 0 && draw(projects)}
    </div>
  );
}

function Delete({ project, onClose, onDone }: { project: ProjectSummary | null; onClose: () => void; onDone: () => void }) {
  const remove = ({ id, name }: ProjectSummary) => {
    onClose();
    api.deleteProject(id).then(() => {
      void forgetSteps(id).catch(() => {});
      toast(`"${name}" was deleted.`);
    }, showError).finally(onDone);
  };
  return (
    <Dialog open={project !== null} onClose={onClose} title={`Delete "${project?.name}"?`} footer={<><Button onClick={onClose}>Keep it</Button><Button variant="danger" onClick={() => remove(project!)}>Delete project</Button></>}>
      <p>This removes the project, its {plural(project?.assetCount ?? 0, 'file')} and its exports {online ? 'from your Cutroom' : 'from this computer'}. Files you linked instead of copying stay where they are. To get it out of sight without losing it, put it away instead.</p>
    </Dialog>
  );
}
