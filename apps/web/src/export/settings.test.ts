import { adNamed, clipEnd, footprintOf, sequenceDuration, timelineFormat, writeTimeline } from '@cutroom/core';
import { PLATFORMS } from '@cutroom/core/marketing';
import { describe, expect, it } from 'vitest';
import { Film } from '../review/testing';
import { PRESETS, presetOf, printLimits, shapeFor } from './presets';
import { DEFAULTS, FORMATS, besideOf, cuesOf, estimate, fileName, fileNames, filesFrom, fits, formatOf, hasOwnWords, hasSound, hasVersion, mixFor, nextVersion, partsOf, planOf, sizeOf, stretchOf, toFile, unavailable, type ExportSettings } from './settings';

const film = () => Film.finished('clip');
const plan = (f: Film, extra: Partial<ExportSettings> = {}) => planOf(f.project, f.seq.id, 'Test', { ...DEFAULTS, ...extra });
const request = (f: Film, extra: Partial<ExportSettings> = {}) => plan(f, extra).request;

describe('size', () => {
  it('keeps the shape and gives even sides', () => {
    expect(sizeOf({ width: 1080, height: 1920 }, null)).toEqual({ width: 1080, height: 1920 });
    expect(sizeOf({ width: 1080, height: 1920 }, 720)).toEqual({ width: 720, height: 1280 });
    expect(sizeOf({ width: 1920, height: 1080 }, 540)).toEqual({ width: 960, height: 540 });
    expect(sizeOf({ width: 1080, height: 1350 }, 540)).toEqual({ width: 540, height: 676 });
    expect(sizeOf({ width: 1001, height: 777 }, null)).toEqual({ width: 1002, height: 778 });
  });

  it('knows what is too large to export', () => {
    expect(fits({ width: 1080, height: 1920 }, 2160)).toBe(true);
    expect(fits({ width: 4320, height: 1080 }, 2160)).toBe(false);
  });
});

