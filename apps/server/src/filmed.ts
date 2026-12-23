/**
 * When something was filmed or photographed: what the clock said there. With that the shots of a trip lie in the order of its days, whichever
 * phone or camera they are from, and nobody has to work out time zones.
 */
import { photoExif } from './heif';
import { rawExif } from './raw';
import { readExif, type Still } from './still';

/** What a file says itself, like 2026-12-12T10:15:00. `utc` when it only tells the time in Greenwich. */
export interface Clock {
  at: string;
  utc?: true;
}

type Find = (tag: string) => string | undefined;

/** A day that exists, in the years of digital cameras. */
function real(at: string): boolean {
  const time = Date.parse(`${at}Z`);
  return time >= Date.UTC(1990, 0, 1) && time < Date.UTC(2100, 0, 1) && new Date(time).toISOString().startsWith(at);
}

const known = (at: string, utc = false): Clock | undefined => (real(at) ? { at, ...(utc ? { utc } : {}) } : undefined);

/**
 * iPhones write the time with its zone. Other films only have a field that means the time in Greenwich, into which GoPro and DJI put the time on
 * their own clock. Recorders of sound write day and time apart.
 */
export function clockOfFilm(find: Find, makers: string): Clock | undefined {
  const [, exact] = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)/.exec(find('com.apple.quicktime.creationdate') ?? '') ?? [];
  if (exact) return known(exact);
  const written = find('creation_time') ?? '';
  const [, at] = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)/.exec(written) ?? [];
  if (at) return known(at, !/\b(GoPro|DJI)\b/i.test(makers));
  const [day, time] = [/^\d{4}[-:/.]\d\d[-:/.]\d\d$/.exec(find('date') ?? '')?.[0], /^\d\d[-:.]\d\d[-:.]\d\d$/.exec(written)?.[0]];
  return day && time ? known(`${day.replace(/[:/.]/g, '-')}T${time.replace(/[-.]/g, ':')}`) : undefined;
}

/** A photo whose date cannot be read is still a photo. */
export async function clockOfPhoto(path: string, { format }: Pick<Still, 'format'>): Promise<Clock | undefined> {
  const exif = await (format === 'raw' ? rawExif(path) : format === 'heic' || format === 'avif' ? photoExif(path) : readExif(path, format)).catch(() => null);
  const [, year, month, day, time] = /^(\d{4}):(\d\d):(\d\d) (\d\d:\d\d:\d\d)$/.exec(exif?.taken ?? '') ?? [];
  return year ? known(`${year}-${month}-${day}T${time}`) : undefined;
}

const DAY = String.raw`(?<!\d)((?:19|20)\d\d)([-_.]?)(\d\d)\2(\d\d)`;
/** 20261212_101500, 2026-12-12 at 10.15.00, 2026-12-12 at 3.15.00 PM, 20261212101500. */
const MOMENT = new RegExp(String.raw`${DAY}(?:[-_ T]|\s(?:at|um|à|a las|alle|às|om|kl\.?)\s)?(\d{1,2})[-_.:]?(\d\d)[-_.:]?(\d\d)(?:\s([ap])\.?m\b)?`, 'iu');

/** Phones, messengers and recorders name their files after the moment. A day alone counts as well. */
function named(name: string): string | undefined {
  const [, year, , month, day, hour, minute, second, half] = MOMENT.exec(name) ?? [];
  if (year) {
    const hours = half ? (Number(hour) % 12) + (half.toLowerCase() === 'p' ? 12 : 0) : Number(hour);
    const at = `${year}-${month}-${day}T${String(hours).padStart(2, '0')}:${minute}:${second}`;
    if (real(at)) return at;
  }
  const [, onYear, , onMonth, onDay] = new RegExp(`${DAY}(?!\\d)`).exec(name) ?? [];
  const on = `${onYear}-${onMonth}-${onDay}`;
  return onYear && real(on) ? on : undefined;
}

/** The time in Greenwich as this computer's clock shows it. */
function here(at: string): string {
  const time = new Date(`${at}Z`);
  return new Date(time.getTime() - time.getTimezoneOffset() * 60_000).toISOString().slice(0, 19);
}

/** A name with a time in it is better than the time in Greenwich: it is from the place, and many phones only write the other one when filming ends. */
export function filmedAt(name: string, clock: Clock | undefined): string | undefined {
  if (clock && !clock.utc) return clock.at;
  const told = named(name);
  // Pixel phones name their files after the time in Greenwich.
  if (told && told.length > 10) return /^PXL_/i.test(name) ? here(told) : told;
  return clock ? here(clock.at) : told;
}
