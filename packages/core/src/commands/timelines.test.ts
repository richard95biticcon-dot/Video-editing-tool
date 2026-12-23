import { describe, expect, it } from 'vitest';
import { makeAsset } from '../defaults';
import { undo } from '../history';
import { fitSize } from '../layout';
import { exactFps } from '../time';
import { checkSequence, clipEnd } from '../timeline';
import { EDL, FINALCUT, PLAIN_OTIO, PREMIERE, RESOLVE } from '../timelines/samples';
import type { Asset, Clip, Sequence } from '../types';
import { clone } from '../util';
import { CommandError } from './define';
import { Editor } from './testing';
import type { OpenedTimelines } from './timelines';

const withFiles = (...files: (Partial<Asset> & Pick<Asset, 'id' | 'kind' | 'name'>)[]): Editor => {
  const e = new Editor();
  e.project = { ...e.project, assets: { ...e.project.assets, ...Object.fromEntries(files.map((f) => [f.id, makeAsset(f)])) } };
  return e;
};
const open = (e: Editor, name: string, text: string, more: object = {}): OpenedTimelines => e.run<OpenedTimelines>('open_timeline', { name, text, ...more });
const places = (seq: Sequence): string[] => seq.tracks.map((t) => `${t.kind}/${t.role ?? '-'} ${t.name}: ${t.clips.map((c) => `${c.name} ${c.start}-${clipEnd(c)}`).join(', ')}`);
const named = (seq: Sequence, name: string, kind?: Clip['kind']): Clip => seq.tracks.flatMap((t) => t.clips).find((c) => c.name === name && (!kind || c.kind === kind))!;
const saidBy = (run: () => unknown): string => {
  try {
    run();
  } catch (error) {
    if (error instanceof CommandError) return error.message;
    throw error;
  }
  return 'nothing';
};

const interview = { id: 'ast_int', kind: 'video' as const, name: 'interview ONE.MOV', duration: 100.1, width: 3840, height: 2160, fps: 23.976, hasAudio: true };
const product = { id: 'ast_pro', kind: 'image' as const, name: 'Product.png', width: 1000, height: 1000 };

