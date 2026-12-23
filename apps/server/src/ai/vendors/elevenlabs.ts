import { writeFile } from 'node:fs/promises';
import type { Voice } from '@cutroom/core';
import { parse, vendorUrl, VendorError, type VendorHttp } from '../http';
import { LANGUAGE, NOTHING, RANGE, SEED, amount, flag, languageOf, line, seconds, seedOf, type Ask, type Heard, type Made, type Task, type Vendor } from '../model';
import { form, json, type Body, type FormField } from '../wire';
import { nameSpeakers, spokenText, withoutDirections, wordsFromAlignment, type Alignment } from '../words';

const SARAH = 'EXAVITQu4vr4xnSDxMaL';
const VOICE = line('voiceId', 'Voice', SARAH, 'Id of an ElevenLabs voice.');
const STABILITY = amount('stability', 'Steadiness', 0.5, 0, 1, 0.05, 'Low is livelier and less predictable, high is even and calm.');
const LIKENESS = amount('similarity', 'Likeness', 0.75, 0, 1, 0.05, 'How closely it keeps to the original voice.');
const SPEED = amount('speed', 'Speed', 1, 0.7, 1.2, 0.05);

const PER_1000 = (usd: number) => ({ unit: 'thousand characters' as const, usd });

const PAID_PLAN = 'Commercial use needs a paid ElevenLabs plan';
const TERMS = { source: 'ElevenLabs', license: 'ElevenLabs terms', url: 'https://elevenlabs.io/docs/help-center/legal/can-i-publish-the-content-i-generate-on-the-platform', limits: PAID_PLAN };
const MUSIC_TERMS = { source: 'ElevenLabs', license: 'Eleven Music terms', url: 'https://elevenlabs.io/music-terms', limits: `${PAID_PLAN}. Not for film, TV, radio or studio games` };

/** Every ElevenLabs language code but the ones that differ from two letters comes back with three. */
const LANGUAGES: Record<string, string> = {
  eng: 'en', spa: 'es', fra: 'fr', deu: 'de', ita: 'it', por: 'pt', nld: 'nl', pol: 'pl', swe: 'sv', dan: 'da', nor: 'no', fin: 'fi', tur: 'tr', rus: 'ru', ukr: 'uk', ces: 'cs',
  slk: 'sk', hun: 'hu', ron: 'ro', ell: 'el', bul: 'bg', hrv: 'hr', ara: 'ar', heb: 'he', hin: 'hi', ind: 'id', msa: 'ms', vie: 'vi', tha: 'th', jpn: 'ja', kor: 'ko', zho: 'zh', cmn: 'zh',
};
export const shortLanguage = (code: string | null | undefined): string => (code ? (LANGUAGES[code] ?? code) : 'und');

async function speak(task: Task): Promise<Made> {
  const { params, prompt, model } = task;
  const name = model.id.split('/')[1]!;
  const voice = encodeURIComponent(String(params.voiceId));
  const query = { output_format: 'mp3_44100_128' };
  const body = json({
    text: name === 'eleven_v4' ? prompt : withoutDirections(prompt),
    model_id: name,
    voice_settings: {
      stability: params.stability,
      similarity_boost: params.similarity,
      ...(params.speed !== undefined && { speed: params.speed }),
      ...(params.style !== undefined && { style: params.style, use_speaker_boost: true }),
    },
    ...(languageOf(params) && { language_code: languageOf(params) }),
    ...seedOf(params),
  });
  const speech = await task.once('speech', async (send) => {
    const path = task.temp('mp3');
    const billed = (headers: Headers) => (headers.has('x-character-count') ? { units: Number(headers.get('x-character-count')) / 1000 } : {});
    try {
      const reply = await send(`/v1/text-to-speech/${voice}/with-timestamps`, { query, body, stoppable: true, timeoutMs: 300_000 });
      const { audio_base64, alignment } = parse<{ audio_base64: string; alignment: Alignment | null }>(reply);
      await writeFile(path, Buffer.from(audio_base64, 'base64'));
      return { path, words: alignment ? wordsFromAlignment(alignment) : null, ...billed(reply.headers) };
    } catch (error) {
      // Not every new voice model can report timings. Then the sound is made without them, and timed afterwards.
      if (!(error instanceof VendorError && error.trouble === 'input') || name !== 'eleven_v4') throw error;
      const reply = await send(`/v1/text-to-speech/${voice}`, { query, body, headers: { accept: '*/*' }, stoppable: true, timeoutMs: 300_000 });
      await writeFile(path, reply.body);
      return { path, words: null, ...billed(reply.headers) };
    }
  });
  const words = speech.words ?? (await align(task, speech.path));
  return { media: { path: speech.path }, units: speech.units, words, language: languageOf(params) };
}

