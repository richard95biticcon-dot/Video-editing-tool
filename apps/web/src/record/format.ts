/** Which kind of file a recording becomes. Browsers write different ones, and what they write is not equally good. */

export interface Picture {
  width: number;
  height: number;
  fps: number;
}

/** A picture with more pixels than this is outside of what H.264 at level 4 may hold. */
const FULL_HD = 1920 * 1088;

/**
 * The best kind this browser can write. An empty string leaves the choice to the browser.
 *
 * Chrome's MP4 forgets how long after the first picture the sound began, so Chrome is offered WebM first. Safari knows no H.264 in WebM and
 * gets as far as MP4, which it writes well. H.264 comes first because computers have a chip for it: the others keep the processor busy.
 */
export function pickType(can: (type: string) => boolean, { width, height }: Pick<Picture, 'width' | 'height'>, sound: boolean): string {
  const h264 = width * height > FULL_HD ? 'avc1.640033' : 'avc1.640028';
  const kinds = [['video/webm', h264, 'opus'], ['video/mp4', h264, 'mp4a.40.2'], ['video/webm', 'vp8', 'opus'], ['video/webm', 'vp9', 'opus']] as const;
  return [...kinds.map(([box, picture, voice]) => `${box};codecs=${sound ? `${picture},${voice}` : picture}`), 'video/webm', 'video/mp4'].find(can) ?? '';
}

/** Bits per second. Generous, because the picture will be cut, graded and compressed once more. */
export const bitsFor = ({ width, height, fps }: Picture): number => Math.round(Math.min(40e6, Math.max(2.5e6, width * height * fps * 0.12)));

export const endingOf = (type: string): string => (type.startsWith('video/mp4') ? 'mp4' : type.startsWith('video/x-matroska') ? 'mkv' : 'webm');
