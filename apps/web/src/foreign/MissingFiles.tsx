/** Files that the project uses and that are not where they were. What is found takes their place everywhere, with all cuts and effects. */
import { lengthDoubt, matchMedia, wantedFor } from '@cutroom/core';
import { useMemo, useState } from 'react';
import { plural } from '../lib/format';
import { toast } from '../state/app';
import { getProject, undo, useProject } from '../state/project';
import { useUploads } from '../state/uploads';
import { Button, Dialog, Empty } from '../ui';
import { Files, type FileRow } from './Files';
import { Finder } from './Finder';
import { putInPlace, usable, useFinding } from './finding';
import css from './foreign.module.css';
import { missingFiles, stopFinding } from './store';

/** How many clips show or play each file, on all timelines. */
function usesIn(project: ReturnType<typeof getProject>): Map<string, number> {
  const uses = new Map<string, number>();
  for (const seq of Object.values(project.sequences)) for (const track of seq.tracks) for (const { assetId } of track.clips) if (assetId) uses.set(assetId, (uses.get(assetId) ?? 0) + 1);
  return uses;
}

export function MissingFiles() {
  const project = useProject((p) => p);
  const [all] = useState(() => missingFiles().map(wantedFor));
  const [chosen, setChosen] = useState<Record<string, string | null>>({});
  const finding = useFinding(all);
  const { there, here, failed, busy } = finding;
  const left = useMemo(() => all.filter((m) => project.assets[m.key]?.status === 'offline'), [all, project.assets]);
  const matches = useMemo(() => matchMedia(left, usable(project.assets)), [left, project.assets]);
  const uses = useMemo(() => usesIn(project), [project]);
  const coming = useUploads((s) => s.items.filter((u) => u.status !== 'failed').length);

  const idOf = (key: string): string | null | undefined => (chosen[key] === undefined ? (here[key] ?? matches.get(key)?.assetId) : chosen[key]);
  const rows = left.map((media): FileRow => {
    const lost = project.assets[media.key]!;
    const id = idOf(media.key);
    const found = id ? project.assets[id] : undefined;
    const where = found ? 'here' : id !== null && there[media.key] && !failed[media.key] ? 'there' : 'nowhere';
    const clips = uses.get(media.key) ?? 0;
    const place = where === 'here' ? `Found in the library${found!.name === media.name ? '' : ` as "${found!.name}"`}` : where === 'there' ? `Found at ${there[media.key]}` : (failed[media.key] ?? (media.path ? `It was at ${media.path}` : 'It was copied into the project, and the copy is gone'));
    return { media, kind: lost.kind, where, line: `${clips ? plural(clips, 'clip') : 'Not on a timeline'} · ${place}`, doubt: !found ? undefined : id === matches.get(media.key)?.assetId ? matches.get(media.key)!.doubt : lengthDoubt(media, found) };
  });
  const missing = rows.filter((r) => r.where === 'nowhere').map((r) => r.media);
  const ready = rows.filter((r) => r.where !== 'nowhere');

  const put = async () => {
    const [ids, paths] = [{} as Record<string, string>, {} as Record<string, string>];
    for (const { media: { key }, where } of ready) if (where === 'here') ids[key] = idOf(key)!; else paths[key] = there[key]!;
    const outcome = await finding.work('Reading the files', (onDone) => putInPlace({ here: ids, there: paths }, {}, onDone));
    if (!outcome) return;
    finding.take({ failed: outcome.failed });
    const { length: found } = outcome.done;
    const still = missingFiles();
    if (found) toast(still.length ? `${found} of ${found + still.length} files found.` : found === 1 ? 'The file is back.' : `All ${found} files are back.`, { tone: 'ok', ...(still.length ? { detail: `Still missing: ${still.slice(0, 3).map((a) => a.name).join(', ')}${still.length > 3 ? ` and ${still.length - 3} more` : ''}.` } : {}), ...(outcome.edited ? { action: { label: 'Undo', run: undo } } : {}) });
    if (!still.length) stopFinding();
  };

  return (
    <Dialog
      open onClose={stopFinding} width={660} title="Find missing files"
      about={rows.length ? 'Their clips keep their places, cuts and effects. What is found here takes their place everywhere in the project.' : undefined}
      footer={
        <>
          <span className={css.expect}>{coming && missing.length ? `${plural(coming, 'file is', 'files are')} on the way into the library.` : ready.length && missing.length ? `${plural(missing.length, 'file stays', 'files stay')} missing.` : ''}</span>
          <Button variant="ghost" onClick={stopFinding}>{rows.length ? 'Cancel' : 'Close'}</Button>
          {rows.length > 0 && <Button variant="primary" busy={busy !== null} disabled={!ready.length} onClick={() => void put()}>{ready.length ? `Use the ${ready.length === 1 ? 'file' : `${ready.length} files`} that ${ready.length === 1 ? 'was' : 'were'} found` : 'None found yet'}</Button>}
        </>
      }
    >
      <div className={css.window}>
        {!rows.length && <Empty title="No file is missing.">Everything that the project uses is where it should be.</Empty>}
        {rows.length > 0 && <Files found rows={rows} onChoose={(key, assetId) => setChosen({ ...chosen, [key]: assetId })} />}
        {missing.length > 0 && <Finder wanted={missing} finding={finding} />}
        {busy && missing.length === 0 && <p role="status" className={css.quiet}>{busy}</p>}
      </div>
    </Dialog>
  );
}
