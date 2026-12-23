import { emptyHistory, linesToDub, makeAsset, type ModelInfo, type ModelParam, type Voice } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Dub } from './dub';

vi.hoisted(() => {
  // Just enough of a browser for the parts that listen to the window when they are loaded.
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, document: { hidden: false, addEventListener() {} }, location: { pathname: '/', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));
vi.mock('./claude', () => ({ ask: vi.fn(), material: (source: string, text: string) => `<${source}>${text}` }));

const { Film } = await import('../review/testing');
const { useApp } = await import('../state/app');
const { getProject, useProjectStore } = await import('../state/project');
const { api } = await import('../lib/api');
const { agreeOnDub, canBeTold, castVoices, correctionRequests, forThePrice, howTheyFit, modelsToSpeak, mouthsFor, recordingsFor, speakersOf, spokenBefore, unspoken } = await import('./dub');
const { isLong, mostLetters, translate } = await import('./translate');
const { ask } = await import('./claude');

const VOICE: ModelParam = { key: 'voiceId', label: 'Voice', type: 'text', default: 'rachel' };
const LANGUAGE: ModelParam = { key: 'language', label: 'Language', type: 'select', default: 'auto', options: ['auto', 'de', 'es'].map((value) => ({ value, label: value })) };
const model = (id: string, fields: Partial<ModelInfo> = {}): ModelInfo => ({
  id, provider: 'elevenlabs', capability: 'voiceover', name: id, about: '', tier: 'best', needsPrompt: true, inputs: { required: [], optional: [] }, params: [VOICE], price: { unit: 'thousand characters', usd: 0.08 }, available: true, ...fields,
});
const [plain, told, free, mouth] = [model('eleven/v2'), model('eleven/v4', { params: [VOICE, LANGUAGE] }), model('local/voice', { provider: 'local', free: true, params: [] }), model('fal/lips', { provider: 'fal', capability: 'lipsync', params: [] })];
const voice = (id: string, fields: Partial<Voice> = {}): Voice => ({ id, provider: 'elevenlabs', name: id, about: '', labels: {}, ...fields });
const VOICES = [voice('rachel'), voice('adam'), voice('bella'), voice('other', { provider: 'fal' })];

it('says which lines hurry, and which are too long all the same', () => {
  const [calm, fast, late] = [{ speed: 1.1, late: false }, { speed: 1.3, late: false }, { speed: 1.4, late: true }];
  expect(howTheyFit([calm, calm])).toBe('Every line fits into its time.');
  expect(howTheyFit([calm, fast])).toBe('One line has to hurry to end in time.');
  expect(howTheyFit([fast, late, fast])).toBe('One line is too long even for a fast voice, and runs into what comes next. 2 lines have to hurry to end in time.');
  expect(howTheyFit([late])).toBe('The line is too long even for a fast voice, and runs into what comes next.');
  expect(howTheyFit([])).toBe('');
});

/** The finished ad of the tests, open in the app, and its first two sentences in German. */
function ad(fields: Partial<Dub> = {}): Dub {
  const film = Film.finished();
  useProjectStore.setState({ status: 'ready', project: film.project, history: emptyHistory(), transcripts: film.transcripts as never, selection: [], focus: null });
  const translations = ['Meine Pfanne hat jedes Ei verbrannt.', 'Dann lieh mir ein Freund diese hier.'];
  return {
    sequenceId: film.seq.id, language: 'de', written: [], old: 'gone', captions: true, mouths: null, voices: { '': { modelId: told.id, params: { voiceId: 'adam', language: 'de' } } },
    lines: linesToDub(film.project, film.seq, film.transcripts).map((line, i) => ({ ...line, translation: translations[i] ?? '' })), ...fields,
  };
}
/** Puts a finished recording into the library, as the server describes it. */
const record = (id: string, prompt: string, params: object, modelId = told.id) => {
  const asset = makeAsset({ id, kind: 'audio', name: id, duration: 2, hasAudio: true, status: 'ready', ai: { provider: 'elevenlabs', model: modelId, capability: 'voiceover', prompt, params: { stability: 0.5, ...params } } });
  useProjectStore.setState((s) => ({ project: { ...s.project!, assets: { ...s.project!.assets, [id]: asset } } }));
};

beforeEach(() => useApp.setState({ models: [plain, free, told, mouth], settings: null }));

describe('who speaks', () => {
  it('is a model that can be told the language, then the others, and the computer itself last', () => {
    expect(modelsToSpeak([free, plain, told], 'de').map((m) => m.id)).toEqual([told.id, plain.id, free.id]);
    expect(modelsToSpeak([free, plain, told], 'ja').map((m) => m.id)).toEqual([plain.id, told.id, free.id]);
    expect(modelsToSpeak([free, plain, told], 'de', plain.id)[0]).toBe(plain);
    expect(modelsToSpeak([{ ...told, available: false }, free], 'de')[0]).toBe(free);
    expect(canBeTold(plain, 'de')).toBe(false);
  });

  it('has a voice of their own, each a different one, and is told the language', () => {
    ad();
    expect(castVoices(getProject(), ['Ana', 'Ben'], told, VOICES, 'de')).toEqual({ Ana: { modelId: told.id, params: { language: 'de', voiceId: 'rachel' } }, Ben: { modelId: told.id, params: { language: 'de', voiceId: 'adam' } } });
    // More people than voices is still somebody.
    expect(castVoices(getProject(), ['a', 'b', 'c', 'd'], plain, VOICES, 'de').d!.params.voiceId).toBe('rachel');
    expect(castVoices(getProject(), ['Ana'], free, VOICES, 'de')).toEqual({ Ana: { modelId: free.id, params: {} } });
    // Whoever is at home in the language sounds best in it.
    expect(castVoices(getProject(), ['Ana'], told, [...VOICES, voice('greta', { languages: ['en', 'de-AT'] })], 'de').Ana!.params.voiceId).toBe('greta');
  });

  it('keeps the voice they had before, such as a copy of their own', () => {
    ad();
    record('ast_old', 'Hello', { voiceId: 'bella' }, plain.id);
    useProjectStore.setState((s) => ({ project: { ...s.project!, people: { ana: { id: 'ana', name: 'Ana', color: '#ffffff' } }, voices: { ast_old: [{ person: 'ana', start: 0, end: 2 }] } } }));
    const cast = castVoices(getProject(), ['Ben', 'Ana'], told, VOICES, 'de');
    expect([cast.Ana!.params.voiceId, cast.Ben!.params.voiceId]).toEqual(['bella', 'rachel']);
    expect(speakersOf([{ speaker: 'Ana' }, {}, { speaker: 'Ana' }])).toEqual(['Ana', '']);
  });
});

describe('what is ordered', () => {
  it('leaves out what was spoken in the same words, voice and language before', () => {
    const dub = ad();
    expect(unspoken(dub).map(({ request }) => request.prompt)).toEqual(['Meine Pfanne hat jedes Ei verbrannt.', 'Dann lieh mir ein Freund diese hier.']);
    record('ast_1', 'Meine Pfanne hat jedes Ei verbrannt.', { voiceId: 'adam', language: 'de' });
    record('ast_2', 'Dann lieh mir ein Freund diese hier.', { voiceId: 'rachel', language: 'de' });
    expect(unspoken(dub).map(({ request }) => request.prompt)).toEqual(['Dann lieh mir ein Freund diese hier.']);
    expect(spokenBefore(getProject(), unspoken(dub)[0]!.request)).toBeUndefined();
    expect(unspoken({ ...dub, old: 'stays' })).toEqual([]);
    expect([...recordingsFor(dub)].map(([id, asset]) => [id, asset.id])).toEqual([[dub.lines[0]!.id, 'ast_1']]);
  });

  it('is one recording for what the same voice says twice', () => {
    const dub = ad();
    const twice = { ...dub, lines: dub.lines.map((line, i) => ({ ...line, translation: i < 2 ? 'Genau.' : '' })) };
    expect(unspoken(twice)).toHaveLength(1);
    record('ast_1', 'Genau.', { voiceId: 'adam', language: 'de' });
    expect(recordingsFor(twice).size).toBe(2);
  });

  it('is priced with a few long texts of exactly as many letters', () => {
    const request = (prompt: string, voiceId = 'adam') => ({ capability: 'voiceover' as const, modelId: told.id, params: { voiceId }, prompt, name: 'x' });
    const bundles = forThePrice([request('a'.repeat(3000)), request('b'.repeat(900)), request('c'.repeat(200)), request('d', 'rachel')]);
    expect(bundles.map((b) => b.prompt!.length)).toEqual([3900, 200, 1]);
  });

  it('for the mouths is the footage under each line, with a voice that does not exist yet', () => {
    const requests = mouthsFor(ad(), mouth.id);
    expect(requests.length).toBeGreaterThanOrEqual(2);
    for (const { modelId, inputs, later, params } of requests) {
      expect([modelId, inputs]).toEqual([mouth.id, { video: 'talk' }]);
      expect((later as { audio: number }).audio).toBeGreaterThan(1);
      expect(Number(params!.to)).toBeGreaterThan(Number(params!.from));
    }
    // Nothing was changed by finding that out.
    expect(Object.keys(getProject().sequences)).toHaveLength(1);
  });

  it('for a correction goes to the voice that says the line now, unless it said these words before', () => {
    const dub = ad();
    record('ast_1', 'Meine Pfanne hat jedes Ei verbrannt.', { voiceId: 'bella', language: 'de' });
    const film = getProject();
    const clip = film.sequences[dub.sequenceId]!.tracks.find((t) => t.role === 'main')!.clips[0]!;
    const line = { original: 'x', text: 'Etwas anderes.', seconds: 2 };
    const project = { ...film, sequences: { ...film.sequences, [dub.sequenceId]: { ...film.sequences[dub.sequenceId]!, tracks: [{ ...film.sequences[dub.sequenceId]!.tracks[0]!, clips: [{ ...clip, assetId: 'ast_1', line }] }] } } };
    const [fresh] = correctionRequests([{ clipId: clip.id, text: 'Ganz neu.' }], project);
    expect(fresh).toMatchObject({ id: clip.id, request: { modelId: told.id, prompt: 'Ganz neu.', params: { voiceId: 'bella', language: 'de', stability: 0.5 } } });
    expect(fresh!.had).toBeUndefined();
    expect(correctionRequests([{ clipId: clip.id, text: 'Meine Pfanne hat jedes Ei verbrannt.' }], project)[0]!.had?.id).toBe('ast_1');
    expect(correctionRequests([{ clipId: clip.id, text: ' ' }, { clipId: 'gone', text: 'a' }], project)).toEqual([]);
  });
});

describe('the price', () => {
  const prices = (voices: number | null) => vi.spyOn(api, 'estimate').mockImplementation(async ({ capability }) => (capability === 'lipsync' ? { model: mouth, usd: 0.4, explain: 'by the second' } : { model: told, usd: voices, explain: 'by the letter' }));

  it('is one question about voices and mouths together, and nobody is asked a second time', async () => {
    const dub = ad({ mouths: mouth.id });
    const mouths = mouthsFor(dub, mouth.id).length;
    prices(0.02);
    const approve = vi.fn(async () => true);
    const agreed = await agreeOnDub(dub, approve);
    expect(approve.mock.calls).toEqual([['Make it in German', [
      { name: `2 lines in German, ${told.id}`, usd: 0.02, explain: 'by the letter' }, { name: `${mouths} mouths to match, ${mouth.id}`, usd: expect.closeTo(0.4 * mouths), explain: 'by the second' },
    ], 0]]);
    expect([agreed!.voices.approvedUsd, agreed!.mouths.approvedUsd]).toEqual([0.02, expect.closeTo(0.4 * mouths)]);
    approve.mockResolvedValue(false);
    expect(await agreeOnDub(dub, approve)).toBeNull();
  });

  it('is asked about once when nobody knows it, and not at all when there is nothing to make', async () => {
    prices(null);
    const approve = vi.fn(async () => true);
    const agreed = await agreeOnDub(ad(), approve);
    expect(approve).toHaveBeenCalledTimes(1);
    expect(agreed!.voices.approvedUsd).toBeUndefined();
    await expect(agreed!.voices.approve!('', [])).resolves.toBe(true);
    expect(approve).toHaveBeenCalledTimes(1);
    expect(await agreeOnDub(ad({ old: 'stays' }), approve)).toMatchObject({ voices: { approvedUsd: 0 } });
    expect(approve).toHaveBeenCalledTimes(1);
  });
});

describe('a translation', () => {
  const lines = [{ id: '1', text: 'My pan burned every egg.', room: 2 }, { id: '2', text: 'Then a friend lent me this one.', room: 3 }, { id: '3', text: 'Shop *now*' }];
  const reply = (texts: Record<string, string>) => vi.mocked(ask).mockResolvedValueOnce({ lines: Object.entries(texts).map(([id, text]) => ({ id, text })) } as never);
  const asked = (i: number) => vi.mocked(ask).mock.calls[i]![0].prompt as string;
  beforeEach(() => {
    ad();
    vi.mocked(ask).mockReset();
  });

  it('tells Claude how long each line may be, and which names stay', async () => {
    useProjectStore.setState((s) => ({ project: { ...s.project!, brand: { ...s.project!.brand, name: 'Halden' } } }));
    reply({ 1: 'Alle Eier verbrannt.', 2: 'Dann lieh mir ein Freund diese.', 3: 'Jetzt *kaufen*' });
    expect([...await translate(lines, 'de')]).toEqual([['1', 'Alle Eier verbrannt.'], ['2', 'Dann lieh mir ein Freund diese.'], ['3', 'Jetzt *kaufen*']]);
    expect(asked(0)).toContain('1 (2.0 s, at most 34 letters): My pan burned every egg.');
    expect(asked(0)).toContain('3 (written on the screen, at most 13 letters): Shop *now*');
    expect(asked(0)).toContain('Translate all of it into German.');
    expect(asked(0)).toContain('Halden');
    expect(vi.mocked(ask)).toHaveBeenCalledTimes(1);
  });

  it('asks again for what is missing, and for shorter words where there is no time', async () => {
    const long = 'Meine alte Pfanne hat mir wirklich jedes einzelne Ei verbrannt.';
    reply({ 1: long, 3: 'Kaufen', 99: 'Was ist das?' });
    reply({ 2: 'Dann lieh mir ein Freund diese.', 3: 'Nicht gefragt' });
    reply({ 1: 'Alle Eier verbrannt.' });
    expect(Object.fromEntries(await translate(lines, 'de'))).toEqual({ 1: 'Alle Eier verbrannt.', 2: 'Dann lieh mir ein Freund diese.', 3: 'Kaufen' });
    expect(asked(1)).toContain('Translate only line 2 into German.');
    expect(asked(1)).toContain('<the translation so far>1: Meine alte Pfanne');
    expect(asked(2)).toContain(`1 has ${long.length} letters and may have 34: ${long}`);
  });

  it('leaves alone what is translated already, so that nobody\'s own words are lost', async () => {
    reply({ 3: 'Kaufen' });
    expect([...await translate(lines, 'de', { have: new Map([['1', 'Von mir.'], ['2', '']]) })]).toEqual([['3', 'Kaufen']]);
    expect(asked(0)).toContain('Translate only line 3 into German.');
    expect(await translate(lines, 'de', { have: new Map([['1', 'a'], ['2', 'b'], ['3', 'c']]) })).toEqual(new Map());
    expect(vi.mocked(ask)).toHaveBeenCalledTimes(1);
  });

  it('keeps the first try when the second is no shorter', async () => {
    const long = 'Meine alte Pfanne hat jedes einzelne Ei verbrannt.';
    reply({ 1: long, 2: 'Kurz.', 3: 'Kaufen' });
    reply({ 1: `${long} Wirklich.` });
    expect((await translate(lines, 'de')).get('1')).toBe(long);
  });

  it('counts in the letters of the language', () => {
    expect(mostLetters(lines[0]!, 'ja')).toBe(11);
    expect(isLong('卵が全部焦げました', lines[0]!)).toBe(false);
    expect(isLong('卵が全部焦げてしまったので困っていました', lines[0]!)).toBe(true);
    expect(isLong('x'.repeat(500), lines[2]!)).toBe(false);
  });
});
