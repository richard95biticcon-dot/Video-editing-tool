import { describe, expect, it } from 'vitest';
import { swearingHeard } from '../bleep';
import { SPEAKER_COLORS } from '../speakers';
import { subtitleCues } from '../subtitleLines';
import { timelineWords } from '../transcripts';
import type { CaptionWord, Project, Transcript, TranscriptWord } from '../types';
import { undo } from '../history';
import { writeTimeline } from '../timelines/write';
import { CommandError } from './index';
import { Editor } from './testing';

/** A word every half second. "Ana: so nice" gives each word a speaker. */
function transcript(assetId: string, text: string, language = 'en'): Transcript {
  let at = 0;
  const words = text.split('\n').flatMap((line) => {
    const [, speaker, said] = /^(?:([\w ]+): )?(.*)$/.exec(line)!;
    return said!.split(' ').map((word): TranscriptWord => ({ text: word, start: (at += 0.5) - 0.5, end: at - 0.1, ...(speaker ? { speaker } : {}) }));
  });
  return { assetId, language, provider: 'test', words };
}

const TALK = 'Speaker 1: So how did you cut the damn thing.\nSpeaker 2: Honestly this shit took me four minutes.\nSpeaker 1: No way.';

function talk(text = TALK, other?: string): Editor {
  const transcripts = { ast_wide: transcript('ast_wide', text), ...(other ? { ast_tall: transcript('ast_tall', other) } : {}) };
  const e = new Editor({ transcripts });
  e.run('add_clip', { assetId: 'ast_wide', to: 20 });
  if (other) e.run('add_clip', { assetId: 'ast_tall', mode: 'append' });
  return e;
}
const speakers = (e: Editor, transcripts = e.options.transcripts!): string => {
  const names = timelineWords(e.project, e.seq, transcripts).map((w) => w.speaker);
  return names.filter((n, i) => n !== names[i - 1]).join(' ');
};
const captionWords = (e: Editor): CaptionWord[] => e.track('captions').clips.flatMap((c) => c.caption!.words);
const word = (e: Editor, text: string): CaptionWord => captionWords(e).find((w) => w.text === text)!;
const without = (project: Project) => JSON.stringify({ ...project, updatedAt: 0 });