describe('what the server is asked for', () => {
  it('a video for posting', () => {
    const f = film();
    expect(request(f)).toEqual({
      sequenceId: f.seq.id, name: 'Test', format: 'mp4', codec: 'h264', quality: 'high', width: 1080, height: 1920, fps: [30, 1], frames: sequenceDuration(f.seq), hasAudio: true, transport: 'nv12',
      footprint: footprintOf(f.seq),
    });
  });

  it('the cut that goes into the file, for notes on it, and none where there is nothing to watch', () => {
    const f = film();
    f.run('set_range', { in: 4, out: 9 });
    expect(request(f, { range: 'marked' }).footprint).toMatchObject({ fps: 30, from: 120, to: 270 });
    // The rate and the captions of the file are other ones. The cut is that of the timeline.
    expect(request(f, { range: 'marked', fps: 60, captions: 'none' }).footprint).toEqual(request(f, { range: 'marked' }).footprint);
    expect(request(f, { format: 'mp3' })).not.toHaveProperty('footprint');
  });

  it('its chapters, counted from the start of the file, where the format has a place for them', () => {
    const f = film();
    expect(request(f)).not.toHaveProperty('chapters');
    f.run('add_marker', { at: 2, name: 'Eleven pounds', kind: 'chapter' });
    f.run('add_marker', { at: 6, name: 'The lease', kind: 'chapter' });
    // What comes before the first one is too short for a chapter of its own.
    expect(request(f).chapters).toEqual([{ start: 0, title: 'Eleven pounds' }, { start: 6, title: 'The lease' }]);
    f.run('set_range', { in: 4, out: 9 });
    // Another frame rate for the file changes no time.
    for (const wish of [{}, { fps: 60 }, { format: 'mp3' }] as const) expect(request(f, { ...wish, range: 'marked' }).chapters).toEqual([{ start: 0, title: 'Eleven pounds' }, { start: 2, title: 'The lease' }]);
    for (const format of ['gif', 'wav', 'png'] as const) expect(request(f, { format })).not.toHaveProperty('chapters');
  });

  it('a stretch', () => {
    const f = film();
    f.run('set_range', { in: 4, out: 9 });
    expect(request(f, { range: 'marked' }).frames).toBe(150);
    expect(request(f).frames).toBeGreaterThan(400);
  });

  it('marks outside of the video never make an empty export', () => {
    const f = film();
    f.run('set_range', { in: 500, out: 600 });
    expect(stretchOf(f.seq, 'marked')).toEqual({ from: sequenceDuration(f.seq) - 1, to: sequenceDuration(f.seq) });
  });

  it('a GIF of every third frame, without sound', () => {
    const f = film();
    f.run('set_range', { in: 0, out: 1.4 });
    expect(request(f, { format: 'gif', every: 3, range: 'marked', captions: 'both' })).toMatchObject({ format: 'gif', fps: [30, 3], frames: 14, hasAudio: false });
  });

  it('the cover beside a video, unless its moment was cut out', () => {
    const f = film();
    expect(request(f)).not.toHaveProperty('cover');
    f.run('set_cover', { at: 3, title: 'Look' });
    expect(request(f, { range: 'marked', fps: 60, captions: 'none' }).cover).toBe(true);
    for (const format of ['gif', 'mp3', 'jpg'] as const) expect(request(f, { format })).not.toHaveProperty('cover');
    f.run('delete_ranges', { ranges: [{ start: 2, end: 4 }] });
    expect(request(f)).not.toHaveProperty('cover');
  });

  it('a note about AI only when AI made something, and only where the file has a place for it', () => {
    const made = (provider: string, capability: string, sourceAssetIds: string[] = []) => ({ ai: { provider, model: 'm', capability, sourceAssetIds } });
    const note = (f: Film, extra: Partial<ExportSettings> = {}) => request(f, extra).madeWithAi;
    expect(note(film())).toBeUndefined();
    const some = film().asset('talk', made('heygen', 'avatar'));
    expect(note(some)).toBe('part');
    expect(note(some, { aiNote: false })).toBeUndefined();
    expect(['mp4', 'hevc', 'prores', 'jpg', 'png'].map((format) => note(some, { format: format as 'mp4' }))).toEqual(['part', 'part', 'part', 'all', 'all']);
    expect(['webm', 'gif', 'mp3', 'wav', 'srt'].map((format) => note(some, { format: format as 'mp4' }))).toEqual(Array(5).fill(undefined));
    expect(note(some.asset('music', made('elevenlabs', 'music')))).toBe('all');
    // Cleaning, cutting out and the free sounds of this computer make nothing up. What is cut out of an AI picture was still made by it.
    expect(note(film().asset('talk', made('elevenlabs', 'clean-voice')).asset('music', made('local', 'music')))).toBeUndefined();
    expect(note(film().asset('talk', made('local', 'remove-video-background', ['broll'])).asset('broll', made('fal', 'text-to-video')))).toBe('part');
    // Only what is in the stretch counts.
    const late = film();
    late.run('add_clip', { assetId: 'still', at: 10, duration: 2, role: 'overlay' });
    late.asset('still', made('fal', 'text-to-image')).run('set_range', { in: 0, out: 5 });
    expect([note(late), note(late, { range: 'marked' }), note(late, { format: 'jpg', at: 11 }), note(late, { format: 'jpg', at: 1 })]).toEqual(['part', undefined, 'part', undefined]);
  });

  it('a see-through background only where the format can hold it', () => {
    expect(request(film(), { format: 'prores', clear: true }).transport).toBe('rgba');
    expect(request(film(), { format: 'mp4', clear: true }).transport).toBe('nv12');
  });

  it('no sound when nothing makes any, also not inside', () => {
    const f = new Film('clip');
    f.run('add_clip', { assetId: 'still', at: 0, duration: 3, role: 'main' });
    expect(hasSound(f.project, f.seq)).toBe(false);
    f.run('add_clip', { assetId: 'broll', at: 0, duration: 3, role: 'broll' });
    expect(hasSound(f.project, f.seq)).toBe(true);
    f.run('nest_clips', { clipIds: f.track('broll').clips.map((c) => c.id) });
    expect(hasSound(f.project, f.seq)).toBe(true);
  });
});

