import { describe, expect, it } from 'vitest';
import { makeAsset } from '../defaults';
import { linesToDub, spokenLines, writtenOn } from '../dub';
import { clipEnd, sequenceDuration } from '../timeline';
import type { Clip, Sequence, Transcript, TranscriptWord } from '../types';
import { versionsOf } from '../versions';
import { Editor } from './testing';

const words = (text: string, start: number, each: number, speaker?: string): TranscriptWord[] => text.split(' ').map((word, i) => ({ text: word, start: start + i * each, end: start + (i + 1) * each, ...(speaker ? { speaker } : {}) }));
const file = (assetId: string, ...parts: TranscriptWord[][]): Transcript => ({ assetId, language: 'en', provider: 'test', words: parts.flat() });

/** Ana from 1 to 3, Ben from 4 to 6, Ana from 10 to 12, over music. Each has a new voice of so many seconds, with 0.1 s of silence in front. */
function talk(seconds: [ana: number, ben: number, last: number] = [2, 2, 2]) {
  const transcripts: Record<string, Transcript> = { ast_wide: file('ast_wide', words('Hello and welcome back.', 1, 0.5, 'Ana'), words('This pan never sticks.', 4, 0.5, 'Ben'), words('It costs forty euros.', 10, 0.5, 'Ana')) };
  const e = new Editor({ transcripts });
  const texts = ['Hallo und willkommen zurück.', 'Diese Pfanne klebt nie an.', 'Sie kostet vierzig Euro.'];
  const add = (id: string, fields: object) => (e.project = { ...e.project, assets: { ...e.project.assets, [id]: makeAsset({ id, kind: 'audio', name: `${id}.mp3`, hasAudio: true, ...fields }) } });
  texts.forEach((text, i) => {
    const length = seconds[i]!;
    add(`ast_de${i}`, { duration: length + 0.1, silences: [[0, 0.1]], loudness: -20 });
    transcripts[`ast_de${i}`] = file(`ast_de${i}`, words(text, 0.1, length / text.split(' ').length));
  });
  add('ast_again', { duration: 1.6, silences: [[0, 0.1]], loudness: -14 });
  transcripts.ast_again = file('ast_again', words('Sie kostet nur dreißig Euro.', 0.1, 0.3));
  e.project = { ...e.project, assets: { ...e.project.assets, ast_wide: { ...e.project.assets.ast_wide!, loudness: -23 } } };
  const picture = e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 0, to: 14 }).clipId;
  const music = e.run('add_clip', { assetId: 'ast_music', at: 0, from: 0, to: 14, role: 'music' }).clipId;
  const original = e.seq;
  const dub = (more: object = {}) => {
    const lines = linesToDub(e.project, e.project.sequences[original.id]!, transcripts);
    return e.run<{ sequenceId: string; name: string; lines: { clipId: string; speed: number; late: boolean; start: number; end: number; pictureIds: string[] }[] }>('dub_sequence', {
      sequenceId: original.id, language: 'de', lines: lines.map(({ id: _id, text, ...line }, i) => ({ ...line, original: text, text: texts[i], assetId: `ast_de${i}` })), ...more,
    });
  };
  return { e, transcripts, picture, music, original, dub };
}
const voice = (seq: Sequence): Clip[] => seq.tracks.filter((t) => t.role === 'voice').flatMap((t) => t.clips);
const read = (seq: Sequence): string => seq.tracks.filter((t) => t.role === 'captions').flatMap((t) => t.clips.map((c) => c.name)).join(' ');

