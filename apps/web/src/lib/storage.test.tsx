import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { storage, useStoredState } from './storage.ts';

describe('storage', () => {
  it('stores JSON under a namespaced key and falls back when nothing is stored', () => {
    expect(storage.get('test.missing', 'fallback')).toBe('fallback');
    storage.set('test.value', { a: 1 });
    expect(localStorage.getItem('guild.test.value')).toBe('{"a":1}');
    expect(storage.get<{ a: number } | null>('test.value', null)).toEqual({ a: 1 });
    storage.remove('test.value');
    expect(storage.get('test.value', null)).toBeNull();
  });

  it('returns the fallback for a value that is not JSON', () => {
    localStorage.setItem('guild.test.broken', '{oops');
    expect(storage.get('test.broken', 7)).toBe(7);
  });

  it('sees a value removed by another tab', () => {
    storage.set('test.token', 'abc');
    localStorage.removeItem('guild.test.token');
    expect(storage.get('test.token', null)).toBeNull();
  });

  it('keeps working in memory when localStorage refuses writes', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });
    storage.set('test.quota', 'kept');
    expect(storage.get('test.quota', null)).toBe('kept');
    setItem.mockRestore();
    storage.remove('test.quota');
    expect(storage.get('test.quota', null)).toBeNull();
  });

  it('useStoredState re-renders on changes from this tab and from other tabs', () => {
    function Probe() {
      const [value, setValue] = useStoredState('test.count', 0);
      return (
        <button type="button" onClick={() => setValue((n) => n + 1)}>
          count {value}
        </button>
      );
    }
    render(<Probe />);
    const button = screen.getByRole('button');
    expect(button).toHaveTextContent('count 0');
    act(() => button.click());
    expect(button).toHaveTextContent('count 1');
    act(() => storage.set('test.count', 5));
    expect(button).toHaveTextContent('count 5');
    act(() => {
      localStorage.setItem('guild.test.count', '9');
      window.dispatchEvent(new StorageEvent('storage', { key: 'guild.test.count', newValue: '9' }));
    });
    expect(button).toHaveTextContent('count 9');
    storage.remove('test.count');
  });
});
