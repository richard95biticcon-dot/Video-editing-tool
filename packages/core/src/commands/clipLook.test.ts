import { describe, expect, it } from 'vitest';
import { titleSize } from '../boxes';
import { captionPreset } from '../captions';
import { coveredBy } from '../clearPlace';
import { makeAsset } from '../defaults';
import { HEADLINE_LOOKS, headlineOf } from '../headlines';
import { undo } from '../history';
import { areaFor } from '../safe';
import { clipEnd, sequenceDuration } from '../timeline';
import type { BrandKit, Clip, FaceBox } from '../types';
import { clipsThatDiffer, clipsWithOtherMusic, finishedClips } from './clipLook';
import { textHeight } from './graphics';
import { wornHeadline } from './headline';
import { Editor } from './testing';

const words = Array.from({ length: 140 }, (_, i) => ({ text: i % 10 === 9 ? 'end.' : `w${i}`, start: i * 0.4, end: i * 0.4 + 0.35 }));
const BRAND: Partial<BrandKit> = { colors: ['#fff6e5', '#12302b', '#ff8a3d'], headingFont: 'Archivo Black' };
/** A head as large as in a podcast: hair from about 30 % of the height on, the chin at 63 %. */
const FACE: FaceBox = { x: 0.5, y: 0.5, w: 0.14, h: 0.26, talk: 0.5 };

/** With `turns` two people talk, sentence by sentence. */
function session({ brand = {} as Partial<BrandKit>, face = FACE as FaceBox | null, recipe = {}, turns = false } = {}): Editor {
  const said = turns ? words.map((word, i) => ({ ...word, speaker: `Speaker ${(Math.floor(i / 10) % 2) + 1}` })) : words;
  const e = new Editor({ transcripts: { ast_talk: { assetId: 'ast_talk', language: 'en', provider: 'test', words: said } } });
  const samples = Array.from({ length: 121 }, () => (face ? [face] : []));
  const talk = makeAsset({ id: 'ast_talk', kind: 'video', name: 'Talk', duration: 60, width: 1920, height: 1080, fps: 30, hasAudio: true, faces: { interval: 0.5, samples } } as never);
  e.project = { ...e.project, assets: { ...e.project.assets, ast_talk: talk } };
  if (Object.keys(brand).length) e.run('set_brand', brand);
  e.run('set_clip_settings', { recipe: { removeSilences: false, removeFillers: false, punchIns: false, ...recipe } });
  return e;
}

/** Clips of twelve seconds, one after the other. Returns their sequences. */
function clips(e: Editor, headlines: string[] = ['One thing', 'Another thing', 'A third thing']): string[] {
  const { candidates } = e.run<{ candidates: { id: string }[] }>('add_candidates', { assetId: 'ast_talk', candidates: headlines.map((headline, i) => ({ start: i * 16, end: i * 16 + 12, title: `Clip ${i + 1}`, headline, score: 90 - i })) });
  return e.run<{ sequences: { sequenceId: string }[] }>('build_clips', { candidateIds: candidates.map((c) => c.id) }).sequences.map((s) => s.sequenceId);
}
const headline = (e: Editor, id = e.project.activeSequenceId): Clip => headlineOf(e.project.sequences[id]!)!;
const worn = (e: Editor, id = e.project.activeSequenceId) => wornHeadline(e.project, e.project.sequences[id]!, headline(e, id));
const open = (e: Editor, id: string) => e.run('activate_sequence', { sequenceId: id });
const seconds = (clip: Clip) => clip.duration / 30;

