import { sequenceDuration } from '@cutroom/core';
import type { Shortcut } from '../lib/shortcuts';
import { useApp } from '../state/app';
import { getSequence, redo, saveNow, select, undo } from '../state/project';
import { currentFrame, jumpToEdit, pause, seek, setLoop, shuttle, step, togglePlay, useTransport } from '../state/transport';
import { setView, useView } from '../state/view';
import { addMarker, addTransition, copy, cut, duplicate, freeze, markRange, nudge, paste, pasteAttributes, remove, selectAll, slip, split, toggleEnabled, toggleMuted, trimToPlayhead, zoomToFit } from './actions';
import { TOOLS } from './timeline/Toolbar';
import { zoomTo } from './timeline/view';

const flip = (key: 'snapping' | 'rippleTrim' | 'safeZones' | 'guides') => () => setView((s) => ({ [key]: !s[key] }));

export const EDITOR_SHORTCUTS: Shortcut[] = [
  { group: 'Play', keys: 'space', label: 'Play or pause', run: togglePlay },
  { group: 'Play', keys: 'j', label: 'Play backwards; again for faster', run: () => shuttle(-1) },
  { group: 'Play', keys: 'k', label: 'Pause', run: pause },
  { group: 'Play', keys: 'l', label: 'Play forwards; again for faster', run: () => shuttle(1) },
  { group: 'Play', keys: 'left', label: 'One frame back', run: () => step(-1) },
  { group: 'Play', keys: 'right', label: 'One frame forward', run: () => step(1) },
  { group: 'Play', keys: 'shift+left', label: 'Ten frames back', run: () => step(-10) },
  { group: 'Play', keys: 'shift+right', label: 'Ten frames forward', run: () => step(10) },
  { group: 'Play', keys: 'up', label: 'Previous cut', run: () => jumpToEdit(-1) },
  { group: 'Play', keys: 'down', label: 'Next cut', run: () => jumpToEdit(1) },
  { group: 'Play', keys: 'home', label: 'Go to the start', run: () => seek(0) },
  { group: 'Play', keys: 'end', label: 'Go to the end', run: () => seek(sequenceDuration(getSequence())) },
  { group: 'Play', keys: 'shift+l', label: 'Loop on or off', run: () => setLoop(!useTransport.getState().loop) },

  { group: 'Cut', keys: 's', also: ['mod+k', 'c'], label: 'Split at the playhead', run: () => split() },
  { group: 'Cut', keys: 'mod+shift+k', label: 'Split every track', run: () => split(true) },
  { group: 'Cut', keys: '[', label: 'Cut away everything before the playhead', run: () => trimToPlayhead('start') },
  { group: 'Cut', keys: ']', label: 'Cut away everything after the playhead', run: () => trimToPlayhead('end') },
  { group: 'Cut', keys: 'del', label: 'Delete', run: () => remove(false) },
  { group: 'Cut', keys: 'shift+del', label: 'Delete and close the gap', run: () => remove(true) },
  { group: 'Cut', keys: 't', also: ['mod+t'], label: 'Add a dissolve at the nearest cut', run: () => addTransition() },
  { group: 'Cut', keys: 'shift+f', label: 'Freeze this frame', run: freeze },

  { group: 'Clips', keys: 'mod+c', label: 'Copy', run: () => copy() },
  { group: 'Clips', keys: 'mod+x', label: 'Cut', run: cut },
  { group: 'Clips', keys: 'mod+v', label: 'Paste at the playhead', run: () => paste() },
  { group: 'Clips', keys: 'mod+alt+v', label: 'Paste and push later clips along', run: () => paste('insert') },
  { group: 'Clips', keys: 'mod+shift+v', label: 'Paste the look onto the selection', run: () => pasteAttributes() },
  { group: 'Clips', keys: 'mod+d', label: 'Duplicate', run: duplicate },
  { group: 'Clips', keys: 'mod+a', label: 'Select everything', run: selectAll },
  { group: 'Clips', keys: 'esc', label: 'Select nothing', run: () => select([]) },
  { group: 'Clips', keys: 'alt+left', label: 'Move one frame earlier', run: () => nudge(-1) },
  { group: 'Clips', keys: 'alt+right', label: 'Move one frame later', run: () => nudge(1) },
  { group: 'Clips', keys: 'alt+shift+left', label: 'Move ten frames earlier', run: () => nudge(-10) },
  { group: 'Clips', keys: 'alt+shift+right', label: 'Move ten frames later', run: () => nudge(10) },
  { group: 'Clips', keys: ',', label: 'Slip one frame earlier in the source', run: () => slip(-1) },
  { group: 'Clips', keys: '.', label: 'Slip one frame later in the source', run: () => slip(1) },
  { group: 'Clips', keys: 'shift+e', label: 'Turn clips on or off', run: toggleEnabled },
  { group: 'Clips', keys: 'shift+m', label: 'Mute or unmute', run: toggleMuted },

  ...TOOLS.map((t): Shortcut => ({ group: 'Tools', keys: t.shortcut.toLowerCase(), label: `${t.label}: ${t.about.toLowerCase()}`, run: () => setView({ tool: t.id }) })),
  { group: 'Tools', keys: 'shift+s', label: 'Snapping on or off', run: flip('snapping') },
  { group: 'Tools', keys: 'q', label: 'Later clips follow when trimming', run: flip('rippleTrim') },

  { group: 'Marks', keys: 'm', label: 'Add a marker', run: addMarker },
  { group: 'Marks', keys: 'i', label: 'Set the in point', run: () => markRange('in') },
  { group: 'Marks', keys: 'o', label: 'Set the out point', run: () => markRange('out') },
  { group: 'Marks', keys: 'x', label: 'Mark the clip', run: () => markRange('clip') },
  { group: 'Marks', keys: 'shift+x', label: 'Clear in and out', run: () => markRange('clear') },

  { group: 'View', keys: '=', also: ['+', 'mod+='], label: 'Zoom in', run: () => zoomTo(useView.getState().zoom * 1.4, undefined, currentFrame()) },
  { group: 'View', keys: '-', also: ['mod+-'], label: 'Zoom out', run: () => zoomTo(useView.getState().zoom / 1.4, undefined, currentFrame()) },
  { group: 'View', keys: 'shift+z', label: 'Fit everything', run: zoomToFit },
  { group: 'View', keys: 'g', label: 'Safe zones on or off', run: flip('safeZones') },
  { group: 'View', keys: "'", label: 'Centre guides on or off', run: flip('guides') },
];

export const APP_SHORTCUTS: Shortcut[] = [
  { group: 'App', keys: 'mod+z', label: 'Undo', run: undo },
  { group: 'App', keys: 'mod+shift+z', also: ['mod+y'], label: 'Redo', run: redo },
  { group: 'App', keys: 'mod+s', label: 'Save now (it also saves by itself)', always: true, run: () => void saveNow() },
  { group: 'App', keys: 'mod+j', label: 'Ask the AI', always: true, run: () => {
    setView({ rightTab: 'copilot', copilotOpen: true });
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-copilot-input]')?.focus());
  } },
  { group: 'App', keys: '?', label: 'Show these shortcuts', run: () => useApp.setState({ shortcutsOpen: true }) },
];
