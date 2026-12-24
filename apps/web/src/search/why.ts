/** Why an action of keys/catalog.ts cannot be done right now, in words that say what has to be there first. */
import { allClips, clipEnd, sequenceDuration } from '@cutroom/core';
import { canPaste, copiedLook, joinable, selectedIds, targets } from '../editor/actions';
import { openPart } from '../editor/sourceLink';
import { shownAt } from '../editor/where';
import { whyNotAgain } from '../macros';
import { getSequence, useProjectStore } from '../state/project';
import { currentFrame } from '../state/transport';
import { useView } from '../state/view';

type Need = () => string | false;

const footage: Need = () => sequenceDuration(getSequence()) === 0 && 'The timeline is still empty.';
const chosen: Need = () => footage() || (!selectedIds().length && 'Select a clip first.');
const here: Need = () => footage() || (!targets().length && 'Select a clip first, or put the playhead on one.');
const inside: Need = () => {
  const at = currentFrame();
  return footage() || (!allClips(getSequence()).some(({ clip }) => at > clip.start && at < clipEnd(clip)) && 'Put the playhead inside a clip first.');
};
const anything: Need = () => {
  const { selection, focus } = useProjectStore.getState();
  const { inPoint, outPoint } = getSequence();
  return !selection.length && !focus && inPoint === null && outPoint === null && 'Select something first, or mark a part of the timeline.';
};
const copied: Need = () => !canPaste() && 'Copy a clip first.';
const viewer: Need = () => {
  const { leftTab, leftOpen } = useView.getState();
  return !(openPart() && leftOpen && leftTab === 'media') && 'Open a file in the source viewer first.';
};
const mark = (edge: 'inPoint' | 'outPoint', name: string): Need => () => getSequence()[edge] === null && `No ${name} point is set yet.`;

const NEEDS: Record<string, Need> = {
  'edit.split': inside, 'edit.split-all': inside, 'edit.trim-start': inside, 'edit.trim-end': inside, 'edit.freeze': inside,
  'edit.join': () => here() || (!joinable().length && 'Select the parts of a clip that was cut first.'),
  'edit.extend': footage, 'edit.trim': footage, 'edit.transition': footage, 'edit.select-all': footage, 'edit.select-on': footage, 'edit.clips': footage, 'edit.zoom-fit': footage, 'edit.still': footage,
  'edit.delete': anything, 'edit.ripple-delete': anything, 'edit.select-none': anything,
  'edit.copy': chosen, 'edit.cut': chosen, 'edit.duplicate': chosen, 'edit.nudge-back': chosen, 'edit.nudge-on': chosen, 'edit.nudge-back-ten': chosen, 'edit.nudge-on-ten': chosen,
  'edit.group': chosen, 'edit.ungroup': chosen, 'edit.link': chosen, 'edit.nest': chosen, 'edit.louder': here, 'edit.quieter': here, 'edit.volume': here, 'edit.speed': here, 'edit.length': here,
  'edit.swap-back': here, 'edit.swap-on': here, 'edit.slip-back': chosen, 'edit.slip-on': chosen, 'edit.take-on': here, 'edit.take-back': here, 'edit.enable': here, 'edit.mute': here, 'edit.detach': here, 'edit.mark-clip': here,
  'edit.paste': copied, 'edit.paste-insert': copied, 'edit.again': () => whyNotAgain() ?? false,
  'edit.paste-look': () => (!copiedLook() && 'Copy a clip first, whose look the others should get.') || chosen(),
  'edit.match': () => footage() || (!shownAt(getSequence(), currentFrame(), selectedIds()) && 'Put the playhead on a shot, a picture or a sound first.'),
  'edit.mark-clear': () => Boolean(mark('inPoint', 'in')() && mark('outPoint', 'out')()) && 'Neither is set.',
  'edit.go-in': mark('inPoint', 'in'), 'edit.go-out': mark('outPoint', 'out'),
  'edit.match-back': viewer, 'viewer.insert': viewer, 'viewer.overwrite': viewer, 'viewer.fit': viewer, 'viewer.top': viewer, 'viewer.append': viewer, 'viewer.subclip': viewer,
  'app.undo': () => !useProjectStore.getState().history.past.length && 'There is nothing to undo.',
  'app.redo': () => !useProjectStore.getState().history.future.length && 'There is nothing to redo.',
};

/** Undefined when it can be done. */
export const whyNot = (id: string): string | undefined => NEEDS[id]?.() || undefined;
