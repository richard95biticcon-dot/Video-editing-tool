import { describe, expect, it } from 'vitest';
import { captionPreset } from './captions';
import { Editor } from './commands/testing';
import { makeAsset, neutralGrade } from './defaults';
import { effectsOf, factsOf, isEmptyPlace, isGraded, mediaIn, pieceOf, productOf, tellingFrame, templateOf, titleOf } from './shelf';
import { allClips, checkSequence } from './timeline';
import type { Asset, Project } from './types';
import { clone } from './util';

const plus = (project: Project, ...assets: Asset[]): Project => ({ ...project, assets: { ...project.assets, ...Object.fromEntries(assets.map((a) => [a.id, a])) } });
const font = (id: string, family: string) => makeAsset({ id, kind: 'font', name: `${family}.otf`, font: { family, weight: 700, italic: false } });
const lut = makeAsset({ id: 'ast_film', kind: 'lut', name: 'film.cube' });

describe('what is saved of a clip', () => {
  it('a title keeps its style, place and movement, with times that work at any frame rate', () => {
    const e = new Editor();
    const { clipId } = e.run('add_text', { text: 'Half *price*', at: 1, duration: 4, preset: 'price', x: 0.1, y: -0.2, in: { id: 'pop', seconds: 0.5, strength: 1.4 }, out: null, loop: null, style: { size: 120 } });
    const saved = titleOf(e.clip(clipId), 30)!;
    expect(saved).toMatchObject({ text: 'Half *price*', x: 0.1, y: -0.2, style: { size: 120 }, in: { id: 'pop', seconds: 0.5, strength: 1.4 } });
    expect(saved).not.toHaveProperty('out');
    expect(saved).not.toHaveProperty('rotation');
    e.run('set_clip', { clipIds: [clipId], rotation: -6, scale: 1.3 });
    expect(titleOf(e.clip(clipId), 30)).toMatchObject({ rotation: -6, scale: 1.3 });
    expect(titleOf(e.clip(clipId), 60)!.in!.seconds).toBe(0.25);
    // The copy is its own: later edits of the clip do not reach the shelf.
    e.run('set_text', { clipIds: [clipId], style: { size: 40 } });
    expect(saved.style.size).toBe(120);
  });

  it('effects keep their order, settings and animation', () => {
    const e = new Editor();
    const { clipId } = e.run('add_clip', { assetId: 'ast_wide', at: 0, to: 4 });
    const { added: [blur] } = e.run<{ added: { effectId: string }[] }>('add_effect', { clipIds: [clipId], type: 'blur', params: { amount: 12 } });
    e.run('add_effect', { clipIds: [clipId], type: 'grain' });
    e.run('set_effect', { clipId, effectId: blur!.effectId, enabled: false });
    e.run('set_keyframes', { clipId, path: `effects.${blur!.effectId}.amount`, keys: [{ t: 0, v: 0 }, { t: 1.5, v: 20, ease: 'out' }] });
    e.run('set_keyframes', { clipId, path: 'opacity', keys: [{ t: 0, v: 0 }, { t: 1, v: 1 }] });
    const saved = effectsOf(e.clip(clipId), 30);
    expect(saved.map((s) => [s.type, s.enabled])).toEqual([['blur', false], ['grain', true]]);
    expect(saved[0]!.keys).toEqual({ amount: [{ t: 0, v: 0, ease: 'inOut' }, { t: 1.5, v: 20, ease: 'out' }] });
    expect(saved[1]).not.toHaveProperty('keys');
  });

  it('knows when there is no look to save', () => {
    expect(isGraded(neutralGrade())).toBe(false);
    expect(isGraded({ ...neutralGrade(), lutMix: 0.5, enabled: false })).toBe(false);
    expect(isGraded({ ...neutralGrade(), lut: 'teal' })).toBe(true);
    expect(isGraded({ ...neutralGrade(), gain: { r: 0.1, g: 0, b: 0, y: 0 } })).toBe(true);
  });
});

