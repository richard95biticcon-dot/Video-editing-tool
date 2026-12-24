/** From a place in the list to where it stands. */
import type { WrittenPlace } from '@cutroom/core';
import { openBrandKit } from '../brandkit';
import { openCover } from '../editor/cover/CoverDialog';
import { goToClip } from '../editor/goTo';
import { usePosting } from '../posting/store';
import { on } from '../search/entries';
import { getProject, run } from '../state/project';
import { seekSeconds } from '../state/transport';
import type { ProductField } from '../studios/ads/craft/fields';
import { goTo, goToField, setOpen } from '../studios/ads/state';
import { openTimeline } from '../studios/visit';
import { closeWording } from './store';

/** What has no field of its own on the page of the product. */
const LOOSE = ['url', 'proof'];

export function goToPlace({ id, kind, of = '', sequenceId, clipId, at = 0 }: WrittenPlace): void {
  const own = id.split('/')[1]!;
  closeWording();
  if (kind === 'post') usePosting.setState({ sequenceId: sequenceId!, place: of });
  else if (kind === 'cover') {
    openTimeline(sequenceId!);
    openCover();
  } else if (sequenceId) {
    openTimeline(sequenceId);
    on('edit', () => {
      if (clipId) goToClip(clipId);
      seekSeconds(at);
    });
  } else if (kind === 'brand') openBrandKit();
  else if (kind === 'rule') openBrandKit('learned');
  else if (kind === 'moment') on('clips', () => void run('set_clip_settings', { step: 'moments' }));
  else {
    on('ads', () => {
      if (kind === 'product' && !LOOSE.includes(of)) return goToField(of as ProductField);
      if (kind === 'angle') setOpen({ angleId: own });
      if (kind === 'hook') setOpen({ hookId: own });
      if (kind === 'script') setOpen({ scriptId: getProject().ad.scripts.find((s) => s.beats.some((b) => b.id === own))?.id ?? null, cardId: own });
      goTo(kind === 'angle' ? 'angles' : kind === 'hook' ? 'hooks' : kind === 'script' ? 'script' : 'product');
    });
  }
}
