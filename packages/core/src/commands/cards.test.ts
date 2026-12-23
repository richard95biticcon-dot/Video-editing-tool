import { describe, expect, it } from 'vitest';
import { CAPTION_PRESETS } from '../captions';
import { CARDS, cardSize } from '../cards';
import { describeClip, describeSequence } from '../describe';
import { mediaNeeds } from '../evaluate';
import { undo } from '../history';
import { captionHeight } from '../safe';
import { checkSequence, clipEnd } from '../timeline';
import type { Clip } from '../types';
import { textHeight } from './graphics';
import { CommandError } from './index';
import { DIMMED } from './soundPicture';
import { Editor } from './testing';

const message = (work: () => unknown): string => {
  try {
    work();
  } catch (e) {
    return e instanceof CommandError ? `${e.message} ${e.hint}` : String(e);
  }
  return '';
};

describe('add_card', () => {
  it('adds every card with a length, a name and a place inside the frame, tall and wide', () => {
    for (const size of [{ width: 1080, height: 1920 }, { width: 1920, height: 1080 }, { width: 1080, height: 1080 }]) {
      const e = new Editor();
      e.run('set_sequence', size);
      for (const { id, name } of CARDS) {
        const clip = e.clip(e.run('add_card', { template: id, at: 1 }).clipId);
        expect(clip.name.startsWith(name)).toBe(true);
        expect(clip.duration).toBeGreaterThanOrEqual(60);
        expect(clip.card!.width).toBeLessThanOrEqual(0.92);
        expect(Math.abs(clip.transform.y)).toBeLessThan(0.45);
      }
    }
  });

  it('lets a sound wave run to the end of the video, and the others only as long as they need', () => {
    const e = new Editor();
    e.run('add_clip', { assetId: 'ast_wide', at: 0 });
    expect(clipEnd(e.clip(e.run('add_card', { template: 'wave', at: 10 }).clipId))).toBe(1800);
    expect(e.clip(e.run('add_card', { template: 'wave', at: 0, duration: 2 }).clipId).duration).toBe(60);
    expect(e.clip(e.run('add_card', { template: 'countdown', at: 0, fields: { from: 3 } }).clipId).duration).toBe(120);
  });

  it('stays clear of the buttons the apps draw', () => {
    const e = new Editor();
    expect(e.clip(e.run('add_card', { template: 'notification', at: 0 }).clipId).transform.y).toBeGreaterThan(-0.36);
  });

  it('goes above the captions that are on screen with it', () => {
    const e = new Editor({ transcripts: { ast_wide: { assetId: 'ast_wide', language: 'en', provider: 'test', words: [{ text: 'Hello', start: 0.2, end: 0.6 }, { text: 'there.', start: 0.6, end: 1 }] } } });
    e.run('set_sequence', { width: 1080, height: 1920 });
    e.run('add_clip', { assetId: 'ast_wide', at: 0, to: 20 });
    e.run('add_captions', { preset: 'punch' });
    e.run('set_caption_style', { style: { y: 0.08 } });
    const captions = e.track('captions').captionStyle!;
    const [during, after] = [0, 8].map((at) => e.clip(e.run('add_card', { template: 'review', at }).clipId));
    expect(during!.transform.y + cardSize(during!.card!, e.seq).height / e.seq.height / 2).toBeLessThan(captions.y - captionHeight(captions, e.seq) / 2);
    expect(after!.transform.y).toBeGreaterThan(during!.transform.y);
    const { clipIds } = e.run<{ clipIds: string[] }>('before_after', { before: 'ast_still', after: 'ast_tall', at: 0 });
    for (const label of clipIds.slice(3)) expect(e.clip(label).transform.y).toBeLessThan(-0.25);
  });

  it('says which fields there are when one is wrong, and brings numbers into range', () => {
    const e = new Editor();
    expect(message(() => e.run('add_card', { template: 'review', at: 0, fields: { stars: 5, sterne: 4 } }))).toMatch(/no field "sterne".*stars, text, name/);
    expect(message(() => e.run('add_card', { template: 'countdown', at: 0, fields: { look: 'square' } }))).toMatch(/ring.*clock.*date/);
    expect(message(() => e.run('add_card', { template: 'review', at: 0, fields: { accent: 'red' } }))).toMatch(/#rrggbb/);
    expect(message(() => e.run('add_card', { template: 'comment', at: 0, fields: { picture: 'ast_music' } }))).toMatch(/an image/);
    expect(message(() => e.run('add_card', { template: 'comment', at: 0, fields: { font: 'Comic Nothing' } }))).toMatch(/no font/);
    expect(message(() => e.run('add_card', { template: 'price', at: 0, fields: { now: 'x'.repeat(21) } }))).toMatch(/up to 20 characters/);
    const { clipId } = e.run('add_card', { template: 'review', at: 0, fields: { stars: 9, text: 'Good', font: 'poppins' } });
    expect(e.clip(clipId).card!.fields).toMatchObject({ stars: 5, text: 'Good', font: 'Poppins' });
    expect(e.clip(e.run('add_card', { template: 'price', at: 0, fields: { now: 29 } }).clipId).card!.fields.now).toBe('29');
  });
});

describe('set_card', () => {
  it('changes only what is given, renames the clip with its words, and can be undone', () => {
    const e = new Editor();
    const { clipId } = e.run('add_card', { template: 'comment', at: 0, fields: { text: 'Does it leak?', name: 'mira' } });
    expect(e.clip(clipId).name).toBe('Comment: Does it leak?');
    e.run('set_card', { clipIds: [clipId], fields: { text: 'Is it *safe*?' }, width: 0.5 });
    expect(e.clip(clipId)).toMatchObject({ name: 'Comment: Is it safe?', card: { width: 0.5, fields: { name: 'mira' } } });
    e.run('set_clip', { clipIds: [clipId], name: 'Opening' });
    e.run('set_card', { clipIds: [clipId], fields: { text: 'Again?' } });
    expect(e.clip(clipId).name).toBe('Opening');
    e.project = undo(e.project, e.history)!.project;
    expect(e.clip(clipId).card!.fields.text).toBe('Is it *safe*?');
  });

  it('says when there is more to show than the clip has time for', () => {
    const e = new Editor();
    const { clipId } = e.run('add_card', { template: 'chat', at: 0 });
    e.run('set_card', { clipIds: [clipId], fields: { messages: 'Hi\n> Hello', accent: '#ff0000' } });
    expect(e.lastNotes).toEqual([]);
    e.run('set_card', { clipIds: [clipId], fields: { messages: Array.from({ length: 6 }, (_, i) => `Message ${i}`).join('\n') } });
    expect(e.lastNotes).toEqual([expect.stringMatching(/^"Chat: Message 0.*" lasts 5 seconds and needs 9 to play out/)]);
  });

  it('says what a chart leaves out or shows wrongly', () => {
    const e = new Editor();
    const { clipId } = e.run('add_card', { template: 'ring', at: 0, fields: { data: 'Taste 62%\nPrice 48%' } });
    expect(e.lastNotes).toEqual([expect.stringMatching(/110%.*bar chart/)]);
    e.run('set_card', { clipIds: [clipId], fields: { data: 'Taste 62%\nPrice 38%' } });
    expect(e.lastNotes).toEqual([]);
    e.run('set_card', { clipIds: [clipId], fields: { data: 'Taste 62%\nPrice' } });
    expect(e.lastNotes).toEqual([expect.stringMatching(/no number in "Price"/)]);
  });

  it('refuses other clips', () => {
    const e = new Editor();
    const { clipId } = e.run('add_text', { text: 'Hi', at: 0 });
    expect(message(() => e.run('set_card', { clipIds: [clipId], fields: { text: 'x' } }))).toMatch(/"Edit text"/);
  });
});

describe('cards and the rest of the app', () => {
  it('asks for the pictures on them, and lets go of one that is removed', () => {
    const e = new Editor();
    const { clipId } = e.run('add_card', { template: 'review', at: 0, fields: { picture: 'ast_still' } });
    expect(mediaNeeds(e.project, e.seq, 3)).toEqual([{ assetId: 'ast_still', clipId, time: 0, kind: 'image' }]);
    expect(message(() => e.run('remove_assets', { assetIds: ['ast_still'] }))).toMatch(/Still used/);
    e.run('remove_assets', { assetIds: ['ast_still'], removeClips: true });
    expect(e.clip(clipId).card!.fields.picture).toBe(null);
    expect(mediaNeeds(e.project, e.seq, 3)).toEqual([]);
  });

  it('are described with what they say', () => {
    const e = new Editor();
    const { clipId } = e.run('add_card', { template: 'poll', at: 0, fields: { question: 'Mild or hot?', options: 'Mild\nHot' } });
    expect(describeSequence(e.project, e.seq)).toMatch(/card poll "Mild or hot\? \/ Mild \/ Hot"/);
    expect(describeClip(e.clip(clipId), 30)).toMatchObject({ card: { template: 'poll', fields: { question: 'Mild or hot?' } } });
  });

  it('stay as large in a frame of another shape, and above the captions', () => {
    const e = new Editor({ transcripts: { ast_wide: { assetId: 'ast_wide', language: 'en', provider: 'test', words: [{ text: 'Hello', start: 0.2, end: 0.6 }, { text: 'there.', start: 0.6, end: 1 }] } } });
    e.run('set_sequence', { width: 1080, height: 1920 });
    e.run('add_clip', { assetId: 'ast_wide', at: 0, to: 4 });
    e.run('add_captions', { preset: 'punch' });
    const { clipId } = e.run('add_card', { template: 'review', at: 0, y: 0 });
    const wide = e.clip(clipId).card!.width * 1080;
    e.run('duplicate_sequence', { aspect: '16:9' });
    const review = e.seq.tracks.flatMap((t) => t.clips).find((c) => c.card)!;
    expect(Math.abs(review.card!.width * 1920 - wide)).toBeLessThan(2);
    const captions = e.seq.tracks.find((t) => t.captionStyle)!.captionStyle!;
    expect(review.transform.y + cardSize(review.card!, e.seq).height / e.seq.height / 2).toBeLessThan(captions.y - captionHeight(captions, e.seq) / 2);
  });

  it('are found by find and replace', () => {
    const e = new Editor();
    const { clipId } = e.run('add_card', { template: 'comment', at: 0, fields: { text: 'Is Haldan good?' } });
    expect(e.run('replace_words', { find: 'haldan', replace: 'Halden' })).toEqual({ replaced: 1 });
    expect(e.clip(clipId)).toMatchObject({ name: 'Comment: Is Halden good?', card: { fields: { text: 'Is Halden good?' } } });
  });
});

describe('before_after', () => {
  interface Made { clipIds: string[]; start: number; end: number }

  it('makes a group of ordinary clips whose line and mask move together', () => {
    const e = new Editor();
    const { clipIds, end } = e.run<Made>('before_after', { before: 'ast_wide', after: 'ast_still', at: 1 });
    const [after, before, line, ...labels] = clipIds.map((id) => e.clip(id));
    expect([after!.assetId, before!.assetId, line!.kind, labels.length]).toEqual(['ast_still', 'ast_wide', 'shape', 2]);
    expect(new Set(clipIds.map((id) => e.clip(id).groupId)).size).toBe(1);
    expect(before!.audio.muted).toBe(true);
    expect(end).toBe(5);
    const order = (id: string) => e.seq.tracks.findIndex((t) => t.clips.some((c) => c.id === id));
    expect(order(after!.id)).toBeLessThan(order(before!.id));
    expect(order(before!.id)).toBeLessThan(order(line!.id));
    // A wide video fills a tall frame 3.16 times as wide as it, and the mask is measured on the video.
    const reach = (1920 / 1080) * (1920 / 1080);
    const mask = before!.keyframes['mask.x']!;
    line!.keyframes['transform.x']!.forEach((key, i) => {
      expect(mask[i]).toMatchObject({ t: key.t, ease: key.ease });
      expect((mask[i]!.v - 0.5) * reach).toBeCloseTo(key.v, 5);
    });
    expect(labels.map((l) => [l!.start, clipEnd(l!)])).toEqual([[30, 119], [61, 150]]);
  });

  it('puts the line and the words in front of both pictures, also when there is no track for titles', () => {
    const e = new Editor();
    e.run('remove_track', { trackId: e.track('overlay').id });
    const { clipIds } = e.run<Made>('before_after', { before: 'ast_wide', after: 'ast_still', at: 1 });
    const rows = clipIds.map((id) => e.seq.tracks.findIndex((t) => t.clips.some((c) => c.id === id)));
    expect(Math.min(...rows.slice(2))).toBeGreaterThan(Math.max(rows[0]!, rows[1]!));
  });

  it('is as long as the shorter video, takes clips from the timeline, and leaves them alone', () => {
    const e = new Editor();
    const { clipId } = e.run('add_clip', { assetId: 'ast_tall', at: 0, from: 7, to: 9 });
    const { clipIds } = e.run<Made>('before_after', { before: clipId, after: 'ast_still', at: 0, duration: 6, direction: 'down', labels: ['', ''] });
    expect(clipIds).toHaveLength(3);
    expect(e.clip(clipIds[1]!)).toMatchObject({ assetId: 'ast_tall', sourceIn: 7, duration: 90, mask: { shape: 'linear', rotation: 180 } });
    expect(e.lastNotes).toEqual(['It is 3 seconds long, all that the shorter video has.']);
    expect(e.clip(clipId)).toMatchObject({ sourceIn: 7, duration: 60 });
    expect(message(() => e.run('before_after', { before: 'ast_music', after: 'ast_still', at: 0 }))).toMatch(/not a picture or a video/);
  });
});

describe('a clip of a recording that is only sound', () => {
  const words = Array.from({ length: 24 }, (_, i) => ({ text: i % 8 === 7 ? 'end.' : `word${i}`, start: 1 + i * 0.2, end: 1.18 + i * 0.2 }));
  const make = (recipe: Record<string, unknown> = {}, size: { width: number; height: number } = { width: 1000, height: 1000 }) => {
    const e = new Editor({ transcripts: { ast_voice: { assetId: 'ast_voice', language: 'en', provider: 'test', words } } });
    e.run('patch_asset', { assetId: 'ast_still', fields: size });
    e.run('set_clip_settings', { recipe });
    const { candidates } = e.run<{ candidates: { id: string }[] }>('add_candidates', { assetId: 'ast_voice', candidates: [{ start: 1, end: 5.8, title: 'Heat', headline: 'Why pans burn eggs' }] });
    e.run('build_clips', { candidateIds: [candidates[0]!.id] });
    const clips = e.seq.tracks.flatMap((t) => t.clips);
    return { e, clips, length: Math.max(...clips.map(clipEnd)), wave: clips.find((c) => c.card)!, back: e.track('main').clips[0]!, title: clips.find((c) => c.text)! };
  };

  it('has a background, a headline and a wave for all of its length, and captions', () => {
    const { e, back, wave, title, length } = make({ progressBar: false });
    expect(e.track('voice').clips.length).toBeGreaterThan(0);
    expect(back).toMatchObject({ kind: 'solid', start: 0, duration: length });
    expect(wave).toMatchObject({ start: 0, duration: length, card: { template: 'wave' } });
    expect(title).toMatchObject({ start: 0, duration: length });
    expect(e.track('captions').clips.length).toBeGreaterThan(2);
    expect(checkSequence(e.seq, e.project)).toEqual([]);
  });

  it('keeps the wave between the headline and the captions in every shape', () => {
    for (const aspect of ['9:16', '1:1', '4:5', '16:9']) {
      for (const { id: captionPreset } of CAPTION_PRESETS) {
        const { e, wave, title } = make({ aspect, captionPreset });
        const half = (wave.card!.fields.height as number) / 2 / (e.seq.height / Math.min(e.seq.width, e.seq.height) * 1080);
        const captions = e.track('captions').captionStyle!;
        expect(wave.transform.y - half, `${aspect} ${captionPreset}`).toBeGreaterThan(title.transform.y + textHeight(title, e.seq) / 2);
        expect(wave.transform.y + half, `${aspect} ${captionPreset}`).toBeLessThan(captions.y - captionHeight(captions, e.seq) / 2);
      }
    }
  });

  it('shows a cover whole and above the wave, and a picture that fits behind everything', () => {
    const cover = make({ backdropAssetId: 'ast_still' });
    expect(cover.back).toMatchObject({ assetId: 'ast_still', fit: 'contain', backdrop: { type: 'blur' } });
    expect(cover.back.transform.scale).toBeLessThan(0.7);
    expect(cover.back.transform.y).toBeLessThan(cover.wave.transform.y);
    const portrait = make({ backdropAssetId: 'ast_still' }, { width: 1200, height: 2100 });
    expect(portrait.back).toMatchObject({ fit: 'cover', color: { exposure: DIMMED } });
    // Too little room beside the words of a wide frame.
    expect(make({ backdropAssetId: 'ast_still', aspect: '16:9' }).back).toMatchObject({ fit: 'contain', transform: { scale: 1 }, color: { exposure: DIMMED } });
  });

  it('shares the room again in a copy of another shape', () => {
    const { e, back } = make({ backdropAssetId: 'ast_still' });
    expect(back.transform.scale).toBeLessThan(1);
    for (const aspect of ['4:5', '1:1', '16:9']) {
      const { sequenceId } = e.run<{ sequenceId: string }>('duplicate_sequence', { sequenceId: e.project.clip.candidates[0]!.sequenceId, aspect });
      const seq = e.project.sequences[sequenceId]!;
      const [cover, wave, title] = [(c: Clip) => c.kind === 'image', (c: Clip) => Boolean(c.card), (c: Clip) => Boolean(c.text)].map((is) => seq.tracks.flatMap((t) => t.clips).find(is)!);
      const captions = seq.tracks.find((t) => t.captionStyle)!.captionStyle!;
      const half = cardSize(wave!.card!, seq).height / seq.height / 2;
      // A feed post has room for the cover above the wave, because its captions stand at the bottom.
      if (aspect === '4:5') expect(cover!.transform.scale).toBeGreaterThan(0.4);
      else expect(cover, aspect).toMatchObject({ transform: { scale: 1, y: 0 }, radius: 0, color: { exposure: DIMMED } });
      expect(wave!.transform.y - half, aspect).toBeGreaterThan(title!.transform.y + textHeight(title!, seq) / 2);
      expect(wave!.transform.y + half, aspect).toBeLessThan(captions.y - captionHeight(captions, seq) / 2);
    }
  });

  it('takes a colour, and draws the wave so that it can be seen on it', () => {
    const { back, wave } = make({ backdropColor: '#d7f64a' });
    expect(back.fill).toBe('#d7f64a');
    expect(wave.card!.fields.accent).not.toBe('#d7f64a');
    expect(make({ wave: false }).wave).toBeUndefined();
  });

  it('refuses a sound as the picture', () => {
    expect(message(() => new Editor().run('set_clip_settings', { recipe: { backdropAssetId: 'ast_music' } }))).toMatch(/not a picture/);
  });
});