describe('the media something needs', () => {
  const assets = Object.fromEntries([font('ast_brand7', 'Brandon'), font('ast_brand9', 'Brandon'), font('ast_other', 'Other'), lut, makeAsset({ id: 'ast_logo', kind: 'image', name: 'logo.png' })].map((a) => [a.id, a]));

  it('finds files by id and fonts by name, wherever they are', () => {
    expect(mediaIn({ ...captionPreset('punch'), font: 'Brandon' }, assets).sort()).toEqual(['ast_brand7', 'ast_brand9']);
    expect(mediaIn({ headingFont: 'Other', bodyFont: 'Inter', logoAssetId: 'ast_logo' }, assets).sort()).toEqual(['ast_logo', 'ast_other']);
    expect(mediaIn({ ...neutralGrade(), lut: 'ast_film' }, assets)).toEqual(['ast_film']);
  });

  it('is not fooled by words that only look like it', () => {
    expect(mediaIn({ text: 'Brandon', name: 'constructor', lut: 'teal', deep: [null, 3, { note: 'Other' }] }, assets)).toEqual([]);
  });
});

/** Two shots with a title over them, a voice, and captions of what the voice says. */
function scene() {
  const e = new Editor();
  const shot = e.run('add_clip', { assetId: 'ast_wide', at: 2, to: 3, from: 1, trackId: e.track('main').id });
  const next = e.run('add_clip', { assetId: 'ast_still', at: 4, duration: 2, trackId: e.track('main').id });
  const title = e.run('add_text', { text: 'Buy now', at: 2.5, duration: 2 });
  const voice = e.run('add_clip', { assetId: 'ast_voice', at: 2, to: 2 });
  e.run('write_captions', { lines: [{ text: 'Only today', start: 2, end: 3 }] });
  const caption = e.track('captions').clips[0]!.id;
  e.project = clone(e.project);
  e.clip(caption).caption!.words.forEach((word, i) => (word.ref = `ast_voice:${i}`));
  return { e, shot: shot.clipId, next: next.clipId, title: title.clipId, voice: voice.clipId, caption };
}

describe('pieces', () => {
  it('start at zero, hold only what was chosen, and bring what is grouped with it', () => {
    const { e, shot, title, voice } = scene();
    e.run('link_clips', { clipIds: [title, voice], action: 'group' });
    const piece = pieceOf(e.project, e.seq, [shot, title])!;
    expect(piece.from.tracks.map((t) => [t.role, t.clips.map((c) => c.start)])).toEqual([['main', [0]], ['overlay', [15]], ['voice', [0]]]);
    expect(mediaIn(piece, e.project.assets).sort()).toEqual(['ast_voice', 'ast_wide']);
    expect(e.clip(shot).start).toBe(60);
    expect(pieceOf(e.project, e.seq, [])).toBeNull();
  });

  it('captions look the way they were saved, and forget files that stay behind', () => {
    const { e, caption, title } = scene();
    e.run('set_caption_style', { preset: 'slab' });
    const piece = pieceOf(e.project, e.seq, [caption, title])!;
    const saved = allClips(piece.from).find(({ clip }) => clip.caption)!.clip.caption!;
    expect(saved.style).toMatchObject({ preset: 'slab', font: 'Anton' });
    expect(saved.words.some((word) => word.ref)).toBe(false);
    // Otherwise a caption would bring the whole recording along.
    expect(mediaIn(piece, e.project.assets)).toEqual([]);
  });

  it('come back as one group, any number of times, in a project with another frame rate', () => {
    const { e, shot, title, voice } = scene();
    const piece = pieceOf(e.project, e.seq, [shot, title, voice])!;
    const other = new Editor();
    other.run('set_sequence', { fps: 60 });
    const first = other.run<{ newClipIds: string[] }>('add_piece', { ...piece, at: 1 }).newClipIds;
    const second = other.run<{ newClipIds: string[] }>('add_piece', { ...piece, at: 10 }).newClipIds;
    expect(new Set([...first, ...second]).size).toBe(6);
    expect(first.map((id) => [other.clip(id).start, other.clip(id).duration])).toEqual([[60, 120], [90, 120], [60, 120]]);
    expect(new Set(first.map((id) => other.clip(id).groupId)).size).toBe(1);
    expect(other.clip(first[0]!).groupId).not.toBe(other.clip(second[0]!).groupId);
    expect(checkSequence(other.seq, other.project)).toEqual([]);
  });

  it('say so when their media is not in the project', () => {
    const { e, shot } = scene();
    const piece = pieceOf(e.project, e.seq, [shot])!;
    const other = new Editor();
    delete other.project.assets.ast_wide;
    expect(() => other.run('add_piece', { ...piece, at: 0 })).toThrow(/media that is not in this project/);
  });

  it('bring copies of the sequences nested in them, also of those inside others', () => {
    const { e, shot, title } = scene();
    const inner = e.run<{ clipId: string }>('nest_clips', { clipIds: [title], name: 'Card' }).clipId;
    const outer = e.run<{ clipId: string }>('nest_clips', { clipIds: [shot, inner], name: 'Opening' }).clipId;
    const piece = pieceOf(e.project, e.seq, [outer])!;
    expect(Object.values(piece.sequences).map((s) => s.name).sort()).toEqual(['Card', 'Opening']);
    const other = new Editor();
    const [id] = other.run<{ newClipIds: string[] }>('add_piece', { ...piece, at: 0 }).newClipIds;
    other.run('add_piece', { ...piece, at: 20 });
    const names = Object.values(other.project.sequences).map((s) => s.name).sort();
    expect(names).toEqual(['Card', 'Card', 'Opening', 'Opening', 'Sequence 1']);
    // Nothing points at the project it came from.
    for (const seq of Object.values(other.project.sequences)) expect(checkSequence(seq, other.project)).toEqual([]);
    const opening = other.project.sequences[other.clip(id!).sequenceId!]!;
    expect(piece.sequences).not.toHaveProperty(opening.id);
    expect(allClips(opening).some(({ clip }) => clip.sequenceId && other.project.sequences[clip.sequenceId]?.name === 'Card')).toBe(true);
  });
});

