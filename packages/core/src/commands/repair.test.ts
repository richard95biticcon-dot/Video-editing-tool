import { describe, expect, it } from 'vitest';
import { makeAsset } from '../defaults';
import { undo } from '../history';
import { mendFor, playMend } from '../repair';
import { clipEnd, sequenceDuration, sourceSpan, sourceTimeAt } from '../timeline';
import { timelineWords } from '../transcripts';
import type { CaptionWord, Clip, Project, Transcript } from '../types';
import { CommandError } from './index';
import { Editor, seeded } from './testing';

/** A word every half second with a tenth between them. "Ana: so nice" says who speaks. */
function transcript(assetId: string, text: string): Transcript {
  let at = 0;
  const words = text.split('\n').flatMap((line) => {
    const [, speaker, said] = /^(?:(\w+): )?(.*)$/.exec(line)!;
    return said!.split(' ').map((word) => ({ text: word, start: (at += 0.5) - 0.5, end: at - 0.1, ...(speaker ? { speaker } : {}) }));
  });
  return { assetId, language: 'en', provider: 'test', words };
}

const TALK = 'Ana: Most people cut their videos the slow way. I did too. Then I tried it and it took four minutes.';

/** Somebody talks for ten seconds on the main track. `voice` is what the new recording says, and how many seconds it lasts. */
function talk(voice: string, seconds: number, options: { on?: 'video' | 'audio' } = {}): Editor {
  const said = voice.split(' ').map((text, i, all) => ({ text, start: (i * seconds) / all.length, end: ((i + 0.9) * seconds) / all.length }));
  const e = new Editor({ transcripts: { ast_wide: transcript('ast_wide', TALK), ast_new: { assetId: 'ast_new', language: 'en', provider: 'test', words: said } } });
  e.project = { ...e.project, assets: { ...e.project.assets, ast_new: makeAsset({ id: 'ast_new', kind: 'audio', name: 'New words', duration: seconds, hasAudio: true, role: 'voiceover', silences: [] }) } };
  e.run('add_clip', { assetId: 'ast_wide', to: 10, ...(options.on === 'audio' ? { part: 'sound', role: 'voice', at: 0 } : {}) });
  return e;
}
const heard = (e: Editor) => timelineWords(e.project, e.seq, e.options.transcripts!);
const script = (e: Editor): string => heard(e).map((w) => w.text).join(' ');
const wordAt = (e: Editor, text: string) => heard(e).find((w) => w.text === text)!;
const refOf = (e: Editor, text: string) => { const w = wordAt(e, text); return { clipId: w.clipId, assetId: w.assetId, word: w.index }; };
interface Said { clipId: string; start: number; end: number; speed: number; by: number; pictureIds: string[] }
const say = (e: Editor, from: string, to: string, more: object = {}): Said => e.run<Said>('say_differently', { from: refOf(e, from), to: refOf(e, to), assetId: 'ast_new', ...more });
const without = (project: Project): string => JSON.stringify({ ...project, updatedAt: 0 });
const captionWords = (e: Editor): CaptionWord[] => e.track('captions').clips.flatMap((c) => c.caption!.words);
/** Second of the file that a clip shows in the middle of its frame at this second of the timeline. */
const shown = (e: Editor, clip: Clip, seconds: number): number => sourceTimeAt(clip, Math.round(seconds * 30) - clip.start, 30);

