/** Free, without a key and without the internet: sounds, music and a placeholder voice made on this computer, and models that run in the browser. */
import type { Capability, ModelInput } from '@cutroom/core';
import { ServerError } from '../../contracts';
import { makeMusic, moodFor, moods, type MoodName } from '../local/music';
import { lessNoise, smoothMotion, steadyFootage } from '../local/repair';
import { SOUNDS, makeSound, soundFor, type SoundName } from '../local/sounds';
import { speakLocally } from '../local/speech';
import { WavWriter } from '../local/wav';
import { LANGUAGE, NOTHING, SEED, amount, languageOf, line, oneOf, seconds, type Ask, type Model, type Vendor } from '../model';

const SOUND_NAMES = Object.entries(SOUNDS).map(([value, { label }]) => [value, label] as [string, string]);
const WHATEVER_FITS: [string, string] = ['auto', 'From the description'];

function soundOf({ params, prompt }: Ask): SoundName {
  const name = params.sound === 'auto' ? soundFor(prompt) : (params.sound as SoundName);
  if (!name) throw new ServerError('invalid', prompt ? `“${prompt.slice(0, 80)}” is not one of the built-in sounds.` : 'No sound was picked.', `Pick one of these: ${SOUND_NAMES.map(([, label]) => label.toLowerCase()).join(', ')}. A service such as ElevenLabs can make any sound from a description.`, 422);
  return name;
}

const base = { provider: 'local', tier: 'standard', price: null, free: true } as const;
const inBrowser = (id: string, capability: Capability, name: string, about: string, input: ModelInput, params: Model['params'], isDefault = false): Model => ({
  ...base, id, capability, name, about, params, needsPrompt: false, inputs: { required: [input], optional: [] }, inBrowser: true, ...(isDefault && { isDefault }),
});

/** To a tenth of a millisecond, so that a stretch can begin with a certain picture. */
const STRETCH = [amount('from', 'Start (seconds)', 0, 0, 86400, 0.0001, 'Where in the recording to start.'), amount('to', 'End (seconds)', 0, 0, 86400, 0.0001, 'Where to stop. 0 means the end.')];
const SIZE = oneOf('size', 'Size', 'full', [['full', 'As it was filmed'], ['1080p', 'At most 1920 pixels long, faster']]);
const repair = (id: string, name: string, about: string, params: Model['params'], most: number, run: Model['run'] & object, isDefault = false): Model => ({
  ...base, id, capability: 'repair-video', name, about, params: [...STRETCH, ...params, SIZE], needsPrompt: false, inputs: { required: ['video'], optional: [] }, limits: { length: [0.1, most] }, heavy: true, ...(isDefault && { isDefault }), run,
});

