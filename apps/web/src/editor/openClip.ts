import { clipEnd, type Clip } from '@cutroom/core';
import { getProject } from '../state/project';
import { currentFrame, pause, seek } from '../state/transport';
import { showGraphic, writeOnGraphic } from './inspector/Graphic';
import { typeWords } from './preview/typing';
import { openAt } from './sourceLink';

/** What a double-click on a clip opens: the words that stand on it, what is nested in it, or its file at the moment that was clicked. */
export function openClip(clip: Clip, frame: number): void {
  if (clip.text ?? clip.caption) {
    pause();
    const now = currentFrame();
    if (now < clip.start || now >= clipEnd(clip)) seek(clip.start);
    typeWords(clip.id);
  } else if (clip.card ?? getProject().sequences[clip.sequenceId ?? '']?.scene) {
    pause();
    showGraphic(clip.id);
    writeOnGraphic();
  } else openAt(clip, frame);
}
