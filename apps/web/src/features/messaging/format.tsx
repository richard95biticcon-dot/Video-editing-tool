import type { ReactNode } from 'react';
import { formatDate, formatTime } from '@/ui';

/** Date and text helpers shared by the messaging screens. Times are always shown in the member's own time zone. */

const startOfDay = (date: Date): number => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

export function isSameDay(a: string, b: string): boolean {
  return startOfDay(new Date(a)) === startOfDay(new Date(b));
}

/** "Today", "Yesterday", "Monday", then a date: the separators inside a thread. */
export function dayLabel(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days > 1 && days < 7) return date.toLocaleDateString(undefined, { weekday: 'long' });
  return formatDate(date, 'medium');
}

/** The pieces of the calendar tile next to an event: "MAR", "4", "Tue". */
export function eventDayParts(iso: string): { month: string; day: string; weekday: string } {
  const date = new Date(iso);
  return {
    month: date.toLocaleDateString(undefined, { month: 'short' }).toUpperCase(),
    day: String(date.getDate()),
    weekday: date.toLocaleDateString(undefined, { weekday: 'short' }),
  };
}

/** "Tue, Mar 4 · 3:30 PM – 4:30 PM", or both dates when the event crosses midnight. */
export function eventRange(startsAt: string, endsAt: string): string {
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  const sameYear = start.getFullYear() === new Date().getFullYear();
  const day = (date: Date): string =>
    date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: sameYear ? undefined : 'numeric' });
  if (isSameDay(startsAt, endsAt)) return `${day(start)} · ${formatTime(start)} – ${formatTime(end)}`;
  return `${day(start)}, ${formatTime(start)} – ${day(end)}, ${formatTime(end)}`;
}

/** The member's time zone, e.g. "Europe/Berlin", for the note under event times. */
export function timeZoneName(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'your local time';
  } catch {
    return 'your local time';
  }
}

const pad = (value: number): string => String(value).padStart(2, '0');

/** An ISO timestamp as the value of an <input type="datetime-local"> (local time, minute precision). */
export function toLocalInputValue(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** The value of an <input type="datetime-local"> as an ISO timestamp, or null when it is empty or invalid. */
export function fromLocalInputValue(value: string): string | null {
  if (value === '') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

const URL_PATTERN = /(https?:\/\/[^\s<]+[^\s<.,;:!?)\]}'"])/g;

/** Message text with web addresses turned into links. Everything else stays plain text. */
export function linkify(text: string): ReactNode[] {
  return text.split(URL_PATTERN).map((part, index) =>
    index % 2 === 1 ? (
      <a key={index} href={part} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2 hover:no-underline">
        {part}
      </a>
    ) : (
      part
    ),
  );
}

/** In-app paths go through the router; anything else is an outside link. */
export function isInternalLink(link: string): boolean {
  return link.startsWith('/') && !link.startsWith('//');
}

const HOUR_MS = 60 * 60_000;

/**
 * What a member with a spot can expect before the start. Reminders are notifications inside the app, sent about
 * a day and about an hour ahead to whoever has a spot at that moment; nothing is sent by email.
 */
export function reminderNote(event: { startsAt: string }, remindersMuted: boolean, now: number = Date.now()): string {
  if (remindersMuted) return 'Event reminders are switched off in your notification preferences, so you will not get one.';
  const untilStart = Date.parse(event.startsAt) - now;
  if (untilStart <= HOUR_MS) return 'It starts within the hour, so there is no reminder left to come.';
  const when = untilStart > 24 * HOUR_MS ? 'the day before and about an hour before the start' : 'about an hour before the start';
  return `A reminder appears in your notifications in the app ${when}. No email is sent: add the event to your calendar to be reminded outside the app.`;
}
