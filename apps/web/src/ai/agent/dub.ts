/** Tools for other languages: a whole timeline translated and spoken in one go, and single lines of it said again. */
import { audibleClips, exactFps, findClip, languageName, quote, spokenLines, type ModelInfo, type Sequence, type SpokenLine, type Voice } from '@cutroom/core';
import { z } from 'zod';
import { dubOf, goesBeside, modelFor, olderThan, speakersIn, textsFor, voicesFor } from '../../editor/dub/plan';
import { asList, byId, byKey, fromList, rowsOf, type LineRow } from '../../editor/dub/rows';
import { change, draftOf, isDubbed, keepWords, setTexts, useDub, type Draft } from '../../editor/dub/work';
import { api, ApiFailure } from '../../lib/api';
import { plural } from '../../lib/format';
import { hasKey, useApp } from '../../state/app';
import { getProject, getSequence, useProjectStore } from '../../state/project';
import { LANGUAGES } from '../../studios/clips/languages';
import { ensureTranscripts } from '../actions';
import { material } from '../claude';
import { agreeOnDub, correctLines, howTheyFit, isAtHomeIn, isHurried, layDub, matchMouths, speakLines, type Dub } from '../dub';
import { fittingSettings } from '../fitting';
import { modelsFor, pickModel, type MakeOptions } from '../generate';
import { translate, withLimits } from '../translate';
import { REFUSED } from './making';
import { anyClip, id, sequenceCalled, short, tool } from './tool';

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
async function speaking(draft: Draft, asked: boolean): Promise<ModelInfo> {
  const model = modelFor(modelsFor('voiceover'), draft, useApp.getState().settings?.defaults.voiceover) ?? pickModel('voiceover');
  if (model.free && !asked && !(await api.voices(model.provider)).some((v) => isAtHomeIn(v, draft.language!))) throw new ApiFailure('no_key', `Voices in ${languageName(draft.language!)} need a key. None that is installed on this computer speaks it.`, 'Say which service could be connected in settings (get_models). Without one, old "stays" still gives them captions and titles in the other language.', 401);
  return model;
}

/** What was translated into this language on other timelines of the project, the latest last. */
const sisters = (sequenceId: string, language: string): Draft[] =>
  Object.entries(useDub.getState().drafts).flatMap(([other, draft]) => (other !== sequenceId && getProject().sequences[other] && draft.texts[language] ? [draft] : []));

/** Every row in the other language: what the person gave or had already, also on another version of this video, and Claude's words for the rest. */
async function put(rows: readonly LineRow[], sequenceId: string, language: string, given: string | undefined, anew: boolean, signal: AbortSignal): Promise<void> {
  if (given) {
    const found = fromList(rows, given);
    if (!found) throw refused(`It is not clear what belongs where: there are ${rows.length} lines.`, `Give one row for each, with its number in front.\n${material('the lines', asList(rows))}`);
    setTexts(sequenceId, language, found);
  }
  const draft = draftOf(useDub.getState(), sequenceId);
  const { wish } = draft;
  const older = olderThan(getProject(), sequenceCalled(sequenceId), language);
  // A test of three hooks is none any more when the same line says something else in each of them, and it would be spoken three times.
  const shared = Object.assign({}, ...sisters(sequenceId, language).map((other) => (other.wish === wish ? other.texts[language] : {}))) as Record<string, string>;
  const have = byId(rows, { ...shared, ...(anew && !given ? {} : textsFor(older, rows, draft, language)) });
  setTexts(sequenceId, language, byKey(rows, have));
  if (have.size === rows.length) return;
  if (hasKey('anthropic')) setTexts(sequenceId, language, byKey(rows, await translate(rows, language, { wish: wish.trim(), signal, have })));
  // An assistant outside of the app can do it without a key in here.
  else if (!given) throw new ApiFailure('no_key', 'Claude is not connected in the app, so nothing in here can translate.', `Translate it yourself and call this again with \`translation\`: one row for each line, with its number in front, and no more letters than fit into its time.\n${material('the lines', withLimits(rows.filter((row) => !have.has(row.id)), language))}`, 401);
}

/** Who speaks, because the person may have asked for somebody else, and hears an accent. */
function spokenBy({ voices, language, lines }: Dub, offered: readonly Voice[]): string {
  const said = Object.entries(voices).flatMap(([speaker, { params }]) => {
    const voice = offered.find((v) => v.id === params.voiceId);
    if (!voice || !lines.some((line) => (line.speaker ?? '') === speaker)) return [];
    const stranger = voice.languages?.length && !isAtHomeIn(voice, language);
    return [`${speaker ? `${speaker}: ` : ''}${[voice.name, voice.about, stranger && `not at home in ${languageName(language)}, so perhaps with an accent`].filter(Boolean).join(', ')}`];
  });
  return said.length ? `Spoken by ${said.join('; ')}.` : '';
}