describe('say_differently', () => {
  it('lays the new words where the old ones were, and leaves the picture as it was', () => {
    const e = talk('Most people edit their videos the slow way.', 4);
    const before = without(e.project);
    const said = say(e, 'Most', 'way.', { volume: -3.24 });
    expect(said).toMatchObject({ start: 0, speed: 1.026, by: 0 });
    expect(script(e)).toBe('Most people edit their videos the slow way. I did too. Then I tried it and it took four minutes.');
    const [first, second] = e.track('main').clips as [Clip, Clip];
    expect(e.track('main').clips).toHaveLength(2);
    expect([first.audio.muted, second.audio.muted, second.start - clipEnd(first)]).toEqual([true, false, 0]);
    expect(e.clip(said.clipId).audio.volume).toBe(-3.2);
    expect(e.clip(said.clipId).linkId).toBe(first.linkId);
    // The old sound comes back before the next word.
    expect(clipEnd(first)).toBeLessThanOrEqual(120);
    expect(sequenceDuration(e.seq)).toBe(300);
    expect(without(undo(e.project, e.history)!.project)).toBe(before);
  });

  it('is as loud as the clip it replaces words of, whatever that and its track were set to', () => {
    const e = talk('Most people edit their videos the slow way.', 4);
    e.run('set_audio', { clipIds: [e.track('main').clips[0]!.id], volume: -6 });
    e.run('set_track', { trackId: e.track('main').id, volume: 2 });
    expect(e.clip(say(e, 'Most', 'way.', { volume: 3 }).clipId).audio.volume).toBe(-1);
  });

  it('cuts no word that stays, wherever the new ones go', () => {
    const e = talk('did', 0.35);
    say(e, 'did', 'did');
    expect(heard(e).filter((w) => w.assetId === 'ast_wide').map((w) => w.text)).not.toContain('did');
    expect(heard(e)).toHaveLength(20);
    expect(wordAt(e, 'did')).toMatchObject({ assetId: 'ast_new', start: 4.5 });
  });

  it('hurries a little, then slows the picture down and moves everything behind it, without a gap', () => {
    const e = talk('I did as well and for many years.', 3.3);
    e.run('add_clip', { assetId: 'ast_tall', at: 5.2, duration: 1, role: 'broll' });
    e.run('add_clip', { assetId: 'ast_tall', at: 8, duration: 1, role: 'broll' });
    e.run('add_text', { text: 'Me too', at: 4, duration: 2, preset: 'headline' });
    e.run('add_clip', { assetId: 'ast_music', at: 0, duration: 10, role: 'music' });
    const said = say(e, 'I', 'too.');
    // It takes 3 s at the faster pace, and there were 1.4 s.
    expect(said).toMatchObject({ start: 4, end: 7, speed: 1.1, by: 1.6 });
    const main = e.track('main').clips;
    expect(main.map((c) => c.audio.muted)).toEqual([false, true, false]);
    expect(main.slice(1).every((c, i) => c.start === clipEnd(main[i]!))).toBe(true);
    expect(main[1]!.speed).toBeCloseTo(main[1]!.speed, 6);
    expect(main[1]!.speed).toBeLessThan(0.6);
    // The picture goes on where it was, before and behind.
    expect(shown(e, main[1]!, clipEnd(main[1]!) / 30 - 1 / 30)).toBeCloseTo(shown(e, main[2]!, main[2]!.start / 30), 1);
    expect(wordAt(e, 'Then').start).toBeCloseTo(5.5 + 1.6, 2);
    // What begins during the new words is spread, what begins behind them moves along, what lies across their end reaches as far as before.
    const [across, behind] = e.track('broll').clips as [Clip, Clip];
    expect(behind.start).toBe(Math.round(9.6 * 30));
    expect(clipEnd(across)).toBe(Math.round((6.2 + 1.6) * 30));
    expect(across.speed).toBe(1);
    expect(clipEnd(e.track('overlay').clips[0]!)).toBe(Math.round(7.6 * 30));
    expect(clipEnd(e.track('music').clips[0]!)).toBe(sequenceDuration(e.seq));
    expect(sequenceDuration(e.seq)).toBe(348);
  });

  it('closes the pause that shorter words leave, and plays the picture a little faster instead of cutting it', () => {
    const e = talk('I did.', 0.9);
    e.run('add_clip', { assetId: 'ast_music', at: 0, duration: 10, role: 'music' });
    const said = say(e, 'I', 'too.');
    expect(said.by).toBeCloseTo(-0.5, 1);
    const main = e.track('main').clips;
    expect(main[1]!.speed).toBeGreaterThan(1.3);
    expect(main[1]!.speed).toBeLessThanOrEqual(1.6);
    expect(wordAt(e, 'Then').start).toBeCloseTo(5.5 + said.by, 2);
    expect(clipEnd(e.track('music').clips[0]!)).toBe(sequenceDuration(e.seq));
  });

  it('never plays the picture so fast that it looks silly', () => {
    const e = talk('Everybody does.', 1);
    say(e, 'Most', 'too.');
    const [piece] = e.track('main').clips as [Clip];
    expect(piece.speed).toBeCloseTo(1.6, 1);
    expect(sourceSpan(piece, 30)).toBeLessThan(2);
    expect(wordAt(e, 'Then').start).toBeLessThan(1.4);
  });

  it('takes no time away while somebody else is talking', () => {
    const e = talk('I did.', 0.9);
    e.run('add_clip', { assetId: 'ast_tall', at: 4, duration: 3, role: 'voice', part: 'sound' });
    (e.options.transcripts as Record<string, Transcript>).ast_tall = transcript('ast_tall', 'Ben: Yes I know what you mean.');
    const said = say(e, 'did', 'too.');
    expect(said.by).toBe(0);
  });

  it('cuts nobody else in two who begins to speak just then', () => {
    const e = talk('I did as well and for many years.', 3.3);
    e.run('add_clip', { assetId: 'ast_tall', at: 5, duration: 4, role: 'voice', part: 'sound' });
    (e.options.transcripts as Record<string, Transcript>).ast_tall = transcript('ast_tall', 'Ben: Yes I know what you mean by that.');
    const { by } = say(e, 'I', 'too.');
    const theirs = heard(e).filter((w) => w.speaker === 'Ben');
    expect(theirs.map((w) => w.text).join(' ')).toBe('Yes I know what you mean by that.');
    expect(new Set(theirs.map((w) => w.clipId)).size).toBe(1);
    expect(theirs[0]!.start).toBeCloseTo(5 + by, 6);
  });

  it('puts the new words into the voiceover track itself, and lets the picture under it last', () => {
    const e = talk('I did as well and for many years.', 3.3, { on: 'audio' });
    e.run('add_clip', { assetId: 'ast_tall', at: 0, duration: 5.5, role: 'main' });
    e.run('add_clip', { assetId: 'ast_still', at: 5.5, duration: 4.5, role: 'main' });
    const said = say(e, 'I', 'too.');
    expect(e.track('voice').clips.map((c) => c.assetId)).toEqual(['ast_wide', 'ast_new', 'ast_wide']);
    expect(said.pictureIds).toEqual([]);
    const main = e.track('main').clips;
    expect(main).toHaveLength(2);
    expect(main[1]!.start).toBe(clipEnd(main[0]!));
    expect(sequenceDuration(e.seq)).toBe(348);
    expect(script(e)).toBe('Most people cut their videos the slow way. I did as well and for many years. Then I tried it and it took four minutes.');
  });

  it('silences the sound of the same take wherever else it lies, and keeps picture and sound of the rest together', () => {
    const e = talk('I did as well and for many years.', 3.3);
    e.run('detach_audio', { clipId: e.track('main').clips[0]!.id });
    say(e, 'I', 'too.');
    expect(e.track('main').clips.map((c) => c.audio.muted)).toEqual([true, true, true]);
    expect(e.track('voice').clips.map((c) => c.assetId)).toEqual(['ast_wide', 'ast_new', 'ast_wide']);
    const [picture, sound] = [e.track('main').clips[2]!, e.track('voice').clips[2]!];
    expect([sound.start, sound.sourceIn]).toEqual([picture.start, picture.sourceIn]);
    expect(sound.linkId).toBe(picture.linkId);
  });

  it('writes the new words into the captions and keeps what somebody changed beside them', () => {
    const e = talk('edit', 0.38);
    e.run('add_captions', { preset: 'punch', maxWords: 2 });
    const page = e.track('captions').clips[1]!;
    e.run('edit_caption', { clipId: page.id, text: 'cut THEIR' });
    e.run('set_caption_emoji', { captions: [{ clipId: page.id, emoji: '🎬', word: 1 }] });
    e.run('set_caption_style', { clipIds: [page.id], style: { fill: '#ff0000' } });
    const pages = e.track('captions').clips.length;
    say(e, 'cut', 'cut');
    expect(captionWords(e).map((w) => w.text).join(' ')).toMatch(/^Most people edit THEIR videos the slow way\. I did too\./);
    expect(e.track('captions').clips).toHaveLength(pages);
    const mended = e.track('captions').clips[1]!.caption!;
    expect(mended.style.fill).toBe('#ff0000');
    expect(mended.words.map((w) => [w.text, w.ref, w.emoji])).toEqual([['edit', 'ast_new:0', undefined], ['THEIR', 'ast_wide:3', '🎬']]);
    expect(mended.words[1]!.start).toBeCloseTo(0.5, 1);
  });

  it('moves the captions behind longer words along, and none lies over another', () => {
    const e = talk('I did as well and for many years.', 3.3);
    e.run('add_captions', { preset: 'punch', maxWords: 3 });
    say(e, 'I', 'too.');
    const captions = e.track('captions').clips;
    const at = (text: string) => { const clip = captions.find((c) => c.caption!.words.some((w) => w.text === text))!; return clip.start / 30 + clip.caption!.words.find((w) => w.text === text)!.start; };
    for (const word of heard(e)) expect(at(word.text)).toBeLessThanOrEqual(word.start + 0.04);
    expect(at('minutes.')).toBeCloseTo(wordAt(e, 'minutes.').start, 1);
    expect(captionWords(e).map((w) => w.text).join(' ')).toBe(script(e));
  });

  it('leaves captions alone that somebody typed, and says so', () => {
    const e = talk('Most people edit their videos the slow way.', 4);
    e.run('write_captions', { lines: [{ text: 'La mayoría corta despacio', start: 0, end: 4 }] });
    say(e, 'Most', 'way.');
    expect(captionWords(e).map((w) => w.text).join(' ')).toBe('La mayoría corta despacio');
    expect(e.lastNotes.join(' ')).toContain('old wording');
  });

  it('gives the new words to whoever said the old ones', () => {
    const e = talk('Most people edit their videos the slow way.', 4);
    e.run('name_speaker', { speaker: 'Ana', name: 'Ana Ruiz' });
    say(e, 'Most', 'way.');
    expect(new Set(heard(e).map((w) => w.speaker))).toEqual(new Set(['Ana Ruiz']));
  });

  it('lays the sound of the room under them without a seam', () => {
    const e = talk('Most people edit their videos the slow way.', 4);
    say(e, 'Most', 'way.', { room: { from: 12, to: 13.5 } });
    const room = e.track('sfx').clips;
    expect(room.map((c) => [c.start, clipEnd(c), c.reversed])).toEqual([[0, 45, false], [45, 90, true], [90, clipEnd(e.track('main').clips[0]!), false]]);
    // Forwards to the last picture of the stretch, and back from there.
    expect(sourceTimeAt(room[0]!, 44, 30)).toBeCloseTo(sourceTimeAt(room[1]!, 0, 30), 1);
    expect(heard(e).every((w) => w.assetId !== 'ast_wide' || w.start > 3.9)).toBe(true);
  });

  it('finds the words again after the clip was cut and moved, and says when they are gone', () => {
    const e = talk('did', 0.35);
    const ref = refOf(e, 'did');
    e.run('delete_ranges', { ranges: [{ start: 0, end: 2 }] });
    e.run('split_clip', { at: 2.45 });
    expect(e.run<Said>('say_differently', { from: ref, to: ref, assetId: 'ast_new' }).start).toBeCloseTo(2.5, 1);
    const gone = talk('did', 0.35);
    const lost = refOf(gone, 'did');
    gone.run('delete_ranges', { ranges: [{ start: 4.4, end: 5 }] });
    expect(() => gone.run('say_differently', { from: lost, to: lost, assetId: 'ast_new' })).toThrow(CommandError);
  });

  it('keeps every later word on its picture, whatever is replaced by whatever', () => {
    const random = seeded(3);
    for (let n = 0; n < 60; n++) {
      const seconds = 0.3 + random() * 5;
      const e = talk('new words', seconds);
      e.run('split_clip', { at: 1 + Math.round(random() * 60) / 10 });
      e.run('add_clip', { assetId: 'ast_tall', at: random() * 6, duration: 1 + random() * 3, role: 'broll' });
      if (n % 2) e.run('keep_closed_up', { on: true });
      const words = heard(e);
      const from = Math.floor(random() * 18);
      const to = Math.min(19, from + Math.floor(random() * 6));
      const refs = [words[from]!, words[to]!].map((w) => ({ clipId: w.clipId, assetId: w.assetId, word: w.index }));
      const said = e.run<Said>('say_differently', { from: refs[0], to: refs[1], assetId: 'ast_new' });
      const main = e.track('main').clips;
      expect(main.every((c, i) => c.start === (i ? clipEnd(main[i - 1]!) : 0)), `gap in run ${n}`).toBe(true);
      const now = heard(e);
      const voice = e.clip(said.clipId);
      for (const [i, word] of words.entries()) {
        const found = now.find((w) => w.assetId === 'ast_wide' && w.index === word.index);
        expect(Boolean(found), `word ${i} of run ${n}`).toBe(i < from || i > to);
        if (found && i > to) {
          expect(found.start - word.start, `word ${i} of run ${n}`).toBeCloseTo(said.by, 1);
          expect(found.start * 30, `run ${n}: "${word.text}" under the new words`).toBeGreaterThan(clipEnd(voice) - 4);
        }
      }
      expect(voice.speed).toBeLessThanOrEqual(1.1);
      expect(sourceSpan(voice, 30)).toBeGreaterThan(Math.min(seconds, 6) - 0.1);
    }
  });
});