describe('separate sound files', () => {
  const { settings } = presetOf('stems');

  it('one for every kind of sound there is, all equally long', () => {
    const f = film();
    const parts = partsOf(f.project, f.seq, 'Ad', settings);
    expect(parts.map((p) => p.name)).toEqual(['Ad voice', 'Ad music']);
    expect(parts.map((p) => mixFor(p.settings))).toEqual([{ only: 'voice' }, { only: 'music' }]);
    expect(new Set(parts.map((p) => planOf(f.project, f.seq.id, p.name, p.settings).request.frames)).size).toBe(1);
    f.run('add_clip', { assetId: 'broll', at: 1, duration: 3, role: 'broll' });
    expect(partsOf(f.project, f.seq, 'Ad', settings).map((p) => p.settings.sound)).toEqual(['voice', 'music', 'effects']);
    f.run('set_track', { trackId: f.track('music').id, muted: true });
    expect(partsOf(f.project, f.seq, 'Ad', settings).map((p) => p.settings.sound)).toEqual(['voice', 'effects']);
  });

  it('anything else stays one file, with the whole mix', () => {
    const f = film();
    for (const extra of [{}, { format: 'mp3' as const }, { format: 'mp4' as const, sound: 'apart' as const }]) {
      const parts = partsOf(f.project, f.seq, 'Ad', { ...DEFAULTS, ...extra });
      expect(parts.map((p) => p.name)).toEqual(['Ad']);
      expect(mixFor(parts[0]!.settings)).not.toHaveProperty('only');
    }
  });

  it('packed sound gets more room above its peaks than sound without loss', () => {
    const ceiling = (format: ExportSettings['format']) => mixFor({ sound: 'all', format }).ceiling;
    expect(['mp4', 'hevc', 'webm', 'mp3'].map((format) => ceiling(format as 'mp4'))).toEqual(Array(4).fill(-2.5));
    expect([ceiling('prores'), ceiling('wav')]).toEqual([undefined, undefined]);
  });
});

describe('an episode of a podcast', () => {
  const podcast = presetOf('podcast').settings;

  it('says in the file what it is, and brings the cover of the show along', () => {
    const f = film();
    f.run('set_brand', { name: 'Halden' });
    expect(request(f, podcast)).toMatchObject({ format: 'mp3', quality: 'standard', width: 0, height: 0, notes: { title: f.seq.name, show: 'Halden', by: 'Halden' } });
    expect(request(f, podcast)).not.toHaveProperty('cover');
    const picture = Object.values(f.project.assets).find((a) => a.kind === 'image')!;
    f.run('set_brand', { show: { name: 'Night Shift', artAssetId: picture.id } });
    f.run('set_sequence', { episode: { number: 12 }, posts: { podcast: { title: 'Nine people', text: 'Ruth on baking.' } } });
    expect(request(f, podcast)).toMatchObject({ cover: true, notes: { title: 'Nine people', show: 'Night Shift', by: 'Halden', number: 12, about: 'Ruth on baking.' } });
  });

  it('only as an MP3 of the whole mix', () => {
    const f = film();
    for (const wish of [{ format: 'wav' }, { format: 'mp4' }, { episode: false }] as const) expect(request(f, { ...podcast, ...wish })).not.toHaveProperty('notes');
    for (const part of partsOf(f.project, f.seq, 'Test', { ...podcast, sound: 'apart' })) expect(request(f, part.settings)).not.toHaveProperty('notes');
  });

  it('is as loud as podcast apps ask for, and the timeline keeps its own loudness', () => {
    const f = film();
    const { project } = plan(f, podcast);
    expect(project.sequences[f.seq.id]!.loudness).toBe(-16);
    expect(f.seq.loudness).toBe(-14);
    expect(plan(f, { ...podcast, loudness: null, captions: 'none' }).project.sequences[f.seq.id]!.loudness).toBe(-14);
    expect(plan(f, { ...podcast, captions: 'none' }).project.sequences[f.seq.id]!.loudness).toBe(-16);
    // Only sound files offer this, so a choice made there says nothing about a video.
    expect(plan(f, { loudness: -23 }).project.sequences[f.seq.id]!.loudness).toBe(-14);
  });
});

