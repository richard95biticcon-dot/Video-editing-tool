/** Who says it, what nobody should hear, and emoji for captions. */
import { z } from 'zod';
import { bleepSpan, findBleeps, isBleeped, NO_BLEEP } from '../bleep';
import { titleSize } from '../boxes';
import { captionsFor } from '../captionLook';
import { inkOn } from '../captions';
import { dresser } from '../dress';
import { chooseEmoji, emojiIdeas, inColor, isEmoji } from '../emoji';
import { firstLine, labelsAmong, labelText, seatLabels } from '../labels';
import { freeColor, giveTurn, isNumbered, personNamed, sameName, stretchesOf } from '../speakers';
import { exactFps } from '../time';
import { chooseNumbers, chooseStrong } from '../strong';
import { LOWER_THIRD } from '../textStyles';
import { clipEnd, findClip, sequenceDuration } from '../timeline';
import { renameShown } from '../together';
import { correctedWords, timelineWords } from '../transcripts';
import type { Clip, Person, Project, Track, TranscriptWord } from '../types';
import { clone } from '../util';
import { voicedCaptions } from '../voiced';
import { shownAt } from '../who';
import { command, CommandError, invoke, type CommandContext } from './define';
import { graphicsCommands, reword } from './graphics';
import { hex } from './schemas';

interface Script {
  assetId: string;
  words: (TranscriptWord & { index: number })[];
  /** Seconds. */
  length: number;
}

function scriptOf(ctx: CommandContext, assetId: string): Script {
  const asset = ctx.asset(assetId);
  const heard = ctx.transcripts[assetId];
  if (!heard?.words.length) throw new CommandError(`"${asset.name}" has no transcript yet.`, 'Transcribe it first.');
  return { assetId, words: correctedWords(ctx.project, assetId, heard.words), length: asset.duration };
}

const scriptsOf = (ctx: CommandContext): Script[] => Object.keys(ctx.transcripts).filter((id) => ctx.project.assets[id] && ctx.transcripts[id]?.words.length).map((id) => scriptOf(ctx, id));

const wordRange = z.object({ assetId: z.string(), from: z.number().int().min(0), to: z.number().int().min(0).describe('Last word, inclusive.') });

// ---------------------------------------------------------------------------------------------------------------------
// Speakers

const speaker = z.string().trim().min(1).max(80);

const captionsOf = (ctx: CommandContext): Clip[] => Object.values(ctx.project.sequences).flatMap((seq) => seq.tracks.filter((t) => ctx.canEdit(t)).flatMap((t) => t.clips.filter((c) => c.caption)));

function dressAll(ctx: CommandContext): void {
  const dress = dresser(ctx.project, ctx.transcripts);
  for (const { caption } of captionsOf(ctx)) dress(caption!);
}

/** After any change of who speaks: people who say nothing any more are forgotten, together with their faces, and captions learn whose they are. */
export function settle(ctx: CommandContext): void {
  const { people = {}, voices = {}, knownFaces = {} } = ctx.project;
  for (const [assetId, turns] of Object.entries(voices)) if (!turns.length) delete voices[assetId];
  const speaking = new Set(Object.values(voices).flatMap((turns) => turns.map((t) => t.person)));
  for (const id of Object.keys(people)) if (!speaking.has(id)) delete people[id];
  for (const [assetId, faces] of Object.entries(knownFaces)) if (faces.some((f) => f.person && !people[f.person])) knownFaces[assetId] = faces.filter((f) => !f.person || people[f.person]);
  dressAll(ctx);
}

const voicesHeard = (scripts: Script[]): string[] => [...new Set(scripts.flatMap((s) => s.words.flatMap((w) => w.speaker ?? [])))];

/**
 * The script shows voices without a name in the first free colours, one after the other. So a voice keeps its colour when it gets a name,
 * and somebody new gets one that is not on show yet.
 */
