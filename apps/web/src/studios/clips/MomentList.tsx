import type { Asset, ClipCandidate } from '@cutroom/core';
import { ArrowDownWideNarrow, Check, ChevronDown, Cpu, RotateCcw, ScanText, Sparkles, Triangle, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { placeText } from '../../editor/panels/transcript/text';
import { useClaudePrice } from '../../kit';
import { cx, plural } from '../../lib/format';
import { withKeys } from '../../lib/shortcuts';
import { hasKey, openSettings, useApp } from '../../state/app';
import { Button, Empty, IconButton, Input, Menu, Progress, Segmented, Tip, type MenuEntry } from '../../ui';
import { playedOf, secondsIn, secondsToRead, useCut, useCutOf } from './cuts';
import { PictureAt } from './Film';
import { findMoments, searchCost, useSearch, type Finder, type Look } from './find';
import { usualCount } from './finder';
import css from './list.module.css';
import type { Line } from './moments';
import { setClips, SHOWS, useClips, type Show, type Sort } from './state';

const SORTS: { id: Sort; label: string }[] = [{ id: 'score', label: 'Best first' }, { id: 'time', label: 'As they come in the recording' }, { id: 'length', label: 'Shortest first' }];

export const useClaude = (): boolean => useApp((s) => s.settings?.providers.find((p) => p.id === 'anthropic')?.hasKey ?? false);
const best = (): Finder => (hasKey('anthropic') ? 'claude' : 'local');

/** `lines`: what is said in the recording, to search in. */
export function MomentList({ asset, all, shown, lines }: { asset: Asset; all: ClipCandidate[]; shown: ClipCandidate[]; lines: Line[] }) {
  const { show, sort, chosen } = useClips();
  const now = useSearch((s) => (s.now?.assetId === asset.id ? s.now : null));
  const claude = useClaude();
  const cut = useCut();
  const [subject, setSubject] = useState('');
  const count = (which: Show) => all.filter(SHOWS[which]).length;
  const look = (more: Partial<Look> = {}) => void findMoments(asset.id, { by: best(), ...more });
  const heard = lines.length > 0;
  const price = useClaudePrice(() => (claude && heard ? searchCost(lines, usualCount(secondsToRead(asset, cut))) : 0));

  return (
    <section className={css.list} aria-label="Moments">
      <header>
        {heard && (
          <>
            <form
              className={css.about}
              onSubmit={(e) => {
                e.preventDefault();
                if (!subject.trim()) return;
                look({ subject: subject.trim() });
                setSubject('');
              }}
            >
              <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Find more about…" aria-label="Find more about a subject" title={price && `Press Enter. Costs ${price} with your Claude key`} disabled={!!now} />
            </form>
            <Menu
              align="end"
              trigger={<Button variant={claude ? 'aiSoft' : 'secondary'} disabled={!!now} icon={claude ? <Sparkles size={13} /> : <ScanText size={13} />}>Find more <ChevronDown size={12} /></Button>}
              entries={() => finderEntries(claude, price, look, all.length > 0)}
            />
          </>
        )}
        <Segmented<Show>
          label="Which moments"
          className={css.show}
          value={show}
          onChange={(next) => setClips({ show: next })}
          options={[{ value: 'open', label: `All ${count('open') || ''}` }, { value: 'kept', label: `Kept ${count('kept') || ''}` }, { value: 'rejected', label: `Rejected ${count('rejected') || ''}` }]}
        />
        <Menu align="end" trigger={<IconButton label={`Order: ${SORTS.find((s) => s.id === sort)!.label.toLowerCase()}`} icon={<ArrowDownWideNarrow size={14} />} />} entries={SORTS.map((s) => ({ label: s.label, checked: s.id === sort, run: () => setClips({ sort: s.id }) }))} />
      </header>
      {now && (
        <div className={css.searching} role="status">
          <span>{now.by === 'claude' ? (now.parts > 1 ? `Claude is reading, part ${Math.min(now.parts, now.done + 1)} of ${now.parts}` : 'Claude is reading the transcript') : 'Looking through the transcript'}{now.found > 0 && `, ${now.found} found`}</span>
          <Button size="sm" variant="ghost" onClick={now.stop}>Stop</Button>
          <Progress value={null} {...(now.by === 'claude' ? { tone: 'ai' as const } : {})} />
        </div>
      )}
      <ul>
        {shown.map((c) => <li key={c.id}><Card moment={c} asset={asset} chosen={c.id === chosen} /></li>)}
        {now && <li className={css.ghost} aria-hidden />}
        {!shown.length && !now && (
          <li className={css.none}>
            {show === 'kept' ? <Empty icon={<Check size={20} />} title="Nothing kept yet.">Keep the moments you like{withKeys('moments.keep')}. Only they become clips.</Empty>
              : show === 'rejected' ? <Empty title="Nothing rejected.">Moments you reject{withKeys('moments.reject')} land here, so you can get them back.</Empty>
                : <Empty icon={<ScanText size={20} />} title="No moments yet.">{heard ? 'Search for them, or select words in the transcript to mark one yourself.' : 'Drag over the recording to mark one.'}</Empty>}
          </li>
        )}
      </ul>
      {!claude && heard && all.length > 0 && !now && (
        <button type="button" className={css.hint} onClick={() => openSettings('keys')}>
          <Sparkles size={12} /> These were found by wording and loudness. With a Claude key they are judged by meaning.
        </button>
      )}
    </section>
  );
}

function finderEntries(claude: boolean, price: string, look: (more: Partial<Look>) => void, again: boolean): MenuEntry[] {
  const costs = price && `, ${price}`;
  return [
    { label: claude ? `More with Claude${costs}` : 'More with Claude, needs a key', icon: <Sparkles size={14} />, run: () => (claude ? look({ by: 'claude' }) : openSettings('keys')) },
    { label: 'More with the finder on this computer', icon: <Cpu size={14} />, run: () => look({ by: 'local' }) },
    ...(again ? ['line' as const, { label: `Start over, but keep what I kept${costs}`, icon: <RotateCcw size={14} />, run: () => look({ fresh: true }) }] : []),
  ];
}

function Card({ moment, asset, chosen }: { moment: ClipCandidate; asset: Asset; chosen: boolean }) {
  const { id, status, title, hookLine, headline, score, warnings, origin, opening } = moment;
  const cut = useCutOf(asset);
  const box = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (chosen) box.current?.scrollIntoView({ block: 'nearest' });
  }, [chosen]);
  return (
    <button ref={box} type="button" className={cx(css.card, chosen && css.chosen)} data-status={status} aria-current={chosen || undefined} onClick={() => setClips({ chosen: id })}>
      <span className={css.picture}>
        <PictureAt asset={asset} at={(opening?.start ?? moment.start) + 0.6} className={css.thumb} />
        <small>{Math.round(secondsIn(playedOf(moment, cut)))} s</small>
        {(status === 'kept' || status === 'made') && <i><Check size={11} strokeWidth={3} /></i>}
      </span>
      <span className={css.words}>
        <strong>{title || headline || hookLine}</strong>
        <span>{placeText(moment.start)} {hookLine.startsWith(title.slice(0, 24)) ? headline : hookLine}</span>
      </span>
      <span className={css.side}>
        {score > 0 && <Tip label={origin === 'ai' ? 'Marked by Claude, out of 100' : 'Estimated from wording and loudness, out of 100'}><b data-ai={origin === 'ai' || undefined}>{origin === 'ai' ? '' : '~'}{score}</b></Tip>}
        {warnings.length > 0 && <Tip label={`${plural(warnings.length, 'thing')} to check`}><TriangleAlert size={12} /></Tip>}
        {opening && <Tip label="Starts with a teaser"><Triangle size={10} className={css.teaser} /></Tip>}
      </span>
    </button>
  );
}
