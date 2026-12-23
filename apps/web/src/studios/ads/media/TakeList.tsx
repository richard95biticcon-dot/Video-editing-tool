import { AS_WRITTEN, type Asset, type LineTake } from '@cutroom/core';
import { ListChecks, Pause, Play } from 'lucide-react';
import { useEffect } from 'react';
import { hear, stopHearing, useHearing, type Heard } from '../../../editor/paper/listening';
import { GetTimelineWords } from '../../../editor/panels/transcript/GetTimelineWords';
import { Thumb } from '../../../kit';
import { clock, plural } from '../../../lib/format';
import { useProject, useProjectStore } from '../../../state/project';
import { Button, IconButton, Popover, Tip, type ButtonProps } from '../../../ui';
import { useOpen } from '../state';
import type { Card } from './card';
import { chooseTake, takesOf } from './film';
import { askToListen, chooseRecorded, isUsed, lacksTakes, putTakes, recordings, useListening, useRecorded } from './recorded';
import css from './media.module.css';

/** Plays one stretch of a recording. */
export function HearPart({ part }: { part: Heard }) {
  const on = useHearing((s) => s.id === part.id);
  return <IconButton size="sm" label={on ? 'Stop' : 'Listen'} icon={on ? <Pause size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" />} onClick={() => (on ? stopHearing() : hear([part]))} />;
}

const MOST = 8;

/** Every take of the line on this card, found by its words or filmed for it. One click puts another one on the card. */
export function TakeList({ card, as }: { card: Card; as: 'shot' | 'voice' }) {
  const assets = useProject((p) => p.assets);
  const all = useRecorded(card).get(card.id) ?? [];
  useEffect(() => stopHearing, [card.id]);
  const found = all.filter((t) => assets[t.assetId] && (as === 'voice' || assets[t.assetId]!.kind === 'video'));
  // What was filmed for this card counts even when its words are not known, or are quite different ones.
  const filmed = as === 'shot' ? takesOf(card.id, assets).filter((a) => !found.some((t) => t.assetId === a.id)) : [];
  if (!filmed.some((a) => a.id !== card.assetId) && !found.some((t) => !isUsed(card, t))) return null;
  return (
    <section className={css.takes}>
      <h3>Takes of this line<small>{as === 'voice' ? 'Only their voice' : 'With their own sound'}</small></h3>
      <ul>
        {found.slice(0, MOST).map((take) => <Found key={`${take.assetId} ${take.start}`} card={card} take={take} asset={assets[take.assetId]!} as={as} />)}
        {filmed.map((asset, i) => (
          <li key={asset.id} data-on={asset.id === card.assetId || undefined}>
            <button type="button" aria-pressed={asset.id === card.assetId} onClick={() => chooseTake(card, asset)}>
              <Thumb asset={asset} badge={false} className={css.takeThumb} />
              <span><b>Filmed for this card{filmed.length > 1 ? `, take ${i + 1}` : ''}</b><small>{asset.name}</small></span>
            </button>
          </li>
        ))}
      </ul>
      {found.length > MOST && <p className={css.quiet}>And {plural(found.length - MOST, 'more take')} that {found.length - MOST === 1 ? 'is' : 'are'} further from the script.</p>}
    </section>
  );
}

function Found({ card, take, asset, as }: { card: Card; take: LineTake; asset: Asset; as: 'shot' | 'voice' }) {
  const used = isUsed(card, take);
  const { start, end, text, why } = take;
  return (
    <li data-on={used || undefined}>
      <button type="button" aria-pressed={used} title={text} onClick={() => used || chooseRecorded(card, take, as)}>
        {as === 'shot' && <Thumb asset={asset} at={start} badge={false} scrub={false} className={css.takeThumb} />}
        <span><b>{why}</b>{why !== AS_WRITTEN && <q>{text}</q>}<small>{asset.name} at {clock(start)}, {(end - start).toFixed(1)} s</small></span>
      </button>
      <HearPart part={{ id: `take ${asset.id} ${start}`, asset, start, end }} />
    </li>
  );
}

/** The popover hands its own props to it. Only the keyboard brings up the tip by focus: it would come back whenever the popover closes. */
function FindButton({ lacks, ...rest }: Omit<ButtonProps, 'size' | 'icon' | 'disabled'> & { lacks: string | null }) {
  return (
    <Tip label={lacks ?? 'Finds every line in your recordings by its words, and puts the best take on its card. Free'}>
      <span className={css.find} onFocus={(e) => e.target.matches(':focus-visible') || e.preventDefault()}>
        <Button size="sm" disabled={lacks !== null} icon={<ListChecks size={13} />} {...rest}>Find the takes</Button>
      </span>
    </Tip>
  );
}

/** Finds every line in the recordings by its words. Asks first when somebody has to listen to them. */
export function FindTakes() {
  const project = useProject((p) => p);
  const transcripts = useProjectStore((s) => s.transcripts);
  const { open } = useListening();
  const { unheard } = recordings(project.assets, transcripts);
  const lacks = lacksTakes(project, transcripts, useOpen((s) => s.scriptId));
  useEffect(() => () => askToListen(false), []);
  return (
    <Popover open={open && unheard.length > 0} onOpenChange={(wanted) => (wanted ? putTakes() : askToListen(false))} width={320} align="end" trigger={<FindButton lacks={lacks} />}>
      <GetTimelineWords
        assets={unheard} action="Listen and find the takes" onReady={() => { askToListen(false); putTakes(); }}
        about={unheard.length === 1 ? `Takes are found by their words, and "${unheard[0]?.name}" has no transcript yet.` : `Takes are found by their words. ${unheard.length} recordings have no transcript yet.`}
      />
    </Popover>
  );
}