describe('the project as it goes into the file', () => {
  const captions = (f: Film, extra: Partial<ExportSettings>) => plan(f, extra).project.sequences[f.seq.id]!.tracks.flatMap((t) => t.clips).filter((c) => c.caption && c.enabled).length;

  it('leaves captions out of the picture, and the project alone', () => {
    const f = film();
    const before = JSON.stringify(f.project);
    expect(captions(f, { captions: 'file' })).toBe(0);
    expect(captions(f, { captions: 'none' })).toBe(0);
    expect(captions(f, {})).toBeGreaterThan(5);
    // Nothing lies beside a picture that moves in an email, so the captions stay in it.
    expect(captions(f, { captions: 'file', format: 'gif' })).toBeGreaterThan(5);
    expect(JSON.stringify(f.project)).toBe(before);
  });

  it('changes the frame rate and keeps the timing', () => {
    const f = film();
    const seconds = clipEnd(f.track('main').clips.at(-1)!) / 30;
    const changed = request(f, { fps: 23.976 });
    expect(changed.fps).toEqual([24000, 1001]);
    expect((changed.frames * 1001) / 24000).toBeCloseTo(seconds, 1);
  });
});

describe('file names', () => {
  const name = (pattern: string, index = 1, count = 1) => {
    const f = film();
    f.run('set_sequence', { name: 'Hook 3: "price?" 9:16' });
    return fileName(pattern, { project: f.project, seq: f.seq, settings: { ...DEFAULTS, side: 720 }, index, count, now: new Date(2026, 5, 9) });
  };

  it('fills in the parts and leaves out what no disk takes', () => {
    expect(name('{sequence}')).toBe('Hook 3 - price 9x16');
    expect(name('{number}_{shape}_{size}_{date}', 3, 12)).toBe('03_9x16_720x1280_2026-06-09');
    expect(name('{project} {nonsense}')).toBe('Test {nonsense}');
    expect(name(' ../ ')).toBe('Untitled');
    expect(name('Before/after | 10:30 11:15')).toBe('Before-after - 10-30 11-15');
  });

  it('follow a scheme: the shape once, and nothing in it that takes a part of it to pieces', () => {
    const f = film();
    const facts = { project: f.project, settings: DEFAULTS, now: new Date(2026, 5, 9) };
    const seq = (called: string, width: number, height: number) => ({ ...f.seq, id: called, name: called, width, height });
    const client = [seq('A', 1080, 1920), seq('B 4:5', 1080, 1350), seq('C_4x5', 1080, 1350), seq('D Original', 1080, 1080), seq('D · Orange (1:1)', 1080, 1080)];
    expect(fileNames('BRSK_JAN_{sequence}_{shape}_v1', client, facts)).toEqual(['BRSK_JAN_A_9x16_v1', 'BRSK_JAN_B_4x5_v1', 'BRSK_JAN_C_4x5_v1', 'BRSK_JAN_D-Original_1x1_v1', 'BRSK_JAN_D-Orange_1x1_v1']);
    // The shape stays where the pattern does not say it, or where nothing else is left of the name.
    expect(fileNames('BRSK_JAN_{sequence}_v1', client.slice(1, 3), facts)).toEqual(['BRSK_JAN_B-4x5_v1', 'BRSK_JAN_C_4x5_v1']);
    expect(fileNames('{sequence}_{shape}', [seq('9:16', 1080, 1920)], facts)).toEqual(['9x16_9x16']);
    // What tells two apart is joined on like the rest.
    const flavours = ['D · Original', 'D · Orange', 'D · Blood orange'].map((called) => seq(called, 1080, 1080));
    expect(fileNames('BRSK_JAN_{shape}', flavours, facts)).toEqual(['BRSK_JAN_1x1_Original', 'BRSK_JAN_1x1_Orange', 'BRSK_JAN_1x1_Blood-orange']);
    expect(fileNames('BRSK_JAN_{shape}', [flavours[0]!, flavours[0]!], facts)).toEqual(['BRSK_JAN_1x1', 'BRSK_JAN_1x1_2']);
    // Words with one sign behind them are no scheme.
    expect(fileNames('{sequence}_v2', client.slice(3, 4), facts)).toEqual(['D Original_v2']);
  });

  it('count their version up when files with these names are there already', () => {
    const f = film();
    const facts = { project: f.project, settings: DEFAULTS, now: new Date(2026, 5, 9) };
    const seq = (called: string) => ({ ...f.seq, id: called, name: called });
    const next = (pattern: string, there: string[], called = ['A', 'B']) => nextVersion(pattern, (p) => filesFrom(p, called.map(seq), facts), new Set(there.map((name) => `${name.toLowerCase()}.mp4`)));
    expect(next('BRSK_JAN_{sequence}_v1', [])).toBeNull();
    expect(next('BRSK_JAN_{sequence}_v1', ['BRSK_JAN_C_v1'])).toBeNull();
    // One of them is enough, so that a round has one number. What was counted up by hand before is passed over.
    expect(next('BRSK_JAN_{sequence}_v1', ['BRSK_JAN_B_v1'])).toEqual({ pattern: 'BRSK_JAN_{sequence}_v2', version: 'v2' });
    expect(next('BRSK_JAN_{sequence}_v1', ['BRSK_JAN_B_v1', 'BRSK_JAN_A_v2'])).toMatchObject({ version: 'v3' });
    expect(next('{sequence} V09 final', ['a v09 final'])).toEqual({ pattern: '{sequence} V10 final', version: 'V10' });
    // Without one the second round is the second version. A word that only begins with a v is none.
    expect(next('BRSK_{sequence}', ['BRSK_A'])).toEqual({ pattern: 'BRSK_{sequence}_v2', version: 'v2' });
    expect(next('{sequence}_v2go', ['A_v2go'])).toEqual({ pattern: '{sequence}_v2go_v2', version: 'v2' });
    // Versions in the names of the videos cannot be counted up here, and names from which the version drops out have no end.
    expect(next('{sequence}', ['Ad_v1'], ['Ad_v1', 'Ad_v2'])).toBeNull();
    expect(next('{angle}_v1', ['A'])).toBeNull();
    expect([hasVersion('Ad_v1'), hasVersion('Ad v12.mp4'), hasVersion('Ad_vs2'), hasVersion('dev3')]).toEqual([true, true, false, false]);
  });

  it('belong to one client when they have words of their own', () => {
    expect(['BRSK_JAN_{sequence}_v1', '{sequence} v2', 'Q1_{shape}'].map(hasOwnWords)).toEqual([true, true, true]);
    expect(['{sequence}', '{date}_{sequence}_{shape}', '{project} - {sequence}'].map(hasOwnWords)).toEqual([false, false, false]);
  });

  it('drops what a video does not have, with the sign in front of it', () => {
    expect(name('{date}_{number}_{shape}')).toBe('2026-06-09_1_9x16');
    // The hook and the angle say nothing about a video that is no ad.
    expect(name('{angle}_{hook}_{shape}')).toBe('Hook 3 - price 9x16');
    expect(name('{sequence} {hook}')).toBe('Hook 3 - price 9x16');
  });
});