interface Made {
  dub: Dub;
  done: Awaited<ReturnType<typeof layDub>>;
  /** The older translation that stays beside it, and why. */
  beside?: string;
  /** Mouths that are being matched. Null: the person said no to that price. Left out: nobody asked for it. */
  mouths?: number | null;
}

/** How one timeline turned out. `told` are the lines Claude has read already, on another version. */
function report({ dub, done, beside, mouths }: Made, language: string, alone: boolean, told: Set<string>): string {
  const { name, sequenceId, lines, notes } = done;
  const count = lines.length ? `${plural(lines.length, 'line')} ${lines.length === 1 ? 'is' : 'are'} spoken in ${languageName(language)}.` : 'The voices are the original ones.';
  const words = lines.map((l) => ({ ...l, text: findClip(getProject().sequences[sequenceId]!, l.clipId)?.clip.line?.text ?? '' }));
  const fresh = words.filter((l) => !told.has(l.text));
  for (const { text } of fresh) told.add(text);
  return [
    alone ? `${quote(name)} (${sequenceId}) is open now, and the original is as it was. ${count}` : `${quote(name)} (${sequenceId}), made from ${dub.sequenceId}: ${count}`,
    dub.insteadOf ? 'It took the place of the older translation, whose name, post texts and notes it keeps.' : beside,
    lines.some(isHurried) && `${howTheyFit(lines)} Shorter words help: give them with correct_translation.`,
    mouths === undefined ? '' : mouths === null ? 'The mouths stay as they are, because the person said no to that price.' : mouths ? `${plural(mouths, 'mouth')} ${mouths === 1 ? 'is' : 'are'} being matched. Each shows itself when it is ready, and the original is seen until then.` : 'Nobody is seen while they speak, so there is no mouth to match.',
    ...notes,
    fresh.length > 0 && material('the lines as they are spoken now', fresh.slice(0, LISTED).map((l) => `${l.clipId} ${l.start.toFixed(2)} s${isHurried(l) ? `, ${l.speed} times as fast${l.late ? ' and too long even so' : ''}` : ''}: ${l.text}`).join('\n')),
    fresh.length < words.length && 'The other lines are the same as above.',
    fresh.length > LISTED && 'The rest can be read with get_transcript.',
  ].filter(Boolean).join('\n');
}

type Said = NonNullable<Awaited<ReturnType<typeof correctLines>>>;

/** Where the same person says the same line in the same language: on the other versions of a video. */
const saidToo = ({ original, speaker }: SpokenLine, { id: here, language }: Sequence): { clipId: string; on: string }[] =>
  Object.values(getProject().sequences).filter((seq) => seq.id !== here && seq.language === language)
    .flatMap((seq) => spokenLines(seq).flatMap(({ clip, line }) => (line.original === original && line.speaker === speaker ? [{ clipId: clip.id, on: seq.id }] : [])));

