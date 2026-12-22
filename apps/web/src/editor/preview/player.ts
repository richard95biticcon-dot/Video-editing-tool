import { createPlayer, type Player } from '@cutroom/engine';
import { mediaUrl } from '../../lib/api';

export const makePlayer = (canvas: HTMLCanvasElement): Player => createPlayer({ canvas, mediaUrl });