describe('templates', () => {
  const nothing = () => false;

  it('without media keep the edit and leave places to fill', () => {
    const { e, shot, next, title, voice } = scene();
    const again = e.run('add_clip', { assetId: 'ast_wide', at: 8, to: 2, trackId: e.track('main').id }, { actor: 'ai' }).clipId;
    const made = templateOf(e.project, nothing);
    const seq = made.sequences[made.activeSequenceId]!;
    const clip = (id: string) => allClips(seq).find((c) => c.clip.id === id)?.clip;
    expect(clip(shot)).toMatchObject({ kind: 'video', start: 60, duration: 60, name: 'Your picture 1', sourceIn: 0 });
    expect(isEmptyPlace(clip(shot)!)).toBe(true);
    expect(clip(shot)).not.toHaveProperty('assetId');
    expect(clip(next)).toMatchObject({ name: 'Your picture 2', start: 120, duration: 60 });
    // The same shot is the same place, wherever it comes back. The AI put the old one there, not the one to come.
    expect(clip(again)).toMatchObject({ name: 'Your picture 1', origin: 'human' });
    expect(clip(title)).toEqual(e.clip(title));
    // What was said, and the captions of it, belong to the old video. The style of the captions does not.
    expect(clip(voice)).toBeUndefined();
    expect(seq.tracks.find((t) => t.role === 'captions')).toMatchObject({ clips: [], captionStyle: { preset: 'punch' } });
    expect(made.assets).toEqual({});
    expect(checkSequence(seq, made)).toEqual([]);
    // What is asked for is counted once, however often it is seen.
    expect(factsOf(seq, 'ad')).toMatchObject({ clips: 4, places: 2, project: 'ad' });
    expect(factsOf(e.seq)).not.toHaveProperty('places');
    // Making it leaves the project alone.
    expect(e.clip(shot).assetId).toBe('ast_wide');
  });

  it('forget how the old footage was framed, but not how the picture moves', () => {
    const { e, shot } = scene();
    e.project = clone(e.project);
    e.project.assets.ast_wide!.faces = { interval: 0.5, samples: Array.from({ length: 20 }, (_, i) => [{ x: 0.2 + i * 0.03, y: 0.4, w: 0.1, h: 0.2 }]) };
    e.run('auto_reframe', { clipIds: [shot] });
    e.run('set_keyframes', { clipId: shot, path: 'transform.scale', keys: [{ t: 0, v: 1 }, { t: 2, v: 1.2 }] });
    expect(Object.keys(e.clip(shot).keyframes).sort()).toEqual(['transform.scale', 'transform.x']);
    const made = templateOf(e.project, nothing);
    const place = made.sequences[made.activeSequenceId]!.tracks.flatMap((t) => t.clips).find((c) => c.id === shot)!;
    expect(Object.keys(place.keyframes)).toEqual(['transform.scale']);
    expect(place.transform.x).toBe(0);
  });

  it('keep a picture where the layout put it', () => {
    const { e, shot, next } = scene();
    e.run('set_clip', { clipIds: [shot], scale: 0.5, x: 0.2, y: -0.25 });
    e.run('set_keyframes', { clipId: next, path: 'transform.x', keys: [{ t: 0, v: -1 }, { t: 1, v: 0 }] });
    const made = templateOf(e.project, nothing);
    const clips = Object.fromEntries(allClips(made.sequences[made.activeSequenceId]!).map(({ clip }) => [clip.id, clip]));
    expect(clips[shot]!.transform).toEqual(e.clip(shot).transform);
    expect(clips[next]!.keyframes).toEqual(e.clip(next).keyframes);
  });

  it('a place can be filled with new media and keeps its length', () => {
    const { e, shot } = scene();
    const other = new Editor();
    other.project = { ...templateOf(e.project, nothing), assets: other.project.assets };
    other.run('replace_media', { clipIds: [shot], assetId: 'ast_tall' });
    expect(other.clip(shot)).toMatchObject({ assetId: 'ast_tall', kind: 'video', start: 60, duration: 60, name: 'tall.mp4' });
  });

  it('always keep the logo, fonts and looks', () => {
    const { e, shot } = scene();
    e.project = plus(e.project, font('ast_brand7', 'Brandon'), lut, makeAsset({ id: 'ast_logo', kind: 'image', name: 'logo.png' }));
    e.run('set_brand', { logoAssetId: 'ast_logo', headingFont: 'Brandon' });
    e.run('set_color', { clipIds: [shot], lut: 'ast_film' });
    const logo = e.run('add_clip', { assetId: 'ast_logo', at: 0, duration: 1, role: 'overlay' }).clipId;
    const made = templateOf(e.project, nothing);
    expect(Object.keys(made.assets).sort()).toEqual(['ast_brand7', 'ast_film', 'ast_logo']);
    expect(made.brand).toEqual(e.project.brand);
    const clips = Object.fromEntries(allClips(made.sequences[made.activeSequenceId]!).map(({ clip }) => [clip.id, clip]));
    expect(clips[shot]!.color.lut).toBe('ast_film');
    expect(clips[logo]!.assetId).toBe('ast_logo');
  });

  it('forget what was measured on, or said in, media that does not come along', () => {
    const { e, shot } = scene();
    const comment = e.run('add_card', { template: 'comment', at: 0, fields: { text: 'Does it scratch?', picture: 'ast_still' } }).clipId;
    e.project = clone(e.project);
    e.clip(shot).steady = { enabled: true, strength: 0.5, zoom: 1.1, assetId: 'ast_wide', shake: { aspect: 1.78, times: [0], x: [0], y: [0], turn: [0], cuts: [] } };
    const line = (id: string, assetId: string, over?: string) => ({ id, assetId, start: 0, end: 1, ...(over ? { over } : {}) });
    Object.assign(e.project, {
      people: { per_ana: { id: 'per_ana', name: 'Ana', color: '#ff8800' } },
      voices: { ast_wide: [{ person: 'per_ana', start: 0, end: 2 }], ast_voice: [{ person: 'per_ana', start: 0, end: 1 }] },
      knownFaces: { ast_wide: [{ person: 'per_ana', t: 1, x: 0.4, y: 0.4 }] },
      bleep: { on: true, sound: 'tone', mask: 'stars', words: [{ assetId: 'ast_wide', start: 0, end: 1, text: 'damn' }] },
      paper: [line('one', 'ast_wide'), line('two', 'ast_voice', 'ast_still')],
    });
    e.project.clip.recipe.backdropAssetId = 'ast_tall';
    const bare = templateOf(e.project, nothing);
    const clips = Object.fromEntries(allClips(bare.sequences[bare.activeSequenceId]!).map(({ clip }) => [clip.id, clip]));
    expect(clips[shot]).not.toHaveProperty('steady');
    expect(clips[comment]!.card!.fields).toMatchObject({ text: 'Does it scratch?', picture: null });
    expect(bare).toMatchObject({ people: { per_ana: { name: 'Ana' } }, voices: {}, knownFaces: {}, bleep: { on: true, mask: 'stars', words: [] }, paper: [] });
    // The picture behind the clips of a podcast is part of how they are made, like the logo.
    expect(Object.keys(bare.assets)).toEqual(['ast_tall']);
    const some = templateOf(e.project, (asset) => asset.id === 'ast_voice');
    expect(some).toMatchObject({ voices: { ast_voice: [{ person: 'per_ana' }] }, paper: [{ id: 'two', assetId: 'ast_voice' }] });
    expect(some.paper![0]).not.toHaveProperty('over');
  });

  it('with media keep what is there, and make places only for what is not', () => {
    const { e, shot, next, voice, caption } = scene();
    const made = templateOf(e.project, (asset) => asset.id !== 'ast_still');
    const clips = Object.fromEntries(allClips(made.sequences[made.activeSequenceId]!).map(({ clip }) => [clip.id, clip]));
    expect(clips[shot]).toEqual(e.clip(shot));
    expect(clips[voice]).toEqual(e.clip(voice));
    expect(clips[caption]).toEqual(e.clip(caption));
    expect(clips[next]!.assetId).toBeUndefined();
    expect(made.assets).not.toHaveProperty('ast_still');
  });

  it('point at nothing that is gone, in the studios either', () => {
    const { e, next } = scene();
    const { project } = e;
    project.fixes = { 'ast_voice:3': 'Halden', 'ast_wide:1': 'pan' };
    project.ad.musicAssetId = 'ast_music';
    project.ad.product.imageAssetIds = ['ast_still', 'ast_wide'];
    project.ad.hooks = [{ id: 'hok_1', angleId: null, patternId: null, verbal: 'Stop', onScreen: '', visual: '', shotId: null, score: null, scoreNote: '', picked: true, assetId: 'ast_wide', sourceIn: 4, voAssetId: 'ast_voice', jobId: 'job_1', origin: 'human' }];
    project.clip = { ...project.clip, step: 'moments', sourceAssetId: 'ast_wide', candidates: [{ id: 'cnd_1', assetId: 'ast_wide', start: 0, end: 5, title: '', headline: '', hookLine: '', why: '', score: 1, scores: {}, warnings: [], opening: null, status: 'kept', sequenceId: null, origin: 'ai' }] };
    e.clip(next).pendingJobId = 'job_2';
    const made = templateOf(project, nothing);
    expect(JSON.stringify(made)).not.toMatch(/ast_|job_/);
    expect(made.ad.hooks[0]).toMatchObject({ verbal: 'Stop', picked: true, assetId: null, sourceIn: 0 });
    expect(made.clip).toMatchObject({ step: 'source', candidates: [] });
    const full = templateOf(project, () => true);
    expect(full.ad.hooks[0]).toMatchObject({ assetId: 'ast_wide', sourceIn: 4, jobId: null });
    expect(full.clip).toMatchObject({ step: 'moments', candidates: [{ id: 'cnd_1' }] });
    expect(full.fixes).toEqual(project.fixes);
  });
});

