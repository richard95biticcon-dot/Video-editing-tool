/** Tools for other languages: a whole timeline translated and spoken in one go, and single lines of it said again. */
import { exactFps, findClip, languageName, type ModelInfo } from '@cutroom/core';
import { z } from 'zod';
import { dubOf, modelFor, speakersIn, voicesFor } from '../../editor/dub/plan';
import { asList, byId, byKey, fromList, rowsOf, type LineRow } from '../../editor/dub/rows';
import { change, draftOf, isDubbed, setTexts, useDub, type Draft } from '../../editor/dub/work';
import { api, ApiFailure } from '../../lib/api';
import { plural } from '../../lib/format';
import { hasKey, useApp } from '../../state/app';
import { getProject, getSequence, useProjectStore } from '../../state/project';
import { LANGUAGES } from '../../studios/clips/languages';
import { ensureTranscripts, spokenAssets } from '../actions';
import { material } from '../claude';
import { agreeOnDub, correctLines, howTheyFit, isHurried, layDub, matchMouths, speakLines } from '../dub';
import { fittingSettings } from '../fitting';
import { modelsFor, pickModel } from '../generate';
import { translate, withLimits } from '../translate';
import { REFUSED } from './making';
import { id, short, tool } from './tool';

const refused = (message: string, hint: string): ApiFailure => new ApiFailure('invalid', message, hint, 422);
/** Longer videos are read with get_transcript. */
const LISTED = 80;

interface Wanted {
  speaker?: string | undefined;
  voiceId: string;
}

/** The voices that were asked for, kept as if they had been chosen in the window. One model speaks every line, so they all come from its maker. */
async function choose(rows: readonly LineRow[], language: string, modelId: string | undefined, wanted: readonly Wanted[]): Promise<Partial<Draft>> {
  if (!modelId && !wanted.length) return {};
  const speakers = speakersIn(rows);
  const offered = wanted.length ? await api.voices(undefined, getProject().id) : [];
  const found = wanted.map(({ speaker = speakers[0] ?? '', voiceId }) => {
    const voice = offered.find((v) => v.id === voiceId);
    if (!voice) throw new ApiFailure('not_found', `There is no voice "${voiceId}".`, 'Take one from get_voices.', 404);
    if (!speakers.includes(speaker)) throw new ApiFailure('not_found', `Nobody called "${speaker}" speaks here.`, `These do: ${speakers.map((name) => name || 'somebody without a name').join(', ')}.`, 404);
    return { speaker, voice };
  });
  const maker = found[0]?.voice.provider;
  const { defaults } = useApp.getState().settings ?? {};
  const model = modelId ? pickModel('voiceover', modelId) : modelFor(modelsFor('voiceover').filter((m) => m.provider === maker), { modelId: null, language }, defaults?.voiceover);
  const stranger = found.find(({ voice }) => voice.provider !== model?.provider)?.voice;
  if (!model || stranger) throw refused(`"${(stranger ?? found[0]!.voice).name}" cannot be spoken by ${model?.name ?? 'any model that is connected'}.`, 'Take all voices from one provider, and leave out modelId unless it is of the same one.');
  return { modelId: model.id, voices: Object.fromEntries(found.map(({ speaker, voice }) => [speaker, { modelId: model.id, params: { ...fittingSettings(model), voiceId: voice.id } }])) };
}

/** What speaks here. Throws when nothing can that knows the language. */
function speaking(draft: Draft, asked: boolean): ModelInfo {
  const model = modelFor(modelsFor('voiceover'), draft, useApp.getState().settings?.defaults.voiceover) ?? pickModel('voiceover');
  if (model.free && draft.language !== 'en' && !asked) throw new ApiFailure('no_key', `Voices in ${languageName(draft.language!)} need a key. What is free here only speaks English.`, 'Say which service could be connected in settings (get_models). Without one, old "stays" still gives them captions and titles in the other language.', 401);
  return model;
}

/** Every row in the other language: what the person gave or had already, and Claude's words for the rest. */
async function put(rows: readonly LineRow[], sequenceId: string, language: string, given: string | undefined, anew: boolean, signal: AbortSignal): Promise<void> {
  if (given) {
    const found = fromList(rows, given);
    if (!found) throw refused(`It is not clear what belongs where: there are ${rows.length} lines.`, `Give one row for each, with its number in front.\n${material('the lines', asList(rows))}`);
    setTexts(sequenceId, language, found);
  }
  const { texts, wish } = draftOf(useDub.getState(), sequenceId);
  const have = anew && !given ? new Map<string, string>() : byId(rows, texts[language] ?? {});
  if (have.size === rows.length) return;
  if (hasKey('anthropic')) setTexts(sequenceId, language, byKey(rows, await translate(rows, language, { wish: wish.trim(), signal, have })));
  // An assistant outside of the app can do it without a key in here.
  else if (!have.size) throw new ApiFailure('no_key', 'Claude is not connected in the app, so nothing in here can translate.', `Translate it yourself and call this again with \`translation\`: one row for each line, with its number in front, and no more letters than fit into its time.\n${material('the lines', withLimits(rows, language))}`, 401);
}