describe('the headline of a clip', () => {
  it('is a white label until the brand has colours or type of its own', () => {
    const plain = session();
    clips(plain, ['One thing']);
    expect(headline(plain).text!.style).toMatchObject({ font: 'Inter', size: 62, box: { mode: 'line', color: '#ffffff' } });
    expect(worn(plain)).toEqual({ look: 'label' });
    const e = session({ brand: BRAND });
    clips(e, ['One thing']);
    expect(headline(e).text!.style).toMatchObject({ font: 'Archivo Black', fill: '#fff6e5', box: { mode: 'line', color: '#12302b' } });
    expect(worn(e)).toEqual({ look: 'dark' });
  });

  it('can be told by its look afterwards, whatever that is', () => {
    for (const brand of [{}, BRAND]) {
      const e = session({ brand });
      clips(e, ['One thing']);
      for (const { id } of HEADLINE_LOOKS) {
        e.run('set_headline', { look: id });
        expect(worn(e), id).toEqual({ look: id });
        e.run('set_headline', { size: 70 });
        expect(worn(e), id).toEqual({ look: id, size: 70 });
      }
      e.run('set_text', { clipIds: [headline(e).id], style: { fill: '#00ff00' } });
      expect(worn(e).own!.style.fill).toBe('#00ff00');
    }
  });

  it('is set smaller when it is long, so that it never takes up more of the picture', () => {
    const e = session({ brand: BRAND });
    clips(e, ['Six things nobody tells you about running a small business, and what each of them cost us in the first year']);
    for (const { id } of HEADLINE_LOOKS) {
      const { size } = (e.run('set_headline', { look: id }), headline(e).text!.room!);
      expect(headline(e).text!.style.size, id).toBeLessThan(size);
      expect(titleSize(headline(e), e.seq).height, id).toBeLessThan(335);
    }
    // Shorter words have the full size of the look again, and the same look.
    e.run('set_headline', { text: 'Six things' });
    expect(headline(e).text!.style.size).toBe(headline(e).text!.room!.size);
    expect(worn(e)).toEqual({ look: 'quiet' });
  });

  it('stands clear of the face and the hair until somebody chooses a height', () => {
    const e = session({ brand: BRAND });
    clips(e, ['One thing that is said in quite a few more words than usual']);
    const covers = (what: 'face' | 'hair' = 'face') => coveredBy(e.project, e.seq, headline(e), [what]).share;
    for (const { id } of HEADLINE_LOOKS) {
      e.run('set_headline', { look: id });
      // Three lines of large letters touch the hair at most.
      expect([covers(), covers('hair') < 0.12], id).toEqual([0, true]);
    }
    e.run('set_headline', { y: 0 });
    expect(headline(e).transform.y).toBe(0);
    expect(covers()).toBeGreaterThan(0.3);
    // Another look leaves it there, and so does another framing.
    e.run('set_headline', { look: 'card' });
    e.run('auto_reframe', {});
    expect(worn(e)).toEqual({ look: 'card', y: 0 });
    // Never under the buttons of the apps.
    e.run('set_headline', { y: -0.5 });
    expect(headline(e).transform.y - textHeight(headline(e), e.seq) / 2).toBeGreaterThanOrEqual(areaFor(e.project, e.seq)!.top - 0.5 - 0.001);
    e.run('set_headline', { y: null });
    expect(worn(e)).toEqual({ look: 'card' });
    expect(covers()).toBe(0);
  });

  it('stays for the first seconds, or to the end also when that moves', () => {
    const e = session();
    clips(e, ['One thing']);
    expect(seconds(headline(e))).toBe(4);
    e.run('set_headline', { seconds: 7.5 });
    expect([seconds(headline(e)), worn(e).seconds]).toEqual([7.5, 7.5]);
    e.run('set_headline', { seconds: null });
    expect(clipEnd(headline(e))).toBe(sequenceDuration(e.seq));
    expect(worn(e).seconds).toBeNull();
    const last = e.track('main').clips.at(-1)!;
    e.run('trim_clip', { clipId: last.id, endBy: -2, ripple: 'all' });
    expect(clipEnd(headline(e))).toBe(sequenceDuration(e.seq));
    expect(worn(e).seconds).toBeNull();
  });

  it('makes room for the words at the end, and for a title on its track', () => {
    const e = session();
    clips(e, ['One thing']);
    const { clipId } = e.run('add_text', { text: 'Follow for more', at: 10, duration: 2, beat: 'cta' });
    const name = e.run('add_text', { text: 'Maya', at: 6, duration: 2, trackId: e.seq.tracks.find((t) => t.clips.some((c) => c.id === headline(e).id))!.id }).clipId;
    e.run('set_headline', { seconds: null });
    expect(clipEnd(headline(e))).toBe(e.clip(clipId).start);
    expect([e.clip(name).start, seconds(e.clip(name))]).toEqual([180, 2]);
    expect(worn(e).seconds).toBeNull();
  });

  it('takes the words at the end along to another look when they were dressed alike', () => {
    const e = session();
    clips(e, ['One thing']);
    const { style, width } = headline(e).text!;
    const [alike, other] = [{ ...style, size: 54 }, { ...style, size: 54, fill: '#0000ff' }].map((own, i) => e.run('add_text', { text: 'Follow', at: 10, duration: 1.5, y: i / 4, width, beat: 'cta', style: own }).clipId);
    e.run('set_headline', { look: 'loud' });
    expect(e.clip(alike!).text!.style).toMatchObject({ font: headline(e).text!.style.font, uppercase: true, size: Math.round((98 * 54) / 62) });
    expect(e.clip(other!).text!.style).toMatchObject({ fill: '#0000ff', uppercase: false });
  });

  it('makes way for an ending in its own letters, and stays to the end again without one', () => {
    for (const recipe of [{ headlineLook: { look: 'dark', seconds: null } }, { headlineLook: { look: 'loud', y: 0.1, seconds: null } }]) {
      const e = session({ brand: BRAND, recipe });
      clips(e, ['One thing']);
      const total = sequenceDuration(e.seq);
      const before = e.seq;
      const { clipId } = e.run('set_ending', { text: 'Follow for more' });
      const ending = e.clip(clipId);
      expect([clipEnd(ending), seconds(ending), clipEnd(headline(e))]).toEqual([total, 2.6, ending.start]);
      expect(ending.text!.style).toEqual({ ...headline(e).text!.style, size: Math.round(headline(e).text!.room!.size * 0.87) });
      expect(coveredBy(e.project, e.seq, ending, ['face']).share > 0).toBe(recipe.headlineLook.y !== undefined);
      expect(ending.headlineAt).toBeUndefined();
      expect(worn(e).seconds).toBeNull();
      // Its words can change, and another look takes them along.
      e.run('set_ending', { text: 'Link in bio' });
      e.run('set_headline', { look: 'card' });
      expect(e.clip(clipId).text).toMatchObject({ text: 'Link in bio', style: { size: Math.round(64 * 0.87), box: { mode: 'block' } } });
      e.run('set_headline', { look: recipe.headlineLook.look });
      e.run('set_ending', { text: null });
      expect(e.seq.tracks).toEqual(before.tracks);
      expect(() => e.run('set_ending', { text: null })).toThrow('no words at its end');
    }
  });

  it('is written into the moment as well, and added where there is none', () => {
    const e = session();
    const [id] = clips(e, ['One thing', 'Two']);
    open(e, id!);
    e.run('set_headline', { text: 'Six things' });
    expect(e.project.clip.candidates.map((c) => c.headline)).toEqual(['Six things', 'Two']);
    e.run('delete_clips', { clipIds: [headline(e).id] });
    e.run('set_headline', { look: 'card', seconds: null });
    expect([headline(e).text!.text, worn(e)]).toEqual(['Six things', { look: 'card', seconds: null }]);
  });
});

