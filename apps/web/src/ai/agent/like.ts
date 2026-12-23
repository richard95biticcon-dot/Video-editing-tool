/** Tools that take a video as an example: how it is made beside the open timeline, doing it the same way, and writing on the structure of an ad. */
import { z } from 'zod';
import { getProject } from '../../state/project';
import { beside, doLike, study } from '../like';
import { TRAITS, traits, type Manner, type Trait } from '../manner';
import { id, short, tool } from './tool';

const nameOf = (assetId: string): string => `"${getProject().assets[assetId]?.name ?? assetId}"`;

async function rowsOf(film: Manner): Promise<string> {
  const rows = await beside(film);
  return rows.map(({ trait, theirs, ours, alike, why, note }) => {
    const here = ours ?? (trait === 'colours' ? 'known once they are matched' : 'none yet');
    return `${TRAITS[trait]} (${trait}). There: ${theirs}. Here: ${here}. ${alike ? 'Like that already.' : (why ?? 'Can be done like that.')}${note ? ` ${note}` : ''}`;
  }).join('\n');
}

const what = z.enum(traits as [Trait, ...Trait[]]);
const example = id.describe('A video of the library.');

export const likeTools = [
  tool({
    name: 'read_video_style',
    description:
      'Measures how a video of the library is made and puts it beside the open timeline: shots a minute, whether its cuts are on the beat, size, place and number of words of its captions, its colours and its loudness. Free, takes a few seconds. For "make mine like this one": read first, say in a sentence what stands out, then match_video_style. It says nothing about what is shown or said, for that look at the video.',
    input: z.object({ assetId: example }),
    title: ({ assetId }) => `How ${short(nameOf(assetId), 40)} is made`,
    async run({ assetId }, { signal }) {
      const film = await study(assetId, signal);
      return `${nameOf(assetId)}, ${film.seconds.toFixed(1)} s, beside the open timeline:\n${await rowsOf(film)}`;
    },
  }),
  tool({
    name: 'match_video_style',
    changes: true,
    description:
      'Makes the open timeline the way a video of the library is made, in the points that are named: more cuts until it changes as often, cuts on its beat, captions of the same size in the same place, its colours on the footage (not on products, logos, cut-outs and screens), its loudness. All of it are ordinary edits. None of its pictures, words or music is used. Points that are like that already, or cannot be done, are left out and named.',
    input: z.object({ assetId: example, what: z.array(what).min(1).describe('Only what the person asked for. "Like this one" without more means all of them.') }),
    title: ({ assetId, what: points }) => `${points.map((p) => TRAITS[p]).join(', ')} like in ${short(nameOf(assetId), 30)}`,
    async run({ assetId, what: points }, { signal, approve, how }) {
      const film = await study(assetId, signal);
      const done = await doLike(film, traits.filter((t) => points.includes(t)), { run: how, signal, approve });
      const said = done.length ? done.map(({ trait, words }) => `${TRAITS[trait]}: ${words}`).join('\n') : 'Nothing was changed.';
      return `${said}\n\nNow, beside ${nameOf(assetId)}:\n${await rowsOf(film)}`;
    },
  }),
  tool({
    name: 'borrow_structure',
    changes: true,
    description:
      'Reads how an ad in the library is built, from its shots and its words, and keeps that as a structure of the project: which beats it has, what each is there for, how long it takes, how many shots and spoken words it holds. For "write me an ad built like this one": borrow_structure, then add_script with its structureId, the same beats in the same order and times, about the product of this project. Never use the words, claims, names, numbers or pictures of that ad. An ad without a transcript is transcribed first, which may cost something and is asked about. When the person pastes the text of an ad instead, work out its beats yourself and call keep_structure.',
    input: z.object({ assetId: id.describe('An ad in the library, up to five minutes long.') }),
    title: ({ assetId }) => `How ${short(nameOf(assetId), 40)} is built`,
    async run({ assetId }, { signal, approve, how }) {
      // The studio's writers are loaded with the studio.
      const [{ borrowStructure }, { structureText }] = await Promise.all([import('../../studios/ads/borrow'), import('../../studios/ads/writer/craft')]);
      const found = await borrowStructure(assetId, { run: how, signal, approve });
      if (!found) return 'Nothing was read: the person did not want to pay for the transcript. Ask them what the ad does, one part after the other, and use keep_structure.';
      const kept = getProject().ad.structures!.find((s) => s.id === found.structureId)!;
      return [
        `Kept as ${kept.id} "${kept.name}", ${kept.from!.seconds} s. ${kept.summary}`.trim(), structureText(kept),
        found.doubt ? `This is only a guess. ${found.doubt} Compare it with get_transcript and look, and put it right with keep_structure and structureId before you write on it.` : '',
      ].filter(Boolean).join('\n');
    },
  }),
];
