/** Makes one timeline for every row of a table, and shows the first ones filled in before anything is made. */
import { exactFps, fieldKey, fieldsOf, hasField, isColor, isPainted, paintOf, picturesOn, spokenValues, textsOn, type Clip, type Project, type Sequence } from '@cutroom/core';
import { Check, ChevronLeft, ChevronRight, FileSpreadsheet, ImagePlus, TriangleAlert } from 'lucide-react';
import { useDeferredValue, useMemo, useRef, useState, type ReactNode } from 'react';
import { create } from 'zustand';
import { removeBackground } from '../../ai/actions';
import { TakeTable, Thumb, useTableDrop } from '../../kit';
import { clock, list, plural } from '../../lib/format';
import { readTable, type Table } from '../../lib/table';
import { showError, toast } from '../../state/app';
import { endLive, getProject, liveEdit, run, runEdits, runTogether, useProject, type Edit } from '../../state/project';
import { importFromWeb, pickAndImport, PICTURE_TYPES, reportImport } from '../../state/uploads';
import { openExport } from '../../state/view';
import { Button, Dialog, Field, IconButton, Input, Select, Spinner, TextArea } from '../../ui';
import { bestFrame, colorColumns, columnsOf, fillRow, isAbout, matchFields, missingPictures, rowNames, uncutPictures, usualName, type Filled, type Match } from './rows';
import { columnsSeen, type Seen } from './seen';
import css from './table.module.css';
import { useStill, type Paper } from './useStill';

interface Open {
  sequenceId: string | null;
  projectId: string;
  table: Table | null;
  file: string;
  /** Counts the tables: what was chosen for one says nothing about the next. */
  nth: number;
  /** The row that the pattern shows, when its columns were put in from that. */
  shows: number | null;
  guessed: Seen['guessed'] | null;
}
const useTable = create<Open>(() => ({ sequenceId: null, projectId: '', table: null, file: '', nth: 0, shows: null, guessed: null }));

/** Asks for a table and fills this timeline from it. A table that was read stays until the project is closed. */
export function openTable(sequenceId: string): void {
  const project = getProject();
  const { id, sequences } = project;
  const seq = sequences[sequenceId];
  // The message that offers this can outlast the video it tells about.
  if (!seq) return void toast('That video is not there any more.', { detail: 'Redo brings it back.' });
  // A copy that was filled in has no fields left in its texts. Its original has.
  const original = !fieldsOf(seq, project).some((f) => f.kind === 'text') && seq.row && seq.madeFrom && sequences[seq.madeFrom] ? seq.madeFrom : sequenceId;
  run('activate_sequence', { sequenceId: original });
  useTable.setState((s) => ({ sequenceId: original, projectId: id, ...(s.projectId === id ? {} : { table: null, file: '' }) }));
}
const close = () => useTable.setState({ sequenceId: null });

function take(text: string, file: string): boolean {
  const table = readTable(text);
  if (table.rows.length) {
    const seen = putColumns(getProject().sequences[useTable.getState().sequenceId ?? ''], table);
    useTable.setState(({ nth }) => ({ table, file, nth: nth + 1, shows: seen?.row ?? null, guessed: seen?.guessed ?? null }));
  }
  else toast(table.columns.length ? 'That is only one row.' : 'There is nothing in it.', { tone: 'error', detail: 'The first row names the columns, such as Name and Price. Every row below becomes one version.' });
  return table.rows.length > 0;
}

/** Puts the columns into a pattern that has none of them yet, where it shows what one of the rows says or what the columns are called. */
function putColumns(seq: Sequence | undefined, table: Table): Seen | null {
  const project = getProject();
  if (!seq || isAbout(fieldsOf(seq, project), table.columns)) return null;
  // Its own words, also where a column of another table stands in for them.
  const lines = linesOf(project, seq).map((line) => ({ ...line, text: line.own }));
  const clips = picturesIn(project, seq);
  const ids = [...new Set(clips.map((c) => c.assetId!))];
  const { callIt, name } = project.ad.product;
  const seen = columnsSeen(lines, ids, table, project.assets, { product: lines.some((l) => l.text.includes(name)) ? name : callIt, logo: project.brand.logoAssetId });
  if (!seen) return null;
  const edits: Edit[] = [
    ...lines.flatMap((line) => (seen.texts.has(line.id) ? [line.edit(seen.texts.get(line.id)!, line.own)] : [])),
    ...[...seen.pictures].map(([id, column]): Edit => ({ name: 'set_column', input: { clipIds: clips.filter((c) => c.assetId === id).map((c) => c.id), column } })),
  ];
  return runEdits('Columns from the table', edits) ? seen : null;
}

