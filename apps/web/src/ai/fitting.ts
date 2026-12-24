/** What a request should look like when nobody says: the shape of the open video, its voice, a length that covers the gap. */
import { exactFps, goingIn, languageIn, sequenceDuration, shapeAround, speakingSeconds, type AdWorkspace, type Asset, type ModelInfo } from '@cutroom/core';
import { useApp } from '../state/app';
import { getProject, getSequence, run, settleJob } from '../state/project';
import { CAPABILITY_NAMES, type Made, type MakeRequest } from './generate';
import { LANES, lengthFor, resultKind, type Params } from './outcome';

const ratio = (shape: string): number => Number(shape.split(':')[0]) / Number(shape.split(':')[1]);

const languages = new WeakMap<AdWorkspace, string | null>();
/** What the lines of the ads are written in. */
function languageOfAds(ad: AdWorkspace): string | null {
  if (!languages.has(ad)) languages.set(ad, languageIn([...ad.hooks.map((h) => h.verbal), ...ad.scripts.flatMap((s) => s.beats.map((b) => b.vo))].join('\n')));
  return languages.get(ad)!;
}

/** The settings of a model that follow from the project. The rest keep the model's own defaults. `around`: the picture that is painted around, and has to stay whole. */
export function fittingSettings(model: ModelInfo, seconds?: number, around?: Pick<Asset, 'width' | 'height'>): Params {
  const { ad, brand } = getProject();
  const { width, height, language: translated } = getSequence();
  const has = (key: string) => model.params.find((p) => p.key === key);
  const settings: Params = {};
  const off = (shape: string) => Math.abs(Math.log(ratio(shape) / (width / height)));
  const shapes = has('aspect')?.options?.map((o) => String(o.value)) ?? [];
  const shape = around ? shapeAround(shapes, around, { width, height }) : shapes.filter(ratio).sort((a, b) => off(a) - off(b))[0];
  if (shape) settings.aspect = shape;
  const length = has('seconds');
  if (length && seconds) settings.seconds = lengthFor(length, seconds);
  // The voice of a brand is a real one, which this computer does not have.
  const voice = ad.voice.voiceId && ad.voice.provider === model.provider ? ad.voice.voiceId : model.free ? null : brand.voiceId;
  if (has('voiceId') && voice) settings.voiceId = voice;
  // The computer picks its voice by the language, line for line, and two words alone do not tell theirs.
  const language = model.free && model.capability === 'voiceover' ? (translated ?? languageOfAds(ad)) : null;
  if (language && has('language')?.options?.some((o) => o.value === language)) settings.language = language;
  if (has('speed') && model.capability === 'voiceover' && ad.voice.speed !== 1) settings.speed = ad.voice.speed;
  return settings;
}

/** How long the result will probably be, for the place it is given until it exists. */
export function expectedSeconds({ capability, prompt = '', params = {}, inputs = {} }: Omit<MakeRequest, 'name'>): number {
  const { assets } = getProject();
  const source = assets[(capability === 'avatar' ? inputs.audio : (inputs.video ?? inputs.audio)) ?? ''];
  if (source?.duration) return goingIn(params, source.duration);
  if (capability === 'voiceover' || capability === 'avatar') return Math.max(1, speakingSeconds(prompt, Number(params.speed) || 1));
  return parseFloat(String(params.seconds)) || (capability === 'music' ? 30 : capability === 'sound-effect' ? 2 : 4);
}

/** Keeps a place on the timeline for something that is being made, which fills itself when the file is there. Null when there is no room for it. */
export function reserve({ jobId }: Pick<Made, 'jobId'>, request: MakeRequest, at: number): string | null {
  const { capability, name } = request;
  const role = LANES[capability];
  const done = run('add_placeholder', { kind: resultKind(capability), at, duration: expectedSeconds(request), jobId, name: name ?? CAPABILITY_NAMES[capability], ...(role ? { role } : {}) });
  // Quick ones can be finished before their place existed.
  const job = useApp.getState().jobs[jobId];
  if (job) settleJob(job);
  return done?.output.clipId ?? null;
}

/** Seconds from the start to the last clip. */
export function videoSeconds(): number {
  const seq = getSequence();
  return sequenceDuration(seq) / exactFps(seq.fps);
}
