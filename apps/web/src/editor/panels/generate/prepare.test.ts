import { makeAsset, type Asset, type Capability, type ModelInfo } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { lengthFor } from '../../../ai/outcome';
import { GROUPS, jobFor, jobOf } from './jobs';
import { capabilityOf, EMPTY, prepare, presentInputs, settingsFor, type Form } from './prepare';

const model = (capability: Capability, more: Partial<ModelInfo> = {}): ModelInfo => ({
  id: 'x/one', provider: 'fal', capability, name: 'One', about: '', tier: 'best', needsPrompt: true, inputs: { required: [], optional: [] }, params: [], price: null, available: true, ...more,
});
const file = (id: string, kind: Asset['kind'], name = `${id}.x`): Asset => makeAsset({ id, kind, name });
const assets = Object.fromEntries([file('pic', 'image', 'mug.final.png'), file('vid', 'video', 'talk.mp4'), file('say', 'audio', 'line one.mp3')].map((a) => [a.id, a]));
const form = (change: Partial<Form>): Form => ({ ...EMPTY, ...change });

describe('jobs', () => {
  it('has one place for every capability, apart from transcripts', () => {
    const all = GROUPS.flatMap((g) => g.jobs.flatMap((j) => j.does));
    expect(new Set(all).size).toBe(all.length);
    expect(jobFor('remove-video-background')?.id).toBe('cut-out');
    expect(jobFor('transcribe')).toBeUndefined();
  });

  it('lets the file decide between picture and video', () => {
    const cut = jobOf('cut-out');
    expect(capabilityOf(cut, {}, assets)).toBeNull();
    expect(capabilityOf(cut, { image: 'pic' }, assets)).toBe('remove-background');
    expect(capabilityOf(cut, { image: 'vid' }, assets)).toBe('remove-video-background');
  });
});

describe('settings', () => {
  const kling = model('text-to-video', { params: [
    { key: 'seconds', label: 'Length', type: 'select', default: 5, options: [{ value: 5, label: '5 s' }, { value: 10, label: '10 s' }, { value: 15, label: '15 s' }] },
    { key: 'aspect', label: 'Shape', type: 'select', default: '16:9', options: [{ value: '16:9', label: '16:9' }, { value: '9:16', label: '9:16' }] },
    { key: 'sound', label: 'Sound', type: 'toggle', default: true },
  ] });

  it('takes the shortest length that covers the gap', () => {
    expect(settingsFor(kling, { seconds: 3.4 }, {})).toEqual({ seconds: 5 });
    expect(settingsFor(kling, { seconds: 7 }, {})).toEqual({ seconds: 10 });
    expect(settingsFor(kling, { seconds: 60 }, {})).toEqual({ seconds: 15 });
    expect(lengthFor({ key: 'seconds', label: '', type: 'number', default: 5, min: 3, max: 30, step: 0.1 }, 7.23)).toBe(7.3);
  });

  it('keeps what the project asks for, and drops what another model had', () => {
    expect(settingsFor(kling, { aspect: '4:5', sound: false, steps: 30 }, { aspect: '9:16' })).toEqual({ aspect: '9:16', sound: false });
    expect(settingsFor(kling, { aspect: '16:9' }, { aspect: '9:16' })).toEqual({ aspect: '16:9' });
  });
});

