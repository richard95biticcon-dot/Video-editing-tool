import { describe, expect, it } from 'vitest';
import { makeAsset, makeProject } from './defaults';
import type { Asset, FaceBox, Project } from './types';
import { listenerFirst, saidDuring, tellingParts, whoIsIn, whoIsWho, type Pointed } from './who';

const EVERY = 0.2;
type Place = [x: number, y: number, w: number, h: number];

/** The usual ways to film two people who sit at a table: her on the left, him on the right. */
const WIDE: Place[] = [[0.29, 0.52, 0.09, 0.16], [0.69, 0.52, 0.09, 0.16]];
const HER: Place[] = [[0.43, 0.55, 0.16, 0.29]];
const HIM: Place[] = [[0.59, 0.54, 0.16, 0.29]];

interface Shot {
  to: number;
  faces: Place[];
  /** Whose words are heard, by seconds from the start of the shot. */
  says: [name: string, seconds: number][];
  /** Whose mouth moves with which voice, by the place in `faces`. */
  mouths?: Record<string, number>;
}

/** A recording cut from these shots, with a word every half second. People move a little, the way they do. */
function film(shots: Shot[]) {
  const samples: FaceBox[][] = [];
  const words: { start: number; end: number; speaker: string }[] = [];
  shots.forEach(({ to, faces, says, mouths }, s) => {
    const from = shots[s - 1]?.to ?? 0;
    let at = from;
    for (const [speaker, seconds] of says) {
      for (let t = at; t < at + seconds - 0.01; t += 0.5) words.push({ start: t, end: t + 0.4, speaker });
      at += seconds;
    }
    for (let i = samples.length; i * EVERY < to; i++) {
      const voice = words.find((w) => i * EVERY >= w.start && i * EVERY <= w.end)?.speaker ?? '';
      samples.push(faces.map(([x, y, w, h], f) => ({ x: x + 0.01 * Math.sin(i + f), y, w, h, ...(mouths ? { talk: mouths[voice] === f ? 0.12 : 0.02 } : {}) })));
    }
  });
  return { asset: { duration: shots.at(-1)!.to, scenes: shots.slice(0, -1).map((s) => s.to), faces: { interval: EVERY, samples } }, words };
}

/** Everybody as "name (how it is known)", angle by angle. */
const seen = (shots: Shot[], pointed: Pointed[] = []) => {
  const { asset, words } = film(shots);
  return whoIsWho(asset, words, pointed).angles.map((a) => a.people.map((p) => (p.by ? `${p.name} (${p.by})` : '?')).join(' + '));
};

const TALK: Shot[] = [
  { to: 10, faces: WIDE, says: [['Maya', 3], ['Tom', 7]] }, { to: 20, faces: HIM, says: [['Tom', 9], ['Maya', 1]] }, { to: 26, faces: HER, says: [['Maya', 5], ['Tom', 1]] },
  { to: 40, faces: HIM, says: [['Tom', 14]] }, { to: 50, faces: WIDE, says: [['Tom', 5], ['Maya', 5]] }, { to: 56, faces: HER, says: [['Maya', 6]] },
];