describe('opening a timeline of another program', () => {
  it('adds a timeline and touches nothing that was there', () => {
    const e = withFiles(interview, product);
    const before = clone(e.project);
    const out = open(e, 'Launch.xml', PREMIERE);
    expect(out.sequenceIds).toEqual([e.project.activeSequenceId]);
    expect(e.seq).toMatchObject({ name: 'Launch & learn 16x9', width: 1920, height: 1080, fps: 23.976, inPoint: 24, outPoint: 216 });
    for (const [id, seq] of Object.entries(before.sequences)) expect(e.project.sequences[id]).toEqual(seq);
    for (const [id, asset] of Object.entries(before.assets)) expect(e.project.assets[id]).toEqual(asset);
    expect(undo(e.project, e.history)!.project).toEqual(before);
    expect(checkSequence(e.seq, e.project)).toEqual([]);
  });

  it('names tracks and gives them jobs, with nothing turned down by itself', () => {
    const e = withFiles(interview, product);
    open(e, 'Launch.xml', PREMIERE);
    expect(places(e.seq)).toEqual([
      'video/main Video 1: Interview one.mov 0-100, Interview one.mov 100-240', 'video/broll Video 2: Product.png 48-96, Learn it in a day 120-192',
      'audio/voice Audio 1: Interview one.mov 0-100, Interview one.mov 100-240', 'audio/music Audio 2: Music bed.wav 0-240',
    ]);
    expect(e.seq.tracks.every((t) => !t.duck.enabled)).toBe(true);
    const ids = e.seq.tracks.flatMap((t) => [t.id, ...t.clips.map((c) => c.id)]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => /^(trk|clp)_[a-z0-9]{6,}$/.test(id))).toBe(true);
    expect(named(e.seq, 'Interview one.mov', 'audio').linkId).toBe(named(e.seq, 'Interview one.mov', 'video').linkId);
  });

  it('counts as the work of people, also when the copilot opens it', () => {
    const e = withFiles(interview, product);
    e.run('open_timeline', { name: 'Launch.xml', text: PREMIERE }, { actor: 'ai' });
    expect(new Set(e.seq.tracks.flatMap((t) => t.clips.map((c) => c.origin)))).toEqual(new Set(['human']));
  });

  it('shows every picture as large as it was, whatever its file is measured in', () => {
    const e = withFiles(interview, product);
    open(e, 'Launch.xml', PREMIERE);
    // Footage in 4K at half its size fills the frame.
    expect(named(e.seq, 'Interview one.mov')).toMatchObject({ assetId: 'ast_int', fit: 'cover', transform: { scale: 1 } });
    // 54 % of a photo with 1000 pixels are half of the 1080 that it has when all of it is seen.
    const photo = named(e.seq, 'Product.png');
    expect(photo).toMatchObject({ kind: 'image', assetId: 'ast_pro', fit: 'contain', transform: { scale: 0.5, rotation: 15 } });
    expect(photo.keyframes['transform.scale']!.map((k) => k.v)).toEqual([0.5, 1]);
    // The same footage in a smaller copy is as large as the original was.
    const small = withFiles({ ...interview, width: 1920, height: 1080 }, { ...product, width: 500, height: 500 });
    open(small, 'Launch.xml', PREMIERE);
    expect(named(small.seq, 'Interview one.mov')).toMatchObject({ fit: 'cover', transform: { scale: 1 } });
    const still = named(small.seq, 'Product.png');
    expect(fitSize(still.fit, { width: 500, height: 500 }, small.seq).width * still.transform.scale).toBeCloseTo(540);
  });

  it('keeps the pivot of a turned picture where it was', () => {
    const pivot = PREMIERE.replace(/(<value>15<\/value>[\s\S]*?<horiz>)0\.48(<\/horiz><vert>)-0\.27([\s\S]*?<horiz>)0(<\/horiz><vert>)0/, '$10$20$3-0.5$4-0.5');
    const e = withFiles(interview, product);
    open(e, 'Launch.xml', pivot);
    const { transform: t, fit } = named(e.seq, 'Product.png');
    const size = fitSize(fit, { width: 1000, height: 1000 }, e.seq).width;
    // The upper left corner of the photo lies in the middle of the frame.
    expect(t.anchorX).toBe(0);
    expect(t.x * e.seq.width - 0.5 * size).toBeCloseTo(0);
    expect(t.y * e.seq.height - 0.5 * size).toBeCloseTo(0);
  });

  it('puts a stand-in where a file is missing, which knows where the file was', () => {
    const e = withFiles(interview);
    const out = open(e, 'Launch.xml', PREMIERE);
    expect(out.media.map((m) => [m.name, m.missing])).toEqual([['Interview one.mov', false], ['Product.png', true], ['Music bed.wav', true]]);
    const [, photo, bed] = out.media.map((m) => e.project.assets[m.assetId]!);
    expect(photo).toMatchObject({ kind: 'image', status: 'offline', linkedPath: '/Volumes/Work Disk/Stills/Product.png', width: 1000, height: 1000, duration: 0 });
    expect(bed).toMatchObject({ kind: 'audio', status: 'offline', hasVideo: false, hasAudio: true });
    expect(bed!.duration).toBeCloseTo(5394 / exactFps(29.97));
    expect(photo!.error).toMatch(/has not been found yet/);
    expect(Object.values(e.project.bins)).toEqual([{ id: photo!.binId, name: 'Launch', parentId: null }]);
    expect(bed!.binId).toBe(photo!.binId);
    // Opened once more, the stand-ins are not taken for files, but nothing is there twice either.
    const again = open(e, 'Launch.xml', PREMIERE);
    expect(again.media.map((m) => [m.assetId, m.missing])).toEqual(out.media.map((m) => [m.assetId, m.missing]));
    expect(Object.keys(e.project.bins)).toHaveLength(1);
    expect(e.seq.name).toBe('Launch & learn 16x9 2');
  });

  it('takes the file that somebody chose, or none', () => {
    const e = withFiles(interview, product, { id: 'ast_other', kind: 'video', name: 'Another.mov', duration: 200, width: 1920, height: 1080, hasAudio: true });
    const out = open(e, 'Launch.xml', PREMIERE, { media: { 'file-1': 'ast_other', 'file-2': null } });
    expect(out.media.map((m) => [m.assetId === 'ast_other', m.missing])).toEqual([[true, false], [false, true], [false, true]]);
    expect(out.media[0]!.doubt).toBe('It is 100.1 s long there and 200 s here.');
    expect(saidBy(() => open(e, 'Launch.xml', PREMIERE, { media: { 'file-1': 'ast_none' } }))).toMatch(/ast_none/);
  });

  it('takes no sound for a picture, and leaves out the sound of a file that has none', () => {
    const e = withFiles({ ...interview, hasAudio: false }, { id: 'ast_bed', kind: 'audio', name: 'Bed.wav', duration: 300 });
    expect(saidBy(() => open(e, 'Launch.xml', PREMIERE, { media: { 'file-1': 'ast_bed' } }))).toBe('"Bed.wav" cannot stand in for "Interview one.mov".');
    const out = open(e, 'Launch.xml', PREMIERE);
    expect(places(e.seq).slice(2)).toEqual(['audio/music Audio 1: Music bed.wav 0-240']);
    expect(out.lost.map((l) => `${l.what}: ${l.now} ${l.count}`)).toContain('The sound of "interview ONE.MOV": left out, because the file here has none 2');
  });

  it('holds numbers where settings end', () => {
    const wild = PREMIERE.replace('<value>50</value>', '<value>1e300</value>').replace('<value>80</value>', '<value>-9e99</value>').replace('<horiz>0.48</horiz>', '<horiz>1e300</horiz>').replace('<when>107916</when><value>108</value>', '<when>1e300</when><value>-1e308</value>');
    const e = withFiles(interview, product);
    const out = open(e, 'Launch.xml', wild);
    expect(named(e.seq, 'Interview one.mov').transform.scale).toBe(20);
    expect(named(e.seq, 'Product.png')).toMatchObject({ opacity: 0, transform: { x: 2 } });
    expect(out.lost.find((l) => l.what.startsWith('A place, size'))).toMatchObject({ count: 2 });
    const numbers = JSON.stringify(e.seq);
    expect(numbers).not.toMatch(/null,"v"|"v":null|"t":null|"start":null/);
  });

  it('says when a file with the same name is another length', () => {
    const e = withFiles({ ...interview, duration: 20 });
    const out = open(e, 'Launch.xml', PREMIERE);
    expect(out.media[0]).toMatchObject({ assetId: 'ast_int', doubt: 'It is 100.1 s long there and 20 s here.' });
    expect(out.lost.map((l) => `${l.what}: ${l.count}`)).toContain('More of "interview ONE.MOV" than there is in the file here: 2');
  });

  it('takes the one that came last when several files could be it, and says so', () => {
    const [old, fresh] = [{ ...interview, id: 'ast_old', createdAt: 1 }, { ...interview, id: 'ast_new', createdAt: 2 }];
    for (const files of [[old, fresh], [fresh, old]]) expect(open(withFiles(...files), 'Launch.xml', PREMIERE).media[0]).toMatchObject({ assetId: 'ast_new', doubt: 'Several files here have this name. This is the one that came last.' });
    const [known] = open(withFiles({ ...old, startsAt: 3600 * 1.001 }, fresh), 'Launch.xml', PREMIERE).media;
    expect(known).toMatchObject({ assetId: 'ast_old' });
    expect(known!.doubt).toBeUndefined();
  });

  it('brings nested timelines along, and only the ones that are asked for', () => {
    const e = withFiles({ id: 'ast_a', kind: 'video', name: 'A001_C001.mov', duration: 100.1, width: 1920, height: 1080, hasAudio: true });
    const count = Object.keys(e.project.sequences).length;
    const out = open(e, 'r.xml', RESOLVE);
    expect(out.sequenceIds).toHaveLength(1);
    expect(Object.keys(e.project.sequences)).toHaveLength(count + 2);
    const inner = e.project.sequences[named(e.seq, 'Opener').sequenceId!]!;
    expect(inner).toMatchObject({ name: 'Opener', width: 1920 });
    // 800 pixels of a logo in its own size.
    expect(inner.tracks[0]!.clips[0]!.transform.scale * fitSize(inner.tracks[0]!.clips[0]!.fit, { width: 800, height: 400 }, inner).width).toBeCloseTo(800);
    expect(saidBy(() => open(e, 'r.xml', RESOLVE, { only: ['nothing'] }))).toBe('None of the timelines in this file was chosen.');
  });

  it('sets letters it does not have in ones that it has', () => {
    const e = new Editor();
    const out = open(e, 'final.fcpxml', FINALCUT);
    expect(named(e.seq, 'Learn it in a day').text!.style.font).toBe('Inter');
    expect(out.lost).toContainEqual({ what: 'Font "Helvetica Neue"', now: 'set in Inter. Add the font file to the library to use the original', count: 1, at: [{ name: 'Learn it in a day', second: 1 }] });
    expect(e.seq.tracks.filter((t) => t.kind === 'audio').map((t) => [t.name, t.role])).toEqual([['Voice', 'voice'], ['Music', 'music']]);
    expect(e.seq.tracks.filter((t) => t.kind === 'video').map((t) => t.role)).toEqual(['main', 'broll', 'overlay']);
    expect(checkSequence(e.seq, e.project)).toEqual([]);
  });

  it('finds the place in footage by its timecode', () => {
    const wide = { id: 'ast_w', kind: 'video' as const, name: 'Interview wide.mov', duration: 60, width: 1920, height: 1080, hasAudio: true };
    const known = withFiles({ ...wide, startsAt: 36000 - 0.036 }, { id: 'ast_c', kind: 'video', name: 'A002C001.mp4', duration: 300, width: 1080, height: 1920 });
    const out = open(known, 'cut.edl', EDL);
    expect(named(known.seq, 'Interview wide.mov').sourceIn).toBeCloseTo(frameSeconds(10 * 3600 + 10), 1);
    // The reel is what the other file is called.
    expect(named(known.seq, 'Product close.mov')).toMatchObject({ assetId: 'ast_c' });
    expect(named(known.seq, 'Product close.mov').sourceIn).toBeCloseTo(60.06, 1);
    expect(known.seq).toMatchObject({ width: 1080, height: 1920 });
    expect(out.lost.map((l) => `${l.what}: ${l.now}`)).toContain('The size of the frame, which the file does not name: 1080 × 1920, like most of the footage');
    // Without a timecode in the file it began at a full hour, or with what is needed first.
    const unknown = withFiles(wide);
    open(unknown, 'cut.edl', EDL);
    expect(named(unknown.seq, 'Interview wide.mov').sourceIn).toBeCloseTo(10, 1);
    const short = withFiles({ ...wide, duration: 6 });
    const said = open(short, 'cut.edl', EDL);
    expect(named(short.seq, 'Interview wide.mov').sourceIn).toBe(0);
    expect(said.lost.map((l) => l.what)).toContain('Where "Interview wide.mov" begins, which only its timecode says');
  });

  it('takes the shape of most of the footage when the file does not name one', () => {
    const e = withFiles({ id: 'ast_s', kind: 'video', name: 'shot 1.mxf', duration: 10, width: 1080, height: 1920 }, { id: 'ast_l', kind: 'video', name: 'left.mov', duration: 10, width: 1920, height: 1080 });
    open(e, 'story.otio', PLAIN_OTIO);
    expect(e.seq).toMatchObject({ name: 'Story', width: 1080, height: 1920, fps: 25 });
    expect(named(e.seq, 'shot 1').sourceIn).toBe(0);
    expect(named(e.seq, 'Split screen')).toMatchObject({ kind: 'sequence', fit: 'cover' });
  });

  it('brings a rate that no timeline has here to the nearest one', () => {
    const fast = PREMIERE.replaceAll('<timebase>24</timebase>', '<timebase>48</timebase>');
    const e = withFiles(interview, product);
    const out = open(e, 'Launch.xml', fast);
    expect(e.seq.fps).toBe(23.976);
    expect(places(e.seq)[0]).toBe('video/main Video 1: Interview one.mov 0-50, Interview one.mov 50-120');
    expect(e.seq).toMatchObject({ inPoint: 12, outPoint: 108 });
    expect(out.lost.map((l) => `${l.what}: ${l.now}`)).toContain('A timeline with 47.952 pictures a second: 23.976 a second, and every cut on the nearest of them');
  });

  it('refuses what it cannot read and leaves the project alone', () => {
    const e = new Editor();
    const before = e.project;
    expect(saidBy(() => open(e, 'notes.xml', '<notes/>'))).toBe('"notes.xml" holds no timeline that can be opened here.');
    expect(saidBy(() => open(e, 'cut.xml', PREMIERE.slice(0, 5000)))).toMatch(/^This file is damaged/);
    expect(e.project).toBe(before);
  });
});

