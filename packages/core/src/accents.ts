/** Words between *asterisks* have the accent colour. Here they are found as they read, and what comes in their place leaves the stars in pairs. */

/** As the letters are drawn, see raster/layout.ts in the engine: a star without a partner is a star. */
const PAIR = /\*(?=\S)([^*]*[^*\s])\*/g;
/** Stand for the two stars of a pair, so that nothing takes them for other stars. */
const [ON, OFF] = ['\u0001', '\u0002'];
const MARKS = `[${ON}${OFF}]*`;

const marked = (text: string): string => text.replace(PAIR, `${ON}$1${OFF}`);
const bare = (text: string): string => text.replace(/[\u0001\u0002]/g, '');
/** A pair begins and ends with a letter, and around nothing there is none. */
const starred = (text: string): string => text.replace(/\u0001(\s*)([^\u0001\u0002]*?)(\s*)\u0002/g, (_, before: string, words: string, after: string) => `${before}${words && `*${words}*`}${after}`);

/** What a person reads. */
export const unstarred = (text: string): string => bare(marked(text));

/** Puts other words in the place of these, wherever they stand by themselves, in capitals or not. They stay coloured where all of these were, and else they bring stars of their own. */
export function swapper(find: string, by: string, swapped: () => void = () => {}): (text: string) => string {
  if (!/[^\s*]/.test(find)) return (text) => text.split(find).join(by);
  const letters = find.match(/\s+|[^]/gu)!.map((c) => (/\s/.test(c) ? '\\s+' : c === '*' ? '\\*?' : c.replace(/[.+?^${}()|[\]\\]/, '\\$&')));
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}]${MARKS})${letters.join(MARKS)}(?!${MARKS}[\\p{L}\\p{N}])`, 'giu');
  const own = marked(by);
  return (text) => {
    const all = marked(text);
    const lit = (at: number) => at > 0 && all.lastIndexOf(ON, at - 1) > all.lastIndexOf(OFF, at - 1);
    return starred(all.replace(pattern, (found, at: number) => {
      swapped();
      if (bare(found) === found && bare(own) === own) return own;
      return `${lit(at) ? OFF : ''}${own}${lit(at + found.length) ? ON : ''}`;
    }));
  };
}