describe('the look of all clips', () => {
  it('is part of the recipe, and only what is named changes', () => {
    const e = session({ recipe: { headlineLook: { look: 'card', size: 80, y: -0.2, seconds: null } } });
    clips(e, ['One thing']);
    expect(worn(e)).toEqual({ look: 'card', size: 80, y: -0.2, seconds: null });
    e.run('set_clip_settings', { recipe: { headlineLook: { y: null } } });
    expect(e.project.clip.recipe.headlineLook).toEqual({ look: 'card', size: 80, seconds: null });
    e.run('set_clip_settings', { recipe: { headlineLook: { look: 'loud' } } });
    expect(e.project.clip.recipe.headlineLook).toEqual({ look: 'loud', seconds: null });
    const style = { ...headline(e).text!.style, font: 'anton' };
    e.run('set_clip_settings', { recipe: { headlineLook: { own: { width: 0.7, style, in: { id: 'pop' } } } } });
    expect(e.project.clip.recipe.headlineLook).toMatchObject({ own: { width: 0.7, style: { font: 'Anton' }, in: { id: 'pop', strength: 1 } }, seconds: null });
    expect(e.project.clip.recipe.headlineLook).not.toHaveProperty('look');
    clips(e, ['Another one']);
    expect(worn(e).own).toMatchObject({ width: 0.7, style: { font: 'Anton' }, in: { id: 'pop' } });
  });

  it('is nothing the clips lack right after they were made', () => {
    for (const recipe of [{}, { captionPreset: 'clean' }, { headlineLook: { look: 'loud', y: 0.3, seconds: 8 } }, { headlineLook: { look: 'quiet', seconds: null } }, { layout: 'blur' }, { layout: 'fill', aspect: '1:1' }]) {
      const e = session({ brand: BRAND, recipe });
      clips(e);
      expect(clipsThatDiffer(e.project).map((s) => s.name), JSON.stringify(recipe)).toEqual([]);
    }
    const e = session();
    e.run('set_usual_captions', { where: ['clips'], preset: 'punch', style: { y: 0.1, width: 0.9, size: 70 } });
    clips(e);
    expect(clipsThatDiffer(e.project)).toEqual([]);
  });

  it('is what captions get that are added to a clip later, in every shape', () => {
    const e = session({ brand: BRAND, recipe: { captions: false } });
    e.run('set_usual_captions', { where: ['clips'], preset: 'slab', style: { size: 100, y: 0.1 } });
    clips(e, ['One thing']);
    const look = () => (e.run('add_captions', {}), e.track('captions').captionStyle!);
    e.run('duplicate_sequence', { aspect: '1:1' });
    expect(look()).toMatchObject({ preset: 'slab', size: 100, y: 0.1 });
    open(e, e.project.clip.candidates[0]!.sequenceId!);
    expect(look()).toMatchObject({ preset: 'slab', size: 100, y: 0.1 });
    expect(clipsThatDiffer(e.project)).toEqual([]);
    e.run('create_sequence', { name: 'Something else' });
    e.run('add_clip', { assetId: 'ast_talk', at: 0 });
    expect(look().preset).toBe('punch');
  });

  it('is handed on by one of them to the others and to new ones, in one step', () => {
    const e = session({ brand: BRAND });
    const [one, two, three] = clips(e) as [string, string, string];
    open(e, two);
    e.run('duplicate_sequence', { aspect: '1:1' });
    const square = e.project.activeSequenceId;
    expect(finishedClips(e.project).map((s) => s.id).sort()).toEqual([one, two, three, square].sort());
    open(e, one);
    e.run('set_caption_style', { preset: 'clean', style: { fill: '#ffee00', y: 0.05 } });
    e.run('set_headline', { look: 'loud', seconds: null });
    const before = e.project;
    expect(clipsThatDiffer(e.project, e.project.sequences[one]).map((s) => s.id).sort()).toEqual([two, three, square].sort());
    const { changed } = e.run<{ changed: { sequenceId: string }[] }>('hand_on_look', { from: one });
    expect(changed.map((c) => c.sequenceId).sort()).toEqual([two, three, square].sort());
    for (const id of [two, three, square]) {
      expect(e.project.sequences[id]!.tracks.find((t) => t.role === 'captions')!.captionStyle).toMatchObject({ preset: 'clean', fill: '#ffee00', y: 0.05 });
      expect(worn(e, id)).toEqual({ look: 'loud', seconds: null });
      expect(headline(e, id).text!.text).not.toBe('One thing');
    }
    expect(e.project.activeSequenceId).toBe(one);
    expect(clipsThatDiffer(e.project)).toEqual([]);
    clips(e, ['Later']);
    expect(worn(e)).toEqual({ look: 'loud', seconds: null });
    expect(e.track('captions').captionStyle).toMatchObject({ fill: '#ffee00', y: 0.05 });
    e.run('delete_sequence', { sequenceId: e.project.activeSequenceId });
    const step = e.history.past.findIndex((entry) => entry.title === 'One look for the clips');
    while (e.history.past.length > step) ({ project: e.project, history: e.history } = undo(e.project, e.history)!);
    expect(e.project.sequences).toEqual(before.sequences);
    expect(e.project.clip.recipe).toEqual(before.clip.recipe);
  });

  it('holds whether captions are in the colours of the speakers, from the first clip on', () => {
    const e = session({ turns: true, recipe: { speakerColors: true } });
    const [one, two, three] = clips(e) as [string, string, string];
    const track = (id: string) => e.project.sequences[id]!.tracks.find((t) => t.role === 'captions')!;
    const people = Object.values(e.project.people!);
    expect(people.map((p) => p.name)).toEqual(['Speaker 1', 'Speaker 2']);
    for (const id of [one, two, three]) {
      expect(track(id).captionStyle!.speakerColors).toBe(true);
      expect(new Set(track(id).clips.map((c) => c.caption!.speaker))).toEqual(new Set(people.map((p) => p.id)));
    }
    expect(clipsThatDiffer(e.project)).toEqual([]);
    // Another colour for somebody holds in all of them, because captions only know who speaks.
    e.run('style_speaker', { speaker: 'Speaker 2', color: '#ff8a3d' });
    expect(clipsThatDiffer(e.project)).toEqual([]);

    open(e, one);
    e.run('color_captions_by_speaker', { on: false });
    expect(clipsThatDiffer(e.project, e.project.sequences[one]).map((s) => s.id).sort()).toEqual([two, three].sort());
    e.run('hand_on_look', { from: one, headline: false });
    expect([one, two, three].map((id) => track(id).captionStyle!.speakerColors)).toEqual([undefined, undefined, undefined]);
    expect(e.project.clip.recipe.speakerColors).toBe(false);
    clips(e, ['Later']);
    expect(e.track('captions').captionStyle!.speakerColors).toBeUndefined();
    e.run('set_clip_settings', { recipe: { speakerColors: true } });
    expect(e.run<{ changed: unknown[] }>('hand_on_look', {}).changed).toHaveLength(4);
    expect(track(three).captionStyle).toMatchObject({ preset: 'punch', speakerColors: true });
    expect(clipsThatDiffer(e.project)).toEqual([]);
  });

  it('asks nobody for speakers where the words do not tell them apart', () => {
    const e = session({ recipe: { speakerColors: true } });
    clips(e, ['One thing']);
    expect(e.lastNotes).toEqual([]);
    expect(e.track('captions').clips.every((c) => c.caption!.speaker === undefined)).toBe(true);
    // They come as soon as somebody says who it is.
    e.run('set_speaker', { words: [{ assetId: 'ast_talk' }], name: 'Tom' });
    expect(e.track('captions').clips.every((c) => c.caption!.speaker === Object.keys(e.project.people!)[0])).toBe(true);
  });

  it('is given to a single clip without a word to the others, and says what it left alone', () => {
    const e = session();
    const [one, two, three] = clips(e) as [string, string, string];
    open(e, three);
    e.run('set_track', { trackId: e.track('captions').id, locked: true });
    e.run('delete_clips', { clipIds: [headline(e).id] });
    open(e, one);
    e.run('set_caption_style', { preset: 'clean' });
    e.run('set_headline', { look: 'card' });
    const { recipe } = e.project.clip;
    expect(e.run('hand_on_look', { from: one, to: [two, three] })).toEqual({ changed: [{ sequenceId: two, name: 'Clip 2' }], left: [{ sequenceId: three, name: 'Clip 3', reason: 'Its track "Captions" is locked.' }] });
    expect(e.project.clip.recipe).toEqual(recipe);
    expect(headlineOf(e.project.sequences[three]!)).toBeUndefined();
    // Nothing is left to do for those that have it already.
    expect(e.run('hand_on_look', { from: one, to: [two] })).toEqual({ changed: [] });
    e.run('hand_on_look', { to: [two], headline: false });
    expect([worn(e, two).look, e.project.sequences[two]!.tracks.find((t) => t.role === 'captions')!.captionStyle!.preset]).toEqual(['card', captionPreset('punch').preset]);
  });
});