/** Seconds that a timecode of drop frame, given in seconds, lies after ten o'clock. */
function frameSeconds(seconds: number): number {
  return seconds - 36000;
}

describe('putting files in the place of missing ones', () => {
  const add = (e: Editor, ...files: (Partial<Asset> & Pick<Asset, 'id' | 'kind' | 'name'>)[]): void => void (e.project = { ...e.project, assets: { ...e.project.assets, ...Object.fromEntries(files.map((f) => [f.id, makeAsset(f)])) } });
  const replace = (e: Editor, files: Record<string, string>) => e.run<{ replaced: number; clips: number; short: string[] }>('replace_missing', { files: Object.entries(files).map(([missing, assetId]) => ({ missing, assetId })) });
  const missingIn = (out: OpenedTimelines, name: string): string => out.media.find((m) => m.name === name && m.missing)!.assetId;

  it('lets the clips show them, with the same cuts, in one step', () => {
    const e = withFiles(product);
    const lost = missingIn(open(e, 'Launch.xml', PREMIERE), 'Interview one.mov');
    e.run('set_asset', { assetIds: [lost], label: 'red', tags: ['ana'], description: 'Ana speaks' });
    const before = clone(e.project);
    add(e, { ...interview, tags: ['raw'] });
    expect(replace(e, { [lost]: 'ast_int' })).toEqual({ replaced: 1, clips: 4, short: [] });
    expect(e.project.assets[lost]).toBeUndefined();
    expect(e.project.assets.ast_int).toMatchObject({ name: 'interview ONE.MOV', label: 'red', tags: ['raw'], description: 'Ana speaks' });
    const was = before.sequences[before.activeSequenceId]!;
    expect(e.seq.tracks.map((t) => t.clips.map((c) => ({ ...c, assetId: c.assetId === 'ast_int' ? lost : c.assetId })))).toEqual(was.tracks.map((t) => t.clips));
    expect(e.seq.tracks.flatMap((t) => t.clips).filter((c) => c.assetId === 'ast_int')).toHaveLength(4);
    expect(undo(e.project, e.history)!.project.sequences).toEqual(before.sequences);
  });

  it('finds the place by timecode once the file is there', () => {
    const files = withFiles();
    const out = open(files, 'reel.edl', EDL, { fps: 29.97 });
    const lost = out.media.find((m) => m.missing)!;
    const users = (e: Editor) => e.seq.tracks.flatMap((t) => t.clips).filter((c) => c.assetId === lost.assetId || c.assetId === 'ast_reel');
    const there = users(files).map((c) => c.sourceIn);
    const first = Math.min(...there);
    expect(first).toBeGreaterThan(3000);
    for (const [startsAt, begin] of [[Math.floor(first) - 5, Math.floor(first) - 5], [undefined, Math.floor(first / 3600) * 3600]] as const) {
      const e = new Editor();
      e.project = clone(files.project);
      add(e, { id: 'ast_reel', kind: 'video', name: lost.name, duration: 7200, width: 1920, height: 1080, fps: 29.97, hasAudio: true, ...(startsAt === undefined ? {} : { startsAt }) });
      replace(e, { [lost.assetId]: 'ast_reel' });
      users(e).forEach((c, i) => expect(c.sourceIn).toBeCloseTo(there[i]! - begin, 6));
    }
  });

  it('knows a copy that was cut down by where it begins', () => {
    const e = withFiles(product);
    const lost = missingIn(open(e, 'Launch.xml', PREMIERE), 'Interview one.mov');
    e.project = { ...e.project, assets: { ...e.project.assets, [lost]: { ...e.project.assets[lost]!, startsAt: 3600 } } };
    const there = named(e.seq, 'Interview one.mov').sourceIn;
    add(e, { ...interview, duration: 60, startsAt: 3602 });
    replace(e, { [lost]: 'ast_int' });
    expect(named(e.seq, 'Interview one.mov').sourceIn).toBeCloseTo(Math.max(0, there - 2), 6);
  });

  it('reaches everything that names the file, on locked tracks as well', () => {
    const e = withFiles({ id: 'ast_gone', kind: 'image', name: 'logo.png', status: 'offline', sizeBytes: 5000 }, { ...product, id: 'ast_new', role: 'logo' });
    e.run('set_brand', { colors: ['#ff0000'] });
    const card = e.run('add_card', { template: 'review', at: 0 }).clipId;
    e.project = clone(e.project);
    e.project.brand.logoAssetId = 'ast_gone';
    e.project.ad.product.imageAssetIds = ['ast_still', 'ast_gone'];
    e.project.voices = { ast_gone: [] };
    e.project.fixes = { 'ast_gone:3': 'Halden' };
    e.clip(card).card!.fields.picture = 'ast_gone';
    for (const track of e.seq.tracks) track.locked = true;
    replace(e, { ast_gone: 'ast_new' });
    const { brand, ad, voices, assets } = e.project;
    expect([brand.logoAssetId, ad.product.imageAssetIds, voices, e.clip(card).card!.fields.picture]).toEqual(['ast_new', ['ast_still', 'ast_new'], { ast_new: [] }, 'ast_new']);
    expect(assets).not.toHaveProperty('ast_gone');
    expect(JSON.stringify(e.project).match(/"ast_gone"/g)).toBeNull();
  });

  it('says what a shorter or silent file changes', () => {
    const e = withFiles(product);
    const lost = missingIn(open(e, 'Launch.xml', PREMIERE), 'Interview one.mov');
    add(e, { ...interview, duration: 0.5, hasAudio: false });
    expect(replace(e, { [lost]: 'ast_int' })).toMatchObject({ short: ['interview ONE.MOV'] });
    expect(e.lastNotes).toEqual(['"interview ONE.MOV" has no sound, so 2 clips that played it are gone.', expect.stringMatching(/shorter than .* its last picture stands still/)]);
    expect(e.seq.tracks.flatMap((t) => t.clips).filter((c) => c.assetId === 'ast_int').map((c) => c.kind)).toEqual(['video', 'video']);
    expect(checkSequence(e.seq, e.project)).toEqual([]);
  });

  it('takes no file away that is there, and none that cannot be used yet', () => {
    const e = withFiles({ id: 'ast_gone', kind: 'video', name: 'a.mov', status: 'offline' }, { id: 'ast_soon', kind: 'video', name: 'a.mov', status: 'processing' });
    expect(saidBy(() => replace(e, { ast_wide: 'ast_tall' }))).toBe('"wide.mp4" is not missing.');
    expect(saidBy(() => replace(e, { ast_gone: 'ast_soon' }))).toBe('"a.mov" is still being read.');
    expect(saidBy(() => replace(e, { ast_gone: 'ast_music' }))).toBe('"music.mp3" cannot take the place of "a.mov".');
  });
});

describe('stand-ins', () => {
  it('are shared by two timelines only when both count the same way in the file', () => {
    const e = withFiles();
    const [first] = open(e, 'reel.edl', EDL, { fps: 29.97 }).media;
    const again = open(e, 'reel.edl', EDL, { fps: 29.97 }).media;
    expect(again.map((m) => m.assetId)).toContain(first!.assetId);
    const e2 = withFiles({ id: 'ast_bare', kind: 'video', name: first!.name, status: 'offline', hasAudio: true });
    expect(open(e2, 'reel.edl', EDL, { fps: 29.97 }).media.map((m) => m.assetId)).not.toContain('ast_bare');
  });
});