export const dubTools = [
  tool({
    name: 'translate_timeline',
    changes: true,
    description:
      'Makes a copy of the open timeline in another language, in one go: translates what is said and written, has a voice speak every line where the original began and fitted to its time, and puts captions and titles in the new language. Pictures, music and effects stay, and so does the original. Speakers keep apart: each has a voice, the same as the last time. The person sees one price for all of it before anything is spoken. Use it for translating, dubbing, localising, a version for another country, and with old "stays" for captions in another language only. It needs no transcript first. Translation and voices are kept, so a second call only costs what is new. Afterwards single lines are changed with correct_translation.',
    input: z.object({
      language: z.string().min(2).max(10).describe('Two-letter code, such as "de".'),
      notes: z.string().trim().max(1000).optional().describe('What the translation should keep in mind, such as "informal, for Austria". Other notes than the last time translate everything anew.'),
      translation: z.string().trim().max(200_000).optional().describe('Only when there is a translation already: one row for each line, in the same order or with the numbers of the lines in front.'),
      voices: z.array(z.object({ speaker: z.string().max(120).optional().describe('As the transcript names them. Left out: the first one.'), voiceId: z.string() })).max(20).optional().describe('From get_voices, all of one provider. Left out: one that fits for each speaker.'),
      modelId: z.string().optional().describe('A voiceover model from get_models.'),
      old: z.enum(['gone', 'quiet', 'stays']).optional().describe('The original voices: gone, quiet under the new ones as with an interpreter, or stays, when nobody speaks anew and only captions and titles change. Left out: gone.'),
      captions: z.boolean().optional().describe('Left out: when the original has some.'),
      lipsync: z.boolean().optional().describe('Also makes the mouths of whoever is seen say the new words. It is paid by the second, so only when the person wants it.'),
      leaveOutFailed: z.boolean().optional().describe('After a try in which some lines could not be spoken: make it without them.'),
    }),
    title: ({ language }) => `Making it in ${languageName(language) || language}`,
    async run({ language, notes, translation, voices = [], modelId, old, captions, lipsync, leaveOutFailed }, { signal, approve, how }) {
      const { id: sequenceId, madeFrom } = getSequence();
      if (isDubbed()) throw refused('The open timeline is a translation itself.', `Give single lines other words with correct_translation, or open the original${madeFrom ? `, ${madeFrom},` : ''} with activate_sequence and translate that.`);
      if (!LANGUAGES.some((l) => l.value === language)) throw refused(`"${language}" is not one of the languages offered here.`, `Use one of: ${LANGUAGES.map((l) => `${l.value} (${l.label})`).join(', ')}.`);
      if (!(await ensureTranscripts(spokenAssets(), { signal, approve }))) return REFUSED;
      const seq = () => getProject().sequences[sequenceId]!;
      const rows = rowsOf(getProject(), seq(), useProjectStore.getState().transcripts);
      if (!rows.length) return 'Nobody speaks on this timeline, and nothing is written on it, so there is nothing to translate.';

      const before = draftOf(useDub.getState(), sequenceId);
      change(sequenceId, {
        language, ...(await choose(rows, language, modelId, voices)), ...(notes === undefined ? {} : { wish: notes }), ...(old ? { old } : {}), ...(captions === undefined ? {} : { captions }),
        ...(lipsync === undefined ? {} : { mouths: lipsync ? pickModel('lipsync').id : null }),
      });
      const chosen = draftOf(useDub.getState(), sequenceId);
      const model = chosen.old !== 'stays' && rows.some((row) => row.line) ? speaking(chosen, Boolean(modelId)) : null;
      await put(rows, sequenceId, language, translation, notes !== undefined && notes !== before.wish, signal);

      const cast = voicesFor(getProject(), rows, chosen, model, model ? await api.voices(model.provider, getProject().id) : []);
      const dub = dubOf(seq(), rows, draftOf(useDub.getState(), sequenceId), cast)!;
      const agreed = await agreeOnDub(dub, approve);
      const failed = agreed && (await speakLines(dub, { signal, ...agreed.voices }));
      if (!failed) return `${REFUSED} The translation is kept.`;
      const missing = dub.lines.flatMap((line) => (failed.has(line.id) ? [`"${short(line.translation)}": ${failed.get(line.id)}`] : []));
      if (missing.length && !leaveOutFailed) return `Nothing is laid yet, because ${plural(missing.length, 'line')} could not be spoken.\n${missing.slice(0, 10).join('\n')}\nCall this again to try those once more. What is spoken already is kept and costs nothing.`;

      const done = await layDub(dub, how);
      const mouths = dub.mouths ? await matchMouths(done.lines, dub.mouths, { how, ...agreed.mouths }) : null;
      const now = (clipId: string): string => findClip(getSequence(), clipId)?.clip.line?.text ?? '';
      return {
        text: [
          `"${done.name}" (${done.sequenceId}) is open now, and the original is as it was. ${done.lines.length ? `${plural(done.lines.length, 'line')} ${done.lines.length === 1 ? 'is' : 'are'} spoken in ${languageName(language)}.` : 'The voices are the original ones.'}`,
          done.lines.some(isHurried) && `${howTheyFit(done.lines)} Shorter words help: give them with correct_translation.`,
          missing.length > 0 && `Left out:\n${missing.join('\n')}`,
          mouths ? (mouths.ordered ? `${plural(mouths.ordered, 'mouth')} ${mouths.ordered === 1 ? 'is' : 'are'} being matched. Each shows itself when it is ready, and the original is seen until then.` : 'Nobody is seen while they speak, so there is no mouth to match.') : dub.mouths && 'The mouths stay as they are, because the person said no to that price.',
          ...done.notes,
          done.lines.length > 0 && material('the lines as they are spoken now', done.lines.slice(0, LISTED).map((l) => `${l.clipId} ${l.start.toFixed(2)} s${isHurried(l) ? `, ${l.speed} times as fast${l.late ? ' and too long even so' : ''}` : ''}: ${now(l.clipId)}`).join('\n')),
          done.lines.length > LISTED && 'The rest can be read with get_transcript.',
        ].filter(Boolean).join('\n'),
        clipIds: done.lines.map((l) => l.clipId), at: 0,
      };
    },
  }),

  tool({
    name: 'correct_translation',
    changes: true,
    description:
      'Gives lines of a translated timeline other words and has them said again, by the same voice, in the same place and fitted to the same time: a wrong word, a line that has to hurry, a name that came out badly. The captions follow. The same words once more give another take of them. The translated timeline has to be open.',
    input: z.object({
      lines: z.array(z.object({ clipId: id.describe('The clip that says the line, on the voice track.'), text: z.string().trim().min(1).max(3000).describe('All of the line, not only the words that change.') })).min(1).max(200),
    }),
    title: ({ lines }) => `Saying ${lines.length === 1 ? `"${short(lines[0]!.text, 36)}"` : plural(lines.length, 'line')} again`,
    async run({ lines }, { signal, approve, how }) {
      const strange = lines.find(({ clipId }) => !findClip(getSequence(), clipId)?.clip.line);
      if (strange) throw new ApiFailure('not_found', `"${strange.clipId}" is not a line of a translation on the open timeline.`, isDubbed() ? 'Take the clips on the voice track from get_timeline.' : 'Open the translated timeline with activate_sequence. To make one, use translate_timeline.', 404);
      const done = await correctLines(lines, { signal, approve, how });
      if (!done) return REFUSED;
      const mouths = done.lines.filter((l) => l.pictureIds.length);
      const seq = getSequence();
      const first = findClip(seq, done.lines[0]?.clipId ?? '')?.clip;
      return {
        text: [
          ...done.lines.map((l) => `${l.clipId} is said anew${isHurried(l) ? ` and ${l.late ? 'is too long: it runs into what comes next, although' : 'has to hurry:'} it plays ${l.speed} times as fast, so fewer letters would help` : ''}.`),
          ...[...done.failed].map(([clipId, why]) => `${clipId} says what it said before. ${why}`),
          mouths.length > 0 && `A mouth had been matched to the old words, so the original is seen there again. Offer match_mouth: ${mouths.map((l) => `${l.clipId} over ${l.pictureIds.join(', ')}`).join('; ')}.`,
        ].filter(Boolean).join('\n'),
        clipIds: done.lines.map((l) => l.clipId), ...(first ? { at: first.start / exactFps(seq.fps) } : {}),
      };
    },
  }),
];