describe('speakers', () => {
  it('names a voice everywhere at once, in every recording, and undoes it in one step', () => {
    const e = talk(TALK, 'Speaker 1: And another take.\nSpeaker 2: Right.');
    const before = without(e.project);
    e.run('name_speaker', { speaker: 'Speaker 1', name: 'Maya' });
    expect(speakers(e)).toBe('Maya Speaker 2 Maya Speaker 2');
    e.run('name_speaker', { speaker: 'maya', name: 'Maya Chen' });
    expect(speakers(e)).toBe('Maya Chen Speaker 2 Maya Chen Speaker 2');
    let state = undo(e.project, e.history)!;
    state = undo(state.project, state.history)!;
    expect(without(state.project)).toBe(before);
  });

  it('can say that the same number is somebody else in one recording', () => {
    const e = talk(TALK, 'Speaker 1: And another take.');
    e.run('name_speaker', { speaker: 'Speaker 1', name: 'Maya' });
    e.run('name_speaker', { speaker: 'Maya', name: 'Tom', assetId: 'ast_tall' });
    expect(speakers(e)).toBe('Maya Speaker 2 Maya Tom');
  });

  it('makes two voices one person when they get the same name, and forgets the one that is left over', () => {
    const e = talk();
    e.run('name_speaker', { speaker: 'Speaker 1', name: 'Maya' });
    e.run('name_speaker', { speaker: 'Speaker 2', name: 'Tom' });
    expect(e.run<{ joined: boolean }>('name_speaker', { speaker: 'Tom', name: 'maya' }).joined).toBe(true);
    expect(speakers(e)).toBe('Maya');
    expect(Object.values(e.project.people!)).toHaveLength(1);
  });

  it('gives a stretch to somebody, and back to what was heard', () => {
    const e = talk();
    e.run('name_speaker', { speaker: 'Speaker 1', name: 'Maya' });
    e.run('set_speaker', { words: [{ assetId: 'ast_wide', from: 9, to: 10 }], name: 'Maya' });
    expect(timelineWords(e.project, e.seq, e.options.transcripts!).slice(8, 13).map((w) => w.speaker)).toEqual(['Speaker 2', 'Maya', 'Maya', 'Speaker 2', 'Speaker 2']);
    e.run('set_speaker', { words: [{ assetId: 'ast_wide', from: 9, to: 10 }], name: '' });
    expect(timelineWords(e.project, e.seq, e.options.transcripts!)[9]!.speaker).toBe('Speaker 2');
    e.run('set_speaker', { words: [{ assetId: 'ast_wide' }], name: 'Tom' });
    expect(speakers(e)).toBe('Tom');
  });

  it('gives a voice the colour it was shown in, and somebody new one that is not on show', () => {
    const e = talk();
    const color = (name: string) => Object.values(e.project.people!).find((p) => p.name === name)!.color;
    e.run('name_speaker', { speaker: 'Speaker 2', name: 'Tom' });
    expect(color('Tom')).toBe(SPEAKER_COLORS[1]);
    e.run('set_speaker', { words: [{ assetId: 'ast_wide', from: 0, to: 2 }], name: 'Ana' });
    expect(color('Ana')).toBe(SPEAKER_COLORS[2]);
    e.run('name_speaker', { speaker: 'Speaker 1', name: 'Maya' });
    expect(color('Maya')).toBe(SPEAKER_COLORS[0]);
  });

  it('changes the colour of one voice only, also while nobody has a name', () => {
    const e = talk();
    e.run('style_speaker', { speaker: 'Speaker 1', color: '#ffffff' });
    expect(Object.fromEntries(Object.values(e.project.people!).map((p) => [p.name, p.color]))).toEqual({ 'Speaker 1': '#ffffff', 'Speaker 2': SPEAKER_COLORS[1] });
  });

  it('keeps the names when the recording is transcribed again and the voices are counted the other way round', () => {
    const e = talk();
    e.run('name_speaker', { speaker: 'Speaker 1', name: 'Maya' });
    e.run('name_speaker', { speaker: 'Speaker 2', name: 'Tom' });
    const swapped = transcript('ast_wide', TALK.replace(/Speaker (\d)/g, (_, n) => `Speaker ${3 - Number(n)}`));
    // The new one also hears every word a little earlier, and one word more.
    const words = [{ text: 'Um', start: 0, end: 0.02, speaker: 'Speaker 2' }, ...swapped.words.map((w) => ({ ...w, start: Math.max(0.02, w.start - 0.06), end: w.end - 0.06 }))];
    expect(speakers(e, { ast_wide: { ...swapped, words } })).toBe('Maya Tom Maya');
  });

  it('colours captions by who speaks, never puts two people into one, and follows a correction', () => {
    const e = talk();
    e.run('add_captions', { preset: 'punch', maxWords: 6 });
    expect(e.track('captions').clips.every((c) => c.caption!.speaker === undefined)).toBe(true);
    e.run('color_captions_by_speaker', {});
    const people = Object.values(e.project.people!);
    expect(people.map((p) => p.name)).toEqual(['Speaker 1', 'Speaker 2']);
    expect(people[0]!.color).not.toBe(people[1]!.color);
    const said = (id: string) => e.track('captions').clips.filter((c) => c.caption!.speaker === id).map((c) => c.name).join(' ');
    expect(said(people[1]!.id)).toBe('Honestly this shit took me four minutes.');
    e.run('set_speaker', { words: [{ assetId: 'ast_wide' }], name: 'Speaker 1' });
    expect(said(people[0]!.id)).toContain('Honestly');
    // The switch outlives another style.
    e.run('set_caption_style', { preset: 'slider' });
    expect(e.track('captions').captionStyle).toMatchObject({ preset: 'slider', speakerColors: true });
  });

  it('labels people the first time they really speak, once, and keeps the label up to date', () => {
    const e = talk('Speaker 1: Hi.\nSpeaker 2: So how did you cut the whole thing in one go.\nSpeaker 1: Honestly this took me four minutes and no more.');
    expect(() => e.run('add_name_labels', {})).toThrow(CommandError);
    e.run('name_speaker', { speaker: 'Speaker 1', name: 'Maya' });
    e.run('style_speaker', { speaker: 'Maya', about: 'Founder' });
    e.run('add_captions', { preset: 'punch' });
    const { labels } = e.run<{ labels: { clipId: string; start: number }[] }>('add_name_labels', {});
    expect(labels).toHaveLength(1);
    expect(e.lastNotes.join()).toContain('Speaker 2');
    expect(labels[0]!.start).toBeGreaterThan(6);
    const label = () => e.clip(labels[0]!.clipId);
    expect(label().text!.text).toBe('*Maya*\nFounder');
    // Clear of the captions, which sit at 0.2 on a vertical video.
    expect(Math.abs(label().transform.y - e.track('captions').captionStyle!.y)).toBeGreaterThan(0.06);
    e.run('name_speaker', { speaker: 'Maya', name: 'Maya Chen' });
    e.run('style_speaker', { speaker: 'Maya Chen', about: '' });
    expect(label().text!.text).toBe('*Maya Chen*');
    e.run('style_speaker', { speaker: 'Maya Chen', color: '#7fe08c' });
    expect(label().text!.style.accent).toBe('#7fe08c');
    // Too dark for the label, so it keeps the colour that can be read.
    e.run('style_speaker', { speaker: 'Maya Chen', color: '#101a40' });
    expect(label().text!.style.accent).toBe('#7fe08c');
    expect(e.run<{ labels: unknown[] }>('add_name_labels', {}).labels).toHaveLength(0);
  });

  it('says who is heard when a name is wrong', () => {
    const e = talk();
    expect(() => e.run('name_speaker', { speaker: 'Speaker 7', name: 'Maya' })).toThrow('Nobody called "Speaker 7"');
  });
});