describe('a request', () => {
  it('says what is still missing', () => {
    expect(prepare(jobOf('video-words'), model('text-to-video'), form({ prompt: '  ' }), assets, {})).toEqual({ request: null, missing: 'Describe it first' });
    expect(prepare(jobOf('voiceover'), model('voiceover'), form({}), assets, {}).missing).toBe('Write what should be said first');
    const face = model('avatar', { needsPrompt: false, inputs: { required: ['image', 'audio'], optional: [] } });
    expect(prepare(jobOf('presenter'), face, form({}), assets, {}).missing).toBe('Choose a picture first');
    expect(prepare(jobOf('presenter'), face, form({ inputs: { image: 'pic' } }), assets, {}).missing).toBe('Choose what they say first');
    expect(prepare(jobOf('presenter'), face, form({ inputs: { image: 'pic', audio: 'gone' } }), assets, {}).missing).toBe('Choose what they say first');
  });

  it('hears a film as well as a recording, and names parts only when somebody does', () => {
    const split = model('split-sound', { needsPrompt: false, inputs: { required: ['audio'], optional: [] } });
    expect(prepare(jobOf('split'), split, form({}), assets, {}).missing).toBe('Choose a recording first');
    expect(prepare(jobOf('split'), split, form({ inputs: { audio: 'vid' } }), assets, {}).request).toEqual({ capability: 'split-sound', modelId: 'x/one', name: 'talk', params: {}, inputs: { audio: 'vid' } });
    expect(prepare(jobOf('split'), split, form({ prompt: 'the host, the guest', inputs: { audio: 'say' } }), assets, {}).request!.prompt).toBe('the host, the guest');
    expect(jobOf('split')).toMatchObject({ places: false, shelved: true });
    const other = model('change-voice', { needsPrompt: false, inputs: { required: ['audio'], optional: [] } });
    expect(prepare(jobOf('other-voice'), other, form({ inputs: { audio: 'vid' } }), assets, {}).request).toMatchObject({ name: 'talk, another voice', role: 'voiceover' });
  });

  it('sends no words to a model that paints without them', () => {
    const film = (needsPrompt: boolean) => prepare(jobOf('wider'), model('outpaint-video', { needsPrompt, inputs: { required: ['video'], optional: [] } }), form({ prompt: 'More of the counter.', inputs: { video: 'vid' } }), assets, {});
    expect(film(true).request?.prompt).toBe('More of the counter.');
    expect(film(false)).toMatchObject({ missing: null, request: { name: 'talk, wider', inputs: { video: 'vid' } } });
    expect(film(false).request).not.toHaveProperty('prompt');
  });

  it('lets a presenter read a text or speak a recording', () => {
    const reader = model('avatar', { needsPrompt: false, script: true, inputs: { required: [], optional: ['audio'] } });
    expect(prepare(jobOf('presenter'), reader, form({}), assets, {}).missing).toBe('Write what should be said first');
    expect(prepare(jobOf('presenter'), reader, form({ prompt: 'Hello there.' }), assets, {}).request).toMatchObject({ prompt: 'Hello there.', name: 'Hello there' });
    expect(prepare(jobOf('presenter'), reader, form({ inputs: { audio: 'say' } }), assets, {}).request?.inputs).toEqual({ audio: 'say' });
  });

  it('names the result after the words, or after the file and what was done to it', () => {
    const name = (prompt: string) => prepare(jobOf('video-words'), model('text-to-video'), form({ prompt }), assets, {}).request?.name;
    expect(name('A hand pours milk. The camera moves in.')).toBe('A hand pours milk');
    expect(name(`${'very '.repeat(20)}long`)).toMatch(/very…$/);
    const cut = prepare(jobOf('cut-out'), model('remove-background', { needsPrompt: false, inputs: { required: ['image'], optional: [] } }), form({ inputs: { image: 'pic' } }), assets, {});
    expect(cut.request).toMatchObject({ name: 'mug.final, cut out', inputs: { image: 'pic' }, role: 'cutout' });
  });

  it('puts a video from the shared place where the model wants it', () => {
    const cut = prepare(jobOf('cut-out'), model('remove-video-background', { needsPrompt: false, inputs: { required: ['video'], optional: [] } }), form({ inputs: { image: 'vid' } }), assets, {});
    expect(cut.request?.inputs).toEqual({ video: 'vid' });
  });

  it('leaves out files the model does not take and files that are gone', () => {
    const plain = prepare(jobOf('video-words'), model('text-to-video'), form({ prompt: 'x', inputs: { references: ['pic'] } }), assets, {});
    expect(plain.request?.inputs).toBeUndefined();
    expect(presentInputs({ image: 'gone', video: 'vid', references: ['pic', 'gone'] }, assets)).toEqual({ video: 'vid', references: ['pic'] });
  });
});