describe('what is saved of a product', () => {
  it('is all that is known about it, without pictures whose files are gone', () => {
    const e = new Editor();
    e.project = plus(e.project, ...['pan', 'old', 'lost'].map((name) => makeAsset({ id: `ast_${name}`, kind: 'image', name: `${name}.png` })));
    e.run('set_product', {
      name: 'Halden pan', price: '$79', offer: '20% off until Sunday', benefits: ['Eggs slide off'], proof: [{ kind: 'stat', text: '4.8 out of 5', source: 'Shop page' }],
      audiences: [{ name: 'Home cooks', pains: ['Eggs stick'] }], imageAssetIds: ['ast_pan', 'ast_old', 'ast_lost'],
    });
    const { ast_old: _deleted, ...rest } = e.project.assets;
    const assets = { ...rest, ast_lost: { ...rest.ast_lost!, status: 'offline' as const } };
    const saved = productOf({ ...e.project, assets });
    expect(saved).toMatchObject({ name: 'Halden pan', price: '$79', offer: '20% off until Sunday', proof: [{ text: '4.8 out of 5' }], audiences: [{ pains: ['Eggs stick'] }], imageAssetIds: ['ast_pan'] });
    expect(mediaIn(saved, assets)).toEqual(['ast_pan']);
    // The copy is its own.
    e.run('set_product', { benefits: [] });
    expect(saved.benefits).toEqual(['Eggs slide off']);
  });
});

describe('the picture of a piece', () => {
  it('shows the moment with the most in it, after things have come in', () => {
    const { e, title } = scene();
    const frame = tellingFrame(e.seq);
    expect(frame).toBeGreaterThanOrEqual(e.clip(title).start + e.clip(title).motionIn!.duration);
    expect(e.seq.tracks.filter((t) => t.kind === 'video' && t.clips.some((c) => c.start <= frame && c.start + c.duration > frame))).toHaveLength(3);
    expect(tellingFrame(new Editor().seq)).toBe(0);
  });
});