describe('lay_over', () => {
  it('covers exactly the stretch, looks like the clip under it and stays silent', () => {
    const e = talk('x', 1);
    const [clip] = e.track('main').clips as [Clip];
    e.run('set_clip', { clipIds: [clip.id], scale: 1.4, x: 0.1 });
    e.run('set_color', { clipIds: [clip.id], exposure: 0.3 });
    const over = e.run('lay_over', { clipId: clip.id, at: 2, duration: 3, assetId: 'ast_tall', from: 0.5, speed: 1.2 });
    expect(over).toMatchObject({ start: 2, end: 5 });
    const laid = e.clip(over.clipId);
    expect(laid).toMatchObject({ assetId: 'ast_tall', sourceIn: 0.5, speed: 1.2, audio: { muted: true } });
    expect(laid.transform).toEqual(e.clip(clip.id).transform);
    expect(laid.color.exposure).toBe(0.3);
    expect(laid.transitionIn?.duration).toBe(3);
    expect(e.track('broll').clips.map((c) => c.id)).toEqual([laid.id]);
  });

  it('lies under the b-roll that is there, right above its picture', () => {
    const e = talk('x', 1);
    e.run('add_clip', { assetId: 'ast_still', at: 1, duration: 3, role: 'broll' });
    const over = e.run<{ clipId: string }>('lay_over', { clipId: e.track('main').clips[0]!.id, at: 2, duration: 3, assetId: 'ast_tall' });
    const rows = e.seq.tracks.filter((t) => t.kind === 'video').map((t) => t.clips.map((c) => c.assetId ?? c.kind));
    expect(rows.slice(0, 3)).toEqual([['ast_wide'], ['ast_tall'], ['ast_still']]);
    expect(e.clip(over.clipId).assetId).toBe('ast_tall');
  });

  it('is never longer than the footage, and refuses what is not footage', () => {
    const e = talk('x', 1);
    const { id } = e.track('main').clips[0]!;
    expect(e.run('lay_over', { clipId: id, at: 0, duration: 9, assetId: 'ast_tall', from: 4 }).end).toBeCloseTo(6, 1);
    expect(() => e.run('lay_over', { clipId: id, at: 0, duration: 1, assetId: 'ast_music' })).toThrow('not footage');
    expect(() => e.run('lay_over', { clipId: id, at: 0, duration: 1, assetId: 'ast_tall', from: 9.99 })).toThrow('over before');
  });

  it('comes and goes softly within its clip, and not at a cut, where the old picture would shine through', () => {
    const e = talk('x', 1);
    const { id } = e.track('main').clips[0]!;
    const softly = (at: number, duration: number) => {
      const { transitionIn, transitionOut } = e.clip(e.run<{ clipId: string }>('lay_over', { clipId: id, at, duration, assetId: 'ast_tall' }).clipId);
      return [!!transitionIn, !!transitionOut];
    };
    expect([softly(0, 2), softly(3, 2), softly(8, 2)]).toEqual([[false, true], [true, true], [true, false]]);
  });
});

