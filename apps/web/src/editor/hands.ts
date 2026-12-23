/** What the editor says to hands that come from another editor, or that type beside a field. */
import { isFootage } from '@cutroom/core';
import { actionOf } from '../keys/catalog';
import { knownElsewhere } from '../keys/habits';
import { currentKeys } from '../keys/store';
import { list } from '../lib/format';
import { mac } from '../lib/platform';
import { printCombo, type Listener } from '../lib/shortcuts';
import { openSettings, toast, useApp } from '../state/app';
import { getProject, undoTo, useProjectStore } from '../state/project';
import { useView } from '../state/view';
import { controls } from './panels/media/SourceViewer';
import { useMedia } from './panels/media/store';
import { showSource } from './sourceLink';

const newest = (): number => useProjectStore.getState().history.past.at(-1)?.id ?? 0;

const newestMessage = (): number => useApp.getState().said[0]?.id ?? 0;

let start = { step: 0, view: useView.getState(), message: 0 };
/** Once is enough to know it. */
const told = new Set<string>();

/** Does an action of the source viewer. With nothing open there it says what is missing, and offers the file that is most likely meant. */
export function fromViewer(id: string): void {
  if (controls.act(id)) return;
  const { source, picked } = useMedia.getState();
  const file = [source, ...(picked.length === 1 ? picked : [])].map((one) => getProject().assets[one ?? '']).find((a) => a?.status === 'ready' && isFootage(a));
  toast('Open a file in the source viewer first.', {
    detail: `"${actionOf(id)!.label}" takes the part that is marked there. A double-click on a file in the library opens it.`,
    ...(file && { action: { label: source ? 'Show the viewer' : 'Open the selected file', run: () => showSource(file.id) } }),
  });
}

export const EDITOR_HANDS: Listener = {
  first: () => {
    start = { step: newest(), view: useView.getState(), message: newestMessage() };
  },
  word() {
    const { step, view, message } = start;
    // What those shortcuts had to say is of no interest any more.
    useApp.setState(({ toasts, said }) => ({ toasts: toasts.filter((t) => t.id <= message), said: said.filter((t) => t.id <= message) }));
    const [edits, looks] = [newest() !== step, useView.getState() !== view];
    toast('That looked like typing, but no field was open for it.', {
      ...((edits || looks) && {
        detail: edits ? 'The first letters ran as shortcuts and changed something.' : 'The first letters ran as shortcuts.',
        action: {
          label: 'Take that back',
          run() {
            if (edits) undoTo(step);
            useView.setState(view);
          },
        },
      }),
    });
  },
  unknown(combo) {
    const known = told.has(combo) ? null : knownElsewhere(combo, currentKeys(), mac);
    if (!known) return;
    told.add(combo);
    const { action, editors } = known;
    const here = currentKeys().get(action.id)?.[0];
    toast(`${printCombo(combo)} does nothing here.`, {
      detail: `In ${list(editors)} it is "${action.label}". ${here ? `Here that is ${printCombo(here)}.` : ''} You can take over the keys of those editors.`.replace('  ', ' '),
      action: { label: 'Choose the keys', run: () => openSettings('shortcuts') },
    });
  },
};
