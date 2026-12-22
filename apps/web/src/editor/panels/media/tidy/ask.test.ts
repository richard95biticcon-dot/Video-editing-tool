import { makeAsset, type Asset } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ask } from '../../../../ai/claude';
import { describeFiles, roughCost, type Described } from './ask';

vi.mock('../../../../ai/claude', () => ({ ask: vi.fn(), material: (source: string, text: string) => `<material source="${source}">${text}</material>` }));
vi.mock('@cutroom/engine', () => ({ assetSheet: vi.fn(async ({ asset, times }: { asset: Asset; times: number[] }) => new Blob([`${asset.id} ${times.join(' ')}`], { type: 'image/jpeg' })) }));
vi.mock('../../../../lib/base64', () => ({ toBase64: (blob: Blob) => blob.text() }));

const asked = vi.mocked(ask);
const file = (n: number, fields: Partial<Asset> = {}): Asset => makeAsset({ id: `ast_${n}`, kind: 'video', name: `IMG_${n}.MOV`, duration: 10, width: 1920, height: 1080, ...fields });
const said = (number: number, fields: object = {}) => ({ number, role: 'broll' as const, tags: ['Hands ', 'box', 'box', ''], description: ' Two hands open a box. ', ...fields });

describe('Claude looks at files', () => {
  beforeEach(() => asked.mockReset());

  it('sends each one with its name, its words and its pictures, ten at a time', async () => {
    asked.mockImplementation(async () => ({ files: [] }) as never);
    await describeFiles(Array.from({ length: 12 }, (_, i) => file(i + 1)), (id) => (id === 'ast_2' ? 'hello there' : ''), () => {}, new AbortController().signal);
    expect(asked).toHaveBeenCalledTimes(2);
    const [first, second] = asked.mock.calls.map(([call]) => call.prompt as { type: string; text?: string; source?: { data: string } }[]);
    expect(first!.filter((b) => b.type === 'image')).toHaveLength(10);
    expect(second!.filter((b) => b.type === 'image')).toHaveLength(2);
    expect(first![2]!.text).toBe('<material source="file 2">Name: IMG_2.MOV\nVideo, 10 s\nHeard: hello there</material>');
    expect(first![1]!.source!.data).toBe('ast_1 1.5 5 8.5');
  });

  it('gives every answer to the file with that number and cleans it up', async () => {
    asked.mockResolvedValueOnce({ files: [said(2), said(1, { role: null, tags: Array.from({ length: 12 }, (_, i) => `tag ${i}`) }), said(7)] } as never);
    const answers: [string, Described][] = [];
    await describeFiles([file(1), file(2, { kind: 'image' })], () => '', (id, answer) => answers.push([id, answer]), new AbortController().signal);
    expect(answers).toHaveLength(2);
    expect(answers[0]).toEqual(['ast_2', { role: 'broll', tags: ['hands', 'box'], description: 'Two hands open a box.' }]);
    expect(answers[1]![1]).toMatchObject({ role: null, tags: { length: 8 } });
  });

  it('knows what it roughly costs', () => {
    expect(roughCost(0, undefined)).toBe(0);
    expect(roughCost(100, 'claude-opus-5-6')).toBeCloseTo(0.568, 2);
    expect(roughCost(100, 'claude-haiku-5-5')).toBeLessThan(0.02);
  });
});
