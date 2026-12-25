import { online } from '../../../lib/place';
import { exactFps, isMadeByAi, timecode, type Asset, type AssetRole, type Feed, type MediaRights } from '@cutroom/core';
import { ArrowUpRight, Sparkles, TriangleAlert, Wrench } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { CAPABILITY_NAMES } from '../../../ai/generate';
import { Agreement } from '../../../casting/People';
import { Thumb } from '../../../kit';
import { ago, bytes, clock, moment, money, plural } from '../../../lib/format';
import { showError } from '../../../state/app';
import { endLive, liveEdit, run, useProject } from '../../../state/project';
import { openGenerate, type MakeDraft } from '../../../state/view';
import { Button, Chips, Dialog, Field, Input, Select, TextArea, Toggle } from '../../../ui';
import { addLines, allFiles, currentFolder, goToUse, isLink, moveTo, removeNow, setRole, tellFailed } from './actions';
import { Episodes, useOpen } from './Episodes';
import { LayersDialog } from './layers/LayersDialog';
import { KINDS, ROLES, binPath, byName, rightsState, summariseUses, usesOf } from './listing';
import css from './media.module.css';
import { setMedia, useMedia } from './store';
import { Doubles } from './tidy/Doubles';
import { Roles } from './tidy/Roles';

const close = (): void => void setMedia({ dialog: null });

export function MediaDialogs() {
  const dialog = useMedia((s) => s.dialog);
  if (dialog?.type === 'link') return <LinkDialog found={dialog.feeds} />;
  if (dialog?.type === 'delete') return <DeleteDialog ids={dialog.ids} />;
  if (dialog?.type === 'details') return <DetailsDialog ids={dialog.ids} />;
  if (dialog?.type === 'doubles') return <Doubles ids={dialog.ids} />;
  if (dialog?.type === 'roles') return <Roles ids={dialog.ids} />;
  if (dialog?.type === 'layers') return <LayersDialog id={dialog.id} />;
  return null;
}

// ---------------------------------------------------------------------------------------------------------------------

function LinkDialog({ found = [] }: { found?: Feed[] | undefined }) {
  const [text, setText] = useState('');
  const [failed, setFailed] = useState<{ line: string; reason: string }[]>([]);
  const [podcasts, setPodcasts] = useState(found);
  const [busy, setBusy] = useState(false);
  const open = useOpen();
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  const links = lines.filter(isLink).length;
  const add = async () => {
    setBusy(true);
    try {
      const { failed: bad, feeds } = await addLines(lines, currentFolder());
      if (!open.current) return tellFailed(bad);
      if (!bad.length && !feeds.length) return close();
      setFailed(bad);
      setPodcasts(feeds);
      setText(lines.filter((line) => bad.some((b) => b.line === line)).join('\n'));
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  };
  const [podcast, ...others] = podcasts;
  if (podcast) return <Episodes key={others.length} feed={podcast} binId={currentFolder()} onClose={() => (others.length || failed.length ? setPodcasts(others) : close())} />;
  return (
    <Dialog
      open
      onClose={close}
      title={online ? 'Add from a link' : 'Add from a link or a path'}
      about={online ? 'Links are downloaded into the project. Files from your computer come in with Import, or when you drop them on the window.' : 'Links are downloaded into the project. Files and folders on this computer stay where they are and are only read.'}
      footer={
        <>
          <Button variant="ghost" onClick={close}>{busy || failed.length ? 'Close' : 'Cancel'}</Button>
          <Button variant="primary" busy={busy} disabled={!lines.length} onClick={() => void add()}>{links === lines.length && links ? (links === 1 ? 'Download it' : `Download ${links} files`) : links ? `Add ${lines.length}` : 'Link it'}</Button>
        </>
      }
    >
      <Field label={online ? 'Links, one per line' : 'Links or paths, one per line'} hint="The address of a file, a sharing link of Google Drive or Dropbox, or the web page or feed of a podcast to choose episodes from.">
        {(id) => (
          <TextArea
            id={id}
            rows={4}
            autoFocus
            value={text}
            spellCheck={false}
            placeholder={online ? 'https://example.com/clip.mp4' : 'https://example.com/clip.mp4\n/Users/you/Movies/shoot'}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && lines.length) void add();
            }}
          />
        )}
      </Field>
      {failed.length > 0 && (
        <ul className={css.failed} role="alert">
          {failed.slice(0, 6).map((f) => <li key={f.line}><b>{f.line}</b>{f.reason}</li>)}
          {failed.length > 6 && <li>And {failed.length - 6} more.</li>}
        </ul>
      )}
    </Dialog>
  );
}

