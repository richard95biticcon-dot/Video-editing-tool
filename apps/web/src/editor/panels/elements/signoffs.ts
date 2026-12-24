/** Ways for the logo or the cover of a podcast to arrive at the end, as things to click or drag. How each is built is in packages/core/src/commands/signoffs.ts. */
import { groundFor, SIGN_OFFS, signOffGround, type Project, type SignOff, type Tones } from '@cutroom/core';
import type { SignOffParts } from '../../../ai/signoff';
import type { Element } from './build';
import type { Closing } from './store';

/** When each looks least like the others: once it has settled, they are all a logo on a colour. Fractions of its length. */
const TELLING: Record<SignOff['id'], number> = { calm: 0.7, stamp: 0.18, colours: 0.09, circle: 0.19, strip: 0.7 };

/** `logo` is what the logo on the cards looks like. The one on the timeline is looked at again when it is put there. */
export const signOffs = ({ arrives, line, sound }: Closing, logo: Tones | null = null): Element[] => SIGN_OFFS.map(({ id, name, about, words }) => {
  const build = (parts: (project: Project) => SignOffParts): Element['build'] => (act, { at, seconds, last }, project) =>
    act('add_sign_off', { way: id, duration: seconds, line, ...(arrives ? { arrives } : {}), ...(last ? {} : { at }), ...parts(project) }).clipIds;
  return {
    id: `sign-off ${id}`, name, about: arrives === 'cover' ? about.replace('logo', 'cover') : about, words: `sign-off sign off at the end ${words}`, seconds: 3, last: true, rest: TELLING[id],
    build: build((project) => (logo ? { ground: groundFor(logo, signOffGround(id, project), project) } : {})),
    prepare: async () => {
      const { partsFor } = await import('../../../ai/signoff');
      const parts = await partsFor(id, { arrives, sound });
      return build(() => parts);
    },
  };
});
