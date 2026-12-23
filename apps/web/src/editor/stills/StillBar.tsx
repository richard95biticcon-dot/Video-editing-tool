/** The stills of the project in a row under the preview, and what can be done with the one that is laid over it. */
import { stillsOf, takenAt, type Asset } from '@cutroom/core';
import { Blend, Camera, EllipsisVertical, ImagePlus, SquareSplitHorizontal, SquareSplitVertical } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import { pickAsset, Thumb } from '../../kit';
import { showError } from '../../state/app';
import { getProject, run, useProject, useProjectStore, useSequence } from '../../state/project';
import { seek, useTransport } from '../../state/transport';
import { showInLibrary } from '../../state/view';
import { Button, IconButton, Menu, RightClick, Tip, type MenuEntry } from '../../ui';
import { bareName } from '../inspector/requests';
import { useWork } from '../inspector/work';
import { remove } from '../panels/media/actions';
import { saveStill } from '../preview/still';
import { scrollToFrame } from '../timeline/view';
import { useTrim } from '../trim/store';
import { matchable, matchToStill, whyNoMatch } from './match';
import css from './stills.module.css';
import { closeStills, flipStill, keepStill, openStills, stillIn, turnLine, useStills } from './store';

/** High enough to tell shots apart, low enough to leave the room to the picture. */
const HIGH = 34;
const widthOf = ({ width, height }: Asset): number => Math.round(Math.min(2, Math.max(0.5, width / height || 1)) * HIGH);

export function StillBar() {
  const open = useStills((s) => s.open);
  const trimming = useTrim((s) => s.open !== null);
  return open && !trimming ? <Bar /> : null;
}

function Bar() {
  const { assetId, on, across } = useStills();
  const assets = useProject((p) => p.assets);
  const kept = useMemo(() => stillsOf({ assets }), [assets]);
  const chosen = stillIn({ assets }, assetId);
  const row = chosen && !chosen.still ? [chosen, ...kept] : kept;
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    strip.current?.querySelector('[data-chosen]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [chosen?.id]);
  return (
    <div className={css.bar} role="toolbar" aria-label="Compare with a still">
      <div className={css.row} ref={strip}>
        {row.map((still) => {
          const shown = still.id === chosen?.id;
          return (
            <RightClick key={still.id} entries={() => entriesOf(still)}>
              <span>
                <Tip label={shown ? (on ? `${bareName(still.name)}. Click to see the picture without it` : `${bareName(still.name)}. Click to lay it over the picture again`) : bareName(still.name)} side="top" {...(shown ? { shortcut: 'edit.compare' } : {})}>
                  <button type="button" aria-label={bareName(still.name)} aria-pressed={shown && on} data-chosen={shown || undefined} style={{ width: widthOf(still), height: HIGH }} onClick={() => (shown ? flipStill() : openStills(still.id))}>
                    <Thumb asset={still} className={css.thumb} badge={false} scrub={false} />
                  </button>
                </Tip>
              </span>
            </RightClick>
          );
        })}
        {!row.length && <p>No stills yet. Keep this frame, change something, and compare.</p>}
      </div>
      {chosen && <b title={bareName(chosen.name)}>{bareName(chosen.name)}</b>}
      <div>
        <IconButton size="sm" side="top" label="Keep this frame as a still" shortcut="edit.still" icon={<Camera size={14} />} onClick={() => void saveStill().catch(showError)} />
        <IconButton size="sm" side="top" label="Compare with a picture from your media" icon={<ImagePlus size={14} />} onClick={() => void fromLibrary()} />
        {chosen && <IconButton size="sm" side="top" label={across ? 'Put the line upright' : 'Lay the line across'} icon={across ? <SquareSplitHorizontal size={14} /> : <SquareSplitVertical size={14} />} onClick={turnLine} />}
        {chosen && <Menu trigger={<IconButton size="sm" side="top" label="More for this still" icon={<EllipsisVertical size={14} />} />} entries={() => entriesOf(chosen)} align="end" side="top" />}
      </div>
      <Match still={!!chosen} />
      <Button size="sm" onClick={closeStills}>Done</Button>
    </div>
  );
}

function Match({ still }: { still: boolean }) {
  const selection = useProjectStore((s) => s.selection);
  const frame = useTransport((s) => s.frame);
  const clips = useSequence((seq) => matchable(seq, frame, selection).length);
  const [busy, start] = useWork('match to a still');
  const why = whyNoMatch(still, clips);
  return (
    <Button size="sm" icon={<Blend size={13} />} busy={busy} disabled={!!why} title={why ?? 'Gives it the brightness, contrast and colours of the still, as ordinary colour settings'} onClick={() => start(matchToStill)}>
      {clips > 1 ? `Match ${clips} clips to it` : 'Match the clip to it'}
    </Button>
  );
}

async function fromLibrary(): Promise<void> {
  const assetId = await pickAsset({ title: 'What do you want to compare with?', about: 'It is laid over the preview and stays among the stills of this project.', kinds: ['image'], role: 'reference' });
  if (assetId) keepStill(assetId, true);
}

function goTo({ still }: Asset): void {
  const place = still && takenAt(getProject(), still);
  if (!place) return;
  if (getProject().activeSequenceId !== place.seq.id) run('activate_sequence', { sequenceId: place.seq.id });
  seek(place.frame);
  scrollToFrame(place.frame);
}

function entriesOf(asset: Asset): MenuEntry[] {
  const { still } = asset;
  const place = still && takenAt(getProject(), still);
  return [
    { label: 'Go to where it was taken', disabled: !place, why: still?.sequenceId ? 'The timeline ends before it now, or is gone' : 'It does not come from a timeline of this project', run: () => goTo(asset) },
    { label: 'Show in media library', run: () => showInLibrary(asset.id) },
    'line',
    still ? { label: 'Take it out of the stills', run: () => keepStill(asset.id, false) } : { label: 'Keep it among the stills', run: () => keepStill(asset.id, true) },
    { label: 'Delete…', tone: 'danger', run: () => remove([asset.id]) },
  ];
}