function newPerson(ctx: CommandContext, name: string, voice = name): Person {
  const people = (ctx.project.people ??= {});
  const colors = Object.values(people).map(({ color }) => ({ color }));
  const nameless = voicesHeard(scriptsOf(ctx)).filter((heard) => !personNamed(ctx.project, heard));
  const at = nameless.findIndex((heard) => sameName(heard, voice));
  for (let i = 0; i < (at < 0 ? nameless.length : at); i++) colors.push({ color: freeColor(colors) });
  const id = ctx.newId('per');
  people[id] = { id, name, color: freeColor(colors) };
  return people[id]!;
}

/** Everything a voice says belongs to this person from now on. False when the voice says nothing. */
function claim(ctx: CommandContext, voice: string, person: Person, scripts: Script[]): boolean {
  let found = false;
  for (const { assetId, words, length } of scripts) {
    for (const stretch of stretchesOf(words, (w) => w.speaker !== undefined && sameName(w.speaker, voice), length)) {
      const voices = (ctx.project.voices ??= {});
      voices[assetId] = giveTurn(voices[assetId] ?? [], stretch, person.id);
      found = true;
    }
  }
  return found;
}

const howToSay = (ctx: CommandContext): string => ctx.actor === 'ai'
  ? 'Have the voices told apart with tell_voices_apart, or say who speaks where with set_speaker.'
  : 'Have the voices told apart under Speakers in the script, or select there what somebody says and choose "Who says this".';
const unsaid = (ctx: CommandContext): CommandError => new CommandError('Nobody has said who speaks yet.', howToSay(ctx));

function unknownVoice(ctx: CommandContext, name: string): CommandError {
  const names = voicesHeard(scriptsOf(ctx));
  return new CommandError(`Nobody called "${name}" is heard.`, names.length ? `Speakers: ${names.join(', ')}.` : howToSay(ctx));
}

/** The person behind a name. A voice that only has a number so far becomes a person under that number. */
export function personOf(ctx: CommandContext, name: string): Person {
  const known = personNamed(ctx.project, name);
  if (known) return known;
  const scripts = scriptsOf(ctx);
  if (!scripts.some((s) => s.words.some((w) => w.speaker && sameName(w.speaker, name)))) throw unknownVoice(ctx, name);
  const person = newPerson(ctx, name);
  claim(ctx, name, person, scripts);
  return person;
}

/** Makes a person with a colour of everybody who is heard on the open timeline. False when the words do not say who speaks. */
function knowSpeakers(ctx: CommandContext): boolean {
  const names = new Set(timelineWords(ctx.project, ctx.seq, ctx.transcripts).flatMap((w) => w.speaker ?? []));
  const strangers = [...names].filter((name) => !personNamed(ctx.project, name));
  for (const name of strangers) personOf(ctx, name);
  if (strangers.length) settle(ctx);
  return names.size > 0;
}

/** Gives every caption of a track the colour of whoever says it, or all of them the colours of their style again. */
export function colorBySpeaker(ctx: CommandContext, track: Track, on: boolean): void {
  if (on) knowSpeakers(ctx);
  const style = (track.captionStyle ??= captionsFor(ctx.project.brand, ctx.project.brand));
  if (on) style.speakerColors = true;
  else delete style.speakerColors;
  // A caption with a look of its own should follow as well.
  for (const { caption } of track.clips) if (caption) delete caption.style.speakerColors;
}

/** On the dark label a dark colour could not be read. */
const readsOnLabel = (color: string): boolean => inkOn(color) === '#101010';

/** Name labels follow when a name, the line under it or the colour changes. One that was reworded by hand only gets the new name. */
function relabel(ctx: CommandContext, before: Person, after: Person): void {
  for (const seq of Object.values(ctx.project.sequences)) {
    for (const clip of seq.tracks.flatMap((track) => (ctx.canEdit(track) ? track.clips : []))) {
      if (!clip.text || !sameName(firstLine(clip.text.text), before.name)) continue;
      const [first, ...rest] = clip.text.text.split('\n');
      const { width } = titleSize(clip, seq);
      clip.text.text = clip.text.text === labelText(before) ? labelText(after) : [first!.replace(firstLine(first!), after.name), ...rest].join('\n');
      clip.name = clip.text.text.replace(/\*/g, '').replace(/\s+/g, ' ').slice(0, 60);
      // The edge at which it begins stays where it was, like those of the other labels.
      const { transform } = clip;
      transform.x += ((titleSize(clip, seq).width - width) * transform.scale * (transform.x > 0 ? -1 : 1)) / 2 / seq.width;
      if (clip.text.style.accent === before.color && readsOnLabel(after.color)) clip.text.style.accent = after.color;
    }
  }
}

