import { useProjectStore } from '../../state/project';
import { getPlayer, useTransport } from '../../state/transport';

/** The middle of what is selected, as a share of the picture. Nothing when that lies outside of it, or is not on screen now. */
export function chosenPlace(): { x: number; y: number } | undefined {
  const size = getPlayer()?.size;
  const { selection } = useProjectStore.getState();
  const box = useTransport.getState().layers.findLast(({ clipId }) => selection.includes(clipId))?.box;
  if (!size || !box) return undefined;
  const at = { x: box.cx / size.width, y: box.cy / size.height };
  return Object.values(at).every((n) => n >= 0 && n <= 1) ? at : undefined;
}
