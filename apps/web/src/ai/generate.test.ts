import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  // Just enough of a browser for the parts that listen to the window when they are loaded.
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, document: { hidden: false, addEventListener() {} }, location: { pathname: '/', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));
const { emptyHistory, makeAsset, makeProject } = await import('@cutroom/core');
const { useApp } = await import('../state/app');
const { useProjectStore } = await import('../state/project');
const { agree, mayCost } = await import('./generate');
type Approve = NonNullable<NonNullable<Parameters<typeof mayCost>[2]>['approve']>;

useApp.setState({ settings: { askAbove: 0.25 } as NonNullable<ReturnType<typeof useApp.getState>['settings']> });
const line = (usd: number | null) => [{ name: 'Voiceover', usd, explain: '' }];

/** Somebody who is asked in the chat, and how often. */
function person(answer: boolean) {
  const asked: (number | undefined)[] = [];
  const approve: Approve = Object.assign<Approve, Pick<Approve, 'tab'>>(async (_title, _lines, before) => {
    asked.push(before);
    return answer;
  }, { tab: { usd: 0 } });
  return { asked, approve };
}

describe('a price', () => {
  it('starts without a question when it is small, free or agreed on', async () => {
    const { asked, approve } = person(false);
    for (const [usd, options] of [[0.2, {}], [0, {}], [3, { approvedUsd: 3 }]] as const) expect(await mayCost('A voice', line(usd), { approve, ...options })).toBe(true);
    expect(asked).toEqual([]);
  });

  it('is asked about when it is large, unknown, or much more than what was agreed on', async () => {
    const { asked, approve } = person(false);
    for (const [usd, options] of [[0.3, {}], [null, {}], [3, { approvedUsd: 2 }]] as const) expect(await mayCost('A voice', line(usd), { approve, ...options })).toBe(false);
    expect(asked).toHaveLength(3);
  });

  it('counts what an assistant has made without asking, until the person says yes', async () => {
    const { asked, approve } = person(true);
    for (let i = 0; i < 12; i++) expect(await mayCost('A voice', line(0.1), { approve })).toBe(true);
    // Two go at once, the third is a question, and so on.
    expect(asked).toEqual([0.2, 0.2, 0.2, 0.2]);
  });

  it('goes on asking after a no, however small the next one is', async () => {
    const { asked, approve } = person(false);
    const answers = [];
    for (let i = 0; i < 5; i++) answers.push(await mayCost('A voice', line(0.1), { approve }));
    expect(answers).toEqual([true, true, false, false, false]);
    expect(asked).toHaveLength(3);
  });
});

describe('somebody who exists', () => {
  const me = makeAsset({ id: 'me', kind: 'image', name: 'me.jpg', status: 'ready' });
  const speaking = [{ capability: 'avatar' as const, modelId: 'fal/avatar', name: 'Hook', inputs: { image: 'me', audio: 'voice' } }];
  const open = (asset = me) => useProjectStore.setState({ status: 'ready', project: makeProject('Test', 'ad', { assets: { me: asset } }), history: emptyHistory(), transcripts: {}, selection: [] });
  const asking = (answer: boolean) => Object.assign<Approve, Pick<Approve, 'mayShow'>>(async () => true, { mayShow: vi.fn(async () => answer) });

  it('is not made to speak before they have agreed, whoever asks for it', async () => {
    open();
    await expect(agree('Hook', speaking, {})).rejects.toMatchObject({ code: 'consent', message: '"me.jpg" shows somebody who exists, and nobody has said that they agreed.' });
    const { approve } = person(true);
    await expect(agree('Hook', speaking, { approve })).rejects.toMatchObject({ code: 'consent' });
    await expect(agree('Hook', speaking, { approve: asking(false) })).rejects.toMatchObject({ code: 'consent' });
  });

  it('is asked about once for everything that is ordered together, and then it goes on to the price', async () => {
    open();
    const approve = asking(true);
    // Without a model there is no price, which is the next thing it looks at.
    await expect(agree('Hooks', [...speaking, ...speaking], { approve })).rejects.not.toMatchObject({ code: 'consent' });
    expect(approve.mayShow).toHaveBeenCalledTimes(1);
    open({ ...me, rights: { source: '', license: 'The person agreed to be shown with AI' } });
    const later = asking(false);
    await expect(agree('Hook', speaking, { approve: later })).rejects.not.toMatchObject({ code: 'consent' });
    expect(later.mayShow).not.toHaveBeenCalled();
  });
});