describe('a timeline in another language', () => {
  it('is a new one with a name of its own, and the original stays as it was', () => {
    const { e, original, dub } = talk();
    const { sequenceId, name } = dub();
    expect(name).toBe(`${original.name} (German)`);
    expect(e.project.activeSequenceId).toBe(sequenceId);
    expect(e.seq).toMatchObject({ language: 'de', madeFrom: original.id });
    expect(e.project.sequences[original.id]).toBe(original);
  });

  it('says every line where the original began, without the silence at the start of the file', () => {
    const { e, dub } = talk();
    const { lines } = dub();
    expect(lines.map(({ start, end, speed }) => [start, end, speed])).toEqual([[1, 3.033, 1], [4, 6.033, 1], [10, 12.033, 1]]);
    expect(voice(e.seq).map((c) => [c.name, Number(c.sourceIn.toFixed(2))])).toEqual([['Hallo und willkommen zurück.', 0.07], ['Diese Pfanne klebt nie an.', 0.07], ['Sie kostet vierzig Euro.', 0.07]]);
    expect(e.seq.tracks.map((t) => [t.kind, t.role, t.name])).toContainEqual(['audio', 'voice', 'German']);
  });

  it('speaks a line faster that would run into the next one, and never cuts it off', () => {
    const { e, dub } = talk([3.2, 9, 2]);
    const { lines } = dub();
    const [first, second] = voice(e.seq);
    expect(first!.speed).toBeGreaterThan(1.1);
    expect(clipEnd(first!)).toBeLessThanOrEqual(Math.ceil(3.88 * 30));
    // Far too long: as fast as can be followed, and all of it is heard.
    expect(second!.speed).toBe(1.4);
    expect((second!.duration / 30) * second!.speed).toBeGreaterThanOrEqual(9);
    expect(lines.map((l) => l.late)).toEqual([false, true, false]);
  });

  it('does not make the video longer by a frame when its last line begins between two of them', () => {
    const { e, transcripts, picture, music, dub } = talk([2, 2, 2.6]);
    transcripts.ast_wide!.words.slice(-4).forEach((w) => Object.assign(w, { start: w.start + 0.021, end: w.end + 0.021 }));
    e.run('trim_clip', { clipId: picture, end: 12.4 });
    e.run('trim_clip', { clipId: music, end: 12.4 });
    dub();
    expect(clipEnd(voice(e.seq).at(-1)!)).toBeLessThanOrEqual(372);
    expect(sequenceDuration(e.seq)).toBe(372);
  });

  it('puts two lines that overlap on two tracks', () => {
    const { e, dub } = talk([2, 9.5, 2]);
    dub();
    expect(e.seq.tracks.filter((t) => t.role === 'voice' && t.clips.length).map((t) => [t.name, t.clips.length])).toEqual([['German', 2], ['German 2', 1]]);
  });

  it('silences the old voice and leaves the music alone', () => {
    const { e, dub } = talk();
    dub();
    const [picture] = e.track('main').clips;
    expect(picture!.audio.muted).toBe(true);
    expect(e.track('music').clips[0]!.audio).toEqual(e.project.sequences[e.seq.madeFrom!]!.tracks.find((t) => t.role === 'music')!.clips[0]!.audio);
  });

  it('or keeps the old voice under the new one, where it is no longer part of what is said', () => {
    const { e, transcripts, dub } = talk();
    dub({ old: 'quiet' });
    expect(e.track('main').clips[0]!.audio).toMatchObject({ muted: false, volume: -18, under: -18 });
    expect(linesToDub(e.project, e.seq, transcripts).map((l) => l.text)).toEqual(['Hallo und willkommen zurück.', 'Diese Pfanne klebt nie an.', 'Sie kostet vierzig Euro.']);
  });

  it('is as loud as each person was, and knows who speaks', () => {
    const { e, transcripts, dub } = talk();
    e.run('set_audio', { clipIds: [e.track('main').clips[0]!.id], volume: 5 });
    dub();
    // -23 LUFS turned up by 5 is -18, and the new voice comes at -20.
    expect(voice(e.seq).map((c) => c.audio.volume)).toEqual([2, 2, 2]);
    expect(linesToDub(e.project, e.seq, transcripts).map((l) => l.speaker)).toEqual(['Ana', 'Ben', 'Ana']);
  });

  it('has captions in the new language, in the style of the old ones', () => {
    const { e, dub } = talk();
    e.run('add_captions', { preset: 'clean', maxWords: 3 });
    e.run('set_track', { trackId: e.track('captions').id, locked: true });
    dub();
    expect(read(e.seq)).toBe('Hallo und willkommen zurück. Diese Pfanne klebt nie an. Sie kostet vierzig Euro.');
    expect(e.track('captions').captionStyle).toMatchObject({ preset: 'clean', maxWords: 3 });
    dub({ captions: false });
    expect(read(e.seq)).toBe('');
  });

  it('can be captions only: the old voice stays, and the new words take its time', () => {
    const { e, dub, transcripts } = talk();
    dub({ old: 'stays', lines: linesToDub(e.project, e.seq, transcripts).map(({ id: _id, text, ...line }) => ({ ...line, original: text, text: `auf Deutsch ${text}` })) });
    expect(e.track('main').clips[0]!.audio.muted).toBe(false);
    expect(voice(e.seq)).toEqual([]);
    expect(read(e.seq)).toContain('auf Deutsch This pan never sticks.');
    expect(e.track('captions').clips.find((c) => c.start === 120)!.name).toMatch(/^auf Deutsch/);
  });

  it('has captions over the whole line where nobody knows when each word is said', () => {
    const { e, dub, transcripts } = talk();
    delete transcripts.ast_de1;
    dub();
    expect(read(e.seq)).toBe('Hallo und willkommen zurück. Diese Pfanne klebt nie an. Sie kostet vierzig Euro.');
    expect(e.track('captions').clips.some((c) => c.start === 120)).toBe(true);
  });

  it('has new words in titles and cards, on the copy only', () => {
    const { e, original, dub } = talk();
    e.run('add_text', { text: 'Never *sticks*', at: 4, duration: 2 });
    const [title] = writtenOn(e.seq);
    dub({ written: [{ text: 'Klebt *nie*', places: title!.places }] });
    const titles = (seq: Sequence) => seq.tracks.flatMap((t) => t.clips.flatMap((c) => (c.text ? [[c.text.text, c.name]] : [])));
    expect(titles(e.seq)).toEqual([['Klebt *nie*', 'Klebt nie']]);
    expect(titles(e.project.sequences[original.id]!)[0]![0]).toBe('Never *sticks*');
  });

  it('names the pictures of whoever said a line, so that the mouth can be matched', () => {
    const { e, dub } = talk();
    const { lines } = dub();
    expect(lines.map((l) => l.pictureIds)).toEqual(Array(3).fill([e.track('main').clips[0]!.id]));
  });

  it('is not brought up to date from the original, which would put the old words back', () => {
    const { e, original, dub } = talk();
    dub();
    const [copy] = versionsOf(e.project, e.project.sequences[original.id]!);
    expect(copy).toMatchObject({ part: null, related: true, expected: false });
    expect(copy!.reason).toContain('different languages');
  });

  it('can take the place of an older translation, with its name, its texts and the notes on it', () => {
    const { e, original, dub } = talk();
    const { sequenceId: old } = dub();
    e.run('set_sequence', { sequenceId: old, name: 'Für Österreich', posts: { tiktok: { title: '', text: 'Jetzt probieren' } } });
    e.run('activate_sequence', { sequenceId: original.id });
    e.run('trim_clip', { clipId: e.track('main').clips[0]!.id, endBy: -1 });
    const other = dub({ language: 'fr' }).sequenceId;
    const { sequenceId, name, lines } = dub({ insteadOf: old });
    expect([sequenceId, name, e.project.activeSequenceId]).toEqual([old, 'Für Österreich', old]);
    expect(Object.keys(e.project.sequences)).toEqual([original.id, old, other]);
    expect(e.seq).toMatchObject({ madeFrom: original.id, language: 'de', posts: { tiktok: { text: 'Jetzt probieren' } } });
    expect(sequenceDuration(e.seq)).toBe(sequenceDuration(e.project.sequences[original.id]!));
    expect(voice(e.seq).map((c) => c.id)).toEqual(lines.map((l) => l.clipId));
    expect(() => dub({ insteadOf: other })).toThrow(/is not .* in German/);
    expect(() => dub({ insteadOf: original.id })).toThrow(/is not .* in German/);
  });

  it('is one step back', () => {
    const { e, dub } = talk();
    const before = e.history.past.length;
    dub();
    expect(e.history.past.length).toBe(before + 1);
  });

  it('says so when the timeline was changed in the meantime', () => {
    const { e, dub, transcripts } = talk();
    const lines = linesToDub(e.project, e.seq, transcripts).map(({ id: _id, text, ...line }) => ({ ...line, original: text, text, clipIds: ['clp_gone'] }));
    expect(() => dub({ lines })).toThrow('has changed since');
  });
});