describe('bleep', () => {
  it('finds swear words, hides them in captions and in subtitle files, and shows them again when switched off', () => {
    const e = talk();
    e.run('add_captions', { preset: 'clean' });
    expect(e.run<{ words: { text: string }[] }>('bleep_words', { swearing: true }).words.map((w) => w.text)).toEqual(['shit']);
    const file = () => subtitleCues(e.project, e.seq, e.options.transcripts!).map((c) => c.text).join(' ');
    expect(file()).toContain('this sh*t took');
    e.run('set_bleep', { mask: 'stars' });
    expect(file()).toContain('this **** took');
    e.run('set_bleep', { on: false });
    expect(file()).toContain('this shit took');
    // What somebody corrects or counts is the real word.
    expect(word(e, 'shit').bleep).toBe(true);
  });

  it('covers the word and nothing of its neighbours', () => {
    const e = talk('Speaker 1: Well, fuck that.');
    e.run('bleep_words', { words: [{ assetId: 'ast_wide', from: 1, to: 1 }] });
    expect(e.project.bleep!.words).toEqual([{ assetId: 'ast_wide', start: 0.46, end: 0.94, text: 'fuck' }]);
    const tight = new Editor({ transcripts: { ast_wide: { assetId: 'ast_wide', language: 'en', provider: 'test', words: [{ text: 'oh', start: 0, end: 0.5 }, { text: 'shit', start: 0.5, end: 0.8 }, { text: 'no', start: 0.8, end: 1 }] } } });
    tight.run('bleep_words', { swearing: true });
    expect(tight.project.bleep!.words).toMatchObject([{ start: 0.5, end: 0.8 }]);
  });

  it('looks for other words and names, and lets single words be heard again', () => {
    const e = talk('Speaker 1: Better than Acme Pro, and Acme Pro costs more. Damn.');
    e.run('add_captions', { preset: 'clean' });
    expect(e.run<{ changed: number }>('bleep_words', { also: ['acme pro', 'damn'] }).changed).toBe(5);
    e.run('bleep_words', { words: [{ assetId: 'ast_wide', from: 5, to: 6 }], hear: true });
    expect(captionWords(e).map((w) => (w.bleep ? '*' : w.text)).join(' ')).toBe('Better than * * and Acme Pro costs more. *');
  });

  it('hides words in captions that were typed, and in captions made later', () => {
    const e = talk();
    e.run('write_captions', { lines: [{ text: 'What the fuck, Bob', start: 0, end: 2 }] });
    e.run('bleep_words', { swearing: true });
    expect(subtitleCues(e.project, e.seq, e.options.transcripts!)[0]!.text).toBe('What the f*ck, Bob');
    e.run('add_captions', {});
    expect(word(e, 'shit').bleep).toBe(true);
  });

  it('says which swear words can still be heard, and warns that another editor plays them all', () => {
    const e = talk('Speaker 1: What the fuck is this shit.');
    const heard = () => swearingHeard(timelineWords(e.project, e.seq, e.options.transcripts!), e.options.transcripts!, e.project.bleep);
    const lost = () => writeTimeline('xmeml', e.project, e.seq, () => 'file').lost;
    expect(heard()).toEqual([2, 5]);
    e.run('bleep_words', { words: [{ assetId: 'ast_wide', from: 2, to: 2 }] });
    expect(heard()).toEqual([5]);
    expect(lost()).toContain('bleeps (the words can be heard there)');
    e.run('set_bleep', { on: false });
    expect(heard()).toEqual([2, 5]);
    // Asking for a word that is on the list already means that it should be covered.
    e.run('bleep_words', { words: [{ assetId: 'ast_wide', from: 2, to: 2 }] });
    expect(heard()).toEqual([5]);
    e.run('set_bleep', { on: false });
    expect(lost()).toEqual([]);
  });

  it('is not fooled by harmless words', () => {
    const e = talk('Speaker 1: I assess the class in Scunthorpe, pass the shiitake, and Dickens is a classic.');
    e.run('bleep_words', { swearing: true });
    expect(e.project.bleep!.words).toEqual([]);
    expect(e.project.bleep!.on).toBe(false);
  });
});

