import { emptyHistory, type ModelInfo, type ModelParam } from '@cutroom/core';
import { expect, it, vi } from 'vitest';

vi.hoisted(() => {
  // Just enough of a browser for the parts that listen to the window when they are loaded.
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, document: { hidden: false, addEventListener() {} }, location: { pathname: '/', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { Film } = await import('../review/testing');
const { run, useProjectStore } = await import('../state/project');
const { fittingSettings } = await import('./fitting');

const VOICE: ModelParam = { key: 'voiceId', label: 'Voice', type: 'text', default: '' };
const LANGUAGE: ModelParam = { key: 'language', label: 'Language', type: 'select', default: 'auto', options: ['auto', 'en', 'de'].map((value) => ({ value, label: value })) };
const model = (fields: Partial<ModelInfo>): ModelInfo => ({
  id: 'eleven/v4', provider: 'elevenlabs', capability: 'voiceover', name: 'Eleven', about: '', tier: 'best', needsPrompt: true, inputs: { required: [], optional: [] }, params: [VOICE, LANGUAGE], price: null, available: true, ...fields,
});
const paid = model({});
const free = model({ id: 'local/scratch-voice', provider: 'local', free: true });

it('gives the free voice the language of all lines, and never a voice this computer does not have', () => {
  const { project } = Film.finished();
  useProjectStore.setState({ status: 'ready', project: { ...project, brand: { ...project.brand, voiceId: 'rachel' } }, history: emptyHistory(), selection: [] });
  run('add_script', { title: 'Pfannen', structureId: 'custom', angleId: null, beats: [{ role: 'hook', vo: 'Pfannen!', visual: '', seconds: 2 }, { role: 'cta', vo: 'Das ist die letzte Pfanne, die du je brauchst, und sie ist nicht teuer.', visual: '', seconds: 4 }] });
  useProjectStore.setState((s) => ({ project: { ...s.project!, ad: { ...s.project!.ad, hooks: [], scripts: s.project!.ad.scripts.filter((x) => x.title === 'Pfannen') } } }));
  expect(fittingSettings(paid)).toEqual({ voiceId: 'rachel' });
  expect(fittingSettings(free)).toEqual({ language: 'de' });
  run('set_ad_settings', { voice: { provider: 'local', voiceId: 'Anna' } });
  expect(fittingSettings(free)).toEqual({ voiceId: 'Anna', language: 'de' });
  expect(fittingSettings(paid)).toEqual({ voiceId: 'rachel' });
});
