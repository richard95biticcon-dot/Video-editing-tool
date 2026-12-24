/**
 * A stand-in for the local server, with three filled projects that live in memory. For building and trying screens without
 * keys, without cost and without real footage. Started by start.ts.
 */
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { SOUNDS } from '../../apps/server/src/ai/local/sounds';
import { Ffmpeg } from '../../apps/server/src/ffmpeg';
import { Films } from '../../apps/server/src/films';
import { findTools } from '../../apps/server/src/locate';
import { Paths } from '../../apps/server/src/paths';
import { tar, untar } from '../../apps/server/src/tar';
import * as core from '../../packages/core/src/index';
import { makeClients } from './clients';
import { makePoster, posterLayer, posterLayers, takePosterLayer } from './layers';
import { follow } from './links';
import { makeShelf } from './shelf';

const here = dirname(fileURLToPath(import.meta.url));
/** Made by start.ts, and thrown away without loss. */
const work = join(here, '.work');
const media = join(work, 'media');
await makePoster(media);
const peaks = new Map<string, Uint8Array>();
const pcm = (name: string) => {
  const f = new Float32Array(new Uint8Array(readFileSync(join(media, `${name}.pcm`))).buffer);
  const data = new Uint8Array(Math.ceil(f.length / core.PEAKS_BUCKET));
  for (let i = 0; i < data.length; i++) { let m = 0; for (let j = i * core.PEAKS_BUCKET; j < Math.min(f.length, (i + 1) * core.PEAKS_BUCKET); j++) m = Math.max(m, Math.abs(f[j]!)); data[i] = core.peakToByte(m); }
  return core.encodePeaks({ sampleRate: 48000, bucket: core.PEAKS_BUCKET, data });
};
for (const n of ['wide', 'tall', 'tutorial', 'music', 'voice']) peaks.set(`/media/${n}.peaks`, pcm(n));

const words = 'Most people cut their videos the slow way. I did too. Then I tried cut room and the first draft took four minutes. Here is exactly how it works. You drop the footage in and it finds the best line.'.split(' ');
const transcript = (assetId: string): core.Transcript => ({ assetId, language: 'en', provider: 'fixture', words: words.map((text, i) => ({ text, start: 0.4 + i * 0.36 + (/[.]$/.test(words[i - 1] ?? '') ? 0.25 : 0), end: 0.4 + i * 0.36 + 0.3, speaker: i < 24 ? 'Ana' : 'Ben', confidence: text === 'cut' || text === 'room' ? 0.4 : 0.95 })) });

function make(kind: core.ProjectKind, name: string): core.Project {
  let p = core.makeProject(name, kind);
  const f = (n: string, ext: string) => ({ original: `/media/${n}.${ext}`, proxy: `/media/${n}.${ext}`, peaks: `/media/${n}.peaks`, thumbs: `/media/${n}.sheet.jpg`, poster: `/media/${n}.poster.jpg` });
  const sheet = (count: number, width: number, height: number) => ({ cols: 8, rows: 8, count, interval: 1, width, height });
  const bins = [{ id: 'bin_shoot', name: 'Shoot day 1', parentId: null }, { id: 'bin_music', name: 'Music', parentId: null }];
  const assets = [
    core.makeAsset({ id: 'ast_wide', kind: 'video', name: 'interview wide.mp4', duration: 24, width: 1280, height: 720, fps: 30, hasAudio: true, mime: 'video/mp4', sizeBytes: 10202825, files: f('wide', 'mp4'), thumbs: sheet(24, 160, 90), hasTranscript: true, binId: 'bin_shoot', role: 'talking-head', scenes: [8, 16], loudness: -19 }),
    core.makeAsset({ id: 'ast_tall', kind: 'video', name: 'phone b-roll.mov', duration: 12, width: 720, height: 1280, fps: 30, hasAudio: true, mime: 'video/mp4', sizeBytes: 851199, files: f('tall', 'mp4'), thumbs: sheet(12, 160, 284), role: 'broll' }),
    ...(kind === 'clip' ? [core.makeAsset({ id: 'ast_tutorial', kind: 'video', name: 'screen tutorial.mp4', duration: 20, width: 1280, height: 720, fps: 30, hasAudio: true, mime: 'video/mp4', sizeBytes: 1400000, files: f('tutorial', 'mp4'), thumbs: sheet(20, 160, 90), hasTranscript: true })] : []),
    core.makeAsset({ id: 'ast_product', kind: 'image', name: 'bottle.png', width: 1200, height: 1200, mime: 'image/png', sizeBytes: 12488, files: { original: '/media/product.png', poster: '/media/product.poster.jpg' }, role: 'product' }),
    core.makeAsset({ id: 'ast_music', kind: 'audio', name: 'late night.mp3', duration: 30, hasAudio: true, mime: 'audio/mpeg', sizeBytes: 240429, files: { original: '/media/music.mp3', peaks: '/media/music.peaks' }, role: 'music', bpm: 120, beats: Array.from({ length: 60 }, (_, i) => i * 0.5), binId: 'bin_music' }),
    core.makeAsset({ id: 'ast_voice', kind: 'audio', name: 'voiceover take 2.mp3', duration: 9, hasAudio: true, mime: 'audio/mpeg', sizeBytes: 72533, files: { original: '/media/voice.mp3', peaks: '/media/voice.peaks' }, role: 'voiceover', ai: { provider: 'elevenlabs', model: 'eleven_multilingual_v2', capability: 'voiceover', prompt: 'warm, unhurried', at: Date.now() } as never }),
    core.makeAsset({ id: 'ast_busy', kind: 'video', name: 'big export.mkv', duration: 95, width: 3840, height: 2160, fps: 24, hasAudio: true, status: 'processing', files: {} }),
    ...(kind === 'clip' ? [] : [core.makeAsset({ id: 'ast_poster', kind: 'image', name: 'Halden launch poster.psd', width: 800, height: 1000, mime: 'image/psd', sizeBytes: statSync(join(media, 'poster.psd')).size, files: { original: '/media/poster.psd', mezzanine: '/media/poster.png', poster: '/media/poster.png' } })]),
    core.makeAsset({ id: 'ast_bad', kind: 'video', name: 'broken clip.mp4', status: 'error', error: 'This file is damaged or is not a video.', files: {} }),
  ];
  const run = (n: string, input: unknown, actor: 'human' | 'ai' = 'human') => { const r = core.runCommand(p, n, input, { actor, transcripts: { ast_wide: transcript('ast_wide') } }); p = r.project; return r.output as Record<string, string>; };
  run('add_assets', { assets, bins });
  if (kind === 'edit') {
    run('add_clip', { assetId: 'ast_wide', at: 0, from: 0, to: 6 });
    run('add_clip', { assetId: 'ast_wide', from: 8, to: 15 });
    run('add_clip', { assetId: 'ast_tall', at: 3, duration: 2.5, role: 'broll' });
    const still = run('add_clip', { assetId: 'ast_product', at: 9, duration: 3, role: 'broll', fit: 'contain' }, 'ai');
    run('set_motion', { clipIds: [still.clipId], in: { id: 'pop' } });
    run('add_text', { text: 'Stop cutting\n*the slow way*', at: 0.3, duration: 2.6, preset: 'headline' });
    run('add_captions', { preset: 'punch' });
    run('add_clip', { assetId: 'ast_music', at: 0, duration: 13, role: 'music' });
    run('add_clip', { assetId: 'ast_voice', at: 6.5, role: 'voice' });
    run('add_marker', { at: 6, name: 'Reveal' });
    const seq = p.sequences[p.activeSequenceId]!;
    run('set_transition', { clipIds: [seq.tracks[0]!.clips[1]!.id], where: 'start', type: 'dissolve', seconds: 0.5 });
  }
  if (kind === 'clip') {
    run('set_clip_settings', { sourceAssetId: 'ast_wide', step: 'moments', topic: 'cutting video faster' });
    const { candidates } = run('add_candidates', { assetId: 'ast_wide', candidates: [
      { start: 0, end: 9, title: 'Everyone cuts the slow way', headline: 'Stop cutting the slow way', hookLine: 'Most people cut their videos the slow way.', why: 'Opens on a claim people recognise themselves in.', score: 86 },
      { start: 9, end: 15, title: 'How it finds the best line', headline: 'It finds the line for you', hookLine: 'Here is exactly how it works.', why: 'Shows how it is done, and ends on the result.', score: 71 },
    ] }, 'ai') as unknown as { candidates: { id: string }[] };
    run('set_candidate', { candidateId: candidates[0]!.id, status: 'kept' });
  }
  if (kind === 'ad') {
    run('set_product', { name: 'Halden pan', url: 'https://halden.example', price: '$89', offer: '15% off this week', benefits: ['Nothing sticks', 'Lasts for ten years'], imageAssetIds: ['ast_product'] });
    run('add_hooks', { hooks: [{ verbal: 'Stop scrubbing pans.', onScreen: 'Stop scrubbing' }, { verbal: 'I threw away every pan I own.', onScreen: 'I threw them all away' }] }, 'ai');
    run('add_script', { title: 'The pan that stays clean', beats: [
      { role: 'hook', vo: 'Stop scrubbing pans.', overlay: 'Stop scrubbing', seconds: 2.5, visual: 'A burnt pan in the sink', assetId: 'ast_tall' },
      { role: 'demo', vo: 'Eggs slide right off this one, without any oil.', overlay: 'No oil', seconds: 5, visual: 'An egg slides out of the pan', assetId: 'ast_wide' },
      { role: 'offer', vo: 'Fifteen percent off, this week only.', overlay: '15% off', seconds: 3.5, visual: 'The pan on a white background', assetId: 'ast_product' },
    ] }, 'ai');
    run('set_ad_settings', { platforms: ['tiktok'], step: 'storyboard' });
  }
  // The commands freeze what they return, so rename on a copy.
  return { ...p, id: `prj_${kind}` };
}