describe('emoji in captions', () => {
  const WORDS = 'Speaker 1: I lost money on this. The fire was hot. My dog ran away. The rocket left. Then the money came back. Pizza for dinner.';

  it('gives at most one in a few captions, never the same one soon after', () => {
    const e = talk(WORDS);
    e.run('add_captions', { preset: 'punch' });
    const rows = () => e.track('captions').clips.map((c) => c.caption!.words.find((w) => w.emoji)?.emoji ?? '');
    e.run('add_caption_emoji', { every: 3 });
    const given = rows().flatMap((emoji, i) => (emoji ? [i] : []));
    expect(given.length).toBeGreaterThan(1);
    given.forEach((at, i) => i && expect(at - given[i - 1]!).toBeGreaterThanOrEqual(3));
    expect(rows().filter((r) => r === '💰')).toHaveLength(1);
    const before = rows();
    e.run('add_captions', {});
    expect(rows()).toEqual(before);
    e.run('add_caption_emoji', { clear: true });
    expect(rows().join('')).toBe('');
  });

  it('takes one of your choice, on the word it belongs to, and refuses anything else', () => {
    const e = talk(WORDS);
    e.run('add_captions', { preset: 'clean' });
    const { id } = e.track('captions').clips[0]!;
    e.run('set_caption_emoji', { captions: [{ clipId: id, emoji: '💰' }] });
    expect(e.clip(id).caption!.words.findIndex((w) => w.emoji)).toBe(2);
    // Without the marker some fonts would draw it in one colour.
    e.run('set_caption_emoji', { captions: [{ clipId: id, emoji: '🏷' }] });
    expect(e.clip(id).caption!.words.find((w) => w.emoji)!.emoji).toBe('🏷\ufe0f');
    e.run('set_caption_emoji', { captions: [{ clipId: id, emoji: '👨‍👩‍👧' }] });
    expect(e.clip(id).caption!.words.filter((w) => w.emoji)).toHaveLength(1);
    e.run('edit_caption', { clipId: id, text: 'I lost everything on this, really' });
    expect(e.clip(id).caption!.words.filter((w) => w.emoji)).toHaveLength(1);
    expect(() => e.run('set_caption_emoji', { captions: [{ clipId: id, emoji: 'wow' }] })).toThrow(CommandError);
    e.run('set_caption_emoji', { captions: [{ clipId: id, emoji: null }] });
    expect(e.clip(id).caption!.words.some((w) => w.emoji)).toBe(false);
  });
});

