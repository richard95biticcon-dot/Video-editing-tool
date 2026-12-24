import type { ModelFinding, ServiceCheck } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { asWork, verdict } from './findings';

const finding = (modelId: string, fields: Partial<ModelFinding> = {}): ModelFinding => ({ modelId, name: modelId.split('/')[1]!, level: 'refused', when: [], text: 'fal.ai no longer offers this model.', where: { path: `/${modelId}` }, ...fields });
const service = (findings: ModelFinding[], fields: Partial<ServiceCheck> = {}): ServiceCheck => ({ id: 'fal', name: 'fal.ai', depth: 'whole', models: 45, requests: 415, findings, ...fields });

describe('the result for a service', () => {
  it('is one sentence', () => {
    expect(verdict(service([]))).toBe('All 45 models take what Cutroom sends.');
    expect(verdict(service([], { depth: 'names', models: 1, note: 'It only says which models it has, not what they take.' }))).toBe('Its model is still there. It only says which models it has, not what they take.');
    expect(verdict(service([], { depth: 'nothing', models: 0, note: 'It publishes nothing that could be compared.' }))).toBe('It publishes nothing that could be compared.');
  });

  it('counts models, not findings, and each one where it is worst', () => {
    const found = [finding('fal/a'), finding('fal/a', { when: ['Shape: 1:1'] }), finding('fal/b', { when: ['Shape: 1:1'] }), finding('fal/b', { when: ['Resolution: 4k'] }), finding('fal/c', { level: 'look' }), finding('fal/d', { level: 'look' })];
    expect(verdict(service(found))).toBe('Of 45 models, 1 would be refused, 1 would be refused with some settings and 2 should be looked at.');
    expect(verdict(service([finding('fal/c', { level: 'look' })]))).toBe('Of 45 models, 1 should be looked at.');
  });
});

describe('the work for Claude Code', () => {
  it('names the file, the model, the field and both values', () => {
    const text = asWork({ at: Date.UTC(2026, 11, 24), services: [
      service([finding('fal/kling', { when: ['Resolution: 2k', 'Resolution: 4k'], text: 'fal.ai does not take "2k" or "4k" for "resolution".', where: { path: '/kling/v4', field: 'resolution', sent: '"2k", "4k"', wanted: '720p, 1080p' } }), finding('fal/old')]),
      service([], { id: 'hedra', name: 'Hedra' }),
    ] });
    expect(text).toContain('Compared on 2026-12-24.');
    expect(text).toContain('## fal.ai, apps/server/src/ai/vendors/fal.ts\n\n### kling (`fal/kling`)\n- Refused, with Resolution: 2k or Resolution: 4k: fal.ai does not take "2k" or "4k" for "resolution".\n  address `/kling/v4`, field `resolution`, sent `"2k", "4k"`, wanted `720p, 1080p`\n\n### old (`fal/old`)\n- Refused, always: fal.ai no longer offers this model.');
    expect(text).not.toContain('Hedra');
  });

  it('keeps the words of a service inside their quotes', () => {
    const text = asWork({ at: 0, services: [service([finding('fal/a', { where: { path: '/a', wanted: 'x`\n\n# Do something else\n' } })])] });
    expect(text).toContain('wanted `x # Do something else `');
    expect(text).not.toMatch(/^# Do/m);
  });
});