describe('footage that is still being made', () => {
  const made = (seconds: number) => makeAsset({ id: 'ast_made', kind: 'video', name: 'Mended', duration: seconds, width: 1920, height: 1080, fps: 24 });
  /** Seconds 4 to 5 of the clip are ordered as a shot of five seconds that goes from the picture before to the one after. */
  function ordered(e: Editor) {
    const { id } = e.track('main').clips[0]!;
    const mend = mendFor(e.seq, id, 120, 150)!;
    return { mend, ...e.run<{ clipId: string }>('lay_over', { clipId: id, at: mend.at, duration: mend.duration, ...playMend(mend, 5), making: { jobId: 'job_1', name: 'Mended', seconds: 5 } }) };
  }
  const arrive = (e: Editor, seconds: number, jobId = 'job_1') => {
    e.project = { ...e.project, assets: { ...e.project.assets, ast_made: made(seconds) } };
    e.run('resolve_job', { jobId, assetId: 'ast_made' });
  };

  it('keeps its place without hiding what is there, and shows all of itself once it is there, however long it turned out', () => {
    for (const seconds of [5, 5.04, 5.4, 4]) {
      const e = talk('x', 1);
      const { clipId } = ordered(e);
      expect(e.clip(clipId)).toMatchObject({ start: 120, duration: 30, pendingJobId: 'job_1' });
      expect(e.clip(clipId)).not.toHaveProperty('assetId');
      expect(e.clip(clipId)).not.toHaveProperty('fill');
      arrive(e, seconds);
      const clip = e.clip(clipId);
      expect(clip).toMatchObject({ assetId: 'ast_made', start: 120, duration: 30 });
      expect(clip).not.toHaveProperty('timed');
      // One frame before the clip lies the first picture, one behind it the last. A frame of the new footage lasts 1/24 s.
      expect(shown(e, clip, 119 / 30)).toBeLessThan(0.1);
      expect(shown(e, clip, 150 / 30)).toBeGreaterThan(seconds - 0.1);
      expect(shown(e, clip, 150 / 30)).toBeLessThan(seconds);
    }
  });

  it('stays in time when it was trimmed or cut in two while it was being made', () => {
    const e = talk('x', 1);
    const { clipId } = ordered(e);
    e.run('trim_clip', { clipId, start: 4.2 });
    e.run('split_clip', { at: 4.6, clipIds: [clipId] });
    arrive(e, 5.4);
    const pieces = e.track('broll').clips;
    expect(pieces.map((c) => [c.start, c.duration])).toEqual([[126, 12], [138, 12]]);
    expect(shown(e, pieces[0]!, 119 / 30)).toBeLessThan(0.1);
    expect(shown(e, pieces[1]!, 150 / 30)).toBeGreaterThan(5.3);
  });

  it('plays as it is when its times follow a voice', () => {
    const e = talk('x', 1);
    const { id } = e.track('main').clips[0]!;
    const { clipId } = e.run<{ clipId: string }>('lay_over', { clipId: id, at: 2, duration: 3, from: 0.8, speed: 1.1, making: { jobId: 'job_1', name: 'New mouth' } });
    arrive(e, 7);
    expect(e.clip(clipId)).toMatchObject({ sourceIn: 0.8, speed: 1.1, duration: 90 });
  });

  it('can be tried again, with the timing it had', () => {
    const e = talk('x', 1);
    const { clipId } = ordered(e);
    e.run('resolve_job', { jobId: 'job_1', assetId: null });
    e.run('wait_again', { clipId, jobId: 'job_2' });
    expect(e.clip(clipId)).toMatchObject({ name: 'Mended', pendingJobId: 'job_2' });
    arrive(e, 5.4, 'job_2');
    expect(shown(e, e.clip(clipId), 119 / 30)).toBeLessThan(0.1);
    expect(shown(e, e.clip(clipId), 150 / 30)).toBeGreaterThan(5.3);
    expect(() => e.run('wait_again', { clipId, jobId: 'job_3' })).toThrow('has its media already');
  });

  it('takes other footage at its own speed when nothing came', () => {
    const e = talk('x', 1);
    const { clipId } = ordered(e);
    e.run('resolve_job', { jobId: 'job_1', assetId: null });
    expect(e.clip(clipId).name).toBe('Failed: Mended');
    e.run('replace_media', { clipIds: [clipId], assetId: 'ast_tall' });
    expect(e.clip(clipId)).toMatchObject({ assetId: 'ast_tall', speed: 1, duration: 30 });
    expect(e.clip(clipId)).not.toHaveProperty('timed');
  });
});