/** Seconds after the first word at which a label comes, how long it takes to read, and the steps in which a place for it is looked for. */
const [AFTER, READ, STEP] = [0.4, 1.5, 0.25];

/** Whether one of the faces in the picture is theirs. Null when nobody can tell: there is none, or one that nobody knows. */
const isSeen = (faces: readonly (string | undefined)[], name: string): boolean | null => faces.includes(name) || (faces.length && !faces.includes(undefined) ? false : null);

/**
 * When the label of a person stands there: the first time they speak for long enough to read it while they are in the picture, and no longer than they
 * are. Where nobody knows who is in the picture, the first time they speak for long enough, and for somebody who is only seen while others speak the
 * first time they are seen. Never on the picture of somebody else. Seconds.
 */
function labelTime(words: readonly { speaker?: string; start: number; end: number }[], name: string, length: number, total: number, isThere: (second: number) => boolean | null): { start: number; end: number } | null {
  const turns: { start: number; end: number }[] = [];
  words.forEach((word, i) => {
    if (word.speaker !== name) return;
    if (words[i - 1]?.speaker === name) turns.at(-1)!.end = word.end;
    else turns.push({ start: word.start, end: word.end });
  });
  const long = turns.filter((t) => t.end - t.start >= 2.5);
  // A label on a shorter remark, of which the longest is the best, stays for as long as it takes to read it.
  const places = [...long, ...turns.filter((t) => !long.includes(t)).sort((a, b) => b.end - b.start - (a.end - a.start))].map(({ start, end }) => {
    const from = start + Math.min(AFTER, Math.max(0, end - start - READ));
    return { from, end: Math.min(total, Math.max(end, from + READ)) };
  });
  const least = Math.min(READ, length) - 1e-6;
  const firstWhere = (fits: (second: number) => boolean, among = places) => {
    for (const place of among) {
      for (let { from } = place; from + least <= place.end;) {
        const last = Math.min(place.end, from + length);
        let to = from;
        if (fits(from)) while (to < last && fits(Math.min(last, to + STEP))) to = Math.min(last, to + STEP);
        if (to - from >= least) return { start: from, end: to };
        from = to + STEP;
      }
    }
    return null;
  };
  const seen = (second: number) => isThere(second) === true;
  return firstWhere(seen) ?? firstWhere((second) => isThere(second) !== false) ?? firstWhere(seen, [{ from: AFTER, end: total }]);
}

// ---------------------------------------------------------------------------------------------------------------------
// Emoji

const captionOf = (ctx: CommandContext, id: string): Clip => {
  const { clip } = ctx.clip(id);
  if (!clip.caption) throw new CommandError(`${id} is a ${clip.kind} clip, not a caption.`);
  return clip;
};

function giveEmoji(clip: Clip, emoji: string | null, word = 0): void {
  for (const w of clip.caption!.words) delete w.emoji;
  if (emoji) clip.caption!.words[Math.min(word, clip.caption!.words.length - 1)]!.emoji = emoji;
}

/** With the word that suits it when none is named. */
function dressWithEmoji(clip: Clip, emoji: string | null, word?: number): void {
  if (emoji !== null && !isEmoji(emoji.trim())) throw new CommandError(`"${emoji}" is not one emoji.`, 'Give a single emoji character, or null for none.');
  if (!clip.caption!.words.length) throw new CommandError('This caption has no words.', 'Write something in it first.');
  const chosen = emoji === null ? null : inColor(emoji.trim());
  giveEmoji(clip, chosen, word ?? emojiIdeas(clip.caption!.words).find((idea) => idea.emoji === chosen)?.word);
}

/** The captions that were asked for, or all that may be changed, in the order they are read. */
function captionsIn(ctx: CommandContext, ids?: readonly string[]): Clip[] {
  const clips = ids ? ids.map((id) => captionOf(ctx, id)) : ctx.editableTracks().flatMap((t) => t.clips.filter((c) => c.caption?.words.length));
  if (!clips.length) throw new CommandError('There are no captions yet.', 'Make them first with add_captions.');
  return clips.sort((a, b) => a.start - b.start);
}

