import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { dayLabel, eventDayParts, eventRange, fromLocalInputValue, isInternalLink, isSameDay, linkify, toLocalInputValue } from './format.tsx';

describe('messaging formatting', () => {
  it('labels days the way a thread separates them', () => {
    const now = new Date(2026, 2, 10, 15, 0);
    expect(dayLabel(new Date(2026, 2, 10, 9, 0).toISOString(), now)).toBe('Today');
    expect(dayLabel(new Date(2026, 2, 9, 23, 30).toISOString(), now)).toBe('Yesterday');
    expect(dayLabel(new Date(2026, 2, 7, 12, 0).toISOString(), now)).toBe(new Date(2026, 2, 7).toLocaleDateString(undefined, { weekday: 'long' }));
    expect(dayLabel(new Date(2026, 0, 2, 12, 0).toISOString(), now)).toContain('2026');
    expect(isSameDay(new Date(2026, 2, 10, 0, 5).toISOString(), new Date(2026, 2, 10, 23, 55).toISOString())).toBe(true);
    expect(isSameDay(new Date(2026, 2, 10, 23, 55).toISOString(), new Date(2026, 2, 11, 0, 5).toISOString())).toBe(false);
  });

  it('describes when an event happens', () => {
    const start = new Date(2026, 2, 4, 15, 30).toISOString();
    const sameDay = eventRange(start, new Date(2026, 2, 4, 16, 30).toISOString());
    expect(sameDay).toContain(' · ');
    expect(sameDay).toContain(' – ');
    const overnight = eventRange(start, new Date(2026, 2, 5, 1, 0).toISOString());
    expect(overnight).not.toContain(' · ');
    expect(eventDayParts(start)).toMatchObject({ day: '4' });
    expect(eventDayParts(start).month).toBe(eventDayParts(start).month.toUpperCase());
  });

  it('round-trips datetime-local values', () => {
    const iso = new Date(2026, 2, 4, 9, 5).toISOString();
    expect(toLocalInputValue(iso)).toBe('2026-03-04T09:05');
    expect(fromLocalInputValue('2026-03-04T09:05')).toBe(iso);
    expect(fromLocalInputValue('')).toBeNull();
    expect(fromLocalInputValue('not a date')).toBeNull();
    expect(toLocalInputValue('nonsense')).toBe('');
  });

  it('turns web addresses in a message into safe links and leaves the rest as text', () => {
    render(<p>{linkify('Slides: https://example.com/deck?page=2. See <b>you</b> there (https://example.org/x)!')}</p>);
    const links = screen.getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['https://example.com/deck?page=2', 'https://example.org/x']);
    expect(links[0]).toHaveAttribute('rel', expect.stringContaining('noopener'));
    expect(links[0]).toHaveAttribute('target', '_blank');
    // Markup in a message is text, never HTML.
    expect(screen.getByText(/See <b>you<\/b> there/)).toBeInTheDocument();
    expect(document.querySelector('b')).toBeNull();
  });

  it('tells in-app links from outside ones', () => {
    expect(isInternalLink('/events/e1')).toBe(true);
    expect(isInternalLink('//evil.example.com')).toBe(false);
    expect(isInternalLink('https://example.com')).toBe(false);
  });
});