describe('file names of ads', () => {
  const f = new Film();
  f.run('set_product', { name: 'Halden pan' });
  const { angles } = f.run('add_angles', { angles: [{ patternId: 'x', title: 'Why does it stick?', premise: '' }] }) as { angles: { id: string }[] };
  const { scriptId } = f.run('add_script', { title: 'PAS', angleId: angles[0]!.id, beats: [{ role: 'hook', vo: 'Stop.', seconds: 2 }, { role: 'demo', overlay: 'Only {price}', seconds: 3 }] }) as { scriptId: string };
  const { hooks } = f.run('add_hooks', { hooks: [{ verbal: 'Your pan is lying to you.' }, { verbal: 'Which one of these four pans would you cook an egg in, honestly, if nobody was looking?' }] }) as { hooks: { id: string }[] };
  const made = (output: Record<string, unknown>) => (output as { sequences: { sequenceId: string }[] }).sequences.map((s) => s.sequenceId);
  const build = (hookIds: string[]) => made(f.run('build_ads', { scriptIds: [scriptId], hookIds, aspects: ['9:16', '1:1'] }));
  const ads = build(hooks.map((h) => h.id));
  const names = (pattern: string, ids = ads) => fileNames(pattern, ids.map((id) => f.project.sequences[id]!), { project: f.project, settings: DEFAULTS, now: new Date(2026, 5, 9) });

  it('say the product, the angle, the hook and the shape', () => {
    expect(names('{sequence}')).toEqual(['H1 · 9x16', 'H1 · 1x1', 'H2 · 9x16', 'H2 · 1x1'].map((end) => `Halden pan · Why does it stick · ${end}`));
    expect(names('{angle}_{hook}_{shape}_{date}')[2]).toBe('Why-does-it-stick_H2_9x16_2026-06-09');
    expect(names('{hook} {line}_{shape}').filter((n) => n.endsWith('9x16'))).toEqual(['H1 Your pan is lying to you_9x16', 'H2 Which one of these four pans would you cook an egg in_9x16']);
    expect(names('{script} {hook}', build([]))).toEqual(['PAS H0 9x16', 'PAS H0 1x1']);
  });

  it('are found again in the table of an ad account', () => {
    for (const pattern of ['{sequence}', '{angle}_{hook}_{shape}_{date}']) names(pattern).forEach((name, i) => expect(adNamed(f.project, `${name}.mp4`)).toBe(ads[i]));
  });

  it('differ, and by what makes the ads different', () => {
    expect(names('Launch')).toEqual(['Launch H1 · 9x16', 'Launch H1 · 1x1', 'Launch H2 · 9x16', 'Launch H2 · 1x1']);
    expect(names('{angle} {shape}')).toEqual(['Why does it stick 9x16 H1', 'Why does it stick 1x1 H1', 'Why does it stick 9x16 H2', 'Why does it stick 1x1 H2']);
    const rows = made(f.run('fill_table', { sequenceId: ads[0]!, rows: [{ price: '$59' }, { price: '$79' }] }));
    expect(names('{hook} {shape}', rows)).toEqual(['H1 9x16 $59', 'H1 9x16 $79']);
    for (const id of rows) f.run('set_sequence', { sequenceId: id, name: 'Same' });
    expect(names('{sequence}', rows)).toEqual(['Same', 'Same 2']);
  });

  it('keep the end when they are too long, because that is where they differ', () => {
    ads.forEach((id, i) => f.run('set_sequence', { sequenceId: id, name: `${'Сковорода из углеродистой стали '.repeat(3)}· ${'Почему всё пригорает '.repeat(3)}· H${i + 1} · 9:16` }));
    const long = names('{sequence}');
    expect(long[1]).toMatch(/^Сковорода .* · Почему .* · H2 · 9x16$/);
    expect(Math.max(...long.map((n) => new TextEncoder().encode(n).length))).toBeLessThanOrEqual(150);
    expect(new Set(long).size).toBe(4);
  });
});