const projects = new Map((['edit', 'ad', 'clip'] as const).map((k) => [`prj_${k}`, { project: make(k, { edit: 'Launch film', ad: 'Halden pan ads', clip: 'Episode 41 clips' }[k]), rev: 1, jobs: [] as core.Job[], assets: new Map<string, core.Asset>() }]));
/** An export that another project plays as footage. */
const FOOTAGE = 'job_8';
projects.get('prj_edit')!.jobs.push(
  { id: 'job_1', projectId: 'prj_edit', kind: 'generate', title: 'Pour shot, slow push-in', status: 'running', progress: 0.4, createdAt: Date.now() - 40000, updatedAt: Date.now(), provider: 'fal', modelId: 'fal/kling', estimateUsd: 1.18, message: 'Rendering at the vendor' },
  { id: 'job_2', projectId: 'prj_edit', kind: 'export', title: 'Launch film 9x16', status: 'done', progress: 1, createdAt: Date.now() - 400000, updatedAt: Date.now() - 300000, downloadUrl: '/media/tall.mp4', fileName: 'Launch film 9x16.mp4', sizeBytes: 8512000 },
  { id: 'job_4', projectId: 'prj_edit', kind: 'export', title: 'Launch film 16x9', status: 'done', progress: 1, createdAt: Date.now() - 7600000, updatedAt: Date.now() - 7500000, downloadUrl: '/media/wide.mp4', fileName: 'Launch film 16x9.mp4', sizeBytes: 3120000 },
  { id: 'job_5', projectId: 'prj_edit', kind: 'export', title: 'Launch film master', status: 'done', progress: 1, createdAt: Date.now() - 9600000, updatedAt: Date.now() - 9500000, downloadUrl: '/media/tall.mp4', fileName: 'Launch film master.mov', sizeBytes: 412000000 },
  // Two that are older. The first cannot be deleted.
  { id: FOOTAGE, projectId: 'prj_edit', kind: 'export', title: 'Launch film teaser', status: 'done', progress: 1, createdAt: Date.now() - 45 * 864e5, updatedAt: Date.now() - 45 * 864e5, downloadUrl: '/media/tall.mp4', fileName: 'Launch film teaser.mp4', sizeBytes: 5240000 },
  { id: 'job_9', projectId: 'prj_edit', kind: 'export', title: 'Launch film first cut', status: 'done', progress: 1, createdAt: Date.now() - 12 * 864e5, updatedAt: Date.now() - 12 * 864e5, downloadUrl: '/media/tall.mp4', fileName: 'Launch film first cut.mp4', sizeBytes: 9870000 },
  // One that stopped in the middle, and one that another window draws.
  { id: 'job_6', projectId: 'prj_edit', kind: 'export', title: 'Launch film 4x5', status: 'failed', idle: true, progress: 0.62, createdAt: Date.now() - 700000, updatedAt: Date.now() - 600000, fileName: 'Launch film 4x5.mp4', error: { code: 'browser', message: 'The picture of "phone b-roll.mov" is damaged at 0:07.', hint: 'Import the file again, then carry on.' } },
  { id: 'job_7', projectId: 'prj_edit', kind: 'export', title: 'Launch film YouTube', status: 'running', progress: 0.35, createdAt: Date.now() - 60000, updatedAt: Date.now(), fileName: 'Launch film YouTube.mp4', message: '164 of 465 frames' },
  { id: 'job_3', projectId: 'prj_edit', kind: 'generate', title: 'Voiceover take 3', status: 'failed', progress: null, createdAt: Date.now() - 500000, updatedAt: Date.now() - 450000, error: { code: 'vendor', message: 'ElevenLabs refused the request: this voice was removed.', hint: 'Pick another voice and try again.' } },
);
const provider = (id: core.ProviderId, name: string, unlocks: string, hasKey = false): core.ProviderStatus => ({ id, name, unlocks, keyUrl: `https://example.com/${id}`, keyHint: 'sk-…', hasKey, source: hasKey ? 'saved' : null, last4: hasKey ? '9f2c' : null });
const settings: core.Settings = { claudeModel: core.CLAUDE_MODELS[0].id, providers: [provider('anthropic', 'Claude', 'The copilot, hooks, scripts and finding the best moments'), provider('fal', 'fal', 'AI video, images and lip sync'), provider('elevenlabs', 'ElevenLabs', 'Voiceover, captions, music and sound effects', true), provider('openai', 'OpenAI', 'Images and transcription'), provider('google', 'Google', 'Images and video'), provider('heygen', 'HeyGen', 'Talking avatars'), provider('hedra', 'Hedra', 'Talking photos'), provider('pexels', 'Pexels', 'Free stock footage'), provider('pixabay', 'Pixabay', 'Free stock footage')], monthlyBudget: 50, askAbove: 0.5, defaults: {}, copilotEffort: 'medium', dataDir: '/home/you/Cutroom', ffmpeg: { version: '6.1.1', encoders: ['libx264', 'libx265'] } };
const spend: core.SpendSummary = { today: 1.4, month: 12.38, byProvider: { anthropic: 3.2, elevenlabs: 1.18, fal: 8 }, byProject: { prj_edit: 6.1 }, monthlyBudget: 50 };
const TYPES: Record<string, string> = { mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', mp3: 'audio/mpeg', wav: 'audio/wav' };

// Models, with the shapes the real catalog has.
const seconds = (d: number, max = 10): core.ModelParam => ({ key: 'seconds', label: 'Length', type: 'number', default: d, min: 3, max, step: 1 });
const aspect: core.ModelParam = { key: 'aspect', label: 'Shape', type: 'select', default: '9:16', options: ['9:16', '1:1', '4:5', '16:9'].map((v) => ({ value: v, label: v })) };
const quality: core.ModelParam = { key: 'resolution', label: 'Resolution', type: 'select', default: '720p', options: ['720p', '1080p'].map((v) => ({ value: v, label: v })) };
const m = (id: string, capability: core.Capability, name: string, about: string, price: core.ModelInfo['price'], more: Partial<core.ModelInfo> = {}): core.ModelInfo => ({ id, provider: id.split('/')[0] as core.ProviderId, capability, name, about, tier: 'standard', needsPrompt: true, inputs: { required: [], optional: [] }, params: [], price, available: true, ...more });
const inBrowser = { free: true, inBrowser: true, needsPrompt: false, isDefault: true } as const;
const listens: Partial<core.ModelInfo> = { needsPrompt: false, inputs: { required: ['audio'], optional: [] } };
const MODELS: core.ModelInfo[] = [
  m('fal/flux-2', 'text-to-image', 'FLUX 2', 'Sharp product pictures and scenes', { unit: 'image', usd: 0.03 }, { isDefault: true, params: [aspect] }),
  m('google/gemini-nano-banana-3', 'edit-image', 'Nano Banana 3', 'Puts your product into a new scene and keeps it true to the photo', { unit: 'image', usd: 0.04 }, { isDefault: true, inputs: { required: ['image'], optional: ['references'], maxReferences: 4 }, params: [aspect] }),
  m('fal/kling-v4', 'text-to-video', 'Kling 4', 'Best motion and realism', { unit: 'second', usd: 0.235 }, { tier: 'best', isDefault: true, params: [seconds(5), aspect] }),
  m('fal/h3-max-turbo', 'text-to-video', 'H3 Max Turbo', 'Cheap and quick for b-roll', { unit: 'second', usd: 0.04 }, { tier: 'fast', params: [seconds(6), aspect] }),
  m('fal/kling-v4-image', 'image-to-video', 'Kling 4 from a picture', 'Brings a product photo to life', { unit: 'second', usd: 0.235 }, { isDefault: true, inputs: { required: ['image'], optional: ['endImage'] }, params: [seconds(5)] }),
  m('elevenlabs/eleven_v4', 'voiceover', 'Eleven v4', 'Most natural delivery', { unit: 'thousand characters', usd: 0.1 }, { isDefault: true, params: [{ key: 'voiceId', label: 'Voice', type: 'text', default: 'v1' }, { key: 'speed', label: 'Speed', type: 'number', default: 1, min: 0.7, max: 1.2, step: 0.05 }] }),
  m('local/computer-voice', 'voiceover', 'Computer voice', 'A placeholder to time the edit. Not for publishing', null, { free: true, params: [] }),
  m('elevenlabs/scribe_v3', 'transcribe', 'Scribe v3', 'Accurate words, timings and speakers', { unit: 'hour', usd: 0.4 }, { isDefault: true, voicesApart: true, needsPrompt: false, inputs: { required: ['audio'], optional: [] } }),
  m('local/whisper', 'transcribe', 'Whisper in your browser', 'Free and private, slower', null, { ...inBrowser, isDefault: false, inputs: { required: ['audio'], optional: [] } }),
  m('elevenlabs/isolator', 'clean-voice', 'Voice Isolator', 'Leaves only the voice', { unit: 'minute', usd: 0.12 }, { ...listens, isDefault: true }),
  m('elevenlabs/voice-changer-v2', 'change-voice', 'Eleven Voice Changer v2', 'Says the same thing in another voice, with the pauses, the emphasis and the mood of the recording', { unit: 'minute', usd: 0.12 }, { ...listens, tier: 'best', isDefault: true, limits: { length: [0, 300] }, params: [
    { key: 'voiceId', label: 'Voice', type: 'text', default: 'v1' }, { key: 'stability', label: 'Steadiness', type: 'number', default: 0.5, min: 0, max: 1, step: 0.05 }, { key: 'clean', label: 'Take out the background first', type: 'toggle', default: false, about: 'Music, noise and echo would otherwise be taken for a part of the voice.' },
  ] }),
  m('fal/chatterbox-hd-voice-changer', 'change-voice', 'Chatterbox HD', 'Says the same thing in one of nine voices, for two cents a minute', { unit: 'minute', usd: 0.02 }, { ...listens, tier: 'fast', params: [{ key: 'voice', label: 'Voice', type: 'select', default: 'Aurora', options: ['Aurora', 'Blade', 'Britney', 'Carl', 'Cliff', 'Richard', 'Rico', 'Siobhan', 'Vicky'].map((v) => ({ value: v, label: v })) }] }),
  m('fal/seed-audio-1.5-split', 'split-sound', 'Seed Audio 1.5', 'Takes a recording apart into the voice, the music and the effects, each in a file of its own', { unit: 'minute and part', usd: 0.05 }, { ...listens, tier: 'best', isDefault: true, limits: { length: [2, 360] } }),
  m('elevenlabs/sfx', 'sound-effect', 'ElevenLabs sound effects', 'Any sound you can describe', { unit: 'item', usd: 0.08 }, { isDefault: true, params: [seconds(2, 22)] }),
  m('local/sound', 'sound-effect', 'Built-in sounds', 'Whooshes, pops, clicks and hits', null, { free: true, needsPrompt: false, params: [{ key: 'sound', label: 'Sound', type: 'select', default: 'whoosh', options: Object.entries(SOUNDS).map(([value, { label }]) => ({ value, label })) }] }),
  m('elevenlabs/music', 'music', 'Eleven Music', 'Full tracks from a description', { unit: 'minute', usd: 0.5 }, { isDefault: true, params: [seconds(30, 300)] }),
  m('local/music', 'music', 'Built-in beds', 'Simple, free background beds', null, { free: true, needsPrompt: false, params: [{ key: 'mood', label: 'Mood', type: 'select', default: 'upbeat', options: ['upbeat', 'chill', 'driving', 'warm', 'tense'].map((v) => ({ value: v, label: v })) }, seconds(30, 300)] }),
  m('fal/avatar-6', 'avatar', 'Avatar 6', 'Makes the person in a picture say a recording', { unit: 'second', usd: 0.1 }, { tier: 'best', isDefault: true, needsPrompt: false, inputs: { required: ['image', 'audio'], optional: [] }, params: [quality] }),
  m('fal/avatar-6-turbo', 'avatar', 'Avatar 6 Turbo', 'The same for half the price, a little stiffer', { unit: 'second', usd: 0.05 }, { tier: 'fast', needsPrompt: false, inputs: { required: ['image', 'audio'], optional: [] }, params: [quality] }),
  m('heygen/presenter', 'avatar', 'HeyGen presenter', 'Somebody ready-made says your words', { unit: 'minute', usd: 3 }, { script: true, inputs: { required: [], optional: ['audio'] }, params: [{ key: 'avatarId', label: 'Presenter', type: 'text', default: '' }, { key: 'voiceId', label: 'Voice', type: 'text', default: '' }, aspect] }),
  m('fal/sync-lipsync', 'lipsync', 'Sync lipsync', 'Matches a mouth to new words', { unit: 'minute', usd: 3 }, { isDefault: true, needsPrompt: false, inputs: { required: ['video', 'audio'], optional: [] } }),
  m('fal/birefnet', 'remove-background', 'BiRefNet', 'Clean edges on hair and glass', { unit: 'image', usd: 0.01 }, { needsPrompt: false, inputs: { required: ['image'], optional: [] } }),
  m('local/flat-background', 'remove-background', 'Plain backdrop', 'For packshots on one colour', null, { ...inBrowser, inputs: { required: ['image'], optional: [] } }),
  m('local/magic-cut', 'remove-background', 'Click to select', 'Click the product, get it cut out', null, { ...inBrowser, isDefault: false, inputs: { required: ['image'], optional: [] }, params: [{ key: 'points', label: 'Points', type: 'text', default: '0.5,0.5' }] }),
  ...([['less-noise', 'Less noise'], ['steady-light', 'No flicker'], ['smooth-motion', 'Smooth slow motion']] as const).map(([id, name]) => m(`local/${id}`, 'repair-video', name, 'Free, on this computer', null, { free: true, needsPrompt: false, inputs: { required: ['video'], optional: [] } })),
  m('local/person-matte', 'remove-video-background', 'People, in your browser', 'Cuts people out of a video', null, { ...inBrowser, inputs: { required: ['video'], optional: [] } }),
  m('local/thing-matte', 'remove-video-background', 'Click to cut out', 'Click on a product, a pet or anything else, and it is cut out wherever it goes', null, { ...inBrowser, isDefault: false, inputs: { required: ['video'], optional: [] }, params: [{ key: 'points', label: 'Points', type: 'text', default: '' }] }),
  m('fal/ray-3.2-reframe', 'outpaint-video', 'Luma Ray 3.2 Reframe', 'Paints more of the scene around a video and leaves what was filmed as it is', { unit: 'second', usd: 0.12 }, { tier: 'best', isDefault: true, inputs: { required: ['video'], optional: [] }, params: [aspect, quality], limits: { length: [0, 9.95] } }),
  m('fal/ltx-2.3-reframe', 'outpaint-video', 'LTX 2.3 Reframe', 'Carries on what it sees at the edges, without words from you', { unit: 'second', usd: 0.1 }, { needsPrompt: false, inputs: { required: ['video'], optional: [] }, params: [aspect, quality], limits: { length: [0, 59.95] } }),
  m('fal/bria-video-eraser', 'erase-from-video', 'Bria Eraser', 'Takes one thing out of a video and leaves everything else as filmed', { unit: 'second', usd: 0.14 }, { tier: 'best', isDefault: true, inputs: { required: ['video'], optional: [] }, limits: { length: [0, 4.95] } }),
  m('fal/bria-video-eraser-points', 'erase-from-video', 'Bria Eraser, by a click', 'The same with a click on the thing in the first picture', { unit: 'second', usd: 0.14 }, { tier: 'best', needsPrompt: false, inputs: { required: ['video'], optional: [] }, params: [{ key: 'points', label: 'Where', type: 'text', default: '' }], limits: { length: [0, 4.95] } }),
  m('fal/kling-v4-erase', 'erase-from-video', 'Kling 4 Edit', 'For everything longer than 5 seconds. Draws the whole picture anew', { unit: 'second', usd: 0.282 }, { tier: 'best', inputs: { required: ['video'], optional: [] }, params: [quality], limits: { length: [3, 30] } }),
];
/** One service of each kind: something refused, all well, only names, nothing. */
const compared = (): core.ModelCheck => {
  const service = (id: core.ProviderId, name: string, depth: core.ServiceCheck['depth'], models: number, note?: string, findings: core.ModelFinding[] = []): core.ServiceCheck => ({ id, name, depth, models, requests: models * 9, ...(note && { note }), findings });
  const found = (modelId: string, name: string, level: 'refused' | 'look', when: string[], text: string, where: Partial<core.ModelFinding['where']> = {}): core.ModelFinding => ({ modelId, name, level, when, text, where: { path: `/${modelId}`, ...where } });
  return { at: Date.now(), services: [
    service('fal', 'fal.ai', 'whole', 45, undefined, [
      found('fal/kling-v4', 'Kling 4', 'refused', ['Resolution: 4k'], 'fal.ai does not take "4k" for "resolution". It takes 720p, 1080p.', { field: 'resolution', sent: '"4k"', wanted: '720p, 1080p' }),
      found('fal/birefnet', 'BiRefNet', 'refused', [], 'fal.ai no longer offers this model.'),
      found('fal/flux-2', 'FLUX 2', 'look', ['Shape: 4:5', 'Shape: 2:3', 'Shape: 21:9', 'With a reference picture'], 'fal.ai does not know "aspect" and passes over it, so this does nothing.', { field: 'aspect' }),
      found('fal/sync-lipsync', 'Sync lipsync', 'look', [], 'fal.ai asks $4 per minute now, and Cutroom reckons with $3.'),
      found('fal/avatar-6', 'Avatar 6', 'look', [], 'fal.ai calls this model outdated and may switch it off soon.'),
    ]),
    service('elevenlabs', 'ElevenLabs', 'whole', 9), service('google', 'Google Gemini', 'names', 9, 'It only says which models it has, not what they take.'),
    service('openai', 'OpenAI', 'nothing', 0, 'It answers this only to somebody with a key.'), service('heygen', 'HeyGen', 'nothing', 0, 'It publishes nothing that could be compared.'), service('hedra', 'Hedra', 'whole', 5),
  ] };
};
let lastCheck: core.ModelCheck | null = null;
const priceOf = (r: core.GenerateRequest) => {
  const model = MODELS.find((x) => x.id === r.modelId)!;
  const p = model.price;
  if (!p) return { model, usd: 0, explain: 'Free: this is made on your computer.' };
  const recording = r.inputs?.video ?? r.inputs?.audio;
  const sent = recording && assetOf(projects.get(r.projectId)!, recording)?.duration;
  const { from = 0, to = 0, seconds } = r.params ?? {};
  const usual = model.script && r.prompt ? r.prompt.split(/\s+/).length / 2.5 : p.unit === 'second' ? 5 : 30;
  const length = to ? Number(to) - Number(from) : Number(seconds ?? sent ?? (r as core.EstimateRequest).later?.audio ?? usual);
  const units = p.unit === 'second' ? length : p.unit.startsWith('minute') ? (length / 60) * (p.unit === 'minute' ? 1 : 3) : p.unit === 'hour' ? 0.01 : p.unit === 'thousand characters' ? (r.prompt?.length ?? 0) / 1000 : 1;
  return { model, usd: units * p.usd, explain: `${Number(units.toFixed(2))} × ${p.usd} USD per ${p.unit}.` };
};
const sockets = new Set<{ send(data: string): void }>();
const publish = (event: core.ServerEvent) => { for (const x of sockets) x.send(JSON.stringify(event)); };
const clients = makeClients(projects, transcript, publish);
const shelf = makeShelf(projects, clients, publish);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Entry = { project: core.Project; rev: number; jobs: core.Job[]; assets: Map<string, core.Asset> };
const assetOf = (entry: Entry, id: string) => entry.assets.get(id) ?? entry.project.assets[id]!;
const change = (entry: Entry, id: string, fields: Partial<core.Asset>) => { const next = { ...assetOf(entry, id), ...fields }; entry.assets.set(id, next); publish({ type: 'asset', projectId: entry.project.id, asset: next }); return next; };
const stand = (kind: core.AssetKind): Partial<core.Asset> => kind === 'image' ? { width: 1200, height: 1200, files: { original: '/media/product.png', poster: '/media/product.poster.jpg' } } : kind === 'audio' ? { duration: 9, hasAudio: true, hasVideo: false, files: { original: '/media/voice.mp3', peaks: '/media/voice.peaks' } } : { duration: 5, width: 720, height: 1280, fps: 30, files: { original: '/media/tall.mp4', proxy: '/media/tall.mp4', thumbs: '/media/tall.sheet.jpg', poster: '/media/tall.poster.jpg', peaks: '/media/tall.peaks' }, thumbs: { cols: 8, rows: 8, count: 5, interval: 1, width: 160, height: 284 } };

/** What comes of the sound of a file: as long as the part of it that was sent, and as loud. */
const heardFrom = (entry: Entry, r: core.GenerateRequest): Partial<core.Asset> => {
  const { files, duration, id } = assetOf(entry, (r.inputs?.audio ?? r.inputs?.video)!);
  const { from = 0, to = 0 } = r.params ?? {};
  return { kind: 'audio', files: { original: files.original, ...(files.peaks ? { peaks: files.peaks } : {}) }, duration: (Number(to) || duration) - Number(from), hasAudio: true, hasVideo: false, status: 'ready', ai: { provider: 'fal', model: priceOf(r).model.id, capability: r.capability, params: r.params, sourceAssetIds: [id] } as never };
};
/** Three parts, whatever is asked for. */
const partsOf = (entry: Entry, r: core.GenerateRequest): string[] => (['voiceover', 'music', 'sfx'] as const).map((role, i) => {
  const { name } = assetOf(entry, (r.inputs?.audio ?? r.inputs?.video)!);
  const part = core.makeAsset({ id: core.makeId('ast'), kind: 'audio', name: `${name.replace(/\.[^.]+$/, '')} ${['voice', 'music', 'effects'][i]}`, role, ...heardFrom(entry, r) });
  entry.assets.set(part.id, part);
  publish({ type: 'asset', projectId: entry.project.id, asset: part });
  return part.id;
});

async function generate(entry: Entry, r: core.GenerateRequest) {
  const quote = priceOf(r);
  const said = r.capability === 'voiceover' ? r.prompt : r.capability === 'avatar' ? (spoken.get(r.inputs?.audio ?? '') ?? r.prompt) : undefined;
  const transcribing = r.capability === 'transcribe';
  const splitting = r.capability === 'split-sound';
  const kind: core.AssetKind = /image$|background$/.test(r.capability) && r.capability !== 'remove-video-background' ? 'image' : /voice|sound|music/.test(r.capability) ? 'audio' : 'video';
  const asset = transcribing || splitting ? assetOf(entry, (r.inputs?.audio ?? r.inputs?.video)!) : core.makeAsset({ id: core.makeId('ast'), kind, name: r.name ?? r.prompt?.slice(0, 40) ?? r.capability, status: 'processing', ...(r.role ? { role: r.role } : {}), ...(r.tags ? { tags: r.tags } : {}), ai: { provider: quote.model.provider, model: quote.model.id, capability: r.capability, prompt: r.prompt, params: r.params ?? {}, sourceAssetIds: Object.values(r.inputs ?? {}).flat() } as never });
  entry.assets.set(asset.id, asset);
  let job: core.Job = { id: core.makeId('job'), projectId: entry.project.id, kind: transcribing ? 'transcribe' : splitting ? 'split' : 'generate', title: splitting ? `Taking "${asset.name}" apart` : (r.name ?? asset.name), status: 'running', progress: 0.1, createdAt: Date.now(), updatedAt: Date.now(), assetId: asset.id, provider: quote.model.provider, modelId: quote.model.id, estimateUsd: quote.usd, request: r };
  entry.jobs.push(job);
  const move = (fields: Partial<core.Job>) => { job = { ...job, ...fields, updatedAt: Date.now() }; entry.jobs = entry.jobs.map((j) => (j.id === job.id ? job : j)); publish({ type: 'job', job }); };
  void (async () => {
    await wait(1200); move({ progress: 0.6, message: 'Rendering at the vendor' }); await wait(1200);
    if (/\bfail\b/i.test(r.prompt ?? '')) { change(entry, asset.id, { status: 'error', error: 'The vendor refused this.' }); move({ status: 'failed', error: { code: 'vendor', message: 'The vendor refused this.', hint: 'Change the wording and try again.' } }); return; }
    if (splitting) return move({ status: 'done', progress: 1, costUsd: quote.usd, assetIds: partsOf(entry, r) });
    if (transcribing) { spoken.add(asset.id); change(entry, asset.id, { hasTranscript: true }); publish({ type: 'transcript', projectId: entry.project.id, assetId: asset.id }); }
    else if (r.capability === 'repair-video') {
      // The same film from its beginning, so what clips show stays in its place.
      const { files, thumbs, duration, width, height, fps, hasAudio } = assetOf(entry, r.inputs!.video!);
      change(entry, asset.id, { files, ...(thumbs ? { thumbs } : {}), duration, width, height, fps: fps * Number(r.params?.factor ?? 1), hasAudio, status: 'ready', ai: { ...asset.ai!, params: { ...r.params, from: 0, to: 0 }, sourceAssetIds: [r.inputs!.video!] } });
    } else if (/^(clean|change)-voice$/.test(r.capability)) change(entry, asset.id, heardFrom(entry, r));
    else change(entry, asset.id, { ...stand(kind), ...(kind === 'image' && r.role === 'talking-head' ? { width: 720, height: 1280, files: { original: '/media/person.png', poster: '/media/person.poster.jpg' } } : {}), status: 'ready', ...(said === undefined ? {} : { hasAudio: true, hasTranscript: true }), ...(/^remove-(video-)?background$/.test(r.capability) ? { hasAlpha: true, role: 'cutout' } : {}) });
    if (said !== undefined) { spoken.set(asset.id, said); publish({ type: 'transcript', projectId: entry.project.id, assetId: asset.id }); }
    move({ status: 'done', progress: 1, costUsd: quote.usd });
  })();
  return { job, asset };
}
const spoken = Object.assign(new Map<string, string>(), { add(id: string) { spoken.set(id, ''); } });

/**
 * Claude, scripted: replies/<purpose>.json next to this file. An object is streamed as JSON text (structured output). An array
 * is a list of turns for a conversation, one per request, each { text?, thinking?, tools?: [{ name, input }], stop? }; it starts
 * over after the last. What the app sent is saved as .work/last-<purpose>.json.
 */
const turn = new Map<string, number>();
async function claude(req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse, body: { model: string; messages?: unknown[] }) {
  const purpose = String(req.headers['x-cutroom-purpose'] ?? 'copilot');
  writeFileSync(join(work, `last-${purpose}.json`), JSON.stringify(body, null, 2));
  const file = join(here, 'replies', `${purpose}.json`);
  const script = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [{ text: `There is no scripted reply for "${purpose}".` }];
  // A new conversation starts at the first turn, wherever the last one was left.
  const n = (body.messages?.length ?? 0) < 2 ? 0 : (turn.get(purpose) ?? 0);
  const step = Array.isArray(script) ? script[n % script.length] : { text: JSON.stringify(script) };
  turn.set(purpose, n + 1);
  res.writeHead(200, { 'content-type': 'application/x-ndjson' });
  const say = async (event: unknown, ms = 0) => { res.write(JSON.stringify(event) + '\n'); if (ms) await wait(ms); };
  await say({ type: 'message_start', message: { id: `msg_${n}`, type: 'message', role: 'assistant', model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1200, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } });
  let index = 0;
  if (step.thinking) { await say({ type: 'content_block_start', index, content_block: { type: 'thinking', thinking: '', signature: '' } }); await say({ type: 'content_block_delta', index, delta: { type: 'thinking_delta', thinking: step.thinking } }, 200); await say({ type: 'content_block_delta', index, delta: { type: 'signature_delta', signature: 'sig' } }); await say({ type: 'content_block_stop', index: index++ }); }
  if (step.text) { await say({ type: 'content_block_start', index, content_block: { type: 'text', text: '' } }); for (const part of step.text.match(/[\s\S]{1,24}/g)) await say({ type: 'content_block_delta', index, delta: { type: 'text_delta', text: part } }, 8); await say({ type: 'content_block_stop', index: index++ }); }
  for (const tool of step.tools ?? []) { await say({ type: 'content_block_start', index, content_block: { type: 'tool_use', id: `toolu_${n}_${index}`, name: tool.name, input: {} } }); await say({ type: 'content_block_delta', index, delta: { type: 'input_json_delta', partial_json: JSON.stringify(tool.input) } }, 60); await say({ type: 'content_block_stop', index: index++ }); }
  await say({ type: 'message_delta', delta: { stop_reason: step.stop ?? (step.tools?.length ? 'tool_use' : 'end_turn'), stop_sequence: null }, usage: { output_tokens: 300 } });
  await say({ type: 'message_stop' });
  res.end();
}

const uploads = join(work, 'uploads', String(process.env.PORT ?? 4390));
mkdirSync(uploads, { recursive: true });
/** Real files, probed for real, so length and size are right. No proxy or waveform. */
function receive(entry: Entry, url: URL, bytes: Buffer) {
  const name = url.searchParams.get('name') ?? 'file';
  const id = core.makeId('ast');
  let file = `${id}.${name.split('.').pop()}`;
  writeFileSync(join(uploads, file), bytes);
  let facts: { streams: { codec_type: string; width?: number; height?: number; avg_frame_rate?: string }[]; format: { duration?: string; format_name?: string } };
  const probed = () => JSON.parse(execFileSync(findTools().ffprobe, ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', join(uploads, file)]).toString());
  try {
    facts = probed();
    // What a browser records does not know its own length. Packed once more, it does.
    if (!facts.format.duration && /matroska/.test(facts.format.format_name ?? '')) {
      const from = join(uploads, file);
      execFileSync(findTools().ffmpeg, ['-v', 'error', '-y', '-i', from, '-c', 'copy', join(uploads, (file = `${id}-whole.mkv`))]);
      facts = probed();
    }
  } catch { return { assets: [], bins: [], skipped: [{ name, reason: 'This is not a video, picture or sound file.' }] }; }
  const v = facts.streams.find((x) => x.codec_type === 'video');
  const a = facts.streams.find((x) => x.codec_type === 'audio');
  const still = v && /\.(png|jpe?g|webp|gif|avif)$/i.test(name);
  const [num, den] = (v?.avg_frame_rate ?? '0/1').split('/').map(Number);
  // What a browser records may claim 1000 pictures a second. That is the step of its clock.
  const fps = num! / den! > 120 ? 30 : num! / den!;
  const link =`/uploads/${file}`;
  const bins: core.Bin[] = [];
  let binId = url.searchParams.get('binId');
  for (const part of (url.searchParams.get('path') ?? '').split('/').filter(Boolean)) {
    const known: core.Bin[] = [...Object.values(entry.project.bins), ...madeBins];
    const found = known.find((b) => b.name === part && b.parentId === binId);
    if (!found) { const bin = { id: core.makeId('bin'), name: part, parentId: binId }; bins.push(bin); madeBins.push(bin); binId = bin.id; } else binId = found.id;
  }
  const asset = core.makeAsset({ id, kind: still ? 'image' : v ? 'video' : 'audio', name, binId, mime: '', sizeBytes: bytes.length, duration: still ? 0 : Number(facts.format.duration ?? 0), width: v?.width ?? 0, height: v?.height ?? 0, fps: still || !v ? 0 : fps, hasVideo: !!v, hasAudio: !!a, files: { original: link, ...(still ? { poster: link } : {}) }, ...(url.searchParams.get('role') ? { role: url.searchParams.get('role') as core.AssetRole } : {}) });
  entry.assets.set(id, asset);
  return { assets: [asset], bins, skipped: [] };
}
const madeBins: core.Bin[] = [];
const pack = (project: core.Project) => tar([[core.PACK_MARK, { app: 'cutroom', format: 1 }], ['project.json', project]].map(([name, value]) => { const from = Buffer.from(JSON.stringify(value)); return { name: name as string, size: from.length, from }; }));
async function unpack(raw: Buffer): Promise<core.Project> {
  let found = '';
  for await (const { name, body } of untar(Readable.from([raw]))) for await (const part of body) if (name === 'project.json') found += part.toString('latin1');
  return JSON.parse(Buffer.from(found, 'latin1').toString()) as core.Project;
}
const STOCK: core.StockItem[] = Array.from({ length: 8 }, (_, i) => ({ id: `s${i}`, provider: 'pexels', kind: 'video', title: ['Coffee being poured', 'Hands typing', 'City at dusk', 'Kitchen counter', 'Runner at dawn', 'Pan on a stove', 'Unboxing', 'Morning light'][i]!, previewUrl: `/media/${i % 2 ? 'wide' : 'tall'}.poster.jpg`, previewVideoUrl: `/media/${i % 2 ? 'wide' : 'tall'}.mp4`, width: i % 2 ? 1280 : 720, height: i % 2 ? 720 : 1280, duration: 8 + i, author: 'Kim Lee', authorUrl: 'https://example.com', pageUrl: 'https://example.com', downloadUrl: `/media/${i % 2 ? 'wide' : 'tall'}.mp4` }));

/** Six of each, whatever is looked for. The number is in front of the words, so that one can be found again by its id. */
const freeSounds = (words: string, use: string): core.FreeSound[] => [0, 1, 2, 3, 4, 5].map((i) => {
  const [source, credit] = [use === 'music' ? 'Jamendo' : 'Freesound', i % 3 === 1];
  const title = `${words.charAt(0).toUpperCase()}${words.slice(1)} ${(use === 'music' ? ['at dawn', 'on the ferry', 'for two hands and a very long evening by the sea', 'in the kitchen', 'without words', 'again'] : ['close', 'far away', 'twice', 'on wood', 'with some room', 'again'])[i]}`;
  return { id: `${i}__${words}`, title, author: ['Nia Roelofs', 'Tomasz Wilk', 'The Low Tide'][i % 3]!, source, seconds: use === 'music' ? 48 + i * 31 : 1 + i, previewUrl: '/media/vo.wav', pageUrl: `https://example.com/${use}/${encodeURIComponent(words)}/${i}`, license: credit ? 'CC BY 4.0' : i % 3 ? 'Public domain' : 'CC0 1.0', credit, genres: [] };
});

const server = createServer((req, res) => {
  const url = new URL(req.url!, 'http://x');
  const json = (value: unknown, status = 200) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(value)); };
  const parts = url.pathname.split('/').filter(Boolean);
  const send = (path: string) => {
    try {
      const { size } = statSync(path);
      const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? '');
      const start = range ? Number(range[1]) : 0;
      const end = range?.[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
      res.writeHead(range ? 206 : 200, { 'content-type': TYPES[path.split('.').pop()!] ?? 'application/octet-stream', 'content-length': end - start + 1, 'accept-ranges': 'bytes', ...(range ? { 'content-range': `bytes ${start}-${end}/${size}` } : {}) });
      createReadStream(path, { start, end }).pipe(res);
    } catch { json({ error: { code: 'not_found', message: 'No such file.' } }, 404); }
  };
  if (parts[0] === 'media' || parts[0] === 'uploads') {
    const wave = peaks.get(url.pathname);
    if (wave) { res.writeHead(200, { 'content-type': 'application/octet-stream' }); res.end(wave); return; }
    return send(join(parts[0] === 'media' ? media : uploads, parts[1]!));
  }
  if (parts[3] === 'films' && parts[4]) return send(filmed.project(parts[2]!, 'films', `${parts[4]}.mp4`));
  const chunks: Buffer[] = [];
  req.on('data', (d) => chunks.push(d));
  req.on('end', async () => {
    const raw = Buffer.concat(chunks);
    const body = raw.length < 5e7 ? raw.toString() : '';
    const route = parts.slice(1).join('/');
    if (route === 'settings') { if (req.method === 'PUT') { Object.assign(settings, JSON.parse(body)); publish({ type: 'settings' }); } return json(settings); }
    if (parts[1] === 'settings' && parts[2] === 'keys') {
      const key = settings.providers.find((x) => x.id === parts[3])!;
      if (parts[4] === 'test') return json({ ok: key.hasKey, message: key.hasKey ? 'The key works. Creator plan, 88,000 characters left.' : 'There is no key yet.' });
      const value = JSON.parse(body).key as string | null;
      Object.assign(key, { hasKey: !!value, source: value ? 'saved' : null, last4: value?.slice(-4) ?? null });
      publish({ type: 'settings' });
      return json(settings);
    }
    if (route === 'outside' && req.method === 'PUT') { outside.on = JSON.parse(body).on; publish({ type: 'outside', status: outside }); }
    if (route === 'outside') return json(outside);
    // Not in the real server: plays an assistant that calls one tool in the page.
    if (route === 'outside/play') { publish({ type: 'outside-call', callId: `call${Date.now()}`, client: 'Claude Code', ...JSON.parse(body) }); return json({}); }
    if (route === 'spend') return json({ ...spend, entries: Array.from({ length: 12 }, (_, i) => ({ id: `e${i}`, at: Date.now() - i * 5e6, projectId: 'prj_edit', provider: (['fal', 'anthropic', 'elevenlabs'] as const)[i % 3], modelId: ['fal/kling-v4', 'claude-opus-5-6', 'elevenlabs/eleven_v4'][i % 3], purpose: ['text-to-video', 'copilot', 'voiceover'][i % 3], usd: [1.18, 0.06, 0.03][i % 3], exact: i % 3 !== 0 })) });
    if (route === 'ai/models') return json(MODELS.map((x) => { const trouble = lastCheck?.services.flatMap((s) => s.findings).find((f) => f.modelId === x.id && f.level === 'refused' && !f.when.length)?.text; return { ...x, ...(trouble && { trouble }) }; }));
    if (route === 'ai/models/check') {
      if (req.method === 'POST') { await new Promise((done) => setTimeout(done, 700)); lastCheck = compared(); publish({ type: 'settings' }); }
      return json(lastCheck);
    }
    if (route === 'ai/voices') return json([['v1', 'Sarah', 'warm American woman, 30s'], ['v2', 'George', 'calm British man, 50s'], ['v3', 'Mina', 'bright Korean-American woman, 20s'], ['v4', 'Dom', 'dry New York man, 40s']].map(([id, name, about]) => ({ id, provider: 'elevenlabs', name, about, labels: {}, previewUrl: '/media/voice.mp3' })));
    if (route === 'ai/avatars') return json([['a1', 'Nadia', 'Woman, 30s, in a kitchen'], ['a2', 'Tom', 'Man, 40s, at a desk'], ['a3', 'Ruth', 'Woman, 60s, in a garden']].map(([id, name, about]): core.Presenter => ({ id: id!, name: name!, about: about!, orientation: 'portrait', voiceId: null, previewUrl: '/media/person.poster.jpg' })));
    if (route === 'ai/estimate') return json(priceOf(JSON.parse(body)));
    if (route === 'ai/generate') { const r = JSON.parse(body) as core.GenerateRequest; return json(await generate(projects.get(r.projectId)!, r)); }
    if (route === 'ai/claude') return void claude(req, res, JSON.parse(body));
    if (route === 'ai/product-page') return json({ url: JSON.parse(body).url, title: 'Halden 26 cm carbon steel pan', description: 'A lighter pan that gets hotter than cast iron and turns naturally non-stick.', brand: 'Halden', price: '$79', images: ['/media/product.png'], rating: '4.8 (2,140 reviews)', reviews: ['My eggs slide right off after a week.', 'Half the weight of my cast iron.'], text: 'Halden carbon steel pan. 1.4 kg. Pre-seasoned. Oven safe to 260 °C. Free returns for 100 days.' });
    if (route === 'sounds') { const q = url.searchParams.get('q') ?? ''; const free = url.searchParams.get('credit') === 'none'; return json({ items: q.includes('nothing') ? [] : freeSounds(q, url.searchParams.get('use')!).filter((x) => !free || !x.credit), page: 1, more: false }); }
    if (route === 'stock') return json({ items: STOCK.filter((x) => !url.searchParams.get('q')?.includes('nothing')), page: 1, more: false });
    if (parts[1] === 'jobs') {
      const holder = [...projects.values()].find((x) => x.jobs.some((j) => j.id === parts[2]));
      if (!holder) return json({ error: { code: 'not_found', message: 'That task is gone.' } }, 404);
      const job = holder.jobs.find((j) => j.id === parts[2])!;
      if (req.method === 'DELETE') { holder.jobs = holder.jobs.filter((j) => j !== job); publish({ type: 'job-removed', jobId: job.id }); return json({}); }
      const next = { ...job, status: parts[3] === 'cancel' ? 'cancelled' : 'running', progress: 0, error: undefined, updatedAt: Date.now() } as core.Job;
      holder.jobs = holder.jobs.map((j) => (j === job ? next : j)); publish({ type: 'job', job: next }); return json({ job: next });
    }
    // Nothing is drawn here: an export is done as soon as a window begins with it.
    if (parts[1] === 'exports' && req.method === 'POST') {
      const holder = [...projects.values()].find((x) => x.jobs.some((j) => j.id === parts[2]));
      if (!holder) return json({ error: { code: 'not_found', message: 'That export is gone.' } }, 404);
      const { idle: _idle, error: _error, message: _message, ...left } = holder.jobs.find((j) => j.id === parts[2])!;
      const job: core.Job = { ...left, status: 'done', progress: 1, updatedAt: Date.now(), downloadUrl: '/media/tall.mp4', sizeBytes: 8512000 };
      holder.jobs = holder.jobs.map((j) => (j.id === job.id ? job : j)); publish({ type: 'job', job });
      const { activeSequenceId: sequenceId } = holder.project;
      const { order, ...request } = orders.get(job.id) ?? { sequenceId, name: job.title, format: 'mp4', quality: 'high', width: 1080, height: 1350, fps: [30, 1], frames: 465, hasAudio: true, transport: 'nv12', order: { project: holder.project, sequenceId, name: job.title, settings: {} } };
      return json({ job, request, order, kept: 0, tries: 0, sound: true, cover: true } satisfies core.ExportLeft);
    }
    if (route === 'projects' && req.method === 'GET') return json([...projects.values()].map(({ project: p }) => ({ id: p.id, name: p.name, kind: p.kind, createdAt: p.createdAt, updatedAt: p.updatedAt, assetCount: Object.keys(p.assets).length, sequenceCount: Object.keys(p.sequences).length, posterUrl: p.kind === 'edit' ? '/media/tall.poster.jpg' : p.kind === 'clip' ? '/media/wide.poster.jpg' : null, ...clients.summaryOf(p.id) })));
    const kept = clients.route(req.method!, parts.slice(1), body, url.searchParams) ?? shelf(req.method!, parts.slice(1), body, url.searchParams);
    if (kept) return json(kept.value, kept.status);
    // The real file is an archive with the media in it. Every project here uses the same media, so the project alone will do.
    if (route === 'projects/open') {
      const sent = await unpack(raw);
      const opened = { project: { ...sent, id: core.makeId('prj'), name: `${sent.name} 2` }, rev: 1, jobs: [], assets: new Map<string, core.Asset>() };
      projects.set(opened.project.id, opened);
      return json(opened);
    }
    if (parts[1] === 'pages') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(`<h1>${sentPages.get(parts[2]!)?.title.replace(/</g, '&lt;')}</h1><p>The real server puts the videos in here, and everything to write notes on them.`); return; }
    const entry = projects.get(parts[2] ?? '');
    if (!entry) return json({ error: { code: 'not_found', message: 'This project does not exist.' } }, 404);
    if (parts[3] === 'films') return json({ ready: await films.use(entry.project.id, JSON.parse(body).keys) });
    if (parts[3] === 'pack') {
      const whole = { ...entry.project, assets: { ...entry.project.assets, ...Object.fromEntries(entry.assets) } };
      if (parts[4] === 'file') { res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-disposition': `attachment; filename="project${core.PACK_ENDING}"` }); pack(whole).pipe(res); return; }
      const ready = Object.values(whole.assets).filter((a) => a.status === 'ready');
      const sizeBytes = ready.reduce((sum, a) => sum + a.sizeBytes, 0);
      return json({ name: `${whole.name}${core.PACK_ENDING}`, sizeBytes, smallBytes: sizeBytes * 0.6, files: ready.length, versions: 1, lost: [], unfinished: Object.values(whole.assets).filter((a) => a.status === 'processing').map((a) => a.name) } satisfies core.PackFacts);
    }
    if (parts[5] === 'transcript') {
      if (req.method === 'POST') {
        const words = core.parseTranscript(body).flatMap(({ text, start, end, speaker }) => text.split(/\s+/).map((word, i, all) => ({ text: word, start: start + ((end - start) * i) / all.length, end: start + ((end - start) * (i + 0.85)) / all.length, ...(speaker ? { speaker } : {}) })));
        if (!words.length) return json({ error: { code: 'unsupported', message: 'There are no lines with times in this file.', hint: 'A transcript with times is an .srt or .vtt file.' } }, 415);
        saved.set(parts[4]!, { assetId: parts[4]!, language: 'und', provider: 'file', words });
        const asset = change(entry, parts[4]!, { hasTranscript: true });
        publish({ type: 'transcript', projectId: entry.project.id, assetId: asset.id });
        return json({ asset });
      }
      if (req.method === 'PUT') { saved.set(parts[4]!, JSON.parse(body)); const asset = change(entry, parts[4]!, { hasTranscript: true }); publish({ type: 'transcript', projectId: entry.project.id, assetId: asset.id }); return json({ asset }); }
      const mine = saved.get(parts[4]!);
      if (mine) return json(mine);
      const said = spoken.get(parts[4]!);
      if (said) { const list = said.split(/\s+/); return json({ assetId: parts[4]!, language: 'en', provider: 'fixture', words: list.map((text, i) => ({ text, start: (i * 8.6) / list.length, end: ((i + 0.85) * 8.6) / list.length })) }); }
      return json(transcript(parts[4]!));
    }
    if (parts[3] === 'assets') {
      if (parts.length === 4 && req.method === 'POST') return json(receive(entry, url, raw));
      if (parts[4] === 'url' && /^\w+:\/\//.test(JSON.parse(body).url)) {
        const led = await follow(JSON.parse(body).url);
        if ('refused' in led) { const { code, message, hint, status } = led.refused; return json({ error: { code, message, hint } }, status); }
        if ('feed' in led) return json({ assets: [], bins: [], skipped: [{ name: led.feed.title, reason: 'This is a podcast.' }], feed: led.feed });
        if (led.sound) { const asset = core.makeAsset({ id: core.makeId('ast'), name: JSON.parse(body).name ?? 'sound.mp3', kind: 'audio', ...stand('audio') }); entry.assets.set(asset.id, asset); return json({ assets: [asset], bins: [], skipped: [] }); }
      }
      if (parts[4] === 'url') { const { url: from, name, role } = JSON.parse(body); const asset = core.makeAsset({ id: core.makeId('ast'), name: name ?? 'picture from the page.png', kind: 'image', ...stand('image'), ...(role ? { role } : {}) }); entry.assets.set(asset.id, asset); return json({ assets: [asset], bins: [], skipped: from.includes('bad') ? [{ name: from, reason: 'That address did not answer.' }] : [] }); }
      if (parts[4] === 'link') { const { path } = JSON.parse(body); const asset = core.makeAsset({ id: core.makeId('ast'), name: path.split('/').pop(), kind: 'video', ...stand('video'), linkedPath: path }); entry.assets.set(asset.id, asset); return json({ assets: [asset], bins: [], skipped: [] }); }
      if (parts[4] === 'stock') { const { item } = JSON.parse(body) as { item: core.StockItem }; const asset = core.makeAsset({ id: core.makeId('ast'), name: item.title, kind: 'video', ...stand('video'), role: 'broll', rights: { source: 'Pexels', author: item.author, url: item.pageUrl, license: 'Pexels License' } }); entry.assets.set(asset.id, asset); return json({ assets: [asset], bins: [], skipped: [] }); }
      if (parts[4] === 'sound') { const { id, use } = JSON.parse(body) as { id: string; use: 'music' | 'sfx' }; const { title, author, source, license, pageUrl } = freeSounds(id.slice(3), use).find((x) => x.id === id)!; const asset = core.makeAsset({ id: core.makeId('ast'), name: title, kind: 'audio', ...stand('audio'), role: use, rights: { source, author, url: pageUrl, license } }); entry.assets.set(asset.id, asset); return json({ assets: [asset], bins: [], skipped: [] }); }
      if (parts[5] === 'faces') return json({ asset: change(entry, parts[4]!, { faces: JSON.parse(body) }) });
      if (parts[5] === 'retry') return json({ asset: change(entry, parts[4]!, { status: 'processing', error: undefined }) });
      if (parts[5] === 'layers') {
        const [fileId, id] = [parts[4]!, Number(parts[6])];
        if (!parts[6]) return json(await posterLayers(media));
        if (req.method === 'GET') { const small = await posterLayer(media, id); res.writeHead(small ? 200 : 404, { 'content-type': 'image/png' }); res.end(small); return; }
        await wait(250);
        const made = await takePosterLayer(media, fileId, id, join(uploads, `layer-${id}.png`));
        if (!made) return json({ assets: [], bins: [], skipped: [{ name: 'This layer', reason: 'Nothing of it can be seen in the design.' }] });
        const taken = receive(entry, new URL(`http://x/?${new URLSearchParams({ name: made.name, path: assetOf(entry, fileId).name.replace(/\.psd$/, '') })}`), made.bytes);
        const asset = { ...taken.assets[0]!, layer: made.layer, hasAlpha: true };
        entry.assets.set(asset.id, asset);
        return json({ ...taken, assets: [asset] });
      }
      if (parts[5] === 'cutout') { const asset = core.makeAsset({ ...assetOf(entry, parts[4]!), id: core.makeId('ast'), name: url.searchParams.get('name') ?? 'cutout', hasAlpha: true, role: 'cutout', ai: { provider: 'local', model: url.searchParams.get('model') ?? '', capability: 'remove-video-background', params: { from: Number(url.searchParams.get('from')), to: Number(url.searchParams.get('to')), points: url.searchParams.get('points') ?? '' }, sourceAssetIds: [parts[4]!] } }); entry.assets.set(asset.id, asset); return json({ assets: [asset], bins: [], skipped: [] }); }
      if (parts[5] === 'analyze') { const job: core.Job = { id: core.makeId('job'), projectId: entry.project.id, kind: 'analyze', title: 'Looking at the footage', status: 'done', progress: 1, createdAt: Date.now(), updatedAt: Date.now(), assetId: parts[4]! }; entry.jobs.push(job); change(entry, parts[4]!, { silences: [[3.2, 4.1], [9, 9.8]], scenes: [6, 12, 18], loudness: -18, beats: Array.from({ length: 60 }, (_, i) => i * 0.5), bpm: 120, repeats: { end: 30, fades: 29.5, bar: 4, one: 0, places: [2, 4, 8].flatMap((by) => [2, 6, 10, 14, 18].map((a, i) => ({ a, b: a + by, likeness: 0.96 - i * 0.05 - by * 0.01, same: 0.5 }))) }, voice: { noise: core.NOISE_BANDS.map(() => -58), rumble: -25, hum: { hz: 50, level: -52 }, sharp: -2, room: -19, quiet: -9, loud: 1 } }); setTimeout(() => publish({ type: 'job', job }), 200); return json({ job: { ...job, status: 'running', progress: null } }); }
    }
    if (parts[3] === 'exports') {
      if (req.method === 'GET') return json(entry.jobs.filter((j) => j.kind === 'export' && j.status === 'done').reverse());
      if (parts[4] === 'remove') {
        const { jobIds } = JSON.parse(body) as { jobIds: string[] };
        const gone = entry.jobs.filter((j) => jobIds.includes(j.id) && j.id !== FOOTAGE);
        entry.jobs = entry.jobs.filter((j) => !gone.includes(j));
        for (const { id: jobId } of gone) publish({ type: 'job-removed', jobId });
        const left = jobIds.includes(FOOTAGE) ? [{ jobId: FOOTAGE, fileName: 'Launch film teaser.mp4', reason: 'The project "Episode 41 clips" plays this very file as footage. Remove it there first.' }] : [];
        return json({ removed: gone.map((j) => j.id), left, freed: gone.reduce((sum, j) => sum + (j.sizeBytes ?? 0), 0) } satisfies core.RemovedExports);
      }
      const r = JSON.parse(body) as core.StartExportBody;
      const job: core.Job = { id: core.makeId('job'), projectId: entry.project.id, kind: 'export', title: r.name, status: 'running', idle: true, progress: 0, createdAt: Date.now(), updatedAt: Date.now(), fileName: `${r.name}.${r.format}` };
      orders.set(job.id, r); entry.jobs.push(job); publish({ type: 'job', job }); return json({ job });
    }
    if (parts[3] === 'pages') {
      const { id: projectId, activeSequenceId } = entry.project;
      const [made, videos] = [entry.jobs.filter((j) => j.kind === 'page' && j.status === 'done'), entry.jobs.filter((j) => j.kind === 'export' && j.status === 'done')];
      if (req.method === 'GET') return json({ made: made.reverse(), pages: Object.fromEntries(made.map((j) => [j.id, sentPages.get(j.id)!])), videos: videos.map((j) => { const wide = /16x9/.test(j.fileName!); const plays = !/mov$/.test(j.fileName!); return { jobId: j.id, sequenceId: activeSequenceId, fileName: j.fileName!, url: j.downloadUrl!, at: j.updatedAt, seconds: wide ? 24 : 12, width: wide ? 1920 : 1080, height: wide ? 1080 : 1920, sizeBytes: j.sizeBytes!, smallBytes: Math.min(plays ? j.sizeBytes! : Infinity, wide ? 6_200_000 : 3_300_000), plays }; }) } satisfies core.ProjectPages);
      const order = JSON.parse(body) as core.PageOrder;
      const page: core.SharedPage = { id: core.makeId('pag'), title: order.title, at: Date.now(), videos: order.videos.map(({ name }) => ({ id: core.makeId('vid'), name, sequenceId: activeSequenceId })) };
      let job: core.Job = { id: core.makeId('job'), projectId, kind: 'page', title: `Page "${order.title}"`, status: 'running', progress: 0.2, message: `Video 1 of ${order.videos.length}`, createdAt: Date.now(), updatedAt: Date.now() };
      sentPages.set(job.id, page);
      entry.jobs.push(job); publish({ type: 'job', job });
      setTimeout(() => { job = { ...job, status: 'done', progress: 1, message: undefined, title: `${order.title}.html`, fileName: `${order.title}.html`, sizeBytes: 9_400_000, downloadUrl: `/api/pages/${job.id}/file`, updatedAt: Date.now() } as core.Job; entry.jobs = entry.jobs.map((j) => (j.id === job.id ? job : j)); publish({ type: 'job', job }); }, 2500);
      return json({ job, page } satisfies core.PageMade);
    }
    if (parts.length === 3 && req.method === 'PUT') { const put = JSON.parse(body); if (put.rev !== entry.rev) return json({ error: { code: 'conflict', message: 'Changed elsewhere.' } }, 409); entry.project = put.project; return json({ rev: ++entry.rev }); }
    if (parts.length === 3) return json({ project: { ...entry.project, assets: { ...entry.project.assets, ...Object.fromEntries(entry.assets) } }, rev: entry.rev, jobs: entry.jobs, client: clients.of(entry.project.id) ?? undefined });
    json({ error: { code: 'not_found', message: `The stand-in server has no ${req.method} ${url.pathname}.` } }, 404);
  });
});
const outside: core.OutsideStatus = { on: false, command: { program: '/usr/local/bin/node', args: ['/Users/you/Cutroom/scripts/mcp.mjs'], env: {} }, last: { client: 'Claude Code', at: Date.now() - 4 * 60_000 } };
const saved = new Map<string, core.Transcript>();
const sentPages = new Map<string, core.SharedPage>();
const orders = new Map<string, core.StartExportBody>();
const wss = new WebSocketServer({ noServer: true });
server.on('upgrade', (req, socket, head) => {
  const { pathname, searchParams } = new URL(req.url!, 'http://x');
  const [, projectId, key] = /^\/api\/projects\/(\w+)\/films\/(\w+)$/.exec(pathname) ?? [];
  if (pathname === '/api/events') wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws));
  else if (projectId && key) wss.handleUpgrade(req, socket, head, (ws) => { mkdirSync(filmed.project(projectId), { recursive: true }); void films.take(projectId, key, Object.fromEntries(searchParams), ws); });
  else socket.destroy();
});
wss.on('connection', (socket) => { sockets.add(socket); socket.on('close', () => sockets.delete(socket)); socket.send(JSON.stringify({ type: 'hello', version: 'fixture' })); });
const port = Number(process.env.PORT ?? 4390);
/** Smooth playback cannot be pretended, so films of heavy sections are really written, and gone at the next start. */
const filmed = new Paths(join(work, `films-${port}`));
rmSync(filmed.dataDir, { recursive: true, force: true });
const { ffmpeg, ffprobe } = findTools();
const films = new Films(filmed, new Ffmpeg(ffmpeg, ffprobe));
server.listen(port, '127.0.0.1', () => console.log(`stand-in server on ${port}`));
