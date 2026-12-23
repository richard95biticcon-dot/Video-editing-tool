import { describe, expect, it } from 'vitest';
import { DEFAULT_SIZE, MIN_SIZE, restoreBounds } from './window-state.ts';

const LAPTOP = { x: 0, y: 0, width: 1440, height: 860 };
const EXTERNAL = { x: 1440, y: 0, width: 2560, height: 1400 };

describe('restoreBounds', () => {
  it('opens at the default size the first time, centred by the system', () => {
    expect(restoreBounds(null, [LAPTOP])).toEqual({ width: DEFAULT_SIZE.width, height: DEFAULT_SIZE.height });
  });

  it('never opens larger than the screen', () => {
    expect(restoreBounds(null, [{ x: 0, y: 0, width: 1024, height: 700 }])).toEqual({ width: 1024, height: 700 });
  });

  it('restores the saved size and position', () => {
    const saved = { width: 1100, height: 760, x: 120, y: 60, maximized: false };
    expect(restoreBounds(saved, [LAPTOP])).toEqual({ width: 1100, height: 760, x: 120, y: 60 });
    expect(restoreBounds({ ...saved, x: 1600 }, [LAPTOP, EXTERNAL])).toEqual({ width: 1100, height: 760, x: 1600, y: 60 });
  });

  it('forgets a position on a screen that is gone, but keeps the size', () => {
    const onExternal = { width: 1100, height: 760, x: 2000, y: 200, maximized: false };
    expect(restoreBounds(onExternal, [LAPTOP])).toEqual({ width: 1100, height: 760 });
    expect(restoreBounds({ ...onExternal, x: 100, y: 5000 }, [LAPTOP])).toEqual({ width: 1100, height: 760 });
    expect(restoreBounds({ ...onExternal, x: -1050, y: 40 }, [LAPTOP])).toEqual({ width: 1100, height: 760 });
  });

  it('keeps a window that is only partly off-screen', () => {
    expect(restoreBounds({ width: 1100, height: 760, x: -300, y: 40, maximized: false }, [LAPTOP])).toMatchObject({ x: -300, y: 40 });
  });

  it('respects the minimum size', () => {
    expect(restoreBounds({ width: 10, height: 10, maximized: false }, [LAPTOP])).toEqual({ width: MIN_SIZE.width, height: MIN_SIZE.height });
  });
});
