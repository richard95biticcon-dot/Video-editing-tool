import { expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/edit', origin: '' }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));
vi.mock('../../search/everything', () => ({
  everything: () => [
    { id: 'edit.split', label: 'Split at the playhead', group: 'Cut', words: 'cut razor blade', shortcut: 'edit.split' },
    { id: 'effect.hide', label: 'Hide a spot', group: 'Effects', words: 'blur pixelate face plate', detail: 'Blurs or pixelates a place and follows it.', blocked: 'Select a clip first.' },
  ],
}));

const { helpingTools } = await import('./helping');
const ask = async (what: string): Promise<string> => String(await helpingTools[0]!.run({ what } as never, {} as never));

it('says what a thing is called on the screen, its key, and why it cannot be done now', async () => {
  expect(await ask('split a clip')).toMatch(/presses Ctrl\+K and types[\s\S]*- "Split at the playhead" \(Cut\)\. Key: S\./);
  expect(await ask('blur a face')).toContain('- "Hide a spot" (Effects). Blurs or pixelates a place and follows it. Not right now: Select a clip first.');
});

it('passes on the lines of the guide, and says so when there is nothing', async () => {
  expect(await ask('take out all pauses')).toContain('- Editing by hand: Take out all pauses: **Inspector** with nothing selected, **Cut out the pauses**');
  expect(await ask('teleportation')).toMatch(/^Nothing in the app is called that\. .*search \(Ctrl\+K\)/);
});