/** Costs next to nothing, so it may be repeated. Without it the app estimates the timings, so it may also fail. */
async function align(task: Task, path: string): Promise<Made['words']> {
  try {
    const reply = await task.http.call('/v1/forced-alignment', { method: 'POST', body: await form([['file', { path, type: 'audio/mpeg' }], ['text', spokenText(task.prompt)]]) });
    const { words } = parse<{ words: { text: string; start: number; end: number }[] }>(reply);
    return words.filter((w) => w.text.trim()).map(({ text, start, end }) => ({ text: text.trim(), start, end }));
  } catch {
    task.signal.throwIfAborted();
    return undefined;
  }
}

/** Endpoints that answer with the sound itself. */
const sound = (path: string, body: (task: Task) => Promise<Body> | Body) => async (task: Task): Promise<Made> => ({
  media: await task.once('sound', async (send) => {
    const reply = await send(path, { body: await body(task), headers: { accept: '*/*' }, stoppable: true, timeoutMs: 900_000 });
    const file = task.temp('mp3');
    await writeFile(file, reply.body);
    return { path: file };
  }),
});

interface Lipsync {
  status: string;
  outputs?: { synced_video?: string } | null;
  error?: { code?: string; message?: string } | null;
}

async function lipsync(task: Task): Promise<Made> {
  const { id } = await task.once('job', async (send) => {
    const [clip, voice] = [await task.clip({ maxSide: 1920 }), await task.sound()];
    const body = await form([['model_id', 'eleven_lipsync_v1'], ['video_file', { path: clip.path, type: clip.mime }], ['audio_file', { path: voice.path, type: voice.mime }]]);
    return { id: parse<{ lipsync_id: string }>(await send('/v1/lipsync', { body, timeoutMs: 1_800_000 })).lipsync_id };
  });
  const url = await task.poll(
    async () => {
      const job = await task.http.get<Lipsync>(`/v1/lipsync/${id}`);
      if (job.status === 'failed' || job.status === 'rejected') throw task.http.failure(job.error, job.status === 'rejected' ? 'refused' : 'other');
      return job.status === 'completed' ? (job.outputs?.synced_video ?? null) : null;
    },
    { first: 10, slowest: 30 },
  );
  return { media: { url } };
}

interface Heard11 {
  language_code?: string;
  words: { text: string; start: number | null; end: number | null; type: string; speaker_id?: string | null; logprob?: number }[];
}

/** Shared with the same model on fal, which answers in the same form. */
export function readScribe({ language_code, words }: Heard11): Heard {
  return {
    language: shortLanguage(language_code),
    words: nameSpeakers(
      words.flatMap(({ type, text, start, end, speaker_id, logprob }) =>
        type !== 'word' || start == null || end == null || !text.trim()
          ? []
          : [{ text: text.trim(), start, end, ...(speaker_id && { speaker: speaker_id }), ...(logprob !== undefined && { confidence: Number(Math.exp(logprob).toFixed(3)) }) }],
      ),
    ),
  };
}

/** Whichever of the two is longer: it is not published which one is counted. */
const longest = ({ length, inputs }: Ask) => Math.max(length, inputs.audio?.duration ?? 0) / 60;

