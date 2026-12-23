/** Timelines of other programs: which kind a file is, and what is in it. */
import { CommandError } from '../commands/define';
import { fileNameOf, tidyName, type ForeignTimelines, type TimelineFormat } from './foreign';
import { readEdl } from './fromEdl';
import { readFcpxml } from './fromFcpxml';
import { readOtio } from './fromOtio';
import { readXmeml } from './fromXmeml';
import { readXml } from './xml';

/** Files that can hold one. XML and text can also be something else entirely, see `timelineFormat`. */
export const TIMELINE_FILES = /\.(xml|xmeml|fcpxml|otio|edl)$/i;

export const FORMAT_NAMES: Record<TimelineFormat, string> = { xmeml: 'XML from Premiere, Resolve or Final Cut Pro 7', fcpxml: 'Final Cut Pro XML', otio: 'OpenTimelineIO', edl: 'EDL' };

/** What to call it. Final Cut and others can write a folder that looks like a file, with the timeline under the same name in all of them. */
export function timelineName(name: string, folder = ''): string {
  const around = folder.split(/[\\/]/).filter(Boolean).at(-1) ?? '';
  return /\.(fcpxmld|otiod)$/i.test(around) ? around : name;
}

/** The folder of the library in which the files of a timeline are kept. */
export const timelineFolder = (name: string): string => tidyName(fileNameOf(name).replace(/\.[a-z0-9]+$/i, ''), 'Timeline').slice(0, 100).trim();

/** Tells by the first lines of a file whether it is a timeline, and which kind. */
export function timelineFormat(name: string, text: string): TimelineFormat | null {
  const head = text.slice(0, 8000).replace(/^\uFEFF/, '').trimStart();
  if (head.startsWith('<')) return /<xmeml[\s>]/.test(head) ? 'xmeml' : /<fcpxml[\s>]/.test(head) ? 'fcpxml' : null;
  if (head.startsWith('{')) return /"OTIO_SCHEMA"/.test(head) || /\.otio$/i.test(name) ? 'otio' : null;
  return /\.edl$/i.test(name) || (/^TITLE:/m.test(head) && /^\d{1,8}\s+\S.*(\s+\d\d[:;]\d\d[:;]\d\d[:;]\d\d){4}\s*$/m.test(head)) ? 'edl' : null;
}

let last: { name: string; text: string; fps: number | undefined; read: ForeignTimelines } | null = null;

/** Reads a file of any of these kinds. `fps` is for lists that do not say how many pictures a second they count. The answer is kept for the next call and must not be changed. */
export function readTimelines(name: string, text: string, fps?: number): ForeignTimelines {
  if (last?.name === name && last.fps === fps && last.text === text) return last.read;
  const format = timelineFormat(name, text);
  if (!format) throw new CommandError(`"${name}" holds no timeline that can be opened here.`, 'It opens XML from Premiere, Resolve and Final Cut Pro, FCPXML, OpenTimelineIO and EDL.');
  try {
    const read = format === 'otio' ? readOtio(text.replace(/^\uFEFF/, '')) : format === 'edl' ? readEdl(text.replace(/^\uFEFF/, ''), fps) : (format === 'xmeml' ? readXmeml : readFcpxml)(readXml(text));
    last = { name, text, fps, read };
    return read;
  } catch (error) {
    // Things that lie in each other without end.
    if (error instanceof RangeError) throw new CommandError('Things lie deeper in each other in this file than in any timeline, so it was not read.', 'Export it again from the program it comes from.');
    throw error;
  }
}
