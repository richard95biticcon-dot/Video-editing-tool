/** The endings cameras give to photos as their sensor saw them. */
export const RAW_ENDINGS = ['dng', 'cr2', 'cr3', 'nef', 'nrw', 'arw', 'raf', 'orf', 'rw2', 'pef', 'srw'];
const RAW = new RegExp(`\\.(?:${RAW_ENDINGS.join('|')})$`, 'i');
/** Said about the RAW half of a photo that was saved twice. */
export const TWIN_LEFT = 'The finished photo of the same name lies beside it, and that one was taken.';
const FINISHED = /\.(?:jpe?g|hei[cf]|hif)$/i;

/** Many cameras save IMG_1.CR3 beside IMG_1.JPG. Which of these files are the RAW half of such a pair: the other one is the same photo, ready to be used. */
export function rawTwins(paths: readonly string[]): Set<string> {
  const stem = (path: string): string => path.replace(/\.[^./\\]+$/, '').toLowerCase();
  const finished = new Set(paths.filter((path) => FINISHED.test(path)).map(stem));
  return new Set(paths.filter((path) => RAW.test(path) && finished.has(stem(path))));
}
