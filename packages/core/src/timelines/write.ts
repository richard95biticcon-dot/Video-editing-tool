/** Timelines for other programs. Each format is written by its own writer, and what is written can be read again by `read.ts`. */
import type { Project, Sequence } from '../types';
import type { TimelineFormat } from './foreign';
import type { PathOf, Written } from './plain';
import { toEdl } from './toEdl';
import { toFcpxml } from './toFcpxml';
import { toOtio } from './toOtio';
import { toXmeml } from './toXmeml';

const WRITERS: Readonly<Record<TimelineFormat, (project: Project, seq: Sequence, pathOf: PathOf) => Written>> = { xmeml: toXmeml, fcpxml: toFcpxml, otio: toOtio, edl: toEdl };

/** `pathOf` says where a file lies, as an address such as file://localhost/Users/me/clip.mp4. */
export const writeTimeline = (format: TimelineFormat, project: Project, seq: Sequence, pathOf: PathOf): Written => WRITERS[format](project, seq, pathOf);
