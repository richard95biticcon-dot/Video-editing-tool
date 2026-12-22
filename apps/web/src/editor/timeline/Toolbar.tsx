import { sequenceDuration } from '@cutroom/core';
import {
  ArrowRightFromLine, ChevronDown, Diamond, Flag, Magnet, Maximize2, MousePointer2, MoveHorizontal, Plus, Rows3, Scissors, SplitSquareHorizontal,
  StretchHorizontal, Trash2, UnfoldHorizontal, ZoomIn, ZoomOut,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { clock } from '../../lib/format';
import { getSequence, run, useProject, useProjectStore, useSequence } from '../../state/project';
import { currentFrame } from '../../state/transport';
import { setView, useView, type Tool } from '../../state/view';
import { Button, IconButton, Menu, Slider, type MenuEntry } from '../../ui';
import { addMarker, addTransition, remove, split, zoomToFit } from '../actions';
import { openShorter } from '../shorter/ShorterDialog';
import { MAX_ZOOM, MIN_ZOOM } from './geometry';
import css from './timeline.module.css';
import { zoomTo } from './view';

export const TOOLS: { id: Tool; label: string; about: string; shortcut: string; icon: ReactNode }[] = [
  { id: 'select', label: 'Select', about: 'Move and trim clips', shortcut: 'v', icon: <MousePointer2 size={15} /> },
  { id: 'blade', label: 'Blade', about: 'Click to cut; Shift cuts every track', shortcut: 'b', icon: <Scissors size={15} /> },
  { id: 'forward', label: 'Select forward', about: 'Everything from here on', shortcut: 'a', icon: <ArrowRightFromLine size={15} /> },
  { id: 'roll', label: 'Roll', about: 'Move a cut without changing the length', shortcut: 'n', icon: <SplitSquareHorizontal size={15} /> },
  { id: 'slip', label: 'Slip', about: 'Show a different part of the shot', shortcut: 'y', icon: <MoveHorizontal size={15} /> },
  { id: 'slide', label: 'Slide', about: 'Move a clip between its neighbours', shortcut: 'u', icon: <UnfoldHorizontal size={15} /> },
  { id: 'stretch', label: 'Stretch', about: 'Drag the end to change speed', shortcut: 'r', icon: <StretchHorizontal size={15} /> },
];

export function Toolbar() {
  const tool = useView((s) => s.tool);
  const snapping = useView((s) => s.snapping);
  const ripple = useView((s) => s.rippleTrim);
  const zoom = useView((s) => s.zoom);
  const anything = useProjectStore((s) => s.selection.length > 0 || s.focus !== null);
  return (
    <div className={css.toolbar} role="toolbar" aria-label="Timeline tools">
      <SequencePicker />
      <i />
      {TOOLS.map((t) => <IconButton key={t.id} label={`${t.label}: ${t.about}`} shortcut={t.shortcut} icon={t.icon} on={tool === t.id} onClick={() => setView({ tool: t.id })} />)}
      <i />
      <IconButton label="Split at the playhead" shortcut="s" icon={<Scissors size={15} style={{ transform: 'rotate(-90deg)' }} />} onClick={() => split()} />
      <IconButton label="Add a transition" shortcut="t" icon={<Diamond size={15} />} onClick={() => addTransition()} />
      <IconButton label="Add a marker" shortcut="m" icon={<Flag size={15} />} onClick={addMarker} />
      <IconButton label="Delete" shortcut="del" icon={<Trash2 size={15} />} disabled={!anything} onClick={() => remove(false)} />
      <div className={css.spacer} />
      <IconButton label={ripple ? 'Later clips follow when you trim' : 'Later clips stay when you trim'} shortcut="q" icon={<Rows3 size={15} />} on={ripple} onClick={() => setView({ rippleTrim: !ripple })} />
      <IconButton label="Snapping" shortcut="shift+s" icon={<Magnet size={15} />} on={snapping} onClick={() => setView({ snapping: !snapping })} />
      <i />
      <IconButton label="Zoom out" shortcut="-" icon={<ZoomOut size={15} />} onClick={() => zoomTo(zoom / 1.4, undefined, currentFrame())} />
      <div className={css.zoom}>
        <Slider label="Timeline zoom" value={Math.log(zoom)} min={Math.log(MIN_ZOOM)} max={Math.log(MAX_ZOOM)} step={0.01} onChange={(v) => zoomTo(Math.exp(v), undefined, currentFrame())} />
      </div>
      <IconButton label="Zoom in" shortcut="=" icon={<ZoomIn size={15} />} onClick={() => zoomTo(zoom * 1.4, undefined, currentFrame())} />
      <IconButton label="Fit everything" shortcut="shift+z" icon={<Maximize2 size={15} />} onClick={zoomToFit} />
    </div>
  );
}

function SequencePicker() {
  const name = useSequence((s) => s.name);
  const sequences = useProject((p) => p.sequences);
  const activeId = useProject((p) => p.activeSequenceId);
  const variants = useProject((p) => p.ad.variants);
  const entries = (): MenuEntry[] => {
    const all = Object.values(sequences).sort((a, b) => a.createdAt - b.createdAt);
    const seq = getSequence();
    const made = new Set(variants.map((v) => v.sequenceId));
    const line = (s: (typeof all)[number]): MenuEntry => ({ label: `${s.name}  ·  ${clock(sequenceDuration(s) / s.fps)}`, checked: s.id === activeId, run: () => void run('activate_sequence', { sequenceId: s.id }) });
    const plain = all.filter((s) => !made.has(s.id));
    const ads = all.filter((s) => made.has(s.id));
    return [
      ...plain.slice(0, 30).map(line),
      ads.length > 0 && { label: `Ad versions (${ads.length})`, items: ads.map(line) },
      'line',
      { label: 'New sequence', icon: <Plus size={14} />, items: ['9:16', '4:5', '1:1', '16:9'].map((aspect) => ({ label: { '9:16': 'Vertical 9:16', '4:5': 'Feed 4:5', '1:1': 'Square 1:1', '16:9': 'Wide 16:9' }[aspect]!, run: () => void run('create_sequence', { name: `Sequence ${all.length + 1}`, aspect }) })) },
      { label: 'Copy into another shape', items: ['9:16', '4:5', '1:1', '16:9'].map((aspect) => ({ label: aspect, run: () => void run('duplicate_sequence', { aspect }) })) },
      { label: 'Duplicate', run: () => void run('duplicate_sequence', {}) },
      { label: 'Shorter version', run: openShorter },
      { label: `Delete "${seq.name}"`, tone: 'danger', disabled: all.length === 1, run: () => void run('delete_sequence', { sequenceId: seq.id }) },
    ];
  };
  return (
    <Menu
      trigger={
        <Button variant="ghost" size="sm" className={css.sequence} aria-label={`Sequence: ${name}`}>
          <span>{name}</span>
          <ChevronDown size={13} />
        </Button>
      }
      entries={entries}
    />
  );
}