describe('many captions at once', () => {
  const WORDS = 'Speaker 1: We tested the hollow den pan for 40 days. You know it is just so easy to clean. It costs $29 today. Nobody told me.';
  const setUp = () => {
    const e = talk(WORDS);
    e.run('add_captions', { preset: 'clean' });
    const all = () => e.track('captions').clips;
    return { e, all, strong: () => all().flatMap((c) => c.caption!.words.filter((w) => w.emphasis).map((w) => w.text)), said: () => all().map((c) => c.name) };
  };

  it('picks out strong words, and lets go of them again', () => {
    const { e, strong } = setUp();
    e.run('pick_out_words', { every: 1 });
    expect(strong()).toEqual(expect.arrayContaining(['40', 'days.', '$29']));
    const once = strong();
    e.run('add_captions', {});
    expect(strong()).toEqual(once);
    e.run('pick_out_words', { clear: true });
    expect(strong()).toEqual([]);
  });

  it('highlights every number and nothing else when that is wanted', () => {
    const { e, strong } = setUp();
    e.run('pick_out_words', { every: 1 });
    expect(strong().length).toBeGreaterThan(3);
    e.run('pick_out_words', { numbers: true, clear: true });
    expect(strong()).toEqual(['40', 'days.', '$29']);
    // Without clear, what stands out already stays.
    e.run('pick_out_words', { clear: true });
    e.run('pick_out_words', { every: 30 });
    const one = strong();
    e.run('pick_out_words', { numbers: true });
    expect(strong()).toEqual(expect.arrayContaining([...one, '40', 'days.', '$29']));
  });

  it('names no more captions to the AI than it can go through', () => {
    const words = Array.from({ length: 45 }, (_, i) => ['It', 'costs', `${i + 10}.`]).flat().map((text, i) => ({ text, start: i * 0.4, end: i * 0.4 + 0.35 }));
    const run = (actor: 'ai' | 'human') => {
      const e = new Editor({ transcripts: { ast_wide: { assetId: 'ast_wide', language: 'en', provider: 'x', words } } });
      e.run('add_clip', { assetId: 'ast_wide' });
      e.run('add_captions', { preset: 'punch' });
      const { picked } = e.run<{ picked: unknown[] }>('pick_out_words', { numbers: true }, { actor });
      return { picked: picked.length, all: e.track('captions').clips.filter((c) => c.caption!.words.some((w) => w.emphasis)).length, notes: e.lastNotes.join(' ') };
    };
    const [ai, person] = [run('ai'), run('human')];
    expect(ai.all).toBeGreaterThan(40);
    expect(ai).toMatchObject({ picked: 40, all: person.all, notes: `Something stands out in ${ai.all - 40} more captions.` });
    expect(person).toMatchObject({ picked: person.all, notes: '' });
  });

  it('corrects what was misheard for good, and shortens only what is written', () => {
    const { e, all, said } = setUp();
    const at = (part: string) => all().find((c) => c.name.includes(part))!;
    const [name, easy] = [at('hollow'), at('just')];
    const were = easy.caption!.words;
    const fixed = name.name.replace('hollow den', 'Halden');
    e.run('edit_captions', { captions: [
      { clipId: name.id, text: fixed },
      { clipId: easy.id, text: were.filter((w) => w.text !== 'just').map((w) => w.text).join(' '), heard: false, strong: [were[0]!.text], emoji: '🧽' },
    ] });
    expect(said()).toContain(fixed);
    // What stays is still lit while it is said.
    expect(e.clip(easy.id).caption!.words.map(({ text, start, end }) => ({ text, start, end }))).toEqual(were.filter((w) => w.text !== 'just').map(({ text, start, end }) => ({ text, start, end })));
    expect(e.clip(easy.id).caption!.words[0]).toMatchObject({ emphasis: true });
    expect(e.clip(easy.id).caption!.words.filter((w) => w.emoji)).toHaveLength(1);
    expect(Object.values(e.project.fixes)).toEqual(['Halden', '']);
    // Made again from the sound, the name is still right and nothing is missing.
    e.run('add_captions', {});
    expect(said().join(' ')).toContain('Halden pan');
    expect(said().join(' ')).toContain('it is just so easy');
  });

  it('says which words it did not find, and refuses what is no caption', () => {
    const { e, all } = setUp();
    const { id } = all()[0]!;
    expect(e.run('edit_captions', { captions: [{ clipId: id, strong: ['banana'] }] })).toEqual({ changed: 0 });
    expect(e.lastNotes.join()).toContain('banana');
    expect(() => e.run('edit_captions', { captions: [{ clipId: id, emoji: 'wow' }] })).toThrow(CommandError);
  });
});
