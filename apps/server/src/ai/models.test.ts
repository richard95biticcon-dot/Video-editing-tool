import type { Asset, Estimate, GenerateRequest } from '@cutroom/core';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { make, tempDir } from '../testing';
import { MODELS } from './catalog';
import { NEEDED, PROMPTS, openLab, samples, type Lab } from './testing';

/** Every model once from the request to the file, against a stand-in that is as strict as the vendors' documentation. */
let lab: Lab;
let given: Record<'image' | 'endImage' | 'video' | 'small' | 'audio' | 'mask', Asset>;

beforeAll(async () => {
  lab = await openLab();
  const folder = tempDir('models');
  const image = await lab.add(samples.picture(folder), { kind: 'image' });
  given = {
    image, endImage: image, video: await lab.add(samples.clip(folder), { kind: 'video' }), audio: await lab.add(samples.sound(folder), { kind: 'audio' }), mask: await lab.add(samples.mask(folder), { kind: 'image' }),
    // Work on every frame of a large picture takes long here, and no vendor asks for a large one.
    small: await lab.add(make(`${folder}/small.mp4`, '-f', 'lavfi', '-i', 'testsrc2=s=320x180:r=10:d=3', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p'), { kind: 'video' }),
  };
});
afterAll(() => lab.close());

const RUNS = MODELS.filter((m) => m.run ?? m.listen);

it.concurrent.each(RUNS.map((m) => [m.id, m] as const))('%s', async (id, { capability, needsPrompt, script, params, inputs, provider }) => {
  const wants = (input: string) => [...inputs.required, ...inputs.optional].some((i) => i === input);
  const clip = capability === 'remove-video-background' || capability === 'repair-video' ? given.small : given.video;
  const request: Omit<GenerateRequest, 'projectId'> = {
    capability, modelId: id, approvedUsd: 100,
    prompt: needsPrompt || script || id === 'local/sound-effects' ? (PROMPTS[capability] ?? 'A steel pan on a gas flame') : '',
    inputs: { ...(wants('image') && { image: given.image.id }), ...(wants('endImage') && { endImage: given.endImage.id }), ...(inputs.required.includes('video') && { video: clip.id }), ...(inputs.required.includes('audio') && { audio: given.audio.id }), ...(wants('mask') && { mask: given.mask.id }), ...(wants('references') && { references: [given.image.id] }) },
    params: { ...(params.some((p) => p.key === 'seconds') && { seconds: 4 }), ...NEEDED[id] },
  };
  const { usd } = await lab.api<Estimate>('POST', '/ai/estimate', { projectId: lab.projectId, ...request });
  const { job, asset } = await lab.generate(request);
  const done = await lab.ended(job.id);
  expect(done.error).toBeUndefined();
  expect(done.status).toBe('done');
  const made = await lab.ready(done.assetIds?.[0] ?? asset.id);
  if (capability !== 'transcribe') expect(made.ai).toMatchObject({ provider, model: id, capability });
  if (capability === 'voiceover' || capability === 'transcribe') expect(made.hasTranscript).toBe(true);
  expect(done.assetIds?.length).toBe(capability === 'split-sound' ? 3 : undefined);
  if (capability.startsWith('remove-')) expect(made.hasAlpha).toBe(true);
  if (usd) expect(done.costUsd! / usd, 'what it cost, compared with the estimate').toBeGreaterThan(0.3);
}, 120_000);