describe('captions as files', () => {
  const beside = (f: Film, extra: Partial<ExportSettings> = {}) => besideOf(f.project, f.seq, { ...DEFAULTS, captions: 'file', ...extra }, f.transcripts);

  it('go beside a video when they are asked for, in whole lines', () => {
    const f = film();
    expect(beside(f)).toMatch(/^1\n00:00:00,050 --> 00:00:03,170\nMy pan used to burn every single egg\.\n\n2\n/);
    expect(beside(f)).toContain('It weighs half as much\nand heats up in a minute.');
    expect(beside(f, { captions: 'both' })).toBe(beside(f));
    for (const extra of [{ captions: 'picture' }, { captions: 'none' }, { format: 'gif' }, { format: 'mp3' }, { format: 'jpg' }] as const) expect(beside(f, extra)).toBeNull();
  });

  it('are there without captions on the timeline as well, and not where nobody speaks', () => {
    const f = film();
    const before = beside(f);
    f.run('delete_clips', { clipIds: f.track('captions').clips.map((c) => c.id) });
    expect(beside(f)).toBe(before);
    f.run('set_track', { trackId: f.track('main').id, muted: true });
    expect(beside(f)).toBeNull();
  });

  it('count from the beginning of a stretch', () => {
    const f = film();
    f.run('set_range', { in: 4, out: 9 });
    const cues = cuesOf(f.project, f.seq, f.transcripts, stretchOf(f.seq, 'marked'));
    expect(cues[0]!.start).toBeLessThan(0.5);
    expect(cues.at(-1)!.end).toBeLessThanOrEqual(5);
    expect(beside(f, { range: 'marked' })).toBe(toFile(cues));
  });

  it('hide a bleeped word', () => {
    const f = film();
    const written = () => beside(f)!.split('\n')[2]!.split(' ')[1];
    f.run('bleep_words', { also: ['pan'] });
    f.run('set_bleep', { mask: 'stars' });
    expect(written()).toBe('***');
    f.run('set_bleep', { on: false });
    expect(written()).toBe('pan');
  });

  it('are plain text without lines of a fixed length, with a paragraph where somebody pauses or another one speaks', () => {
    const cues = [{ start: 0, end: 1, text: 'One two' }, { start: 1.1, end: 2, text: 'three\nand a half.' }, { start: 4, end: 5, text: 'Four' }];
    expect(toFile(cues, 'txt')).toBe('One two three and a half.\n\nFour\n');
    expect(toFile(cues, 'vtt')).toMatch(/^WEBVTT/);
    const talk = [{ start: 0, end: 1, text: 'How did it', speaker: 'Maya' }, { start: 1.1, end: 2, text: '- start?\n- With bread.' }, { start: 2.1, end: 3, text: 'A lot of it.', speaker: 'Tom' }, { start: 3.1, end: 4, text: 'Really?', speaker: 'Maya' }];
    expect(toFile(talk, 'txt')).toBe('How did it start?\n\nWith bread.\n\nA lot of it.\n\nReally?\n');
  });
});

