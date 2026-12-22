/** What can go wrong with a camera, a microphone or a screen, in words that say what to do. */
import type { FeedKind, Trouble } from './store';

const say = (message: string, hint: string): Trouble => ({ message, hint });

const MAC = (pane: string) => `On a Mac, the browser also needs it in System Settings, Privacy & Security, ${pane}.`;

const DEVICE = (device: 'camera' | 'microphone', pane: string, instead: string): Record<string, Trouble> => ({
  NotAllowedError: say(`The browser does not let this page use the ${device}.`, `Allow it with the icon beside the address, then try again. ${MAC(pane)}`),
  NotFoundError: say(`No ${device} was found.`, `Plug one in or switch it on, then try again. ${instead}`),
  OverconstrainedError: say(`That ${device} is not there any more.`, 'Choose another one.'),
  NotReadableError: say(`The ${device} is busy.`, 'Another program or tab is using it, a video call for example. Close that one, then try again.'),
});

const REASONS: Record<FeedKind, Record<string, Trouble>> = {
  camera: DEVICE('camera', 'Camera', 'You can also record the screen alone, or bring in what you filmed with a phone.'),
  microphone: DEVICE('microphone', 'Microphone', 'Or choose "No microphone".'),
  screen: {
    NotAllowedError: say('Nothing was chosen to be recorded.', `Press the button again and pick a tab, a window or the whole screen. ${MAC('Screen & System Audio Recording')}`),
    NotFoundError: say('The browser found no screen it can record.', 'Try again, or record the screen with another program and bring the file in.'),
    NotReadableError: say('The system does not hand over this picture.', `Pick another window or the whole screen. ${MAC('Screen & System Audio Recording')}`),
    NotSupportedError: say('This browser cannot record a screen.', 'Open Cutroom in Chrome, Edge, Firefox or Safari on a computer.'),
  },
};
// Some browsers use this name when the device exists but does not start.
for (const reasons of Object.values(REASONS)) reasons.AbortError = reasons.NotReadableError!;

/** Browsers hand out cameras only to pages they consider safe, and an address in the local network is not one of those. */
const UNSAFE = say('The browser does not hand out cameras and microphones at this address.', 'Open Cutroom on the computer it runs on, at the address that begins with http://localhost.');

export function troubleOf(kind: FeedKind, error: unknown): Trouble {
  const { name = '', message = '' } = error instanceof Error ? error : {};
  if (name === 'SecurityError') return UNSAFE;
  return REASONS[kind][name] ?? say(kind === 'screen' ? 'The screen could not be opened.' : `The ${kind} could not be opened.`, message ? `The browser says: ${message}` : 'Try again, or restart the browser.');
}

/** A device that worked and is gone. */
export const ended = (kind: FeedKind): Trouble => ({
  camera: say('The camera was disconnected.', 'Plug it in again, or choose another one.'),
  microphone: say('The microphone was disconnected.', 'Plug it in again, or choose another one.'),
  screen: say('Sharing has ended.', 'The tab or window was closed, or "Stop sharing" was pressed. Choose again what to show.'),
})[kind];

export const NO_ROOM = say('The browser has no more room for this recording.', 'What was recorded up to here is safe. Keep it, then free some space on the disk before you go on.');
export const NOT_WRITTEN = say('The recording could not be written to disk any more.', 'What was recorded up to here is safe. Keep it, then record the rest as a second part.');
export const BROKE = say('The browser stopped recording by itself.', 'What was recorded up to here is safe. Keep it, then record the rest as a second part.');
export const NOT_STARTED = say('The browser could not start the recording.', 'Try again. If it happens again, choose a smaller picture or another browser.');
export const NOTHING = say('Nothing was recorded.', 'Wait until you see the picture, then try again.');
export const NO_RECORDER = say('This browser cannot record.', 'Open Cutroom in Chrome, Edge, Firefox or Safari on a computer.');