/** So many captions one answer to the AI names. Nobody goes through more of them one by one. */
const MANY = 40;

/** A word as it is compared with another: "$40," and "40" are the same one, and so are "It’s" and "it's". */
const bareWord = (text: string): string => text.normalize('NFKC').toLowerCase().replace(/[’]/g, '\'').replace(/[^\p{L}\p{N}']/gu, '');

export const wordCommands = [
  command({
    name: 'name_speaker', title: 'Name speaker', group: 'text',
    description: 'Gives a voice its name everywhere at once: "Speaker 1" becomes "Maya" in the script, in captions made later and on name labels. A name that somebody else has already makes the two one person, which is how you join voices. With assetId it only counts for that recording, for when "Speaker 1" is somebody else there.',
    input: z.object({ speaker: speaker.describe('Name or number as get_transcript shows it.'), name: speaker, assetId: z.string().optional() }),
    run(ctx, input) {
      const { project } = ctx;
      const person = personNamed(project, input.speaker);
      const scripts = input.assetId ? [scriptOf(ctx, input.assetId)] : scriptsOf(ctx);
      const other = personNamed(project, input.name);
      const joins = other !== undefined && other.id !== person?.id;
      const everywhere = !input.assetId;
      const before = person && { ...person };
      const target = other ?? (person && everywhere ? person : newPerson(ctx, input.name, input.speaker));
      const heard = claim(ctx, input.speaker, target, scripts);
      if (!heard && !(person && everywhere)) throw unknownVoice(ctx, input.speaker);
      if (person && everywhere && target.id !== person.id) {
        // Also where no transcript is loaded, or part of what they say would be left without a person.
        for (const turns of Object.values(project.voices ?? {})) for (const turn of turns) if (turn.person === person.id) turn.person = target.id;
        if (person.about && !target.about) target.about = person.about;
      }
      for (const [id, faces] of Object.entries(project.knownFaces ?? {})) {
        if (everywhere || id === input.assetId) for (const face of faces) if (person && face.person === person.id) face.person = target.id;
      }
      if (!joins) target.name = input.name;
      renameShown(project, before?.name ?? input.speaker, target.name, input.assetId);
      if (before && everywhere) relabel(ctx, before, target);
      settle(ctx);
      return { speaker: target.name, joined: joins };
    },
  }),

  command({
    name: 'set_speaker', title: 'Set who speaks', group: 'text',
    description: 'Says who speaks in a stretch of a recording, by word numbers from get_transcript, or in all of it when from and to are left out. Use it when two voices were mixed up, or when the transcript does not tell speakers apart. An empty name goes back to what the transcriber heard.',
    input: z.object({ words: z.array(wordRange.partial({ from: true, to: true })).min(1).max(500), name: z.string().trim().max(80) }),
    run(ctx, input) {
      const { project } = ctx;
      const person = input.name ? (personNamed(project, input.name) ?? newPerson(ctx, input.name)) : null;
      for (const { assetId, from, to } of input.words) {
        const asset = ctx.asset(assetId);
        const whole = from === undefined && to === undefined;
        const { words, length } = whole ? { words: [] as Script['words'], length: asset.duration } : scriptOf(ctx, assetId);
        const stretches = whole ? [{ start: 0, end: length }] : stretchesOf(words, (w) => w.index >= (from ?? 0) && w.index <= (to ?? Infinity), length);
        if (!stretches.length) throw new CommandError(`"${asset.name}" has no words ${from ?? 0} to ${to ?? 'the end'}.`, `It has ${words.length} words; their numbers are in get_transcript.`);
        const voices = (project.voices ??= {});
        for (const stretch of stretches) voices[assetId] = giveTurn(voices[assetId] ?? [], stretch, person?.id ?? null);
      }
      settle(ctx);
      return { speaker: person?.name ?? null };
    },
  }),

  command({
    name: 'style_speaker', title: 'Change speaker', group: 'text',
    description: 'Changes the colour of a speaker in the script and in captions that use speaker colours, or the line under the name on their label, such as "Dermatologist, 14 years".',
    input: z.object({ speaker, color: hex.optional(), about: z.string().trim().max(120).optional().describe('An empty text takes the line away.') }),
    run(ctx, input) {
      // Voices without a name are shown in the colours that are free, so each keeps its own before one of them is given away.
      if (input.color) for (const voice of voicesHeard(scriptsOf(ctx))) personOf(ctx, voice);
      const person = personOf(ctx, input.speaker);
      const before = { ...person };
      if (input.color) person.color = input.color;
      if (input.about) person.about = input.about;
      else if (input.about === '') delete person.about;
      relabel(ctx, before, person);
      settle(ctx);
      return { ...person };
    },
  }),

  command({
    name: 'color_captions_by_speaker', title: 'Captions in speaker colours', group: 'text',
    description: 'Gives every caption the colour of the person who says it, so that a conversation can be followed with the sound off, or takes that away again. The rest of the caption style stays. Change a colour with style_speaker.',
    input: z.object({ on: z.boolean().default(true) }),
    run(ctx, input) {
      const tracks = ctx.seq.tracks.filter((t) => t.role === 'captions' && t.clips.length);
      if (!tracks.length) throw new CommandError('There are no captions yet.', 'Make them first with add_captions.');
      for (const track of tracks) ctx.assertEditable(track);
      if (input.on && !knowSpeakers(ctx)) throw unsaid(ctx);
      if (input.on) settle(ctx);
      for (const track of tracks) colorBySpeaker(ctx, track, input.on);
      return { on: input.on, speakers: input.on ? Object.values(ctx.project.people ?? {}).map(({ name, color }) => ({ name, color })) : [] };
    },
  }),

  command({
    name: 'add_name_labels', title: 'Add name labels', group: 'text',
    description: 'Puts a name label (lower third) on the timeline for each speaker, the first time they speak for long enough to read it and are in the picture. All of them stand at one height above the captions, on the side of the person when others are in the picture, clear of faces and of the app\'s buttons. In upright video the captions go down a little when they leave no room. The labels are ordinary titles. Speakers need names first (name_speaker); the line under the name comes from style_speaker.',
    input: z.object({ speakers: z.array(speaker).max(20).optional().describe('Omit for everybody who has a name and no label yet.'), seconds: z.number().min(1).max(15).default(4) }),
    run(ctx, input) {
      const words = timelineWords(ctx.project, ctx.seq, ctx.transcripts);
      const heard = [...new Set(words.flatMap((w) => w.speaker ?? []))];
      const wanted = input.speakers?.map((name) => heard.find((h) => sameName(h, name)) ?? name) ?? heard;
      for (const name of input.speakers ? wanted : []) if (!heard.includes(name)) throw new CommandError(`"${name}" does not speak on this sequence.`, heard.length ? `Heard here: ${heard.join(', ')}.` : howToSay(ctx));
      const nameless = wanted.filter(isNumbered);
      if (!wanted.length) throw unsaid(ctx);
      if (nameless.length === wanted.length) throw new CommandError('These speakers have no names yet.', 'Name them first with name_speaker.');
      if (nameless.length) ctx.note(`${nameless.join(' and ')} got no label, because ${nameless.length > 1 ? 'they have no names' : 'there is no name'} yet.`);
      const titles = ctx.seq.tracks.flatMap((t) => t.clips.filter((c) => c.text));
      const addText = graphicsCommands.find((c) => c.name === 'add_text')!;
      const made: { clipId: string; speaker: string; start: number }[] = [];
      const shown = shownAt(ctx.project, ctx.seq, ctx.transcripts);
      for (const name of wanted.filter((n) => !isNumbered(n))) {
        if (titles.some((c) => sameName(firstLine(c.text!.text), name))) {
          ctx.note(`${name} has a label already.`);
          continue;
        }
        const isThere = (second: number) => isSeen(shown(ctx.frames(second)).map((face) => face.name), name);
        const time = labelTime(words, name, input.seconds, ctx.seconds(sequenceDuration(ctx.seq)), isThere);
        if (!time) {
          const others = words.some((w) => w.speaker === name && isThere((w.start + w.end) / 2) === false);
          ctx.note(`${name} got no label: they are never in the picture for long enough.${others ? ` If that is wrong, say whose face is whose ${ctx.actor === 'ai' ? 'with set_face' : 'in "Who is who"'}.` : ''}`);
          continue;
        }
        const person = personOf(ctx, name);
        const { clipId } = invoke(ctx, addText as never, {
          text: labelText(person), at: time.start, duration: time.end - time.start, preset: LOWER_THIRD, x: 0, y: 0, out: { id: 'fade' },
          // Upright video is watched on a phone.
          style: { ...(ctx.seq.height > ctx.seq.width ? { size: 52 } : {}), ...(readsOnLabel(person.color) ? { accent: person.color } : {}) },
        } as never) as { clipId: string };
        made.push({ clipId, speaker: name, start: ctx.seconds(findClip(ctx.seq, clipId)!.clip.start) });
      }
      const labels = made.map(({ clipId }) => findClip(ctx.seq, clipId)!.clip);
      seatLabels(ctx.project, ctx.seq, labelsAmong(ctx.project, ctx.seq, ctx.transcripts, labels));
      return { labels: made };
    },
  }),

  command({
    name: 'bleep_words', title: 'Bleep words', group: 'edit',
    description: 'Makes words unheard in the sound (a tone or silence) and unreadable in captions ("sh*t" or "****"), everywhere those recordings are used, now and later. Give word numbers from get_transcript, or swearing: true to look for swear words in everything transcribed, or other words and names in "also". Ad platforms turn down swearing. It only covers the words: nothing is cut, and set_bleep switches all of it off again.',
    input: z.object({
      words: z.array(wordRange).max(500).optional(),
      swearing: z.boolean().default(false).describe('Look for swear words.'),
      also: z.array(z.string().trim().min(1).max(60)).max(60).optional().describe('Words, names or numbers to look for, e.g. a competitor.'),
      hear: z.boolean().default(false).describe('The other way round: these words are heard and written again.'),
      sound: z.enum(['tone', 'silence']).optional(),
      mask: z.enum(['letters', 'stars']).optional().describe('How captions write them: letters "sh*t", stars "****".'),
    }),
    run(ctx, input) {
      const looks = input.swearing || Boolean(input.also?.length);
      if (!input.words?.length && !looks) throw new CommandError('No words were given.', 'Give word numbers, set swearing to true, or list words in "also".');
      const scripts = looks ? scriptsOf(ctx) : [...new Set(input.words!.map((w) => w.assetId))].map((id) => scriptOf(ctx, id));
      const typed = captionsOf(ctx).filter(({ caption }) => caption!.words.some((w) => !w.ref));
      if (!scripts.length && !typed.length) throw new CommandError('Nothing has been transcribed yet, so there are no words to look through.', 'Transcribe the recordings first.');
      const bleep = (ctx.project.bleep ??= clone(NO_BLEEP));
      if (input.sound) bleep.sound = input.sound;
      if (input.mask) bleep.mask = input.mask;
      const search = (words: readonly { text: string }[], language?: string) => (looks ? findBleeps(words, { swearing: input.swearing, ...(language ? { language } : {}), ...(input.also ? { also: input.also } : {}) }) : []);
      const touched: { assetId: string; word: number; text: string }[] = [];
      let covered = false;
      for (const { assetId, words } of scripts) {
        const found = new Set(search(words, ctx.transcripts[assetId]!.language));
        words.forEach((word, i) => { if (input.words?.some((r) => r.assetId === assetId && word.index >= r.from && word.index <= r.to)) found.add(i); });
        for (const i of [...found].sort((a, b) => a - b)) {
          const word = words[i]!;
          if (isBleeped(bleep.words, assetId, word) !== input.hear) {
            covered = true;
            continue;
          }
          if (input.hear) bleep.words = bleep.words.filter((b) => !isBleeped([b], assetId, word));
          else bleep.words.push({ assetId, ...bleepSpan(words, i), text: word.text.trim() });
          touched.push({ assetId, word: word.index, text: word.text.trim() });
        }
      }
      // Captions that were typed or imported have no sound to look at, only their wording.
      for (const { caption } of typed) {
        for (const i of search(caption!.words)) {
          const word = caption!.words[i]!;
          if (word.ref || Boolean(word.bleep) !== input.hear) continue;
          if (input.hear) delete word.bleep;
          else word.bleep = true;
          touched.push({ assetId: '', word: i, text: word.text });
        }
      }
      const wakes = !input.hear && !bleep.on && (covered || touched.length > 0);
      if (wakes) bleep.on = true;
      dressAll(ctx);
      if (!touched.length && !wakes) ctx.note(input.hear ? 'None of these words was bleeped.' : looks ? 'None of these words were found that are not bleeped already.' : 'These words are bleeped already.');
      return { changed: touched.length, words: touched.slice(0, 80), on: bleep.on };
    },
  }),

  command({
    name: 'set_bleep', title: 'Bleep settings', group: 'edit',
    description: 'Switches all bleeped words on or off together, without forgetting which they are, or changes how they sound and how captions write them. One project can so give a clean version for ads and the original.',
    input: z.object({ on: z.boolean().optional(), sound: z.enum(['tone', 'silence']).optional(), mask: z.enum(['letters', 'stars']).optional() }),
    run(ctx, input) {
      const { bleep } = ctx.project;
      const any = bleep?.words.length || captionsOf(ctx).some(({ caption }) => caption!.words.some((w) => w.bleep));
      if (!bleep || !any) throw new CommandError('No words are bleeped yet.', 'Choose some with bleep_words, or let it look for swear words.');
      Object.assign(bleep, Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined)));
      return { on: bleep.on, sound: bleep.sound, mask: bleep.mask, words: bleep.words.length };
    },
  }),

  command({
    name: 'pick_out_words', title: 'Pick out strong words', group: 'text',
    description: 'Highlights words of the captions in the accent colour (accent in set_caption_style), by simple rules and in one go: prices and numbers with what they count, names of the product and the brand, words such as free, never and only. The strongest places win, at most one caption in `every`, and captions where something stands out already are left alone. With "numbers" it highlights all numbers and nothing else. To choose words by their meaning use edit_captions.',
    input: z.object({
      every: z.number().int().min(1).max(30).default(2).describe('At most one caption in this many.'),
      numbers: z.boolean().default(false).describe('Only the numbers, but every one: prices, amounts and years with what they count, in figures or in words.'),
      clipIds: z.array(z.string()).optional().describe('Only these captions.'),
      clear: z.boolean().optional().describe('Takes away what stands out now. Together with numbers, only the numbers stand out after it.'),
    }),
    run(ctx, input) {
      const clips = captionsIn(ctx, input.clipIds);
      const had = input.clear ? clips.filter((c) => c.caption!.words.some((w) => w.emphasis)) : [];
      for (const clip of had) for (const word of clip.caption!.words) delete word.emphasis;
      if (input.clear && !input.numbers) return { removed: had.length, picked: [] };
      const said = clips.map((c) => c.caption!.words);
      const { brand, ad } = ctx.project;
      const picked = (input.numbers ? chooseNumbers(said) : chooseStrong(said, input.every, [brand.name, ad.product.name, ad.product.callIt])).flatMap((at, i) => {
        for (const n of at ?? []) said[i]![n]!.emphasis = true;
        return at ? [{ clipId: clips[i]!.id, words: at.map((n) => said[i]![n]!.text).join(' ') }] : [];
      });
      if (!picked.length) ctx.note(`${input.numbers ? 'No number is said in these captions.' : 'No other caption has a number, a name or a strong word.'} ${ctx.actor === 'ai' ? 'edit_captions picks out the words you name.' : 'Click a word of a caption in the Inspector to pick it out by hand.'}`);
      if (ctx.actor !== 'ai' || picked.length <= MANY) return { removed: had.length, picked };
      ctx.note(`Something stands out in ${picked.length - MANY} more captions.`);
      return { removed: had.length, picked: picked.slice(0, MANY) };
    },
  }),

  command({
    name: 'edit_captions', title: 'Go over the captions', group: 'text',
    description: 'Edits many captions in one step: corrects what was misheard, picks out the words that matter, gives an emoji, or writes something shorter. Words that stay keep their timing. Better than many calls of edit_caption.',
    input: z.object({
      captions: z.array(z.object({
        clipId: z.string(),
        text: z.string().trim().min(1).max(400).optional().describe('Its whole new wording.'),
        heard: z.boolean().optional().describe('false when the wording is shorter or different on purpose. Otherwise it corrects what was heard, and is remembered when captions are made again.'),
        strong: z.array(z.string()).max(8).optional().describe('Words of this caption to pick out in the accent colour, as they are written there. [] picks out none.'),
        emoji: z.string().max(20).nullable().optional().describe('One emoji above the caption, or null to take it away.'),
      })).min(1).max(1000).describe('Done one after the other, so a caption can first be corrected and then shortened.'),
    }),
    run(ctx, input) {
      const changed = new Set<string>();
      const missed: string[] = [];
      const voiced = voicedCaptions(ctx.project, ctx.seq, ctx.transcripts);
      for (const { clipId, text, heard, strong, emoji } of input.captions) {
        const clip = captionOf(ctx, clipId);
        const before = JSON.stringify(clip.caption!.words);
        if (text !== undefined) reword(ctx, clip, text, heard ?? true, voiced);
        const { words } = clip.caption!;
        if (strong) {
          const wanted = strong.flatMap((s) => s.split(/\s+/)).map(bareWord).filter(Boolean);
          missed.push(...wanted.filter((w) => !words.some(({ text: said }) => bareWord(said) === w)));
          for (const word of words) if (wanted.includes(bareWord(word.text))) word.emphasis = true; else delete word.emphasis;
        }
        if (emoji !== undefined) dressWithEmoji(clip, emoji);
        if (JSON.stringify(words) !== before) changed.add(clipId);
      }
      if (missed.length) ctx.note(`Not in their captions, so not picked out: ${[...new Set(missed)].slice(0, 12).join(', ')}.`);
      return { changed: changed.size };
    },
  }),

  command({
    name: 'add_caption_emoji', title: 'Add emoji to captions', group: 'text',
    description: 'Picks emoji that suit the words from a built-in table and shows each above its caption from the moment the word is said, never more than one in a few captions. Good for casual clips, wrong for serious topics. To choose them yourself, use set_caption_emoji.',
    input: z.object({ every: z.number().int().min(1).max(30).default(4).describe('At most one emoji in this many captions.'), clipIds: z.array(z.string()).optional().describe('Only these captions.'), clear: z.boolean().default(false).describe('Takes the emoji away instead.') }),
    run(ctx, input) {
      const clips = captionsIn(ctx, input.clipIds);
      if (input.clear) {
        const had = clips.filter((c) => c.caption!.words.some((w) => w.emoji));
        for (const clip of had) giveEmoji(clip, null);
        return { removed: had.length, emoji: [] };
      }
      const chosen = chooseEmoji(clips.map((c) => c.caption!.words), input.every);
      const made = clips.flatMap((clip, i) => {
        const idea = chosen[i];
        if (!idea) return [];
        giveEmoji(clip, idea.emoji, idea.word);
        return [{ clipId: clip.id, emoji: idea.emoji, word: clip.caption!.words[idea.word]!.text }];
      });
      if (!made.length) ctx.note('No caption has a word that suits another emoji. Pick one by hand, or allow them closer together.');
      return { removed: 0, emoji: made };
    },
  }),

  command({
    name: 'set_caption_emoji', title: 'Caption emoji', group: 'text',
    description: 'Shows an emoji above captions of your choice, or takes it away with null. One at a time suits a caption; put them where a picture adds something, not on every line.',
    input: z.object({ captions: z.array(z.object({ clipId: z.string(), emoji: z.string().max(20).nullable(), word: z.number().int().min(0).optional().describe('Zero-based word it appears with. Omit it to use the word it fits, or the first.') })).min(1).max(300) }),
    run(ctx, input) {
      for (const { clipId, emoji, word } of input.captions) {
        dressWithEmoji(captionOf(ctx, clipId), emoji, word);
      }
      return { changed: input.captions.length };
    },
  }),
];
