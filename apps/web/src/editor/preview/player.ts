import * as engine from '@cutroom/engine';
import type { MediaUrl, Player } from '@cutroom/engine';
import { mediaUrl } from '../../lib/api';

type Make = (options: { canvas: HTMLCanvasElement; mediaUrl: MediaUrl }) => Player;

export function makePlayer(canvas: HTMLCanvasElement): Player | null {
  const make = (engine as unknown as { createPlayer?: Make }).createPlayer;
  return make ? make({ canvas, mediaUrl }) : null;
}