describe('music under the clips', () => {
  const music = (e: Editor, id: string) => e.project.sequences[id]!.tracks.filter((t) => t.role === 'music').flatMap((t) => t.clips);
  const under = (e: Editor, assetId: string | null) => e.run('set_clip_settings', { recipe: { musicAssetId: assetId } });
  const handOn = (e: Editor) => e.run<{ changed: { sequenceId: string }[] }>('hand_on_look', { captions: false, headline: false, music: true }).changed.map((c) => c.sequenceId);

  it('plays from the start of a clip to its end, quieter than the voice, and fades out', () => {
    const e = session();
    under(e, 'ast_music');
    const [id] = clips(e, ['One thing']);
    const [bed, ...more] = music(e, id!);
    expect(more).toEqual([]);
    expect([bed!.start, clipEnd(bed!)]).toEqual([0, sequenceDuration(e.seq)]);
    expect(bed!.audio.volume).toBeLessThan(-5);
    expect(bed!.audio.fadeOut).toBe(24);
    expect(e.seq.tracks.find((t) => t.role === 'music')!.duck.enabled).toBe(true);
  });

  it('begins again where it is shorter than the clip, and leaves the pace of the voice alone', () => {
    const e = session({ recipe: { pace: 1.25 } });
    under(e, 'ast_music');
    const [moment] = e.run<{ candidates: { id: string }[] }>('add_candidates', { assetId: 'ast_talk', candidates: [{ start: 0, end: 52, title: 'Long' }] }).candidates;
    e.run('build_clips', { candidateIds: [moment!.id] });
    const [first, second, ...more] = music(e, e.project.activeSequenceId);
    expect(more).toEqual([]);
    expect([first!.start, clipEnd(first!), second!.start, clipEnd(second!)]).toEqual([0, 900, 900, sequenceDuration(e.seq)]);
    expect([first!.speed, second!.speed, first!.audio.fadeOut, second!.audio.fadeOut]).toEqual([1, 1, 0, 24]);
  });

  it('is handed on to finished clips, changed there and taken off again, but never where somebody laid their own', () => {
    const e = session();
    const [one, two, own] = clips(e);
    expect(clipsWithOtherMusic(e.project)).toEqual([]);
    open(e, own!);
    e.run('add_clip', { assetId: 'ast_voice', at: 0, role: 'music' });
    under(e, 'ast_music');
    expect(clipsWithOtherMusic(e.project).map((s) => s.id)).toEqual([one, two]);
    expect(handOn(e)).toEqual([one, two]);
    expect([one, two, own].map((id) => music(e, id!).map((c) => c.assetId))).toEqual([['ast_music'], ['ast_music'], ['ast_voice']]);
    expect([clipsWithOtherMusic(e.project), handOn(e)]).toEqual([[], []]);
    under(e, 'ast_voice');
    handOn(e);
    expect(new Set(music(e, one!).map((c) => c.assetId))).toEqual(new Set(['ast_voice']));
    under(e, null);
    expect(handOn(e)).toEqual([one, two]);
    expect([one, two, own].map((id) => music(e, id!).length)).toEqual([0, 0, 1]);
  });

  it('stays off where somebody has taken it off, until other music is chosen', () => {
    const e = session();
    under(e, 'ast_music');
    const [id] = clips(e, ['One thing']);
    e.run('delete_clips', { clipIds: music(e, id!).map((c) => c.id) });
    expect(clipsWithOtherMusic(e.project)).toEqual([]);
    under(e, 'ast_voice');
    expect(clipsWithOtherMusic(e.project)).toHaveLength(1);
  });

  it('is forgotten when its file is removed, and has to be a sound', () => {
    const e = session();
    under(e, 'ast_music');
    e.run('remove_assets', { assetIds: ['ast_music'] });
    expect(e.project.clip.recipe.musicAssetId).toBeNull();
    expect(() => under(e, 'ast_still')).toThrow('is not a piece of music');
  });
});