describe('whose face it is', () => {
  it('is known from the pictures in which somebody is alone, and likely in the wide one', () => {
    expect(seen(TALK)).toEqual(['Maya (guess) + Tom (guess)', 'Tom (heard)', 'Maya (heard)']);
    const { asset, words } = film(TALK);
    const { angles, names } = whoIsWho(asset, words);
    expect(angles.map((a) => a.shots.map((s) => s.start))).toEqual([[0, 40], [10, 26], [20, 50]]);
    expect([names(5), names(75), names(110), names(290)]).toEqual([['Maya', 'Tom'], ['Tom'], ['Maya'], []]);
    // The look at a change of camera belongs to the shot after it.
    expect([names(49), names(50)]).toEqual([['Maya', 'Tom'], ['Tom']]);
  });

  it('is what somebody says by pointing at one face, for all that is filmed like it', () => {
    const point = { name: 'Tom', t: 45, x: 0.3, y: 0.5 };
    expect(seen(TALK, [point])).toEqual(['Tom (told) + Maya (told)', 'Tom (heard)', 'Maya (heard)']);
    // The last word counts, and it beats what the voices say.
    expect(seen(TALK, [point, { ...point, name: 'Maya' }, { name: 'Maya', t: 12, x: 0.6, y: 0.5 }])).toEqual(['Maya (told) + Tom (told)', 'Maya (told)', 'Maya (heard)']);
    // Nobody is there, and nothing was filmed then.
    expect(seen(TALK, [{ ...point, x: 0.5 }, { ...point, t: 99 }])).toEqual(seen(TALK));
  });

  it('can be somebody who never speaks', () => {
    const three = TALK.map((s) => (s.faces === WIDE ? { ...s, faces: [...WIDE, [0.9, 0.6, 0.06, 0.11] as Place] } : s));
    expect(seen(three)[0]).toBe('? + ? + ?');
    expect(seen(three, [{ name: '', t: 5, x: 0.9, y: 0.6 }])[0]).toBe('? + ? + null (told)');
    expect(seen(three, [{ name: '', t: 5, x: 0.9, y: 0.6 }, { name: 'Tom', t: 5, x: 0.7, y: 0.5 }])[0]).toBe('Maya (told) + Tom (told) + null (told)');
    const { asset, words } = film(three);
    expect(whoIsWho(asset, words, [{ name: '', t: 5, x: 0.9, y: 0.6 }]).names(5)).toEqual([undefined, undefined, '']);
  });

  it('shows in the mouths, where they were looked at', () => {
    const wide = (mouths: Record<string, number>): Shot[] => [{ to: 30, faces: WIDE, says: [['Maya', 10], ['Tom', 20]], mouths }];
    expect(seen(wide({ Maya: 0, Tom: 1 }))).toEqual(['Maya (heard) + Tom (heard)']);
    expect(seen(wide({ Maya: 1, Tom: 0 }))).toEqual(['Tom (heard) + Maya (heard)']);
    // One of them was seen talking, so the other face belongs to the other voice.
    expect(seen(wide({ Tom: 0 }))).toEqual(['Tom (heard) + Maya (heard)']);
    expect(seen(wide({}))).toEqual(['? + ?']);
    // What was seen goes before where people usually sit.
    expect(seen([...TALK, { to: 80, faces: WIDE, says: [['Tom', 12], ['Maya', 12]], mouths: { Maya: 1, Tom: 0 } }])[0]).toBe('Tom (heard) + Maya (heard)');
  });

  it('is somebody who listens for most of the time when they are heard far less elsewhere', () => {
    const listens = TALK.map((s) => (s.faces === HER ? { ...s, says: [['Maya', 2], ['Tom', 4]] as Shot['says'] } : s));
    expect(seen(listens)).toEqual(['Maya (guess) + Tom (guess)', 'Tom (heard)', 'Maya (heard)']);
  });

  it('is told shot by shot where everybody is filmed alike', () => {
    const face: Place[] = [[0.5, 0.45, 0.2, 0.36]];
    const call: Shot[] = [['Maya', 5], ['Tom', 12], ['Maya', 4], ['Tom', 20], ['Both', 4], ['Tom', 9], ['Maya', 6]].map(([name, seconds], i, all) => ({
      to: all.slice(0, i + 1).reduce((sum, [, s]) => sum + (s as number), 0), faces: face, says: name === 'Both' ? [['Maya', 2], ['Tom', 2]] : [[name as string, seconds as number]],
    }));
    expect(seen(call)).toEqual(['Maya (heard)', 'Tom (heard)', '?']);
    const { asset, words } = film(call);
    expect(whoIsWho(asset, words).names(30)).toEqual(['Tom']);
    // A face that somebody points at says nothing about the others then.
    const corrected = whoIsWho(asset, words, [{ name: 'Maya', t: 7, x: 0.5, y: 0.45 }]);
    expect([corrected.names(35), corrected.names(110)]).toEqual([['Maya'], ['Tom']]);
    expect(corrected.faceAt({ t: 25, x: 0.5, y: 0.45 })).toMatchObject({ person: 0, shot: 21 });
    // Somebody who asks from behind the camera is not in the picture.
    expect(seen([{ to: 40, faces: face, says: [['Off', 6], ['Tom', 30], ['Off', 4]] }])).toEqual(['Tom (heard)']);
  });

  it('is not guessed where nothing speaks for it', () => {
    // Both sit on the same side in their own pictures.
    expect(seen(TALK.map((s) => (s.faces === HIM ? { ...s, faces: [[0.44, 0.3, 0.1, 0.18]] as Place[] } : s)))[0]).toBe('? + ?');
    const { asset, words } = film(TALK);
    expect(whoIsWho(asset, words.map(({ start, end }) => ({ start, end }))).names(75)).toEqual([undefined]);
    expect(whoIsWho({ duration: asset.duration, faces: asset.faces }, words).angles).toEqual([]);
    expect(whoIsWho({ duration: asset.duration, scenes: asset.scenes }, words).names(5)).toEqual([]);
  });

  it('knows an angle again in which somebody is missed, and says which face is meant', () => {
    const missed = [...TALK, { to: 60, faces: [WIDE[1]!], says: [['Tom', 4]] as Shot['says'] }];
    const { asset, words } = film(missed);
    const who = whoIsWho(asset, words);
    expect(who.angles[0]!.shots.map((s) => s.start)).toEqual([0, 40, 56]);
    expect(who.names(290)).toEqual(['Tom']);
    expect(who.faceAt({ t: 58, x: 0.7, y: 0.5 })).toEqual({ angle: 0, person: 1, shot: null });
    expect(who.faceAt({ t: 58, x: 0.1, y: 0.5 })).toBeNull();
    // The picture that shows everybody.
    expect(who.angles[0]!.at).toBeLessThan(50);
  });
});

