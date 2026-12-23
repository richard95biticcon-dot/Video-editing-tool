/** Playback that keeps up. */
import { FastForward } from 'lucide-react';
import { drawNow, isDrawingNow } from '../films/maker';
import { setView, useView } from '../state/view';
import type { Row } from './entries';

const WORDS = 'smooth playback stutter stuttering lag laggy choppy jerky slow freeze drops dropped frames performance render preview cache effects pre-render in to out';

export function filmRows(): Row[] {
  const { drawAhead } = useView.getState();
  return [
    { id: 'preview.draw-now', label: 'Draw heavy sections now', detail: 'What would stutter plays smoothly then. A line under the ruler shows where.', words: WORDS, icon: FastForward, blocked: isDrawingNow() && 'They are being drawn.', run: drawNow },
    { id: 'preview.draw-idle', label: 'Draw heavy sections when idle', detail: drawAhead ? 'On now' : 'Off now', words: `${WORDS} background automatic battery fan`, icon: FastForward, run: () => setView({ drawAhead: !drawAhead }) },
  ];
}
