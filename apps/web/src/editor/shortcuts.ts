/** What each key action does. Which keys those are, and what they are called, is in keys/catalog.ts. */
import { sequenceDuration } from '@cutroom/core';
import { speakToCopilot } from '../ai/chat/voice';
import { KEYS, openHelp } from '../help/store';
import type { Shortcut } from '../lib/shortcuts';
import { doAgain, runNumber } from '../macros';
import { startNote } from '../notes/store';
import { toggleSearch } from '../search/store';
import { openSettings, showError } from '../state/app';
import { getSequence, redoHere, saveNow, select, undoHere } from '../state/project';
import { currentFrame, jumpToEdit, pause, seek, setLoop, shuttle, step, togglePlay, useTransport } from '../state/transport';
import { openExport, setView, useView } from '../state/view';
import { switchTake } from '../takes/clip';
import { openWording } from '../wording/store';
import {
  addMarker, addTransition, copy, cut, detachAudio, duplicate, extendToPlayhead, freeze, goToMark, markRange, nudge, paste, pasteAttributes, remove, selectAll, selectFromPlayhead,
  group, join, louder, nest, slip, split, swap, toggleClosedUp, toggleEnabled, toggleLink, toggleMuted, trimToPlayhead, ungroup, zoomToFit,
} from './actions';
import { findOnTimeline } from './goTo';
import { fromViewer } from './hands';
import { typeLength, typeSpeed, typeVolume } from './inspector/typeInto';
import { chooseLayout, chooseOwn } from './layouts/store';
import { matchBack, matchFrame } from './sourceLink';
import { chosenPlace } from './preview/chosen';
import { flipNear, lookCloser } from './preview/near';
import { saveStill } from './preview/still';
import { flipStill } from './stills/store';
import { zoomTo } from './timeline/view';
import { closeTrim, nextSide, openNearest, putHere, runOn, stepCut, trimBy, trimming, watchCut } from './trim/store';

const flip = (key: 'snapping' | 'rippleTrim' | 'safeZones' | 'guides') => () => setView((s) => ({ [key]: !s[key] }));

export const EDITOR_SHORTCUTS: Shortcut[] = [
  // First, because while a cut is trimmed the keys of the player work on that cut.
  { id: 'trim.back', run: () => trimBy(-1), when: trimming },
  { id: 'trim.on', run: () => trimBy(1), when: trimming },
  { id: 'trim.back-five', run: () => trimBy(-5), when: trimming },
  { id: 'trim.on-five', run: () => trimBy(5), when: trimming },
  { id: 'trim.run-back', run: () => runOn(-1), when: trimming },
  { id: 'trim.here', run: putHere, when: trimming },
  { id: 'trim.run-on', run: () => runOn(1), when: trimming },
  { id: 'trim.around', run: watchCut, when: trimming },
  { id: 'trim.side', run: nextSide, when: trimming },
  { id: 'trim.cut-back', run: () => stepCut(-1), when: trimming },
  { id: 'trim.cut-on', run: () => stepCut(1), when: trimming },
  { id: 'trim.done', run: closeTrim, when: trimming },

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
  { id: 'edit.join', run: join },
  { id: 'edit.trim-start', run: () => trimToPlayhead('start') },
  { id: 'edit.trim-end', run: () => trimToPlayhead('end') },
  { id: 'edit.extend', run: extendToPlayhead },
  { id: 'edit.trim', run: openNearest },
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
  { id: 'edit.swap-back', run: () => swap(-1) },
  { id: 'edit.swap-on', run: () => swap(1) },
  { id: 'edit.slip-back', run: () => slip(-1) },
  { id: 'edit.slip-on', run: () => slip(1) },
  { id: 'edit.take-on', run: () => switchTake() },
  { id: 'edit.take-back', run: () => switchTake(true) },
  { id: 'edit.enable', run: toggleEnabled },
  { id: 'edit.mute', run: toggleMuted },
  { id: 'edit.detach', run: detachAudio },
  { id: 'edit.volume', run: typeVolume },
  { id: 'edit.louder', run: () => louder(1) },
  { id: 'edit.quieter', run: () => louder(-1) },
  { id: 'edit.speed', run: typeSpeed },
  { id: 'edit.length', run: typeLength },
  { id: 'edit.group', run: group },
  { id: 'edit.ungroup', run: ungroup },
  { id: 'edit.link', run: toggleLink },
  { id: 'edit.nest', run: nest },

  { id: 'edit.again', run: doAgain },
  { id: 'edit.macro-1', run: () => void runNumber(1) },
  { id: 'edit.macro-2', run: () => void runNumber(2) },
  { id: 'edit.macro-3', run: () => void runNumber(3) },
  { id: 'edit.macro-4', run: () => void runNumber(4) },
  { id: 'edit.macro-5', run: () => void runNumber(5) },
  { id: 'edit.macro-6', run: () => void runNumber(6) },
  { id: 'edit.macro-7', run: () => void runNumber(7) },
  { id: 'edit.macro-8', run: () => void runNumber(8) },
  { id: 'edit.macro-9', run: () => void runNumber(9) },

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
  { id: 'edit.near', run: () => flipNear(chosenPlace()) },
  { id: 'edit.nearer', run: () => lookCloser(1.4) },
  { id: 'edit.farther', run: () => lookCloser(1 / 1.4) },
  { id: 'edit.still', run: () => void saveStill().catch(showError) },
  { id: 'edit.compare', run: flipStill },

  { id: 'edit.layout-cut', run: () => chooseLayout('cut') },
  { id: 'edit.layout-words', run: () => chooseLayout('words') },
  { id: 'edit.layout-colour', run: () => chooseLayout('colour') },
  { id: 'edit.layout-sound', run: () => chooseLayout('sound') },
  { id: 'edit.layout-review', run: () => chooseLayout('review') },
  { id: 'edit.layout-own-1', run: () => chooseOwn(1) },
  { id: 'edit.layout-own-2', run: () => chooseOwn(2) },
  { id: 'edit.layout-own-3', run: () => chooseOwn(3) },
  { id: 'edit.layout-own-4', run: () => chooseOwn(4) },

  // With a file open beside the timeline these work from everywhere. They come last: a key that means something on the timeline goes on doing that.
  { id: 'viewer.insert', run: () => fromViewer('viewer.insert') },
  { id: 'viewer.overwrite', run: () => fromViewer('viewer.overwrite') },
  { id: 'viewer.top', run: () => fromViewer('viewer.top') },
  { id: 'viewer.append', run: () => fromViewer('viewer.append') },
  { id: 'viewer.fit', run: () => fromViewer('viewer.fit') },
  { id: 'viewer.subclip', run: () => fromViewer('viewer.subclip') },
];

export const APP_SHORTCUTS: Shortcut[] = [
  { id: 'app.search', run: toggleSearch },
  { id: 'app.wording', run: () => openWording() },
  { id: 'app.ask', run: () => {
    setView({ rightTab: 'copilot', copilotOpen: true });
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-copilot-input]')?.focus());
  } },
  { id: 'app.speak', run: speakToCopilot },
  { id: 'app.undo', run: undoHere },
  { id: 'app.redo', run: redoHere },
  { id: 'app.save', run: () => void saveNow() },
  { id: 'app.export', run: () => openExport() },
  { id: 'app.settings', run: () => openSettings('general') },
  { id: 'app.keys', run: () => openHelp(KEYS) },
  { id: 'app.change-keys', run: () => openSettings('shortcuts') },
];
