/** Says what every file is for. Rules make a first guess for free; Claude looks at the pictures and also writes what can be searched for. */
import type { AssetRole } from '@cutroom/core';
import { KeyRound, Sparkles, Tags } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Thumb } from '../../../../kit';
import { money, plural } from '../../../../lib/format';
import { openSettings, showError, toast, useApp } from '../../../../state/app';
import { runTogether, undo, useProject } from '../../../../state/project';
import { Button, Dialog, Empty, Segmented, Select, Spinner } from '../../../../ui';
import { ROLES, byName } from '../listing';
import { setMedia } from '../store';
import { canDescribe, describeFiles, roughCost } from './ask';
import css from './tidy.module.css';
import { canTidy, guessAll, heardIn, keepRows, tellsMore, type Row } from './work';

const NONE = 'none';
const OPTIONS = [{ value: NONE, label: 'Not sure' }, ...(Object.entries(ROLES) as [AssetRole, string][]).filter(([role]) => role !== 'export').map(([value, label]) => ({ value, label }))];

export function Roles({ ids }: { ids: string[] }) {
  const assets = useProject((p) => p.assets);
  const files = useMemo(() => ids.flatMap((id) => assets[id] ?? []).filter(canTidy).sort(byName), [ids, assets]);
  const without = files.filter((a) => !a.role);
  const [which, setWhich] = useState<'without' | 'all'>(without.length ? 'without' : 'all');
  const shown = which === 'all' ? files : without;
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [asking, setAsking] = useState<number | null>(null);
  const stop = useRef<AbortController | null>(null);
  const claude = useApp((s) => s.settings?.providers.some((p) => p.id === 'anthropic' && p.hasKey) ?? false);
  const model = useApp((s) => s.settings?.claudeModel);

  useEffect(() => {
    const leaving = new AbortController();
    guessAll(files, leaving.signal).then((guesses) => {
      // What is known about a file stays in front of a guess.
      const known = files.flatMap(({ id, role }): [string, Row][] => {
        const other = guesses[id]?.role;
        return role ? [[id, { role, why: other && other !== role ? `It could also be: ${ROLES[other].toLowerCase()}` : 'Set before', sure: true }]] : [];
      });
      setRows((now) => ({ ...guesses, ...Object.fromEntries(known), ...now }));
    }).catch((error) => leaving.signal.aborted || showError(error, 'The files could not be looked at.'));
    return () => {
      leaving.abort();
      stop.current?.abort();
    };
  }, []);

  const visible = shown.filter(canDescribe);
  const look = async () => {
    const mine = (stop.current = new AbortController());
    let done = 0;
    setAsking(0);
    try {
      await describeFiles(visible, heardIn, (id, said) => {
        setRows((now) => ({ ...now, [id]: { role: said.role ?? now[id]?.role ?? null, why: said.description, sure: true, said } }));
        setAsking(++done);
      }, mine.signal);
      const left = visible.length - done;
      if (left > 0) toast(`Claude said nothing about ${done ? plural(left, 'file') : 'these files'}.`, { detail: 'They keep their guess. Say what they are yourself, or let Claude look once more.' });
    } catch (error) {
      if (!mine.signal.aborted) showError(error, 'Claude could not look at the files.');
    }
    if (stop.current === mine) setAsking(null);
  };

  const changed = shown.filter((asset) => tellsMore(asset, rows[asset.id]));
  const keep = () => {
    const done = runTogether(`Say what ${plural(changed.length, 'file')} ${changed.length === 1 ? 'is' : 'are'}`, (o) => keepRows(changed, rows, o));
    if (!done) return;
    close();
    toast(`${plural(changed.length, 'file')} sorted.`, { tone: 'ok', detail: 'The filters and the search of the library know it now, and so does the copilot.', action: { label: 'Undo', run: undo } });
  };
  const close = () => setMedia({ dialog: null });
  const cost = roughCost(visible.length, model);

  return (
    <Dialog
      open
      onClose={close}
      width={720}
      title="What each file is"
      about="Ads and clips pick their footage by this, and the filters use it. Correct what is wrong, then keep it."
      footer={
        <>
          {files.length > without.length && without.length > 0 && <Segmented label="Which files" value={which} onChange={(value) => setWhich(value as 'all')} options={[{ value: 'without', label: 'Without a use' }, { value: 'all', label: 'All of them' }]} />}
          <span className={css.sum} />
          <Button variant="ghost" onClick={close}>Cancel</Button>
          <Button variant="primary" disabled={!changed.length || asking !== null} onClick={keep}>{changed.length ? `Keep it for ${plural(changed.length, 'file')}` : 'Nothing to keep yet'}</Button>
        </>
      }
    >
      {!files.length ? <Empty icon={<Tags size={22} />} title="Nothing to sort yet.">Import footage, pictures or sounds first.</Empty> : (
        <>
          <div className={css.ask}>
            {claude ? (
              <>
                <p>These are guesses by simple rules. Claude looks at small pictures of {visible.length === 1 ? 'the file' : `the ${visible.length} files`}, and writes tags and a sentence for each, so that the search finds "hands opening a box".</p>
                {asking === null ? <Button variant="ai" icon={<Sparkles size={14} />} disabled={!visible.length} title={`Roughly ${money(cost)} with your Claude key`} onClick={() => void look()}>Let Claude look, about {money(cost)}</Button>
                  : <Button onClick={() => stop.current?.abort()}><Spinner size={12} /> {asking} of {visible.length}. Stop</Button>}
              </>
            ) : (
              <>
                <p>These are guesses by simple rules. Claude could look at the pictures, and write tags and a sentence for each, so that the search finds "hands opening a box".</p>
                <Button size="sm" icon={<KeyRound size={13} />} onClick={() => openSettings('keys')}>Connect Claude</Button>
              </>
            )}
          </div>
          <ul className={css.rows}>
            {shown.map((asset) => {
              const row = rows[asset.id];
              return (
                <li key={asset.id} data-ai={row?.said ? '' : undefined}>
                  <Thumb asset={asset} className={css.small} badge={false} fit={asset.height > asset.width || asset.hasAlpha ? 'contain' : 'cover'} />
                  <div>
                    <b title={asset.name}>{asset.name}</b>
                    <small title={row?.why}>{row ? row.why : 'Looking'}{row?.said && row.said.tags.length > 0 && <em>{row.said.tags.join(', ')}</em>}</small>
                  </div>
                  <Select label={`What ${asset.name} is`} className={row && !row.sure && row.role ? css.unsure : undefined} value={row?.role ?? NONE} options={OPTIONS} onChange={(value) => setRows((now) => ({ ...now, [asset.id]: { ...now[asset.id], role: value === NONE ? null : (value as AssetRole), why: now[asset.id]?.said?.description ?? 'You said so', sure: true } }))} />
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Dialog>
  );
}
