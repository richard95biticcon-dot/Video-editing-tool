import { makeAsset, makeProject } from '@cutroom/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/', search: '' }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { letters, pdf } = await import('../../lib/testing');
const { useProjectStore } = await import('../../state/project');
const { call } = await import('./toolbox');
type Hands = import('./tool').Hands;

const set = (words: string) => `BT /F1 12 Tf 72 700 Td (${words}) Tj ET`;
const LONG = Array.from({ length: 9000 }, (_, i) => `Line ${i} of a book`).join('\n');
const FILES: Record<string, Uint8Array<ArrayBuffer>> = {
  'brief.txt': letters('Audience:\nParents'), 'book.md': letters(LONG), 'guide.pdf': pdf([set('Tone'), 'q Q']), 'scan.pdf': pdf(['q Q', 'q Q', 'q Q']), 'empty.docx.txt': letters(' '),
};
const approve = vi.fn(async (_title: string, _lines: { usd: number | null }[]) => true);
const hands: Hands = {
  signal: new AbortController().signal, how: { actor: 'ai' }, approve, propose: async () => ({ yes: true }), held: () => false, startOver: () => true, edit: () => ({ output: null, notes: [] }),
};
const read = (name: string, input: object = {}, more: Partial<Hands> = {}) => call('read_document', { assetId: `ast_${name.split('.')[0]}`, ...input }, { ...hands, ...more });

beforeEach(() => {
  const project = makeProject('Papers', 'ad');
  for (const name of Object.keys(FILES)) {
    const id = `ast_${name.split('.')[0]}`;
    project.assets[id] = makeAsset({ id, kind: 'document', name, status: 'ready', files: { original: `/media/x/${id}/original.${name.split('.').pop()}` } });
  }
  project.assets.ast_film = makeAsset({ id: 'ast_film', kind: 'video', name: 'film.mp4' });
  useProjectStore.setState({ status: 'ready', project, client: null });
  vi.stubGlobal('fetch', async (address: string) => new Response(FILES[Object.keys(FILES).find((name) => address.includes(`ast_${name.split('.')[0]}/`))!]));
  approve.mockClear();
  approve.mockResolvedValue(true);
});
afterEach(() => vi.unstubAllGlobals());

it('gives the words of a document as something from outside', async () => {
  const { text, pages } = await read('brief.txt');
  expect(text).toContain('Audience:\nParents');
  expect(text).toMatch(/^<material[^>]*document brief\.txt/);
  expect(pages).toBeUndefined();
});

it('gives a long one in parts of whole lines, which make up the whole', async () => {
  let [from, all] = [0, ''];
  for (let i = 0; i < 10; i++) {
    const { text } = await read('book.md', { from });
    all += `${/<material[^>]*>\n?([^]*?)\n?<\/material/.exec(text)![1]!}\n`;
    const next = /Go on with from: (\d+)\./.exec(text);
    if (!next) break;
    from = Number(next[1]);
  }
  expect(all.trimEnd()).toBe(LONG);
  expect((await read('book.md', { from: 1e6 })).text).toBe(`It ends before that: it has ${LONG.length} letters.`);
});

it('shows the pages of a PDF when that is asked for or it was scanned, and only for a price that is agreed', async () => {
  const words = await read('guide.pdf');
  expect(words.text).toContain('1 page of 2 has only pictures. look shows them to you.');
  expect(approve).not.toHaveBeenCalled();
  expect((await read('guide.pdf', { look: true })).pages?.type).toBe('application/pdf');
  const scan = await read('scan.pdf');
  expect(scan.pages?.size).toBe(FILES['scan.pdf']!.length);
  const [title, [line]] = approve.mock.calls[1]!;
  expect(title).toBe('Look at "scan.pdf"');
  expect(line!.usd).toBeGreaterThan(0);
  approve.mockResolvedValue(false);
  expect(await read('guide.pdf', { look: true })).toEqual({ text: 'The person said no to this price. Its words can be read without look, for much less.' });
});

it('sends no pages to an assistant outside of the app', async () => {
  const outside = { client: 'Claude Code', waitsFor() {} };
  expect((await read('guide.pdf', {}, { outside })).text).toMatch(/has only pictures\.$/);
  await expect(read('guide.pdf', { look: true }, { outside })).rejects.toMatchObject({ hint: 'Read its words without look.' });
  await expect(read('scan.pdf', {}, { outside })).rejects.toMatchObject({ hint: expect.stringContaining('It was scanned') });
});

it('says what else to use for footage', async () => {
  await expect(read('film.mp4')).rejects.toMatchObject({ message: '"film.mp4" is not a document.', hint: 'Use look or get_transcript for footage.' });
  await expect(read('gone.txt')).rejects.toMatchObject({ message: 'There is no document "ast_gone".' });
});