export function TableHost() {
  const { sequenceId, table, nth } = useTable();
  const { target } = useTableDrop(take);
  const seq = useProject((p) => (sequenceId ? p.sequences[sequenceId] : undefined));
  if (!seq) return null;
  // What happens in the window rises to here, so a file may be dropped anywhere on it.
  return <div {...target}>{table ? <Fill key={nth} seq={seq} table={table} /> : <Take seq={seq} />}</div>;
}

const TITLE = 'Fill from a table';
/** At most this many timelines are made at once. */
const MOST = 60;
/** Pictures of filled rows beside each other. */
const ACROSS = 3;
/** Never the name of a column, because those have no space in front. */
const NONE = ' none';

const kindOf = (seq: Sequence): string => (seq.variant ? 'ad' : 'version');

// ---------------------------------------------------------------------------------------------------------------------
// Where the table comes from

function Take({ seq }: { seq: Sequence }) {
  const [text, setText] = useState('');
  return (
    <Dialog open onClose={close} width={620} title={TITLE} about={<>One {kindOf(seq)} for every row: a product, a price, a city. "{seq.name}" is the pattern and stays as it is.</>} footer={<><Button onClick={close}>Cancel</Button><Button variant="primary" disabled={!text.trim()} onClick={() => take(text, '')}>Use these cells</Button></>}>
      <TakeTable take={take} text={text} onText={setText} example={'Name\tPrice\tPhoto\nHalden 24\t$59\thalden-24.jpg\nHalden 28\t$79\thalden-28.jpg'}>
        <b>Drop a CSV or Excel file here</b>, or select the cells in your spreadsheet, copy them and paste them below. The first row names the columns.
      </TakeTable>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// What goes where, and what comes out

function Fill({ seq, table }: { seq: Sequence; table: Table }) {
  const { file, shows, guessed } = useTable();
  // Trying every row takes a moment, so typing does not wait for it.
  const project = useDeferredValue(useProject((p) => p));
  const [byHand, setByHand] = useState<Record<string, string>>({});
  const [name, setName] = useState('');
  const pattern = useDeferredValue(name);
  const [start, setStart] = useState(0);
  /** Rows the person decided otherwise about. */
  const [changed, setChanged] = useState<Set<number>>(new Set());
  const [page, setPage] = useState(0);
  const [look, setLook] = useState<string | null>(null);
  const [loading, setLoading] = useState<number | null>(null);

  const original = project.sequences[seq.id] ?? seq;
  const fields = useMemo(() => fieldsOf(original, project), [original, project]);
  const matches = useMemo(() => matchFields(fields, table.columns, byHand), [fields, table, byHand]);
  const open = matches.filter((m) => m.column === null);
  const ready = fields.length > 0 && !open.length;
  const usual = useMemo(() => usualName(original.name, matches, table), [original.name, matches, table]);
  const rows = useMemo(
    () => (ready ? table.rows.slice(start, start + MOST).map((cells, i) => fillRow(project, original, cells, start + i, matches, pattern.trim() || (usual ?? ''))) : []),
    [ready, project, original, table, start, matches, pattern, usual],
  );
  const missing = useMemo(() => missingPictures(project, table.rows, matches), [project, table, matches]);
  const uncut = useMemo(() => uncutPictures(project, original, table.rows, matches), [project, original, table, matches]);
  const [cutting, setCutting] = useState(false);
  const on = (row: Filled) => row.paper !== null && !row.there !== changed.has(row.index);
  const chosen = rows.filter(on);
  const possible = rows.filter((r) => r.paper);
  const drawn = chosen.length ? chosen : possible;
  const first = Math.min(page, Math.max(0, Math.ceil(drawn.length / ACROSS) - 1)) * ACROSS;
  const shown = drawn.slice(first, first + ACROSS);
  const frame = bestFrame(original, look === null ? fields : fields.filter((f) => f.name === look));
  const places = fields.filter((f) => f.clipIds.length);
  const short = new Map([...rows.map((r) => [r.index, r.name] as const), ...rowNames(original.name, possible.map((r) => r.name)).map((n, i) => [possible[i]!.index, n] as const)]);
  const kind = kindOf(seq);
  const { callIt, name: product } = project.ad.product;
  /** The product is said to be the same in every version, though the table has more to say. */
  const stays = table.columns.some((c) => !matches.some((m) => m.column === c)) ? [product, callIt].find((n) => n.trim() && linesOf(project, original).some((l) => l.text.includes(n.trim()))) : undefined;

  const load = async () => {
    setLoading(0);
    const results = await Promise.allSettled(missing.addresses.slice(0, MOST).map(async (url) => {
      await importFromWeb({ url }, { role: 'product' });
      setLoading((n) => (n ?? 0) + 1);
    }));
    setLoading(null);
    const failed = results.filter((r) => r.status === 'rejected');
    if (failed.length) showError(failed[0]!.reason, `${plural(failed.length, 'picture')} could not be loaded.`);
  };
  const cutOut = async () => {
    setCutting(true);
    try {
      // One after the other. Whoever says no to the price of one means all of them.
      for (const { id } of uncut) if (!(await removeBackground(id))) break;
    } catch (error) {
      showError(error, 'That could not be cut out.');
    }
    setCutting(false);
  };
  const make = () => {
    const called = name.trim() || usual;
    let ids: string[] = [];
    const done = runTogether('Fill from a table', (how) => {
      const { output } = run('fill_table', { sequenceId: seq.id, rows: chosen.map((r) => table.rows[r.index]!), columns: columnsOf(matches), ...(called ? { name: called } : {}) }, how);
      ids = output.sequences.map((s) => s.sequenceId);
    });
    if (!done) return;
    close();
    toast(`${plural(ids.length, kind)} made from the table.`, { tone: 'ok', life: 14000, detail: `Look at them before they go out. When you change "${seq.name}", they can be updated from it.`, action: { label: 'Export them', run: () => openExport(ids) } });
  };

  const left = rows.length - chosen.length;
  const reason = !fields.length ? 'Nothing changes yet' : open.length ? `Choose a column for {${open[0]!.field.name}}` : !chosen.length ? 'Mark a row' : null;
  return (
    <Dialog
      open onClose={close} width={1060} title={TITLE} about={<>One {kind} for every row. "{seq.name}" is the pattern and stays as it is.</>}
      footer={<>{left > 0 && <span className={css.left}>{plural(left, 'row')} left out</span>}<Button title="The columns stay where you put them" onClick={close}>Close</Button><Button variant="primary" disabled={!!reason || loading !== null} onClick={make}>{reason ?? `Make ${plural(chosen.length, kind)}`}</Button></>}
    >
      <div className={css.fill}>
        <div className={css.setup}>
          <div className={css.source}>
            <FileSpreadsheet size={15} />
            <p><b>{file || 'Pasted cells'}</b><small>{plural(table.rows.length, 'row')}, {plural(table.columns.length, 'column')}</small></p>
            <Button size="sm" onClick={() => useTable.setState({ table: null, file: '' })}>Other table</Button>
          </div>
          {shows !== null && fields.length > 0 && <p className={css.shows}>"{seq.name}" shows row {shows + 1}, so its columns are in place already. Change what is wrong.</p>}
          {guessed && fields.some((f) => f.name === guessed.column) && <p className={css.shows}>"{guessed.value}" in "{guessed.text.replace(/\s+/g, ' ').slice(0, 80)}" became the column {guessed.column}. If it is another amount, write it there again.</p>}
          <Columns matches={matches} columns={table.columns} onChoose={(field, column) => setByHand({ ...byHand, [fieldKey(field)]: column })} />
          <Texts seq={seq} columns={table.columns} stays={fields.length ? stays : undefined} onLook={setLook} />
          <Pictures seq={seq} columns={table.columns} matches={matches} onLook={setLook} />
          <Colors seq={seq} columns={colorColumns(table.columns, table.rows)} matches={matches} onLook={setLook} />
          <Field label={`Name of each ${kind}`} hint="A column in curly brackets is filled in here too.">{(id) => <Input id={id} value={name} maxLength={200} placeholder={usual ?? `${seq.name} · {${(fields.find((f) => f.kind === 'text') ?? fields[0])?.name ?? 'Name'}}`} onChange={(e) => setName(e.target.value)} />}</Field>
        </div>
        <div className={css.out}>
          {missing.files.length > 0 && <Notice action={<Button size="sm" icon={<ImagePlus size={13} />} onClick={() => void pickAndImport({ role: 'product', accept: `${PICTURE_TYPES},video/*` }).catch(reportImport)}>Add</Button>}><b>{plural(missing.files.length, 'picture')} not in the library:</b> {missing.files.slice(0, 3).join(', ')}{missing.files.length > 3 ? ` and ${missing.files.length - 3} more` : ''}.</Notice>}
          {missing.addresses.length > 0 && <Notice action={<Button size="sm" busy={loading !== null} onClick={() => void load()}>{loading === null ? 'Load' : `${loading} of ${Math.min(MOST, missing.addresses.length)}`}</Button>}><b>{plural(missing.addresses.length, 'picture is', 'pictures are')} on the web.</b> Load {missing.addresses.length === 1 ? 'it' : 'them'} into the library first.</Notice>}
          {uncut.length > 0 && <Notice action={<Button size="sm" busy={cutting} disabled={cutting} onClick={() => void cutOut()}>Cut out</Button>}><b>{plural(uncut.length, 'picture still has its', 'pictures still have their')} background,</b> and the one in "{seq.name}" has none: {list(uncut.slice(0, 4).map((a) => a.name))}{uncut.length > 4 ? ` and ${uncut.length - 4} more` : ''}.</Notice>}
          {!ready ? (
            <p className={css.none}>{open.length ? `Choose a column for {${open[0]!.field.name}} on the left to see the rows filled in.` : 'Click into a text on the left and choose a column for it, or choose one for a picture. The first rows show up here.'}</p>
          ) : (
            <>
              <header>
                <h3>Filled in</h3>
                {places.length > 1 && <div className={css.places}>{places.map((f) => <button key={`${f.kind} ${f.name}`} type="button" aria-pressed={look === f.name} title="Show the moment it is on screen" onClick={() => setLook(look === f.name ? null : f.name)}>{f.name}</button>)}</div>}
                {drawn.length > ACROSS && <><span>{first + 1} to {first + shown.length} of {drawn.length}</span><IconButton size="sm" label="The rows before" icon={<ChevronLeft size={14} />} disabled={!first} onClick={() => setPage(first / ACROSS - 1)} /><IconButton size="sm" label="The next rows" icon={<ChevronRight size={14} />} disabled={first + ACROSS >= drawn.length} onClick={() => setPage(first / ACROSS + 1)} /></>}
              </header>
              <div className={css.stills}>{shown.map((r) => <Still key={r.index} paper={r.paper!} frame={frame} name={short.get(r.index)!} />)}</div>
              <ul className={css.rows} aria-label="Rows">
                {rows.map((row) => <Row key={row.index} row={row} name={short.get(row.index)!} on={on(row)} values={matches.flatMap(({ column }) => (column && table.rows[row.index]![column]) || [])} onToggle={() => {
                  const next = new Set(changed);
                  if (!next.delete(row.index)) next.add(row.index);
                  setChanged(next);
                }} />)}
              </ul>
              {table.rows.length > MOST && (
                <p className={css.more}>{MOST} rows at once is the most. These are {start + 1} to {start + rows.length} of {table.rows.length}.
                  <Button size="sm" variant="ghost" disabled={!start} onClick={() => setStart(start - MOST)}>Earlier</Button><Button size="sm" variant="ghost" disabled={start + MOST >= table.rows.length} onClick={() => setStart(start + MOST)}>Later</Button>
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </Dialog>
  );
}

const Notice = ({ action, children }: { action: ReactNode; children: ReactNode }) => <div className={css.notice}><TriangleAlert size={14} /><p>{children}</p>{action}</div>;

function Still({ paper, frame, name }: { paper: Paper; frame: number; name: string }) {
  const url = useStill(paper, frame, 220);
  const { width, height } = paper.project.sequences[paper.sequenceId]!;
  return <figure><div style={{ aspectRatio: `${width} / ${height}` }}>{url ? <img src={url} alt={name} /> : <Spinner />}</div><figcaption title={name}>{name}</figcaption></figure>;
}

function Row({ row, name, on, values, onToggle }: { row: Filled; name: string; on: boolean; values: string[]; onToggle: () => void }) {
  const notes = [row.problem, ...row.gaps, row.there && 'was made before, with the same values'].filter(Boolean);
  return (
    <li>
      <button type="button" role="checkbox" aria-checked={on} aria-label={`Row ${row.index + 1}, ${name}`} disabled={!row.paper} onClick={onToggle}>
        <i>{on && <Check size={11} strokeWidth={3} />}</i><small>{row.index + 1}</small><b title={row.name}>{name}</b><span>{values.filter((v) => !name.includes(v)).join(' · ')}</span>
      </button>
      {notes.map((note) => <p key={String(note)}><TriangleAlert size={12} />Row {row.index + 1} {note}{String(note).endsWith('.') ? '' : '.'}</p>)}
    </li>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// The pattern

const clipsOf = (seq: Sequence): Clip[] => seq.tracks.flatMap((t) => t.clips).sort((a, b) => a.start - b.start);

/** A text a column can be written into: a title, or one on a scene. */
interface Line {
  id: string;
  label: string;
  /** What the rows are written into. */
  text: string;
  /** What the pattern itself shows. */
  own: string;
  /** `own` as it was before anybody typed: a title with a column in it goes on showing that. */
  edit: (text: string, own: string) => Edit;
}

/** Clips and pictures on scenes that another file can take the place of. */
const picturesIn = ({ sequences, assets }: Pick<Project, 'sequences' | 'assets'>, seq: Sequence): Clip[] => clipsOf(seq).flatMap((c) => picturesOn({ sequences }, c)).filter((c) => c.assetId && assets[c.assetId]);

const linesOf = (project: Project, seq: Sequence): Line[] => clipsOf(seq).flatMap((clip): Line[] => {
  if (clip.text) {
    const { text: own, pattern } = clip.text;
    return [{ id: clip.id, label: 'Text', text: pattern ?? own, own, edit: (text, before) => ({ name: 'set_text', input: { clipIds: [clip.id], ...(hasField(text) && !hasField(before) ? { text: before, pattern: text } : { text, pattern: null }) } }) }];
  }
  const written = textsOn(project, clip).filter((t) => !t.field && /[\p{L}\p{N}]/u.test(t.text));
  return written.map(({ key, text }) => ({ id: `${clip.id} ${key}`, label: `${clip.name}: ${key}`, text, own: text, edit: (words) => ({ name: 'fill_scene', input: { clipId: clip.id, words: { [key]: words } } }) }));
});

function Texts({ seq, columns, stays, onLook }: { seq: Sequence; columns: string[]; stays: string | undefined; onLook: (field: string | null) => void }) {
  const project = useProject((p) => p);
  const lines = linesOf(project, seq);
  /** The one that was clicked into last. Its columns stay when it is left, else everything below them would move away from under the pointer. */
  const [open, setOpen] = useState<string | null>(null);
  if (!lines.length) return null;
  const spoken = seq.tracks.some((t) => (t.role === 'voice' || t.role === 'captions') && t.clips.length);
  const said = spokenValues(seq).map((value) => `"${value}"`);
  return (
    <section className={css.part}>
      <h3>Texts</h3>
      {lines.map((line) => <TextLine key={line.id} line={line} on={open === line.id} columns={columns.filter((c) => /^[^{}\n]{1,60}$/.test(c))} onOpen={() => setOpen(line.id)} onLook={onLook} />)}
      {stays && <p>"{stays}" stays in every one of them. If it should change too, click into that text and choose its column.</p>}
      {said.length > 0 ? <Notice action={null}>The voice says {list(said)}, and it will say so in every one of them. Take that line out there, or give it another voice.</Notice>
        : spoken && <p>The voice says the same in all of them, so no price or name should be in what it says.</p>}
    </section>
  );
}

function TextLine({ line, on, columns, onOpen, onLook }: { line: Line; on: boolean; columns: string[]; onOpen: () => void; onLook: (field: string | null) => void }) {
  const field = useRef<HTMLTextAreaElement>(null);
  const own = useRef(line.own);
  const [draft, setDraft] = useState<string | null>(null);
  const write = (text: string) => {
    // As it was typed. An empty text cannot be shown, so it waits for its first letter.
    setDraft(text);
    if (text.trim()) liveEdit(`table ${line.id}`, [line.edit(text, own.current)]);
  };
  const put = (column: string) => {
    field.current!.focus();
    const { selectionStart, selectionEnd, value } = field.current!;
    const caret = selectionStart + column.length + 2;
    write(`${value.slice(0, selectionStart)}{${column}}${value.slice(selectionEnd)}`);
    onLook(null);
    requestAnimationFrame(() => field.current?.setSelectionRange(caret, caret));
  };
  return (
    <div className={css.text} data-on={on || undefined}>
      <TextArea ref={field} rows={1} aria-label={line.label} title={line.label === 'Text' ? undefined : line.label} value={draft ?? line.text} onFocus={() => {
        own.current = line.own;
        onOpen();
      }} onBlur={() => {
        endLive();
        setDraft(null);
      }} onChange={(e) => write(e.target.value)} />
      {/* Pressing one must not take the cursor out of the text. */}
      {on && <div className={css.chips} onPointerDown={(e) => e.preventDefault()}>{columns.map((c) => <button key={c} type="button" title={`Puts {${c}} where the cursor is, or in place of the marked words`} onClick={() => put(c)}>{c}</button>)}</div>}
    </div>
  );
}

function Pictures({ seq, columns, matches, onLook }: { seq: Sequence; columns: string[]; matches: Match[]; onLook: (field: string | null) => void }) {
  const assets = useProject((p) => p.assets);
  const sequences = useProject((p) => p.sequences);
  const clips = picturesIn({ assets, sequences }, seq);
  const ids = [...new Set(clips.map((c) => c.assetId!))].sort((a, b) => Number(assets[b]!.kind === 'image') - Number(assets[a]!.kind === 'image'));
  if (!ids.length) return null;
  const options = [{ value: NONE, label: 'Stays the same' }, ...columns.map((c) => ({ value: c, label: c }))];
  return (
    <section className={css.part}>
      <h3>Pictures</h3>
      {ids.map((id) => {
        const same = clips.filter((c) => c.assetId === id);
        const { column } = same.find((c) => c.column) ?? {};
        const value = column ? (matches.find((m) => m.field.kind === 'picture' && fieldKey(m.field.name) === fieldKey(column))?.column ?? null) : NONE;
        return (
          <div key={id} className={css.picture}>
            <Thumb asset={assets[id]!} badge={false} scrub={false} className={css.thumb!} />
            <span title={assets[id]!.name}>{assets[id]!.name}</span>
            <Select label={`Column for ${assets[id]!.name}`} value={value} placeholder={column ? `"${column}" is not there` : 'Choose'} options={options} onChange={(v) => {
              run('set_column', { clipIds: same.map((c) => c.id), column: v === NONE ? null : v });
              onLook(v === NONE ? null : v);
            }} />
          </div>
        );
      })}
    </section>
  );
}

/** Cards and shapes, for a table that has a column of colours. Nothing is chosen for anybody: the green behind the logo often is that of a product as well. */
function Colors({ seq, columns, matches, onLook }: { seq: Sequence; columns: string[]; matches: Match[]; onLook: (field: string | null) => void }) {
  const painted = clipsOf(seq).filter((c) => isPainted(c) && isColor(paintOf(c)));
  if (!painted.some((c) => columns.length || c.column)) return null;
  const options = [{ value: NONE, label: 'Stays the same' }, ...columns.map((c) => ({ value: c, label: c }))];
  return (
    <section className={css.part}>
      <h3>Colours</h3>
      {painted.map(({ id, name, start, column, ...clip }) => {
        const what = `${clip.shape ? 'Shape' : 'Colour card'} from ${clock(start / exactFps(seq.fps))}`;
        const value = column ? (matches.find((m) => m.field.kind === 'color' && fieldKey(m.field.name) === fieldKey(column))?.column ?? null) : NONE;
        return (
          <div key={id} className={css.picture}>
            <i className={css.swatch} style={{ background: clip.shape?.fill ?? clip.fill }} />
            <span title={name}>{what}</span>
            <Select label={`Column for ${what}`} value={value} placeholder={column ? `"${column}" is not there` : 'Choose'} options={options} onChange={(v) => {
              run('set_column', { clipIds: [id], column: v === NONE ? null : v });
              onLook(v === NONE ? null : v);
            }} />
          </div>
        );
      })}
    </section>
  );
}

/** Fields whose column has another name. Those with the same name need no word. */
function Columns({ matches, columns, onChoose }: { matches: Match[]; columns: string[]; onChoose: (field: string, column: string) => void }) {
  const list = matches.filter(({ field, column }) => field.kind === 'text' && (column === null || fieldKey(column) !== fieldKey(field.name)));
  if (!list.length) return null;
  return (
    <section className={css.part}>
      <h3>Which column is it?</h3>
      {list.map(({ field, column }) => (
        <div key={field.name} className={css.picture}>
          <code>{`{${field.name}}`}</code>
          <Select label={`Column for {${field.name}}`} value={column === '' ? NONE : column} placeholder="Choose a column" options={[...columns.map((c) => ({ value: c, label: c })), { value: NONE, label: 'Leave it empty', about: 'Texts that need it are left out' }]} onChange={(v) => onChoose(field.name, v === NONE ? '' : v)} />
        </div>
      ))}
    </section>
  );
}