describe('several cameras and a recorder that ran beside each other', () => {
  /** Tom asks and Maya answers at length, on the clock of the recorder. The cameras were started one after the other and have no words. */
  const words = [['Tom', 0, 10], ['Maya', 10, 40], ['Tom', 40, 50], ['Maya', 50, 100]].flatMap(([speaker, from, to]) => Array.from({ length: (Number(to) - Number(from)) * 2 }, (_, i) => ({ text: 'word', start: Number(from) + i / 2, end: Number(from) + i / 2 + 0.4, speaker: speaker as string })));
  const BEGAN = { wide: 2, one: 4, two: 6 };
  const voiceAt = (second: number) => words.find((w) => second >= w.start && second <= w.end)?.speaker;
  /** `open` says how far a mouth is open while each of them speaks, face by face. */
  const camera = (id: keyof typeof BEGAN, places: Place[], open: Record<string, number>[], name = `${id}.mp4`): Asset => makeAsset({
    id, name, kind: 'video', duration: 90,
    faces: { interval: EVERY, samples: Array.from({ length: 450 }, (_, i) => places.map(([x, y, w, h], f) => ({ x: x + 0.01 * Math.sin(i + f), y, w, h, talk: open[f]?.[voiceAt(i * EVERY + BEGAN[id]) ?? ''] ?? 0 }))) },
  });
  const cameras = (more: Partial<Record<keyof typeof BEGAN, Asset>> = {}): Asset[] => Object.values({ wide: camera('wide', WIDE, [{ Tom: 0.1 }, { Maya: 0.1 }]), one: camera('one', HIM, [{ Tom: 0.1 }]), two: camera('two', HER, [{ Maya: 0.1 }]), ...more });
  const project = (files: Asset[], shows: Partial<Record<keyof typeof BEGAN, string[]>> = {}): Project => makeProject('Night Shift', 'edit', {
    assets: Object.fromEntries([makeAsset({ id: 'recorder', name: 'recorder.wav', kind: 'audio', duration: 110 }), ...files].map((a) => [a.id, a])),
    together: [{ id: 'evt', recordings: [{ assetId: 'recorder', at: 0, pace: 1 }, ...files.map((a) => ({ assetId: a.id, at: BEGAN[a.id as keyof typeof BEGAN], pace: 1, ...(shows[a.id as keyof typeof BEGAN] ? { shows: shows[a.id as keyof typeof BEGAN]! } : {}) }))] }],
  });
  const transcripts = { recorder: { assetId: 'recorder', language: 'en', provider: 'test', words } };
  const shown = (project: Project) => Object.fromEntries(['wide', 'one', 'two'].map((id) => [id, whoIsIn(project, id, transcripts).angles.map((a) => a.people.map((p) => (p.by ? `${p.name} (${p.by})` : '?')).join(' + ')).join(' | ')]));

  it('are told by the words of the recorder and the mouths in the pictures, not by who says the most', () => {
    expect(shown(project(cameras()))).toEqual({ wide: 'Tom (heard) + Maya (heard)', one: 'Tom (heard)', two: 'Maya (heard)' });
    expect(saidDuring(project(cameras()), 'one', transcripts)[0]).toMatchObject({ start: -4, speaker: 'Tom' });
  });

  it('show whoever is left over where a mouth cannot be seen, unless it moves with the voice of somebody else', () => {
    expect(shown(project(cameras({ one: camera('one', HIM, []) })))).toMatchObject({ one: 'Tom (guess)', two: 'Maya (heard)' });
    // A second camera on her, from the side.
    expect(shown(project(cameras({ one: camera('one', HIM, [{ Maya: 0.015 }]) }))).one).toBe('?');
    expect(shown(project(cameras({ one: camera('one', HIM, []), two: camera('two', HER, []) })))).toMatchObject({ one: '?', two: '?' });
    expect(shown(project(cameras({ one: camera('one', HIM, [], 'B-cam Tom.mp4'), two: camera('two', HER, []) })))).toMatchObject({ one: 'Tom (guess)', two: 'Maya (guess)' });
  });

  it('show whom somebody said they do, also before anybody has looked for faces', () => {
    const named = project(cameras({ one: camera('one', HIM, []), two: camera('two', HER, []) }), { wide: [], one: ['tom'], two: ['Maya'] });
    expect(shown(named)).toMatchObject({ one: 'Tom (told)', two: 'Maya (told)' });
    // A name by which nobody is heard says nothing.
    expect(shown(project(cameras({ one: camera('one', HIM, []) }), { one: ['Speaker 1'] })).one).toBe('Tom (guess)');
    const unseen = project(cameras().map(({ faces, ...a }) => a), { one: ['Tom'] });
    expect([whoIsIn(unseen, 'one', transcripts).always?.name, whoIsIn(unseen, 'two', transcripts).always, whoIsIn(unseen, 'wide', transcripts).always]).toEqual(['Tom', undefined, undefined]);
  });

  it('leave one camera beside a recorder as it was: whoever is alone in it and speaks the most', () => {
    const alone = project([{ ...camera('two', HER, []), scenes: [] }]);
    expect(whoIsIn(alone, 'two', transcripts).angles[0]!.people[0]).toMatchObject({ name: 'Maya', by: 'heard' });
  });
});