export const local: Vendor = {
  id: 'local',
  name: 'This computer',
  unlocks: 'Free sounds, music, a placeholder voice, captions, cut-outs and repairs',
  keyUrl: '',
  keyHint: '',
  dashboard: '',
  env: [],
  slots: 1,
  connect: () => ({ bases: [], headers: {} }),
  test: async () => 'This needs no key.',
  models: [
    {
      ...base, id: 'local/sound-effects', capability: 'sound-effect', name: 'Built-in sounds', isDefault: true, needsPrompt: false, inputs: NOTHING,
      about: 'Classics for ads, clips and tutorials, ready in a moment. Whooshes, clicks and risers for cuts. A pop, a cash register or a poured drink for things. Sparkles and applause for what somebody feels. Quiet backgrounds such as rain, the sea or a fire.',
      params: [
        oneOf('sound', 'Sound', 'auto', [WHATEVER_FITS, ...SOUND_NAMES]),
        amount('seconds', 'Length (seconds)', 0, 0, 10, 0.05, '0 is the natural length of the sound.'),
        amount('brightness', 'Brightness', 0.5, 0, 1, 0.05, 'Low is dull and soft, high is sharp.'),
        SEED,
      ],
      check: (ask) => void soundOf(ask),
      async run(task) {
        const { left, right } = makeSound(soundOf(task), { seconds: Number(task.params.seconds), brightness: Number(task.params.brightness), seed: Number(task.params.seed) || 1 });
        const path = task.temp('wav');
        const writer = await WavWriter.create(path);
        await writer.write(left, right).finally(() => writer.close());
        return { media: { path } };
      },
    },
    {
      ...base, id: 'local/music', capability: 'music', name: 'Built-in music', isDefault: true, needsPrompt: false, inputs: NOTHING,
      about: 'Simple beds that sit well under a voice, in any length and with a proper ending. Cuts can snap to their beats exactly. Yours to use anywhere.',
      params: [
        oneOf('mood', 'Mood', 'auto', [WHATEVER_FITS, ...moods.map(({ value, label, about }) => [value, `${label}: ${about}`] as [string, string])]),
        seconds(30, 5, 600, 0.1),
        amount('bpm', 'Tempo (beats per minute)', 0, 0, 180, 1, '0 picks one that suits the mood and ends exactly in time.'),
        SEED,
      ],
      check({ params }) {
        if (params.bpm && Number(params.bpm) < 60) throw new ServerError('invalid', 'That tempo is too slow.', 'Use 60 to 180 beats per minute, or 0 to leave it open.', 422);
      },
      async run(task) {
        const { params, prompt, signal } = task;
        const mood = params.mood === 'auto' ? (moodFor(prompt) ?? 'upbeat') : (params.mood as MoodName);
        const path = task.temp('wav');
        const { bpm, beats } = await makeMusic(path, { mood, seconds: Number(params.seconds), bpm: Number(params.bpm), seed: Number(params.seed) || 1 + Math.floor(Math.random() * 1e6), signal, progress: (done) => task.progress(done) });
        return { media: { path }, patch: { bpm, beats } };
      },
    },
    {
      ...base, id: 'local/scratch-voice', capability: 'voiceover', name: 'Scratch voice', tier: 'fast', isDefault: true, needsPrompt: true, inputs: NOTHING,
      about: 'Placeholder: the voices that come with your computer. Good for finding the timing of a cut for free, not for publishing. Caption times are estimated.',
      params: [line('voiceId', 'Voice', '', 'One that is installed on this computer. Empty is one that knows the language.'), amount('speed', 'Speed', 1, 0.7, 1.5, 0.05), LANGUAGE], limits: { prompt: 10_000 },
      async run(task) {
        const path = task.temp('wav');
        const [voice, language] = [String(task.params.voiceId), languageOf(task.params)];
        const { words } = await speakLocally(task.ffmpeg, task.prompt, path, { speed: Number(task.params.speed), temp: task.temp, signal: task.signal, voice, ...(language ? { language } : {}) });
        return { media: { path }, words };
      },
    },
    repair('local/less-noise', 'Less noise', 'Free: takes the grain out of footage from dark rooms and keeps edges. A minute of footage takes a few minutes.', [
      oneOf('strength', 'Strength', 'normal', [['light', 'Light'], ['normal', 'Normal'], ['strong', 'Strong']]),
    ], 1800, lessNoise, true),
    repair('local/smooth-motion', 'Smooth slow motion', 'Free: works out the pictures between the ones that were filmed, so that slowed-down footage does not stutter. It takes a while.', [
      amount('factor', 'Pictures for each one', 4, 2, 8, 1),
      oneOf('way', 'How', 'follow', [['follow', 'Follow what moves'], ['blend', 'Fade from one to the next, for water, smoke and crowds']]),
    ], 300, smoothMotion),
    repair('local/steady-light', 'No flicker', 'Free: evens out the pulse and the bands that lamps leave in a picture.', [], 1800, steadyFootage),
    { ...inBrowser('local/whisper', 'transcribe', 'Whisper in your browser', 'Free and private: nothing leaves your computer. Slower than a service. Tells voices apart by how they sound, which works best when you say how many people speak. The first run downloads the model.', 'audio', [
      LANGUAGE,
      oneOf('people', 'People who speak', 'auto', [['auto', 'Find out by itself'], ...['One', 'Two', 'Three', 'Four', 'Five', 'Six'].map((label, i) => [String(i + 1), label] as [string, string])]),
      oneOf('size', 'Model', 'base', [['tiny', 'Tiny, fastest, leaves things out'], ['base', 'Base'], ['small', 'Small, most accurate']]),
    ], true), voicesApart: true },
    inBrowser('local/person-matte', 'remove-video-background', 'Person cut-out in your browser', 'Free: cuts people out of a video. It knows people only, no products or pets, and fine hair stays a little rough.', 'video', [], true),
    inBrowser('local/thing-matte', 'remove-video-background', 'Click to cut out', 'Free: click on what you want to keep, such as a product, a pet or a hand, and it is cut out wherever it goes. Works in front of busy backgrounds, one thing at a time. It takes a good deal longer than the one for people.', 'video', [
      line('points', 'Points', '', 'Where to click, as x,y from 0 to 1, separated by semicolons. A minus in front marks something to leave out. In front of them goes the second of the recording in whose picture they are, and clicks in other pictures correct it there: “1.5: 0.4,0.5; -0.1,0.2 | 4: 0.6,0.5”. Without a second they are in the first picture.'),
    ]),
    inBrowser('local/magic-cut', 'remove-background', 'Magic cut', 'Free: click on the thing you want to keep. Works in front of busy backgrounds, one object at a time.', 'image', [
      line('points', 'Points', '0.5,0.5', 'Where to click, as x,y from 0 to 1, separated by semicolons. A minus in front marks something to leave out.'),
    ]),
    inBrowser('local/flat-background', 'remove-background', 'Plain backdrop remover', 'Free and exact for product photos on white or another plain colour. Not for busy backgrounds.', 'image', [
      amount('tolerance', 'Tolerance', 0, 0, 100, 1, '0 finds the one that fits the picture. Higher also removes shadows and uneven light, and may eat into the product.'),
    ], true),
  ],
};