// ---------------------------------------------------------------------------------------------------------------------

function DeleteDialog({ ids }: { ids: string[] }) {
  const project = useProject((p) => p);
  const files = useMemo(() => allFiles(ids), [ids]);
  const loose = ids.filter((id) => project.assets[id]);
  const folders = ids.filter((id) => project.bins[id]);
  const uses = usesOf(project, new Set(files));
  const looseUses = usesOf(project, new Set(loose));
  const inside = files.length - loose.length;
  const one = ids.length === 1 ? (project.assets[ids[0]!] ?? project.bins[ids[0]!]) : undefined;
  return (
    <Dialog
      open
      onClose={close}
      width={460}
      title={one ? `Delete "${one.name}"?` : `Delete ${plural(ids.length, 'item')}?`}
      footer={
        <>
          <Button variant="ghost" onClick={close}>Cancel</Button>
          {folders.length > 0 && inside > 0 && !looseUses.length && <Button onClick={() => removeNow(ids, false)}>Keep the files inside</Button>}
          <Button variant="danger" onClick={() => removeNow(ids, true)}>{uses.some((u) => u.place && !u.stays) ? 'Delete with those clips' : files.length > 1 ? `Delete ${plural(files.length, 'file')}` : 'Delete'}</Button>
        </>
      }
    >
      <div className={css.deleting}>
        {inside > 0 && <p>{folders.length === 1 ? 'The folder holds' : 'The folders hold'} {plural(inside, 'file')}.</p>}
        {uses.length > 0 ? (
          <>
            <p>{files.length === 1 ? 'This file is' : 'These files are'} still used. Deleting {files.length === 1 ? 'it' : 'them'} takes this away too:</p>
            <ul>{summariseUses(uses).map((use) => <li key={use}>{use}</li>)}</ul>
            {uses.some((u) => u.place) && <Button size="sm" variant="ghost" icon={<ArrowUpRight size={13} />} onClick={() => goToUse(uses.find((u) => u.place)!)}>Show the first clip</Button>}
          </>
        ) : <p>{files.length ? 'Nothing on a timeline uses them.' : ''}</p>}
      </div>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------------------------------------------------

const NO_ROLE = 'none';
const TOP = 'top';
const VARIOUS = 'various';

/** The value all of them share, or undefined when they differ. */
function common<T>(assets: Asset[], of: (asset: Asset) => T): T | undefined {
  const first = of(assets[0]!);
  return assets.every((a) => JSON.stringify(of(a)) === JSON.stringify(first)) ? first : undefined;
}

function DetailsDialog({ ids }: { ids: string[] }) {
  const all = useProject((p) => p.assets);
  const bins = useProject((p) => p.bins);
  const assets = ids.flatMap((id) => all[id] ?? []);
  const [first] = assets;
  if (!first) return null;
  const single = assets.length === 1 ? first : null;
  const assetIds = assets.map((a) => a.id);
  const live = (fields: { name?: string; description?: string }) => liveEdit(`details ${Object.keys(fields).join()} ${assetIds.join()}`, [{ name: 'set_asset', input: { assetIds, ...fields } }]);
  const role = common(assets, (a) => a.role ?? null);
  const bin = common(assets, (a) => (a.binId && bins[a.binId] ? a.binId : null));
  const tags = first.tags.filter((tag) => assets.every((a) => a.tags.includes(tag)));
  const setTags = (next: string[]) => {
    const clean = next.map((tag) => tag.slice(0, 60)).slice(0, 40);
    if (single) run('set_asset', { assetIds, tags: clean });
    else {
      // Several files: only what they share is shown, so only that may be taken away.
      const gone = tags.filter((tag) => !clean.includes(tag));
      const fresh = clean.filter((tag) => !tags.includes(tag));
      if (gone.length) for (const asset of assets) run('set_asset', { assetIds: [asset.id], tags: asset.tags.filter((t) => !gone.includes(t)) }, { coalesce: `tags ${gone.join()}` });
      if (fresh.length) run('set_asset', { assetIds, addTags: fresh });
    }
  };
  return (
    <Dialog open onClose={() => { endLive(); close(); }} title={single ? 'File details' : `Details of ${plural(assets.length, 'file')}`} about={single ? undefined : 'What you change here applies to all of them.'} width={760} footer={<Button variant="primary" onClick={() => { endLive(); close(); }}>Done</Button>}>
      <div className={css.details}>
        <div className={css.facts}>
          {single ? <Thumb asset={single} fit="contain" className={css.big} /> : <div className={css.pile}>{assets.slice(0, 9).map((a) => <Thumb key={a.id} asset={a} badge={false} scrub={false} />)}</div>}
          {single && <Facts asset={single} />}
        </div>
        <div className={css.fields}>
          {single && <Field label="Name">{(id) => <Input id={id} defaultValue={single.name} maxLength={300} onChange={(e) => e.target.value.trim() && live({ name: e.target.value })} onBlur={endLive} />}</Field>}
          <div className={css.pair}>
            <Field label="What it is" hint="Tells the AI which shot fits where.">
              {(id) => (
                <Select
                  id={id}
                  label="What it is"
                  value={role === undefined ? VARIOUS : (role ?? NO_ROLE)}
                  options={[...(role === undefined ? [{ value: VARIOUS, label: 'Different', disabled: true }] : []), { value: NO_ROLE, label: 'Not said' }, ...Object.entries(ROLES).map(([value, label]) => ({ value, label }))]}
                  onChange={(value) => setRole(assetIds, value === NO_ROLE ? null : (value as AssetRole))}
                />
              )}
            </Field>
            <Field label="Folder">
              {(id) => (
                <Select
                  id={id}
                  label="Folder"
                  value={bin === undefined ? VARIOUS : (bin ?? TOP)}
                  options={[...(bin === undefined ? [{ value: VARIOUS, label: 'Different', disabled: true }] : []), { value: TOP, label: 'All media' }, ...Object.values(bins).map((b) => ({ value: b.id, label: binPath(bins, b.id).map((part) => part.name).join(' / ') })).sort((a, b) => byName({ name: a.label }, { name: b.label }))]}
                  onChange={(value) => moveTo(assetIds, value === TOP ? null : value)}
                />
              )}
            </Field>
          </div>
          <Field label={single ? 'Tags' : 'Tags they share'}>{(id) => <Chips id={id} label="Tags" placeholder="kitchen, close-up, morning…" values={tags} onChange={setTags} />}</Field>
          {single && (
            <Field label="What it shows" hint="Searched along with the name, and read by the AI when it picks footage.">
              {(id) => <TextArea id={id} rows={2} maxLength={4000} defaultValue={single.description ?? ''} placeholder="She pours coffee, laughs and looks at the camera" onChange={(e) => live({ description: e.target.value })} onBlur={endLive} />}
            </Field>
          )}
          <Toggle label="Favourite" checked={assets.every((a) => a.favorite)} onChange={(favorite) => run('set_asset', { assetIds, favorite })} />
          <Toggle label="Shows a person made with AI" about="Several platforms and laws want ads to say so. Checked before you export." checked={assets.every((a) => a.syntheticPerson)} onChange={(syntheticPerson) => run('set_asset', { assetIds, syntheticPerson })} />
          {single && maySpeak(single) && <Agreement asset={single} />}
          <Rights assets={assets} />
          {single && <Uses asset={single} />}
        </div>
      </div>
    </Dialog>
  );
}

function Facts({ asset }: { asset: Asset }) {
  const { ai } = asset;
  const lines: [string, string | false | undefined][] = [
    ['Kind', [KINDS[asset.kind], asset.videoCodec, asset.audioCodec].filter(Boolean).join(', ')],
    ['Picture', asset.width > 0 && `${asset.width} × ${asset.height}${asset.kind === 'video' && asset.fps ? `, ${Number(exactFps(asset.fps).toFixed(2))} fps` : ''}`],
    ['Length', asset.duration > 0 && (asset.fps ? timecode(Math.round(asset.duration * exactFps(asset.fps)), asset.fps) : clock(asset.duration))],
    ['Sound', asset.kind === 'video' && (asset.hasAudio ? 'Yes' : 'None')],
    ['Loudness', asset.loudness !== undefined && `${asset.loudness.toFixed(1)} LUFS`],
    ['Tempo', asset.bpm !== undefined && `${Math.round(asset.bpm)} beats a minute`],
    ['Shots', asset.scenes && String(asset.scenes.length + 1)],
    ['Pauses', asset.silences && String(asset.silences.length)],
    ['Size', bytes(asset.sizeBytes)],
    [asset.kind === 'image' ? 'Taken' : asset.kind === 'audio' ? 'Recorded' : 'Filmed', asset.filmedAt && moment(asset.filmedAt)],
    ['Added', ago(asset.createdAt)],
  ];
  return (
    <>
      {(asset.status === 'error' || asset.status === 'offline') && <p className={css.warning}><TriangleAlert size={13} />{asset.error ?? 'This file cannot be used.'}</p>}
      <dl>{lines.map(([name, value]) => value && <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
      {asset.linkedPath && <p className={css.path} title={asset.linkedPath}>Linked, not copied: {asset.linkedPath}</p>}
      {ai && (isMadeByAi(asset) || ai.capability === 'repair-video') && (
        <div className={css.madeBy} data-ai={isMadeByAi(asset) || undefined}>
          <b>{isMadeByAi(asset) ? <><Sparkles size={13} /> Made with AI</> : <><Wrench size={13} /> Repaired</>}</b>
          <span>{[ai.model, ai.costUsd !== undefined && ai.costUsd > 0 && money(ai.costUsd)].filter(Boolean).join(', ')}</span>
          {ai.prompt && <blockquote>{ai.prompt}</blockquote>}
          {ai.prompt && ai.capability in CAPABILITY_NAMES && <Button size="sm" variant="aiSoft" onClick={() => { close(); openGenerate({ capability: ai.capability as MakeDraft['capability'], prompt: ai.prompt! }); }}>Make another like it</Button>}
        </div>
      )}
    </>
  );
}

/** Pictures in which somebody could be seen who is then made to say or do something. */
const maySpeak = ({ kind, role }: Asset): boolean => kind === 'image' && !['product', 'logo', 'cutout'].includes(role ?? '');

type RightsField = keyof MediaRights;
const RIGHTS: { key: RightsField; label: string; placeholder: string; max: number }[] = [
  { key: 'source', label: 'Where it is from', placeholder: 'Our own shoot, Pexels, a creator', max: 300 },
  { key: 'author', label: 'Made by', placeholder: 'Name to credit', max: 300 },
  { key: 'license', label: 'Licence', placeholder: 'Paid usage, 6 months', max: 300 },
  { key: 'limits', label: 'Not allowed for', placeholder: 'TV, outside the EU', max: 500 },
  { key: 'url', label: 'Link', placeholder: 'https://', max: 2000 },
];

function Rights({ assets }: { assets: Asset[] }) {
  const shared = common(assets, (a) => a.rights ?? null);
  const rights = shared ?? undefined;
  const assetIds = assets.map((a) => a.id);
  // What is typed here is sent whole, so the fields that were not touched keep what they had when typing began.
  const latest = useRef(rights);
  latest.current = rights;
  const save = (fields: Partial<MediaRights>) => {
    const next = { source: '', ...latest.current, ...fields };
    const filled = Object.fromEntries(Object.entries(next).filter(([key, value]) => value || key === 'source')) as unknown as MediaRights;
    const empty = Object.values(filled).every((value) => !value);
    liveEdit(`rights ${Object.keys(fields).join()} ${assetIds.join()}`, [{ name: 'set_asset', input: { assetIds, rights: empty ? null : filled } }]);
  };
  const state = rightsState(assets[0]!);
  return (
    <fieldset className={css.rights}>
      <legend>Rights</legend>
      {shared === undefined && <p>These files have different rights. What you enter here replaces them all.</p>}
      {rights && state && <p className={css.warning}><TriangleAlert size={13} />{state === 'over' ? 'It may no longer be used. Renew the licence, or replace it everywhere it appears.' : 'The time it may be used is almost over.'}</p>}
      <div className={css.pair}>
        {RIGHTS.map(({ key, label, placeholder, max }) => (
          <Field key={key} label={label}>{(id) => <Input id={id} value={rights?.[key] ?? ''} placeholder={placeholder} maxLength={max} onChange={(e) => save({ [key]: e.target.value })} onBlur={endLive} />}</Field>
        ))}
        <Field label="May be used until">{(id) => <Input id={id} type="date" value={rights?.expires ?? ''} onChange={(e) => save({ expires: e.target.value })} onBlur={endLive} />}</Field>
      </div>
    </fieldset>
  );
}

function Uses({ asset }: { asset: Asset }) {
  const project = useProject((p) => p);
  const uses = usesOf(project, new Set([asset.id]));
  return (
    <div className={css.uses}>
      <h3>Where it is used</h3>
      {!uses.length && <p>Nowhere yet.</p>}
      <ul>
        {uses.slice(0, 12).map((use, i) => (
          <li key={i}>
            {use.place ? <button type="button" onClick={() => goToUse(use)}>{use.where}, at {clock(use.place.frame / exactFps(project.sequences[use.place.sequenceId]!.fps))}<ArrowUpRight size={12} /></button> : `${use.what} in ${use.where}`}
          </li>
        ))}
        {uses.length > 12 && <li>And {uses.length - 12} more.</li>}
      </ul>
    </div>
  );
}