describe('who is seen when a clip begins', () => {
  const opens = (start: number, end: number, shots = TALK, pointed: Pointed[] = []) => {
    const { asset, words } = film(shots);
    return listenerFirst(whoIsWho(asset, words, pointed), words, { start, end });
  };

  it('is told when that is somebody who only listens, until the camera changes or they begin to speak', () => {
    // Tom has the last word of a shot of Maya, and goes on in the next one.
    expect(opens(25, 38)).toEqual({ seen: ['Maya'], speaks: 'Tom', until: 26 });
    // Maya asks while Tom is seen, and he answers in the same shot.
    const asked: Shot[] = [...TALK, { to: 70, faces: HIM, says: [['Maya', 4], ['Tom', 10]] }];
    expect(opens(56, 70, asked)).toEqual({ seen: ['Tom'], speaks: 'Maya', until: 60 });
    expect(opens(56, 59, asked)).toEqual({ seen: ['Tom'], speaks: 'Maya', until: 59 });
  });

  it('is nothing to talk about when whoever speaks is there, or comes at once', () => {
    expect(opens(10, 30)).toBeNull();
    expect(opens(3, 12)).toBeNull();
    expect(opens(25.5, 38)).toBeNull();
    // A clip that begins a frame before the camera changes begins with the shot after it.
    expect(opens(25.98, 38)).toBeNull();
  });

  it('is not claimed where the faces are only likely, or not known', () => {
    const three = TALK.map((s) => (s.faces === WIDE ? { ...s, faces: [...WIDE, [0.9, 0.6, 0.06, 0.11] as Place] } : s));
    expect(opens(0, 9, [{ to: 60, faces: HIM, says: [['Maya', 30], ['Tom', 30]] }])).toBeNull();
    expect(opens(1, 9, three)).toBeNull();
    const { asset, words } = film(TALK);
    expect(listenerFirst(whoIsWho({ ...asset, faces: { interval: EVERY, samples: [] } }, words), words, { start: 25, end: 38 })).toBeNull();
  });
});

describe('where to look first', () => {
  it('is where one voice is heard for a while, in every shot', () => {
    const { asset, words } = film(TALK);
    const parts = tellingParts(asset, words);
    expect(parts).toHaveLength(TALK.flatMap((s) => s.says).length);
    for (const shot of [[0, 10], [10, 20], [20, 26], [26, 40], [40, 50], [50, 56]] as const) expect(parts.some((p) => p.start >= shot[0] && p.end <= shot[1])).toBe(true);
    expect(parts.every((p) => p.end - p.start <= 1.61)).toBe(true);
  });

  it('is spread over a long recording, and over one without a change of camera', () => {
    const many = film(Array.from({ length: 300 }, (_, i): Shot => ({ to: (i + 1) * 10, faces: [], says: [[i % 2 ? 'Tom' : 'Maya', 9]] })));
    const parts = tellingParts(many.asset, many.words);
    expect(parts).toHaveLength(36);
    expect(parts.at(-1)!.start).toBeGreaterThan(2800);
    const still = tellingParts({ duration: 3000 }, many.words);
    expect(still).toHaveLength(36);
    expect(tellingParts({ duration: 60 }, [])).toEqual([]);
  });
});
