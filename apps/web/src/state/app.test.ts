import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/events', () => ({ onServerEvent: () => () => {} }));

const { closeToast, holdToasts, timeToRead, toast, useApp } = await import('./app');
const shown = () => useApp.getState().toasts.map((t) => t.title);

describe('messages', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.runAllTimers();
    vi.useRealTimers();
    useApp.setState({ toasts: [], said: [] });
  });

  it('stay as long as it takes to read them, and longer where there is something to decide', () => {
    expect(timeToRead('Saved.', false)).toBeLessThan(4500);
    const long = 'Captions, voice and music still cover part of the time that was cut out, so those tracks moved less than the others.';
    expect(timeToRead(long, true)).toBe(timeToRead(long, false) + 2500);
    toast(long);
    toast('Saved.');
    toast('Clip copied.', { life: 1500 });
    vi.advanceTimersByTime(1600);
    expect(shown()).toEqual([long, 'Saved.']);
    vi.advanceTimersByTime(3000);
    expect(shown()).toEqual([long]);
    vi.advanceTimersByTime(20_000);
    expect(shown()).toEqual([]);
  });

  it('wait while somebody points at them or looks at another window', () => {
    toast('First.');
    vi.advanceTimersByTime(4000);
    holdToasts(true);
    toast('Came meanwhile.');
    vi.advanceTimersByTime(60_000);
    expect(shown()).toEqual(['First.', 'Came meanwhile.']);
    holdToasts(false);
    vi.advanceTimersByTime(600);
    expect(shown()).toEqual(['Came meanwhile.']);
    vi.advanceTimersByTime(4000);
    expect(shown()).toEqual([]);
  });

  it('can be read again after they are gone, each once', () => {
    toast('One.', { detail: 'With a reason.', tone: 'error' });
    const id = toast('Two.');
    closeToast(id);
    toast('Two.');
    expect(useApp.getState().said).toMatchObject([{ title: 'Two.' }, { title: 'One.', detail: 'With a reason.', tone: 'error' }]);
  });

  it('keep only those buttons that are as good later', () => {
    const action = { label: 'Keep it 9:16', run: () => {} };
    toast('The video is 16:9 now.', { action, lasting: true });
    toast('Deleted.', { action: { label: 'Undo', run: () => {} } });
    expect(useApp.getState().said.map((m) => m.action)).toEqual([undefined, action]);
  });
});