export const dubTools = [
  tool({
    name: 'translate_timeline',
    changes: true,
    description:
      'Makes a copy of a timeline in another language, or of several at once, in one go: translates what is said and written, has a voice speak every line where the original began and fitted to its time, and puts captions and titles in the new language. Pictures, music and effects stay, and so does the original. Speakers keep apart: each has a voice, the same as the last time. What versions of one ad share is translated and spoken once. The person sees one price for all of it before anything is spoken. Use it to translate, to dub, for a version for another country, and with old "stays" for captions in another language only. It needs no transcript first. Translation and voices are kept, so a second call only costs what is new. When the original has changed since, call it again: the new translation takes the place of the older one, unless somebody has worked on that. Afterwards single lines are changed with correct_translation.',
    input: z.object({
      language: z.string().min(2).max(10).describe('Two-letter code, such as "de".'),
      sequenceIds: z.array(id).min(1).max(20).optional().describe('Left out: the open one.'),
      notes: z.string().trim().max(1000).optional().describe('What the translation should keep in mind, such as "informal, for Austria". Other notes than the last time translate everything anew.'),
      translation: z.string().trim().max(200_000).optional().describe('Only when there is a translation already: one row for each line, in the same order or with the numbers of the lines in front.'),
      voices: z.array(z.object({ speaker: z.string().max(120).optional().describe('As the transcript names them. Left out: the first one.'), voiceId: z.string() })).max(20).optional().describe('From get_voices, all of one provider. Left out: one that fits for each speaker.'),
      modelId: z.string().optional().describe('A voiceover model from get_models.'),
      old: z.enum(['gone', 'quiet', 'stays']).optional().describe('The original voices: gone, quiet under the new ones as with an interpreter, or stays, when nobody speaks anew and only captions and titles change. Left out: gone.'),
      captions: z.boolean().optional().describe('Left out: when the original has some.'),
      lipsync: z.boolean().optional().describe('Also makes the mouths of whoever is seen say the new words. It is paid by the second, so only when the person wants it.'),
      leaveOutFailed: z.boolean().optional().describe('After a try in which some lines could not be spoken: make it without them.'),
      beside: z.boolean().optional().describe('With an older translation into this language: true keeps both, false replaces it also when somebody has worked on it, so ask first. Left out: replaced when nothing is lost.'),
    }),
    title: ({ language, sequenceIds = [] }) => `Making ${sequenceIds.length > 1 ? plural(sequenceIds.length, 'timeline') : 'it'} in ${languageName(language) || language}`,
    async run({ language, sequenceIds = [getSequence().id], notes, translation, voices = [], modelId, old, captions, lipsync, leaveOutFailed, beside = null }, { signal, approve, how, edit }) {
      const seqs = [...new Set(sequenceIds)].map(sequenceCalled);
      const dubbed = seqs.find(isDubbed);
      if (dubbed) throw refused(`${quote(dubbed.name)} is a translation itself.`, `Give single lines other words with correct_translation, or translate the original${dubbed.madeFrom ? `, ${dubbed.madeFrom}` : ''}.`);
      if (!LANGUAGES.some((l) => l.value === language)) throw refused(`"${language}" is not one of the languages offered here.`, `Use one of: ${LANGUAGES.map((l) => `${l.value} (${l.label})`).join(', ')}.`);
      if (translation && seqs.length > 1) throw refused('A translation belongs to one timeline, because its rows are counted there.', 'Call this for one after the other.');
      if (!(await ensureTranscripts([...new Set(seqs.flatMap((seq) => audibleClips(getProject(), seq).map((c) => c.asset.id)))], { signal, approve }))) return REFUSED;
      const work = seqs.map((seq) => sequenceCalled(seq.id)).map((seq) => ({ seq, rows: rowsOf(getProject(), seq, useProjectStore.getState().transcripts) })).filter(({ rows }) => rows.length);
      if (!work.length) return 'Nobody speaks there, and nothing is written, so there is nothing to translate.';
      const all = work.flatMap(({ rows }) => rows);

      const picked = await choose(all, language, modelId, voices);
      let first: Draft | null = null;
      let model: ModelInfo | null = null;
      for (const { seq, rows } of work) {
        const before = draftOf(useDub.getState(), seq.id);
        // Versions of one video sound alike, now and when another one follows later.
        const { texts: _, ...alike } = first ?? (before.texts[language] ? before : (sisters(seq.id, language).at(-1) ?? before));
        change(seq.id, {
          ...alike, language, beside, ...picked, ...(notes === undefined ? {} : { wish: notes }), ...(old ? { old } : {}), ...(captions === undefined ? {} : { captions }),
          ...(lipsync === undefined ? {} : { mouths: lipsync ? pickModel('lipsync').id : null }),
        });
        if (!first) {
          first = draftOf(useDub.getState(), seq.id);
          if (first.old !== 'stays' && all.some((row) => row.line)) model = await speaking(first, Boolean(modelId));
        }
        await put(rows, seq.id, language, translation, notes !== undefined && notes !== before.wish, signal);
      }

      const offered = model ? await api.voices(model.provider, getProject().id) : [];
      const cast = voicesFor(getProject(), all, first!, model, offered);
      const dubs = work.map(({ seq, rows }) => dubOf(getProject(), seq, rows, draftOf(useDub.getState(), seq.id), cast)!);
      const failed = new Map<string, string>();
      const mouths = new Map<Dub, MakeOptions>();
      // Mouths are matched to the pictures of one timeline, voices speak for all of them at once.
      for (const together of first!.mouths ? dubs.map((dub) => [dub]) : [dubs]) {
        const whole: Dub = { ...together[0]!, lines: together.flatMap((dub) => dub.lines) };
        const agreed = await agreeOnDub(whole, approve);
        const unsaid = agreed && (await speakLines(whole, { signal, ...agreed.voices }));
        if (!unsaid) return `${REFUSED} The translation is kept.`;
        for (const [line, why] of unsaid) failed.set(line, why);
        if (whole.mouths) mouths.set(together[0]!, agreed.mouths);
      }
      const missing = dubs.flatMap((dub) => dub.lines.flatMap((line) => (failed.has(line.id) ? [`"${short(line.translation)}": ${failed.get(line.id)}`] : [])));
      if (missing.length && !leaveOutFailed) return `Nothing is laid yet, because ${plural(missing.length, 'line')} could not be spoken.\n${missing.slice(0, 10).join('\n')}\nCall this again to try those once more. What is spoken already is kept and costs nothing.`;

      const made: Made[] = [];
      for (const dub of dubs) {
        const older = olderThan(getProject(), sequenceCalled(dub.sequenceId), language);
        const done = await layDub(dub, how);
        change(dub.sequenceId, { beside: null });
        const ordered = mouths.has(dub) ? await matchMouths(done.lines, dub.mouths!, { how, ...mouths.get(dub) }) : undefined;
        made.push({
          dub, done, ...(ordered === undefined ? {} : { mouths: ordered && ordered.ordered }),
          ...(older && goesBeside(older, { beside }) ? { beside: `The older translation, ${quote(older.seq.name)} (${older.seq.id}), is still there.${beside ? '' : ` ${older.stays ?? older.lost}`}` } : {}),
        });
      }
      const [{ done: opened }] = made as [Made];
      if (made.length > 1) edit('activate_sequence', { sequenceId: opened.sequenceId });
      const told = new Set<string>();
      return {
        text: [
          ...made.map((one) => report(one, language, made.length === 1, told)),
          made.length > 1 && `${opened.sequenceId} is open now, and the originals are as they were.`,
          model && spokenBy({ ...dubs[0]!, lines: dubs.flatMap((dub) => dub.lines) }, offered),
          missing.length > 0 && `Left out:\n${missing.join('\n')}`,
        ].filter(Boolean).join('\n'),
        clipIds: opened.lines.map((l) => l.clipId), at: 0,
      };
    },
  }),

  tool({
    name: 'correct_translation',
    changes: true,
    description:
      'Gives lines of a translated timeline other words and has them said again, by the same voice, in the same place and fitted to the same time: a wrong word, a line that has to hurry, a name that came out badly. The captions follow. The same words once more give another take of them.',
    input: z.object({
      lines: z.array(z.object({ clipId: id.describe('The clip that says the line, on the voice track.'), text: z.string().trim().min(1).max(3000).describe('All of the line, not only the words that change.') })).min(1).max(200),
      everywhere: z.boolean().default(false).describe('Also on the other timelines in this language that say the same line, such as the other versions of an ad.'),
    }),
    title: ({ lines }) => `Saying ${lines.length === 1 ? `"${short(lines[0]!.text, 36)}"` : plural(lines.length, 'line')} again`,
    async run({ lines, everywhere }, { signal, approve, how, edit }) {
      const found = lines.map(({ clipId, text }) => ({ ...anyClip(clipId), text }));
      const strange = found.find(({ clip }) => !clip.line);
      if (strange) throw new ApiFailure('not_found', `"${strange.clip.id}" is not a line of a translation.`, 'The lines are the clips on the voice track of a translated timeline, see get_timeline. To make one, use translate_timeline.', 404);
      const wanted = new Map([
        ...(everywhere ? found.flatMap(({ clip, seq, text }) => saidToo(clip.line!, seq).map((twin) => [twin.clipId, { on: twin.on, text }] as const)) : []),
        ...found.map(({ clip, seq, text }) => [clip.id, { on: seq.id, text }] as const),
      ]);
      const { id: open } = getSequence();
      const said: Said['lines'] = [];
      const failed: [clipId: string, why: string][] = [];
      let refused = false;
      for (const on of new Set([...wanted.values()].map((w) => w.on))) {
        if (getSequence().id !== on) edit('activate_sequence', { sequenceId: on });
        const done = await correctLines([...wanted].flatMap(([clipId, w]) => (w.on === on ? [{ clipId, text: w.text }] : [])), { signal, approve, how });
        if ((refused = !done)) break;
        said.push(...done!.lines);
        failed.push(...done!.failed);
        keepWords(on, new Set(done!.lines.map((l) => l.clipId)));
      }
      if (getSequence().id !== open) edit('activate_sequence', { sequenceId: open });
      const mouths = said.filter((l) => l.pictureIds.length);
      const [{ clip, seq }] = found as [(typeof found)[0]];
      return {
        text: [
          ...said.map((l) => `${l.clipId} is said anew${isHurried(l) ? ` and ${l.late ? 'is too long: it runs into what comes next, although' : 'has to hurry:'} it plays ${l.speed} times as fast, so fewer letters would help` : ''}.`),
          ...failed.map(([clipId, why]) => `${clipId} says what it said before. ${why}`),
          mouths.length > 0 && `A mouth had been matched to the old words, so the original is seen there again. Offer match_mouth: ${mouths.map((l) => `${l.clipId} over ${l.pictureIds.join(', ')}`).join('; ')}.`,
          refused && REFUSED,
        ].filter(Boolean).join('\n'),
        clipIds: [clip.id], sequenceId: seq.id, at: clip.start / exactFps(seq.fps),
      };
    },
  }),
];