describe('a line that is said again', () => {
  it('takes the place of the one before, as loud as that, with its captions', () => {
    const { e, dub } = talk();
    dub({ captions: true });
    const last = voice(e.seq).at(-1)!;
    const others = () => voice(e.seq).filter((c) => c.id !== last.id);
    const kept = others();
    e.run('say_line_again', { clipId: last.id, text: 'Sie kostet nur dreißig Euro.', assetId: 'ast_again' });
    const now = e.clip(last.id);
    expect(now).toMatchObject({ assetId: 'ast_again', start: 300, name: 'Sie kostet nur dreißig Euro.', line: { original: 'It costs forty euros.', text: 'Sie kostet nur dreißig Euro.', speaker: 'Ana', seconds: 2 } });
    expect(now.audio.volume).toBe(last.audio.volume - 6);
    expect(others()).toEqual(kept);
    expect(read(e.seq)).toBe('Hallo und willkommen zurück. Diese Pfanne klebt nie an. Sie kostet nur dreißig Euro.');
  });

  it('has the time that is there now, also after the lines were moved', () => {
    const { e, dub } = talk();
    dub();
    const [first, second] = voice(e.seq);
    e.run('move_clips', { clipIds: [second!.id], by: -1.6 });
    expect(spokenLines(e.seq)[0]!.room).toBeCloseTo(2);
    e.run('say_line_again', { clipId: first!.id, text: 'Sie kostet nur dreißig Euro.', assetId: 'ast_again' });
    expect(e.clip(first!.id).speed).toBe(1);
  });

  it('takes away a mouth that says the old words, finished or not, and names the picture that needs a new one', () => {
    const { e, dub } = talk();
    const { lines } = dub();
    const [first, , last] = lines;
    const lips = makeAsset({ id: 'ast_lips', kind: 'video', name: 'lips.mp4', duration: 3, ai: { provider: 'fal', model: 'fal/lips', capability: 'lipsync', sourceAssetIds: ['ast_wide', e.clip(last!.clipId).assetId!] } });
    e.project = { ...e.project, assets: { ...e.project.assets, ast_lips: lips } };
    const done = e.run('lay_over', { clipId: last!.pictureIds[0]!, at: 10, duration: 2, assetId: 'ast_lips' }).clipId;
    const coming = e.run('lay_over', { clipId: first!.pictureIds[0]!, at: 1, duration: 2, making: { jobId: 'job_1', name: 'New words' } }).clipId;
    const there = () => e.seq.tracks.flatMap((t) => t.clips.map((c) => c.id)).filter((id) => [done, coming].includes(id));
    const again = (clipId: string) => e.run<{ pictureIds: string[] }>('say_line_again', { clipId, text: 'Sie kostet nur dreißig Euro.', assetId: 'ast_again', jobIds: ['job_1'] }).pictureIds;
    expect(again(last!.clipId)).toEqual(last!.pictureIds);
    expect(there()).toEqual([coming]);
    expect(again(first!.clipId)).toEqual(first!.pictureIds);
    expect(there()).toEqual([]);
  });

  it('is only for lines of a translation', () => {
    const { e, picture } = talk();
    expect(() => e.run('say_line_again', { clipId: picture, text: 'a', assetId: 'ast_again' })).toThrow('not a line');
  });
});