describe('what to expect', () => {
  const megabytes = (settings: Partial<ExportSettings>) => estimate(plan(film(), settings), { ...DEFAULTS, ...settings })!.bytes / 1e6;

  it('is in the right region', () => {
    // 16 seconds of 1080 x 1920.
    expect(megabytes({})).toBeGreaterThan(10);
    expect(megabytes({})).toBeLessThan(30);
    expect(megabytes({ quality: 'draft', side: 540 })).toBeLessThan(2);
    expect(megabytes({ format: 'prores' })).toBeGreaterThan(300);
    expect(megabytes({ format: 'wav' })).toBeCloseTo(4.7, 0);
  });

  it('learns from what came out before', () => {
    const settings = DEFAULTS;
    const plain = estimate(plan(film()), settings)!;
    const learned = estimate(plan(film()), settings, { size: 0.5, pace: 450 })!;
    expect(learned.bytes).toBeCloseTo(plain.bytes / 2);
    expect(learned.seconds!).toBeCloseTo(plain.seconds! / 10);
  });
});

describe('presets', () => {
  it('only use what a format can do', () => {
    for (const { settings } of PRESETS) {
      const format = formatOf(settings.format);
      expect(settings.clear && !format.clear).toBe(false);
    }
    expect(new Set(PRESETS.map((p) => p.id)).size).toBe(PRESETS.length);
    expect(presetOf('gone').id).toBe('post');
  });

  it('say which platform the check goes by', () => {
    const known = PLATFORMS.map((p) => p.id);
    expect(PRESETS.filter((p) => p.runsOn && !known.includes(p.runsOn)).map((p) => p.id)).toEqual([]);
    expect(Object.fromEntries(PRESETS.filter((p) => p.group === 'platform').map((p) => [p.id, p.runsOn ?? null]))).toEqual({
      tiktok: 'tiktok', reels: 'instagram', shorts: 'youtube', meta: 'meta', youtube: 'youtube', linkedin: 'linkedin', x: null, snapchat: 'snapchat', pinterest: 'pinterest',
    });
    expect(presetOf('post').runsOn).toBeUndefined();
  });

  it('know the limits of the platforms', () => {
    expect(printLimits(presetOf('tiktok').limits!)).toBe('9:16, up to 10:00, up to 500 MB');
    expect(printLimits(presetOf('linkedin').limits!)).toBe('4:5, 1:1 or 16:9, up to 30:00, up to 500 MB');
    expect(printLimits(presetOf('x').limits!)).toBe('any shape, up to 2:20, up to 512 MB');
    expect(printLimits(presetOf('youtube').limits!)).toBe('16:9, up to 12 hours, up to 256 GB');
    // Theirs is 241 minutes.
    expect(printLimits(presetOf('meta').limits!)).toContain('up to 4 hours,');
  });

  it('offer the nearest shape a platform takes', () => {
    expect(shapeFor({ width: 1080, height: 1920 }, presetOf('linkedin').limits!)).toBe('4:5');
    expect(shapeFor({ width: 1920, height: 1080 }, presetOf('tiktok').limits!)).toBe('9:16');
    expect(shapeFor({ width: 1080, height: 1920 }, presetOf('tiktok').limits!)).toBeNull();
    expect(shapeFor({ width: 1080, height: 1920 }, presetOf('x').limits!)).toBeNull();
  });
});

