/** A caption written by hand: it is put at a moment, and the panel opens with it, ready to be typed into. */
import type { ShelfItemOf } from '@cutroom/core';
import { create } from 'zustand';
import { captionsIn } from '../../../shelf';
import { run, select, type RunOptions } from '../../../state/project';
import { currentSeconds, seekSeconds } from '../../../state/transport';
import { openLeft } from '../../../state/view';

/** Stands in it until somebody types. The check asks for words that are still missing in brackets. */
const WAITING = '[What is said here]';

/** The caption that should get the keyboard, with all of its words selected, once the panel shows it. */
export const useNewCaption = create<{ id: string | null }>(() => ({ id: null }));

/** The look only counts for the first one: a ready-made look by its id, or one that was saved. */
export async function addCaption(at = currentSeconds(), { preset, own }: { preset?: string | undefined; own?: ShelfItemOf<'caption'> | undefined } = {}): Promise<void> {
  const write = (look = preset, options?: RunOptions) => run('add_caption', { text: WAITING, at, ...(look ? { preset: look } : {}) }, options)?.output;
  const made: ReturnType<typeof write>[] = [];
  if (own) await captionsIn(own, 'Write a caption', (options, style) => made.push(write(style.preset, options)));
  else made.push(write());
  const [caption] = made;
  if (!caption) return;
  useNewCaption.setState({ id: caption.clipId });
  openLeft('captions');
  select([caption.clipId]);
  seekSeconds(caption.start);
}
