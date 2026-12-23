/** Opens and closes the recording window. */
import { placeNow } from '../state/perProject';
import { closeFeeds } from './feeds';
import { allArrived, plainOrder, startCounting } from './keep';
import { choose, getRecord, idle, setRecord, useChoices, type Kept, type Order } from './store';
import { abandon, cancel, throwAway } from './take';

/** Tells whoever opened the window what came of it. */
let answer: (kept: Kept[]) => void = () => {};

export const isRecorderOpen = (): boolean => getRecord().order !== null;

/** Resolves once the window is closed and every take that was kept is in the project. */
export function openRecorder(order: Order): Promise<Kept[]> {
  if (isRecorderOpen()) return Promise.resolve([]);
  const lines = order.lines ?? [];
  const { textFor } = useChoices.getState();
  choose({ textFor: placeNow(), ...(textFor && textFor !== placeNow() ? { text: '' } : {}) });
  if (order.text !== undefined || lines.length) choose({ prompter: true });
  if (order.text !== undefined) choose({ text: order.text });
  // The place the window was opened from may have no use for two files.
  if (!order.both && useChoices.getState().source === 'both') choose({ source: 'camera' });
  startCounting();
  setRecord({ ...idle(), order, waiting: order.openedBy !== undefined, lineId: lines.find((l) => !l.filmed)?.id ?? lines[0]?.id ?? null });
  return new Promise((resolve) => { answer = resolve; });
}

export const record = (): void => void openRecorder(plainOrder());

function shut(): void {
  closeFeeds();
  setRecord(idle());
  void allArrived().then(answer);
}

/** Closes for good. A take that was not kept is deleted. */
export function closeRecorder(): void {
  if (!isRecorderOpen()) return;
  cancel();
  void throwAway();
  shut();
}

/** The page of the project was left. What was recorded and not kept stays on disk for the next time. */
export function leaveRecorder(): void {
  if (!isRecorderOpen()) return;
  abandon();
  shut();
}
