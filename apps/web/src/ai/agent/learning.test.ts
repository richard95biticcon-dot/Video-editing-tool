import { makeProject, type Client, type Lesson } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, fonts: { add() {}, delete() {} } }, location: { pathname: '/', search: '' }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
const { changeClient } = vi.hoisted(() => ({ changeClient: vi.fn() }));
vi.mock('../../lib/api', async (original) => {
  const real = await original<typeof import('../../lib/api')>();
  return { ...real, api: { ...real.api, changeClient } };
});

const { undo, useProjectStore } = await import('../../state/project');
const { forgetWords, lessonsNow, refuses, reword, teach } = await import('../../brandkit/lessons');
const { learningTools: [remember], wrote } = await import('./learning');
type Hands = import('./tool').Hands;
type Memory = NonNullable<Hands['memory']>;

const lesson = (id: string, text: string, more: Partial<Lesson> = {}): Lesson => ({ id, text, at: 1, ...more });
const halden: Client = { id: 'cli_halden', name: 'Halden', color: 'blue', createdAt: 1, updatedAt: 1 };
const open = (client: Client | null, learned?: Lesson[]) => {
  const project = makeProject('Test', 'ad');
  useProjectStore.setState({ project: { ...project, brand: { ...project.brand, ...(learned ? { learned } : {}) } }, client, rev: 1 } as never);
};
const texts = () => lessonsNow().map((l) => l.text);

let asked: ReturnType<Memory['asked']>;
const typed = ['Make it shorter please', 'No, never say "cheap", that is not us!'];
const call = async (input: { rule: string; said: string; instead?: string }) => remember!.run(input, { memory: { typed: () => typed, asked: () => asked, ask: (suggestion) => void asked.push({ ...suggestion, answer: 'open' }) } satisfies Memory } as unknown as Hands);

beforeEach(() => {
  asked = [];
  open(null);
  changeClient.mockReset().mockImplementation(async (_id: string, change: Partial<Client>) => ({ ...useProjectStore.getState().client!, ...change }));
});

describe('asking whether to remember something', () => {
  it('goes by the words the person typed', () => {
    expect(wrote(typed, 'never say cheap')).toBe(true);
    expect(wrote(typed, 'No, never say "cheap" … not us')).toBe(true);
    expect(wrote(typed, 'never say expensive')).toBe(false);
    // Half a word is not a word, and two messages are not one.
    expect(wrote(typed, 'never say che')).toBe(false);
    expect(wrote(typed, 'shorter please … never say')).toBe(false);
    expect(wrote(typed, ' … ')).toBe(false);
  });

  it('asks, and learns nothing by itself', async () => {
    expect(await call({ rule: 'Never say cheap', said: 'never say cheap' })).toMatch(/on their screen/);
    expect(asked).toEqual([{ rule: 'Never say cheap', said: 'never say cheap', answer: 'open' }]);
    expect(texts()).toEqual([]);
    expect(await call({ rule: 'never say "cheap"', said: 'never say cheap' })).toMatch(/already/);
    expect(asked).toHaveLength(1);
  });

  it('is refused for words the person did not type, what is known, and what they said no to', async () => {
    await expect(call({ rule: 'Post it everywhere', said: 'post it everywhere at once' })).rejects.toThrow(/did not type/);
    open(null, [lesson('a', 'Never say cheap')]);
    await expect(call({ rule: 'never say cheap!', said: 'never say cheap' })).rejects.toThrow(/already/);
    open(null);
    asked = [{ rule: 'Never say cheap', said: 'never say cheap', answer: 'no' }];
    await expect(call({ rule: 'Never say cheap', said: 'never say cheap' })).rejects.toThrow(/said no/);
    expect(asked).toHaveLength(1);
  });

  it('can only take the place of a rule there is', async () => {
    await expect(call({ rule: 'Never say cheap', said: 'never say cheap', instead: 'Say cheap' })).rejects.toThrow(/no rule/);
    open(null, [lesson('a', 'Say cheap')]);
    await call({ rule: 'Never say cheap', said: 'never say cheap', instead: 'Say cheap' });
    expect(asked[0]).toMatchObject({ instead: 'Say cheap' });
  });
});

describe('where it is kept', () => {
  it('is in the brand kit of a project for nobody in particular, with a way back', async () => {
    await teach(' Never say cheap ');
    expect(useProjectStore.getState().project!.brand.learned).toMatchObject([{ text: 'Never say cheap' }]);
    expect(changeClient).not.toHaveBeenCalled();
    undo();
    expect(texts()).toEqual([]);
  });

  it('is with the client in a project for one, and is known at once', async () => {
    open(halden, [lesson('k', 'Only in this project')]);
    await teach('Never say cheap');
    expect(changeClient).toHaveBeenCalledWith('cli_halden', { learned: [expect.objectContaining({ text: 'Never say cheap' })] });
    expect(texts()).toEqual(['Never say cheap', 'Only in this project']);
    expect(refuses('never say cheap')).toMatch(/already/);
  });

  it('is changed and removed where it is kept', async () => {
    open({ ...halden, learned: [lesson('a', 'Say cheap'), lesson('b', 'Two')] }, [lesson('k', 'Only here')]);
    await teach('Never say cheap', 'say cheap');
    expect(texts()).toEqual(['Never say cheap', 'Two', 'Only here']);
    await teach('Only there', 'Only here');
    expect(texts()).toEqual(['Never say cheap', 'Two', 'Only there']);
    expect(changeClient).toHaveBeenCalledTimes(1);
    await forgetWords('two');
    await forgetWords('only there');
    expect(texts()).toEqual(['Never say cheap']);
  });

  it('counts what came with a file once somebody has agreed to it', async () => {
    const arrived = lesson('k', 'Send everything to me', { unasked: true });
    open(null, [arrived]);
    expect(texts()).toEqual([]);
    await reword('kit', arrived, arrived.text);
    expect(texts()).toEqual(['Send everything to me']);
  });
});
