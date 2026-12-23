import type { WindowState } from './settings.ts';

export interface Rectangle {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const DEFAULT_SIZE = { width: 1280, height: 860 } as const;
export const MIN_SIZE = { width: 360, height: 560 } as const;

/**
 * The bounds to open the window with: the saved ones if they still make sense on the screens that are
 * connected now (a laptop that left its external monitor must not open the window off-screen), otherwise a
 * default size on the primary display, centred by the system.
 */
export function restoreBounds(saved: WindowState | null, workAreas: readonly Rectangle[]): { width: number; height: number; x?: number; y?: number } {
  const primary = workAreas[0];
  const fit = (size: { width: number; height: number }, area: Rectangle | undefined) => ({
    width: Math.max(MIN_SIZE.width, Math.min(Math.round(size.width), area?.width ?? size.width)),
    height: Math.max(MIN_SIZE.height, Math.min(Math.round(size.height), area?.height ?? size.height)),
  });

  if (!saved) return fit(DEFAULT_SIZE, primary);
  if (saved.x === undefined || saved.y === undefined) return fit(saved, primary);

  const { x, y } = saved;
  // Keep the position only if a good part of the title bar is on some screen, so the window can be grabbed.
  const area = workAreas.find((candidate) => {
    const visibleWidth = Math.min(x + saved.width, candidate.x + candidate.width) - Math.max(x, candidate.x);
    return visibleWidth >= 120 && y >= candidate.y - 8 && y <= candidate.y + candidate.height - 60;
  });
  if (!area) return fit(saved, primary);
  return { ...fit(saved, area), x: Math.round(x), y: Math.round(y) };
}
