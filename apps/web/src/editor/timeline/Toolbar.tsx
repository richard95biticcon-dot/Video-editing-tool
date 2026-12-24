import { allClips, exactFps, holdsSequence, mainTrack, sequenceDuration } from '@cutroom/core';
import {
  AlignHorizontalJustifyStart, ArrowRightFromLine, ChevronDown, CornerLeftUp, Diamond, Flag, ListVideo, Magnet, Maximize2, MousePointer2, MoveHorizontal, Plus, Rows3, Scissors, SplitSquareHorizontal,
  StretchHorizontal, Trash2, UnfoldHorizontal, ZoomIn, ZoomOut,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { openCompare } from '../../compare/store';
import { actionOf } from '../../keys/catalog';
import { clock } from '../../lib/format';
import { inOrder, shortNames } from '../../lib/names';
import { openPosting } from '../../posting/store';
import { getProject, getSequence, run, select, useProject, useProjectStore, useSequence } from '../../state/project';
import { currentFrame } from '../../state/transport';
import { setView, useView, type Tool } from '../../state/view';
import { Button, IconButton, Menu, Slider, type MenuEntry } from '../../ui';
import { addMarker, addTransition, deleteTimeline, remove, split, toggleClosedUp, zoomToFit } from '../actions';
import { findOnTimeline } from '../goTo';
import { dubLabel, openDub } from '../dub/work';
import { openSharing } from '../endCard/sharing';
import { markedPart, ownVideoEntries } from '../passage';
import { copyInShape } from '../shape';
import { openShorter } from '../shorter/ShorterDialog';
import { openTable } from '../table/TableDialog';
import { Step } from '../versions/Step';
import { expected, updateLabel } from '../versions/update';
import { openVersions } from '../versions/VersionsDialog';
import { MAX_ZOOM, MIN_ZOOM } from './geometry';
import { nameTimeline } from './naming';
import css from './timeline.module.css';
import { zoomTo } from './view';

/** What each one does is written once, in keys/catalog.ts. */
export const TOOLS: { id: Tool; icon: ReactNode }[] = [
  { id: 'select', icon: <MousePointer2 size={15} /> },
  { id: 'blade', icon: <Scissors size={15} /> },
  { id: 'forward', icon: <ArrowRightFromLine size={15} /> },
  { id: 'roll', icon: <SplitSquareHorizontal size={15} /> },
  { id: 'slip', icon: <MoveHorizontal size={15} /> },
  { id: 'slide', icon: <UnfoldHorizontal size={15} /> },
  { id: 'stretch', icon: <StretchHorizontal size={15} /> },
];

export function Toolbar() {
  const tool = useView((s) => s.tool);
  const snapping = useView((s) => s.snapping);
  const ripple = useView((s) => s.rippleTrim);
  const zoom = useView((s) => s.zoom);
  const anything = useProjectStore((s) => s.selection.length > 0 || s.focus !== null);
  const list = useView((s) => s.clipList);
  const closed = useSequence((s) => Boolean(s.closedUp));
  return (
    <div className={css.toolbar} role="toolbar" aria-label="Timeline tools">
      <IconButton label={list ? 'Close the list of clips' : 'List every clip, to find one and jump to it'} shortcut="edit.clips" icon={<ListVideo size={15} />} on={list} onClick={() => (list ? setView({ clipList: false }) : findOnTimeline())} />
      <SequencePicker />
      <BackOut />
      <Step />
      <i />
      {TOOLS.map((t) => <IconButton key={t.id} label={actionOf(`edit.tool-${t.id}`)!.label} shortcut={`edit.tool-${t.id}`} icon={t.icon} on={tool === t.id} onClick={() => setView({ tool: t.id })} />)}
      <i />
      <IconButton label="Split at the playhead" shortcut="edit.split" icon={<Scissors size={15} style={{ transform: 'rotate(-90deg)' }} />} onClick={() => split()} />
      <IconButton label="Add a transition" shortcut="edit.transition" icon={<Diamond size={15} />} onClick={() => addTransition()} />
      <IconButton label="Add a marker" shortcut="edit.marker" icon={<Flag size={15} />} onClick={addMarker} />
      <IconButton label="Delete" shortcut="edit.delete" icon={<Trash2 size={15} />} disabled={!anything} onClick={() => remove(false)} />
      <div className={css.spacer} />
      <IconButton label={closed ? 'The main track stays without gaps' : 'Keep the main track without gaps'} shortcut="edit.closed-up" icon={<AlignHorizontalJustifyStart size={15} />} on={closed} onClick={toggleClosedUp} />
      <IconButton label={ripple ? 'Later clips follow when you trim' : 'Later clips stay when you trim'} shortcut="edit.ripple" icon={<Rows3 size={15} />} on={ripple} onClick={() => setView({ rippleTrim: !ripple })} />
      <IconButton label="Snapping" shortcut="edit.snapping" icon={<Magnet size={15} />} on={snapping} onClick={() => setView({ snapping: !snapping })} />
      <i />
      <IconButton label="Zoom out" shortcut="edit.zoom-out" icon={<ZoomOut size={15} />} onClick={() => zoomTo(zoom / 1.4, undefined, currentFrame())} />
      <div className={css.zoom}>
        <Slider label="Timeline zoom" value={Math.log(zoom)} min={Math.log(MIN_ZOOM)} max={Math.log(MAX_ZOOM)} step={0.01} onChange={(v) => zoomTo(Math.exp(v), undefined, currentFrame())} />
      </div>
      <IconButton label="Zoom in" shortcut="edit.zoom-in" icon={<ZoomIn size={15} />} onClick={() => zoomTo(zoom * 1.4, undefined, currentFrame())} />
      <IconButton label="Fit everything" shortcut="edit.zoom-fit" icon={<Maximize2 size={15} />} onClick={zoomToFit} />
    </div>
  );
}

/** Another timeline as one clip at the playhead. What comes later makes room, so an intro and an end card land where one expects them. */
function putIn(sequenceId: string): void {
  const made = run('add_sequence', { sequenceId, at: currentFrame() / exactFps(getSequence().fps), mode: 'insert' });
  if (made) select([made.output.clipId]);
}

/** The timelines, and what can be done with the open one. The command search offers the same. */
export function sequenceEntries(): MenuEntry[] {
  const { sequences, activeSequenceId: activeId, ad: { variants } } = getProject();
  // Small moving graphics are opened from their clip. Dozens of them would hide the timelines.
  const all = Object.values(sequences).filter((s) => !s.scene || s.id === activeId).sort((a, b) => a.createdAt - b.createdAt);
  const seq = getSequence();
  const made = new Set(variants.map((v) => v.sequenceId));
  const line = (s: (typeof all)[number], name = s.name): MenuEntry => ({ label: `${name}  ·  ${clock(sequenceDuration(s) / s.fps)}`, checked: s.id === activeId, run: () => void run('activate_sequence', { sequenceId: s.id }) });
  const plain = all.filter((s) => !made.has(s.id));
  const ads = all.filter((s) => made.has(s.id)).sort((a, b) => inOrder(a.name, b.name));
  const names = shortNames(ads.map((s) => s.name));
  const others = expected(getProject(), seq).map((v) => v.seq);
  const inside = plain.filter((s) => s.id !== activeId && allClips(s).length > 0 && !holdsSequence(getProject(), s, activeId));
  const part = markedPart();
  return [
    ...plain.slice(0, 30).map((s) => line(s)),
    ads.length > 0 && { label: `Ad versions (${ads.length})`, items: ads.map((s, i) => line(s, names[i])) },
    'line',
    { label: 'New sequence', icon: <Plus size={14} />, items: ['9:16', '4:5', '1:1', '16:9'].map((aspect) => ({ label: { '9:16': 'Vertical 9:16', '4:5': 'Feed 4:5', '1:1': 'Square 1:1', '16:9': 'Wide 16:9' }[aspect]!, run: () => void run('create_sequence', { name: `Sequence ${all.length + 1}`, aspect }) })) },
    { label: 'Copy into another shape', items: ['9:16', '4:5', '1:1', '16:9'].map((aspect) => ({ label: aspect, run: () => copyInShape(aspect) })) },
    { label: 'Duplicate', run: () => void run('duplicate_sequence', {}) },
    { label: 'Rename', run: nameTimeline },
    part && { label: 'Marked part as its own video', items: ownVideoEntries(() => [part], () => '') },
    { label: 'Shorter version', run: openShorter },
    { label: dubLabel(seq), run: () => openDub() },
    { label: 'Fill from a table', run: () => openTable(seq.id) },
    { label: 'Texts for the post', run: () => openPosting(seq.id) },
    inside.length > 0 && { label: 'Put another one in here', items: inside.slice(0, 30).map((s) => ({ label: s.name, run: () => putIn(s.id) })) },
    all.length > 1 && { label: updateLabel(others), run: () => openVersions(seq.id) },
    all.length > 1 && { label: 'Same end card in other videos', disabled: !mainTrack(seq)?.clips.length, why: 'It has no shots yet.', run: () => openSharing(seq.id) },
    { label: 'What changed', run: () => openCompare() },
    'line',
    { label: `Delete "${seq.name}"`, tone: 'danger', disabled: all.length === 1, why: 'A project needs one timeline at least.', run: () => deleteTimeline(seq.id) },
  ];
}

/** The way back out of a timeline that lies in another one. */
function BackOut() {
  const outer = useProject(({ sequences, activeSequenceId: id }) => Object.values(sequences).find((s) => s.tracks.some((t) => t.clips.some((c) => c.sequenceId === id))));
  if (!outer) return null;
  const back = () => {
    const { id } = getSequence();
    run('activate_sequence', { sequenceId: outer.id });
    select(allClips(getSequence()).flatMap(({ clip }) => (clip.sequenceId === id ? [clip.id] : [])).slice(0, 1));
  };
  return <IconButton label={`Back to "${outer.name}", which this is part of`} icon={<CornerLeftUp size={15} />} onClick={back} />;
}

function SequencePicker() {
  const name = useSequence((s) => s.name);
  // Ads share their beginning, and a narrow button would show nothing else.
  const short = useProject(({ ad, sequences, activeSequenceId }) => {
    const ads = ad.variants.flatMap((v) => sequences[v.sequenceId] ?? []);
    return shortNames(ads.map((s) => s.name))[ads.findIndex((s) => s.id === activeSequenceId)];
  });
  return (
    <Menu
      trigger={
        <Button variant="ghost" size="sm" className={css.sequence} aria-label={`Sequence: ${name}`} title={name}>
          <span>{short ?? name}</span>
          <ChevronDown size={13} />
        </Button>
      }
      entries={sequenceEntries}
    />
  );
}
