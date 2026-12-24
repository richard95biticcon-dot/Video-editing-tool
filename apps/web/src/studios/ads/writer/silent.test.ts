import { emptyProduct, makeProject, type AdHook, type AdScript, type ScriptBeat } from '@cutroom/core';
import { getStructure } from '@cutroom/core/marketing';
import { beforeEach, expect, it, vi } from 'vitest';

const asked = vi.hoisted(() => ({ prompts: [] as string[], reply: {} as Record<string, unknown> }));
vi.mock('../../../state/project', () => ({ getProject: vi.fn() }));
vi.mock('../../../ai/claude', () => ({
  material: (source: string, text: string) => `<${source}>${text}</${source}>`,
  askCost: () => 0,
  ask: ({ prompt, onItems }: { prompt: string; onItems?: (items: unknown[]) => void }) => {
    asked.prompts.push(prompt);
    onItems?.(Object.values(asked.reply).find(Array.isArray) ?? []);
    return Promise.resolve(asked.reply);
  },
}));
const { askForScript, askForVersions } = await import('./script');

const project = { ...makeProject('Test', 'ad') };
project.ad.product = { ...emptyProduct(), name: 'Halden pan', price: '$79' };
const hook = { verbal: 'Your egg sticks again.', onScreen: 'again?', visual: 'An egg in a pan' } as AdHook;
const wish = { project, angle: null, awareness: 'solution' as const, pace: 2.7, hooks: [hook] };
const written = (voice: string, on_screen: string, role = 'offer') => ({ role, name: 'x', voice, on_screen, picture: 'The pan', shot_id: 'product-hero', source: 'product' });
const signal = new AbortController().signal;

beforeEach(() => void (asked.prompts = []));

it('tells Claude that nobody speaks, and keeps it that way', async () => {
  asked.reply = { title: 'Quiet', beats: [written('Something else.', 'x', 'hook'), written('This is the Halden pan.', ''), written('', 'Take a look', 'cta')] };
  const { beats } = await askForScript({ ...wish, structure: getStructure('product-and-price')!, seconds: 10 }, { signal, count: () => {} });
  expect(beats.map((b) => [b.vo, b.overlay])).toEqual([['', 'Your egg sticks again.'], ['', 'This is the Halden pan'], ['', 'Take a look']]);
  const [prompt] = asked.prompts;
  expect(prompt).toContain('Nobody speaks in this ad.');
  expect(prompt).toContain('on screen: "Your egg sticks again."');
  expect(prompt).not.toMatch(/spoken: "|spoken words/);
  expect(prompt).toContain('at most 20 words on the screen in total');
});

it('says nothing of the kind where somebody speaks', async () => {
  asked.reply = { title: 'Loud', beats: [written('Something else.', 'x', 'hook'), written('This is the Halden pan.', 'Halden')] };
  const { beats } = await askForScript({ ...wish, structure: getStructure('pas')!, seconds: 30 }, { signal, count: () => {} });
  expect(beats.map((b) => [b.vo, b.overlay])).toEqual([['Your egg sticks again.', 'again?'], ['This is the Halden pan.', 'Halden']]);
  expect(asked.prompts[0]).toMatch(/spoken: "Your egg sticks again\."[^]*spoken words in total/);
  expect(asked.prompts[0]).not.toContain('Nobody speaks');
});

it('asks for versions that can be read, when the script is read', async () => {
  asked.reply = { versions: [{ voice: 'Eggs slide right off.', on_screen: '', picture: '', shot_id: '' }, { voice: '', on_screen: 'Half the weight', picture: '', shot_id: '' }] };
  const beat = (fields: Partial<ScriptBeat>) => ({ id: 'b', role: 'benefit', name: 'Why', vo: '', overlay: '', visual: '', seconds: 3, voAssetId: null, ...fields }) as ScriptBeat;
  const versionsFor = async (beats: ScriptBeat[]) => {
    const found: [string, string][] = [];
    await askForVersions({ ...wish, wish: '', script: { id: 's', title: 'A', beats } as AdScript, at: beats[0]! }, { signal, onVersion: (v) => found.push([v.vo, v.overlay]) });
    return found;
  };
  expect(await versionsFor([beat({ overlay: 'Two drops' })])).toEqual([['', 'Eggs slide right off'], ['', 'Half the weight']]);
  expect(asked.prompts[0]).toContain('holds at most 6 words on the screen');
  expect(await versionsFor([beat({ vo: 'Two drops.' })])).toEqual([['Eggs slide right off.', ''], ['', 'Half the weight']]);
  expect(asked.prompts[1]).toMatch(/holds at most \d+ spoken words/);
});