describe('ffmpeg', () => {
  it('lets the browser encode when it cannot', () => {
    const f = film();
    expect(planOf(f.project, f.seq.id, 'Test', DEFAULTS, ['aac']).request.transport).toBe('h264');
    expect(planOf(f.project, f.seq.id, 'Test', { ...DEFAULTS, format: 'hevc' }, ['libx265']).request.transport).toBe('nv12');
    // Over the internet uncompressed frames would take forever.
    expect(planOf(f.project, f.seq.id, 'Test', DEFAULTS, ['libx264'], true).request.transport).toBe('h264');
    expect(FORMATS.filter((format) => unavailable(format, { version: '7', encoders: (format.encoders ?? []).flat() }, true)).map((format) => format.id)).toEqual(['hevc', 'prores', 'webm', 'gif']);
  });

  const why = (id: string, encoders: string[] | null) => unavailable(FORMATS.find((f) => f.id === id)!, encoders && { version: '7', encoders });

  it('says what cannot be written here', () => {
    expect(why('mp4', null)).toContain('ffmpeg');
    expect(why('mp4', ['aac'])).toBeNull();
    expect(why('hevc', ['libx264'])).toContain('full build');
    expect(why('mp3', ['libshine'])).toBeNull();
    expect(why('webm', ['libvpx-vp9'])).not.toBeNull();
    // These need nothing but this window.
    for (const id of ['wav', 'jpg', 'png', 'srt', 'xml', 'fcpxml', 'otio', 'edl']) expect(why(id, null)).toBeNull();
  });
});

describe('a timeline for another program', () => {
  it('gets the ending by which this and other programs know it', () => {
    const f = film();
    const ways = FORMATS.filter(({ part }) => part === 'edit');
    expect(ways.map(({ timeline }) => timeline)).toEqual(['xmeml', 'fcpxml', 'otio', 'edl']);
    for (const { ext, timeline } of ways) expect(timelineFormat(`cut.${ext}`, writeTimeline(timeline!, f.project, f.seq, ({ name }) => `file://localhost/${name}`).text)).toBe(timeline);
  });
});