export const elevenlabs: Vendor = {
  id: 'elevenlabs',
  name: 'ElevenLabs',
  unlocks: 'Natural voiceovers with exact caption timing, transcripts that know who speaks, sound effects, music, voice cleaning, voice changing and voice cloning',
  keyUrl: 'https://elevenlabs.io/app/settings/api-keys',
  keyHint: 'sk_…',
  dashboard: 'https://elevenlabs.io/app/usage',
  env: ['ELEVENLABS_API_KEY'],
  slots: 3,
  connect: (key) => ({ bases: [vendorUrl('elevenlabs', 'https://api.elevenlabs.io')], headers: { 'xi-api-key': key } }),
  async test(http) {
    try {
      const { tier, character_count: used, character_limit: limit } = await http.get<{ tier: string; character_count: number; character_limit: number }>('/v1/user/subscription');
      return `The key works. Plan: ${tier}, ${used.toLocaleString('en-US')} of ${limit.toLocaleString('en-US')} characters used.`;
    } catch (error) {
      if (error instanceof VendorError && error.trouble === 'plan') return 'The key works, but it may not read your account. If something is refused later, give the key more permissions.';
      throw error;
    }
  },
  voices: listVoices,
  models: [
    {
      id: 'elevenlabs/eleven_multilingual_v2', provider: 'elevenlabs', capability: 'voiceover', name: 'Eleven Multilingual v2', tier: 'standard', isDefault: true, needsPrompt: true, inputs: NOTHING,
      about: 'The steady choice for ads: sounds natural, says the same line the same way twice, speed can be set, and captions line up exactly. 29 languages, found from the text.',
      params: [VOICE, SPEED, STABILITY, LIKENESS, amount('style', 'Style', 0, 0, 1, 0.05, 'Exaggerates the character of the voice. Costs some steadiness.'), SEED],
      price: PER_1000(0.08), rights: TERMS, limits: { prompt: 10_000 }, run: speak,
    },
    {
      id: 'elevenlabs/eleven_v4', provider: 'elevenlabs', capability: 'voiceover', name: 'Eleven v4', tier: 'best', isDefault: true, needsPrompt: true, inputs: NOTHING,
      about: 'The most expressive voice. Takes directions in square brackets, such as [excited] or [whispers]. Has no speed setting, so change the speed on the timeline.',
      params: [VOICE, STABILITY, LIKENESS, LANGUAGE, SEED],
      price: PER_1000(0.08), rights: TERMS, limits: { prompt: 10_000 }, run: speak,
    },
    {
      id: 'elevenlabs/eleven_flash_v2_5', provider: 'elevenlabs', capability: 'voiceover', name: 'Eleven Flash v2.5', tier: 'fast', needsPrompt: true, inputs: NOTHING,
      about: 'Half the price and nearly instant. Good for trying many hooks before paying for the final voice. Flatter than the others.',
      params: [VOICE, SPEED, STABILITY, LIKENESS, LANGUAGE, SEED],
      price: PER_1000(0.04), rights: TERMS, limits: { prompt: 10_000 }, run: speak,
    },
    {
      id: 'elevenlabs/scribe_v3', provider: 'elevenlabs', capability: 'transcribe', name: 'Scribe v3', tier: 'best', isDefault: true, needsPrompt: false, inputs: { required: ['audio'], optional: [] },
      about: 'The most dependable transcription here: exact word times, tells speakers apart, 90 languages, hours-long recordings.',
      params: [LANGUAGE], vocabulary: true, voicesApart: true,
      price: { unit: 'hour', usd: 0.2, note: 'plus 20% when your brand kit has spellings' }, rate: ({ vocabulary }) => (vocabulary.length ? 0.24 : 0.2), pieceSeconds: 4 * 3600,
      async listen(task, file) {
        const fields: FormField[] = [['model_id', 'scribe_v3'], ['timestamps_granularity', 'word'], ['diarize', 'true'], ['tag_audio_events', 'false'], ['file', { path: file.path, type: file.mime }]];
        const language = languageOf(task.params);
        if (language) fields.push(['language_code', language]);
        for (const name of task.vocabulary) fields.push(['keyterms', name]);
        return task.once('words', async (send) => readScribe(parse(await send('/v1/speech-to-text', { body: await form(fields), stoppable: true, timeoutMs: 1_800_000 }))));
      },
    },
    {
      id: 'elevenlabs/sound-effects-v3', provider: 'elevenlabs', capability: 'sound-effect', name: 'Eleven Sound Effects', tier: 'best', isDefault: true, needsPrompt: true, inputs: NOTHING,
      about: 'Any sound you can describe: “ice cracking in a glass”, “crowd gasps”. One result per try, so ask again if the first one is off.',
      params: [seconds(2, 0.5, 30, 0.1), amount('influence', 'Follow the text', 0.3, 0, 1, 0.05, 'Higher keeps closer to your words and varies less.'), flag('loop', 'Seamless loop', false)],
      price: { unit: 'minute', usd: 0.12 }, rights: TERMS,
      run: sound('/v1/sound-generation?output_format=mp3_44100_128', ({ prompt, params }) =>
        json({ text: prompt, duration_seconds: params.seconds, prompt_influence: params.influence, loop: params.loop, model_id: 'eleven_text_to_sound_v3' }),
      ),
    },
    {
      id: 'elevenlabs/music_v2_5', provider: 'elevenlabs', capability: 'music', name: 'Eleven Music v2.5', tier: 'best', isDefault: true, needsPrompt: true, inputs: NOTHING,
      about: 'Studio-like tracks of exactly the length you ask for. Name the style, tempo and instruments, and where it should build or stop.',
      params: [seconds(30, 3, 600), flag('instrumental', 'No singing', true)],
      price: { unit: 'minute', usd: 0.15 }, rights: MUSIC_TERMS, limits: { prompt: 4000 },
      run: sound('/v1/music?output_format=auto', ({ prompt, params }) =>
        json({ prompt, music_length_ms: Math.round(Number(params.seconds) * 1000), force_instrumental: params.instrumental, model_id: 'music_v2_5' }),
      ),
    },
    {
      id: 'elevenlabs/voice-isolator', provider: 'elevenlabs', capability: 'clean-voice', name: 'Eleven Voice Isolator', tier: 'best', isDefault: true, needsPrompt: false, inputs: { required: ['audio'], optional: [] },
      about: 'Takes out music, wind, traffic and echo, and leaves the voice. For recordings made on a phone or outside.',
      params: RANGE, price: { unit: 'minute', usd: 0.12 }, limits: { length: [1, 3600] },
      run: sound('/v1/audio-isolation', async (task) => {
        const { path, mime } = await task.sound();
        return form([['audio', { path, type: mime }]]);
      }),
    },
    {
      id: 'elevenlabs/voice-changer-v2', provider: 'elevenlabs', capability: 'change-voice', name: 'Eleven Voice Changer v2', tier: 'best', isDefault: true, needsPrompt: false, inputs: { required: ['audio'], optional: [] },
      about: 'Says the same thing in another voice, with the pauses, the emphasis and the mood of the recording. Takes every voice of your account, also copies.',
      params: [VOICE, STABILITY, LIKENESS, flag('clean', 'Take out the background first', false, 'Music, noise and echo would otherwise be taken for a part of the voice.'), SEED, ...RANGE],
      price: { unit: 'minute', usd: 0.12 }, rights: TERMS, limits: { length: [0, 300] },
      run: async (task) => {
        const { params } = task;
        const send = sound(`/v1/voice-changer/${encodeURIComponent(String(params.voiceId))}?output_format=mp3_44100_128`, async () => {
          const { path, mime } = await task.sound();
          return form([
            ['audio', { path, type: mime }], ['model_id', 'eleven_voice_changer_v2'], ['voice_settings', JSON.stringify({ stability: params.stability, similarity_boost: params.similarity })], ['remove_background_noise', String(params.clean)],
            ...Object.entries(seedOf(params)).map(([key, value]): FormField => [key, String(value)]),
          ]);
        });
        return send(task);
      },
    },
    {
      id: 'elevenlabs/lipsync_v1', provider: 'elevenlabs', capability: 'lipsync', name: 'Eleven Lipsync', tier: 'standard', needsPrompt: false, inputs: { required: ['video', 'audio'], optional: [] },
      about: 'Moves the lips of someone in your footage to a new voice. New, and dearer than HeyGen, but works with the key you already use for voices.',
      params: RANGE, price: { unit: 'minute', usd: 3.3, note: 'up to 1080p' }, units: longest, limits: { length: [1, 3600] }, run: lipsync,
    },
    {
      id: 'elevenlabs/instant-voice-clone', provider: 'elevenlabs', capability: 'clone-voice', name: 'Instant Voice Clone', tier: 'standard', isDefault: true, needsPrompt: false, inputs: { required: ['audio'], optional: [] },
      about: 'Makes a voice from one or two minutes of clean speech. It then appears among your voices. Only use a voice whose owner agreed.',
      params: [], price: null,
    },
  ],
};

