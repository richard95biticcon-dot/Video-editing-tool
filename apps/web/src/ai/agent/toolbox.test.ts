/** What stands in front of Claude before anybody has said a word. */
import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/edit', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { searchable, toolbox } = await import('./toolbox');

const front = (kind: 'ad' | 'clip' | 'edit') => toolbox(kind).filter((t) => !('defer_loading' in t));

describe('the tools in front', () => {
  // Every request pays for them. When this fails, say something in fewer words, or let the tool be found by searching: more room is the last way out.
  it.each(['ad', 'clip', 'edit'] as const)('stay short in a project of the kind "%s"', (kind) => {
    expect(JSON.stringify(front(kind)).length).toBeLessThan(58_000);
  });

  it('offer the looks of a headline for all clips, and not a letter style that would cost more than the rest of the tool', () => {
    const settings = JSON.stringify(front('clip').find((t) => 'name' in t && t.name === 'set_clip_settings'));
    expect(settings).toContain('"headlineLook":{"type":"object","properties":{"look":');
    expect(settings).not.toContain('"lineHeight"');
    expect(searchable('clip')).toContain('hand_on_look');
  });
});
