/** What each key action does. Which keys those are, and what they are called, is in keys/catalog.ts. */
import { sequenceDuration } from '@cutroom/core';
import type { Shortcut } from '../lib/shortcuts';
import { startNote } from '../notes/store';
import { toggleSearch } from '../search/store';
import { openSettings, useApp } from '../state/app';
import { getSequence, redo, saveNow, select, undo } from '../state/project';
import { currentFrame, jumpToEdit, pause, seek, setLoop, shuttle, step, togglePlay, useTransport } from '../state/transport';
import { openExport, setView, useView } from '../state/view';
import {
  addMarker, addTransition, copy, cut, detachAudio, duplicate, extendToPlayhead, freeze, goToMark, markRange, nudge, paste, pasteAttributes, remove, selectAll, selectFromPlayhead,
  slip, split, toggleClosedUp, toggleEnabled, toggleMuted, trimToPlayhead, zoomToFit,
} from './actions';
import { findOnTimeline } from './goTo';
import { matchBack, matchFrame } from './sourceLink';
import { zoomTo } from './timeline/view';

const flip = (key: 'snapping' | 'rippleTrim' | 'safeZones' | 'guides') => () => setView((s) => ({ [key]: !s[key] }));

export const EDITOR_SHORTCUTS: Shortcut[] = [
  { id: 'edit.play', run: togglePlay },
  { id: 'edit.backwards', run: () => shuttle(-1) },
  { id: 'edit.pause', run: pause },
  { id: 'edit.forwards', run: () => shuttle(1) },
  { id: 'edit.frame-back', run: () => step(-1) },
  { id: 'edit.frame-on', run: () => step(1) },
  { id: 'edit.frames-back', run: () => step(-10) },
  { id: 'edit.frames-on', run: () => step(10) },
  { id: 'edit.cut-back', run: () => jumpToEdit(-1) },
  { id: 'edit.cut-on', run: () => jumpToEdit(1) },
  { id: 'edit.start', run: () => seek(0) },
  { id: 'edit.end', run: () => seek(sequenceDuration(getSequence())) },
  { id: 'edit.loop', run: () => setLoop(!useTransport.getState().loop) },

  { id: 'edit.split', run: () => split() },
  { id: 'edit.split-all', run: () => split(true) },
  { id: 'edit.trim-start', run: () => trimToPlayhead('start') },
  { id: 'edit.trim-end', run: () => trimToPlayhead('end') },
  { id: 'edit.extend', run: extendToPlayhead },
  { id: 'edit.delete', run: () => remove(false) },
  { id: 'edit.ripple-delete', run: () => remove(true) },
  { id: 'edit.transition', run: () => addTransition() },
  { id: 'edit.freeze', run: freeze },

  { id: 'edit.copy', run: () => copy() },
  { id: 'edit.cut', run: cut },
  { id: 'edit.paste', run: () => paste() },
  { id: 'edit.paste-insert', run: () => paste('insert') },
  { id: 'edit.paste-look', run: () => pasteAttributes() },
  { id: 'edit.duplicate', run: duplicate },
  { id: 'edit.select-all', run: selectAll },
  { id: 'edit.select-on', run: selectFromPlayhead },
  { id: 'edit.select-none', run: () => select([]) },
  { id: 'edit.clips', run: findOnTimeline },
  { id: 'edit.match', run: matchFrame },
  { id: 'edit.match-back', run: matchBack },
  { id: 'edit.nudge-back', run: () => nudge(-1) },
  { id: 'edit.nudge-on', run: () => nudge(1) },
  { id: 'edit.nudge-back-ten', run: () => nudge(-10) },
  { id: 'edit.nudge-on-ten', run: () => nudge(10) },
  { id: 'edit.slip-back', run: () => slip(-1) },
  { id: 'edit.slip-on', run: () => slip(1) },
  { id: 'edit.enable', run: toggleEnabled },
  { id: 'edit.mute', run: toggleMuted },
  { id: 'edit.detach', run: detachAudio },

  { id: 'edit.tool-select', run: () => setView({ tool: 'select' }) },
  { id: 'edit.tool-blade', run: () => setView({ tool: 'blade' }) },
  { id: 'edit.tool-forward', run: () => setView({ tool: 'forward' }) },
  { id: 'edit.tool-roll', run: () => setView({ tool: 'roll' }) },
  { id: 'edit.tool-slip', run: () => setView({ tool: 'slip' }) },
  { id: 'edit.tool-slide', run: () => setView({ tool: 'slide' }) },
  { id: 'edit.tool-stretch', run: () => setView({ tool: 'stretch' }) },
  { id: 'edit.snapping', run: flip('snapping') },
  { id: 'edit.ripple', run: flip('rippleTrim') },
  { id: 'edit.closed-up', run: toggleClosedUp },

  { id: 'edit.marker', run: addMarker },
  { id: 'edit.note', run: startNote },
  { id: 'edit.mark-in', run: () => markRange('in') },
  { id: 'edit.mark-out', run: () => markRange('out') },
  { id: 'edit.mark-clip', run: () => markRange('clip') },
  { id: 'edit.mark-clear', run: () => markRange('clear') },
  { id: 'edit.go-in', run: () => goToMark('in') },
  { id: 'edit.go-out', run: () => goToMark('out') },

  { id: 'edit.zoom-in', run: () => zoomTo(useView.getState().zoom * 1.4, undefined, currentFrame()) },
  { id: 'edit.zoom-out', run: () => zoomTo(useView.getState().zoom / 1.4, undefined, currentFrame()) },
  { id: 'edit.zoom-fit', run: zoomToFit },
  { id: 'edit.safe-zones', run: flip('safeZones') },
  { id: 'edit.guides', run: flip('guides') },
];

export const APP_SHORTCUTS: Shortcut[] = [
  { id: 'app.search', run: toggleSearch },
  { id: 'app.ask', run: () => {
    setView({ rightTab: 'copilot', copilotOpen: true });
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-copilot-input]')?.focus());
  } },
  { id: 'app.undo', run: undo },
  { id: 'app.redo', run: redo },
  { id: 'app.save', run: () => void saveNow() },
  { id: 'app.export', run: () => openExport() },
  { id: 'app.settings', run: () => openSettings('general') },
  { id: 'app.keys', run: () => useApp.setState({ shortcutsOpen: true }) },
  { id: 'app.change-keys', run: () => openSettings('shortcuts') },
];