interface ElevenVoice {
  voice_id: string;
  name: string;
  category?: string;
  description?: string | null;
  labels?: Record<string, string>;
  preview_url?: string | null;
  verified_languages?: { language: string }[] | null;
}

const describe = ({ labels = {}, description, category }: ElevenVoice): string => {
  const who = [labels.age?.replace(/_/g, ' '), labels.accent, labels.gender].filter(Boolean).join(' ');
  const how = [labels.descriptive ?? labels.description, labels.use_case?.replace(/_/g, ' ')].filter(Boolean).join(', ');
  return [category === 'cloned' ? 'your cloned voice' : '', who, how, description?.trim()].filter(Boolean).join(' · ').slice(0, 240) || 'no description';
};

async function listVoices(http: VendorHttp): Promise<Voice[]> {
  const out: Voice[] = [];
  for (let token: string | undefined, page = 0; page < 10; page++) {
    const reply = await http.get<{ voices: ElevenVoice[]; has_more: boolean; next_page_token: string | null }>('/v2/voices', { page_size: 100, sort: 'name', sort_direction: 'asc', next_page_token: token });
    for (const voice of reply.voices) {
      out.push({
        id: voice.voice_id, provider: 'elevenlabs', name: voice.name, about: describe(voice), labels: { ...voice.labels, ...(voice.category && { category: voice.category }) },
        ...(voice.preview_url && { previewUrl: voice.preview_url }),
        ...(voice.verified_languages?.length && { languages: [...new Set(voice.verified_languages.map((l) => l.language))] }),
      });
    }
    if (!reply.has_more || !reply.next_page_token) break;
    token = reply.next_page_token;
  }
  return out;
}

export interface CloneRequest {
  name: string;
  description?: string;
  removeNoise: boolean;
  samples: { path: string; type: string }[];
}

export async function cloneVoice(http: VendorHttp, { name, description, removeNoise, samples }: CloneRequest): Promise<Voice> {
  const fields: FormField[] = [['name', name], ['remove_background_noise', String(removeNoise)], ...samples.map((file): FormField => ['files', file])];
  if (description) fields.push(['description', description]);
  const { voice_id, requires_verification: locked } = parse<{ voice_id: string; requires_verification: boolean }>(await http.submit('/v1/voices/add', { body: await form(fields), timeoutMs: 300_000 }));
  const about = [locked ? 'has to be verified at elevenlabs.io before it can speak' : 'your cloned voice', description].filter(Boolean).join(' · ');
  return { id: voice_id, provider: 'elevenlabs', name, about, labels: { category: 'cloned' } };
}
