/** A minimal iCalendar (RFC 5545) writer: one event per file, which every calendar app can import. */

export interface IcsEvent {
  /** globally unique and stable, so importing the file again updates the entry instead of duplicating it */
  uid: string;
  title: string;
  /** plain text */
  description: string;
  /** ISO-8601 timestamps */
  startsAt: string;
  endsAt: string;
  updatedAt: string;
  /** where the event happens: the join link, when the member may see it */
  location: string | null;
  /** the event's page in the app */
  url: string;
  cancelled: boolean;
}

/** 2026-03-04T15:30:00.000Z -> 20260304T153000Z */
const icsTime = (iso: string): string => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

/** Escapes a TEXT value: backslash, semicolon, comma and line breaks. */
const icsText = (value: string): string =>
  value
    .replace(/\r\n?/g, '\n')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');

const encoder = new TextEncoder();

/** Content lines may not exceed 75 octets: longer ones continue on the next line after a single space. */
function fold(line: string): string {
  const parts: string[] = [];
  let current = '';
  let bytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    // Continuation lines start with a space, which counts toward their 75 octets.
    if (bytes + size > 75) {
      parts.push(current);
      current = ' ';
      bytes = 1;
    }
    current += char;
    bytes += size;
  }
  parts.push(current);
  return parts.join('\r\n');
}

export function buildIcs(event: IcsEvent, product: string): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//${icsText(product)}//Events//EN`,
    'CALSCALE:GREGORIAN',
    `METHOD:${event.cancelled ? 'CANCEL' : 'PUBLISH'}`,
    'BEGIN:VEVENT',
    `UID:${icsText(event.uid)}`,
    `DTSTAMP:${icsTime(event.updatedAt)}`,
    `LAST-MODIFIED:${icsTime(event.updatedAt)}`,
    `DTSTART:${icsTime(event.startsAt)}`,
    `DTEND:${icsTime(event.endsAt)}`,
    `SUMMARY:${icsText(event.title)}`,
    `DESCRIPTION:${icsText(event.description)}`,
    ...(event.location ? [`LOCATION:${icsText(event.location)}`] : []),
    `URL:${event.url}`,
    `STATUS:${event.cancelled ? 'CANCELLED' : 'CONFIRMED'}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${lines.map(fold).join('\r\n')}\r\n`;
}

/** "Offer teardown: live!" -> "offer-teardown-live" (a safe download file name) */
export function fileSlug(title: string): string {
  const slug = title
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return slug || 'event';
}
