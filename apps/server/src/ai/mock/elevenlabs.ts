/** ElevenLabs: speech with the time of every letter, transcription, sounds, music, voices and lip-sync. */
import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import { No, Queue, check, newId, published, readForm, readJson, withFiles, type Answer, type Call, type Host, type StandIn } from './kit';
import { matching } from '../published/schema';
import { heard, spoken, type Said } from './media';

const text = z.string().min(1);
const part = z.number().min(0).max(1);
const Speech = z.strictObject({
  text: text.max(10_000),
  model_id: z.enum(['eleven_multilingual_v2', 'eleven_flash_v2_5', 'eleven_v4']),
  voice_settings: z.strictObject({ stability: part, similarity_boost: part, speed: z.number().min(0.7).max(1.2).optional(), style: part.optional(), use_speaker_boost: z.boolean().optional() }).optional(),
  language_code: z.string().length(2).optional(),
  seed: z.int().min(0).max(4_294_967_295).optional(),
});
const Sound = z.strictObject({ text, duration_seconds: z.number().min(0.5).max(30).nullable().optional(), prompt_influence: part.optional(), loop: z.boolean().optional(), model_id: z.literal('eleven_text_to_sound_v3').optional() });
const Music = z.strictObject({ prompt: text.max(4100), music_length_ms: z.int().min(3000).max(600_000), force_instrumental: z.boolean().optional(), model_id: z.enum(['music_v1', 'music_v2', 'music_v2_5']).optional() });
const yes = z.enum(['true', 'false']);
const Listening = z.strictObject({
  model_id: z.enum(['scribe_v2', 'scribe_v3']), timestamps_granularity: z.enum(['none', 'word', 'character']).optional(), diarize: yes.optional(), tag_audio_events: yes.optional(), language_code: z.string().optional(),
  keyterms: z.preprocess((v) => (typeof v === 'string' ? [v] : v), z.array(z.string().max(50)).max(1000)).optional(),
});

const Changing = z.strictObject({ model_id: z.literal('eleven_voice_changer_v2'), voice_settings: z.string().optional(), seed: z.string().regex(/^\d+$/).optional(), remove_background_noise: yes.optional() });
const Lips = z.strictObject({ model_id: z.literal('eleven_lipsync_v1') });
const Isolating = z.strictObject({ file_format: z.string().optional() });
const Settings = z.strictObject({ stability: part.optional(), similarity_boost: part.optional(), style: part.optional(), use_speaker_boost: z.boolean().optional() });

/** By the address as it is published. Those with files take a form. */
const REQUESTS: Record<string, { fields: z.ZodObject; files?: string[] }> = {
  '/v1/text-to-speech/{voice_id}': { fields: Speech },
  '/v1/text-to-speech/{voice_id}/with-timestamps': { fields: Speech },
  '/v1/sound-generation': { fields: Sound },
  '/v1/music': { fields: Music },
  '/v1/speech-to-text': { fields: Listening, files: ['file'] },
  '/v1/audio-isolation': { fields: Isolating, files: ['audio'] },
  '/v1/voice-changer/{voice_id}': { fields: Changing, files: ['audio'] },
  '/v1/lipsync': { fields: Lips, files: ['video_file', 'audio_file'] },
};
/** The published description says yes and no where a form can only say it in words. */
const asDescribed = (schema: object): object => JSON.parse(JSON.stringify(schema).replaceAll('{"type":"string","enum":["true","false"]}', '{"type":"boolean"}')) as object;
const DESCRIPTION = {
  openapi: '3.1.0',
  paths: Object.fromEntries(Object.entries(REQUESTS).map(([path, { files }], i) => [path, { post: { requestBody: { content: { [files ? 'multipart/form-data' : 'application/json']: { schema: { $ref: `#/components/schemas/Body_${i}` } } } } } }])),
  components: { schemas: Object.fromEntries(Object.values(REQUESTS).map(({ fields, files = [] }, i) => [`Body_${i}`, asDescribed(published(withFiles(fields, files)))])) },
};

const VOICES = [
  { voice_id: 'EXAVITQu4vr4xnSDxMaL', name: 'Sarah', category: 'premade', description: 'Young adult woman with a confident and warm tone.', labels: { accent: 'american', age: 'young', gender: 'female', use_case: 'entertainment_tv', descriptive: 'professional' } },
  { voice_id: 'JBFqnCBsd6RMkjVDRZzb', name: 'George', category: 'premade', description: 'Warm resonance that captivates listeners.', labels: { accent: 'british', age: 'middle_aged', gender: 'male', use_case: 'narrative_story', descriptive: 'mature' } },
  { voice_id: 'onwK4e9ZLuTAKqWW03F9', name: 'Daniel', category: 'premade', description: 'A strong voice for the news.', labels: { accent: 'british', age: 'middle_aged', gender: 'male', use_case: 'informative_educational', descriptive: 'formal' } },
];

/** Words as Scribe lists them: with the spaces between them, and a note who speaks. */
export const asScribe = (words: ReturnType<typeof heard>) => ({
  language_code: 'eng',
  language_probability: 0.99,
  text: words.map((w) => w.text).join(' '),
  words: words.flatMap(({ text: word, start, end, speaker }, i) => {
    const who = { speaker_id: `speaker_${speaker}`, logprob: -0.02 };
    const next = words[i + 1];
    return [{ text: word, start, end, type: 'word', ...who }, ...(next ? [{ text: ' ', start: end, end: next.start, type: 'spacing', ...who }] : [])];
  }),
});

/** Every letter with its time. A direction in brackets is part of the text and takes no time. */
function letters(script: string, words: Said[]) {
  const out = { characters: [] as string[], character_start_times_seconds: [] as number[], character_end_times_seconds: [] as number[] };
  const add = (character: string, start: number, end: number) => {
    out.characters.push(character);
    out.character_start_times_seconds.push(Number(start.toFixed(3)));
    out.character_end_times_seconds.push(Number(end.toFixed(3)));
  };
  const rest = [...words];
  let at = 0;
  for (const [chunk] of script.matchAll(/\[[^\]]*\]|[^\s[]+|\s+/g)) {
    const word = /^[\s[]/.test(chunk) ? undefined : rest.shift();
    if (!word) {
      for (const c of chunk) add(c, at, rest[0]?.start ?? at);
      continue;
    }
    const each = (word.end - word.start) / [...chunk].length;
    [...chunk].forEach((c, i) => add(c, word.start + i * each, word.start + (i + 1) * each));
    at = word.end;
  }
  return out;
}

const ERRORS = {
  key: [401, 'invalid_api_key', 'Invalid API key'], plan: [403, 'missing_permissions', 'The API key you used is missing the permission this needs.'], credit: [401, 'quota_exceeded', 'This request exceeds your quota. You have 12 credits remaining.'],
  busy: [429, 'system_busy', 'The system is under heavy load. Please try again.'], gone: [404, 'voice_not_found', 'A voice with that id was not found.'], broken: [500, 'internal_error', 'Something went wrong.'], refused: [403, 'content_moderation', 'This text was stopped by our safety system.'], input: [400, 'invalid_request', ''],
} as const;

export function elevenlabs(host: Host): StandIn {
  const { studio } = host;
  const queue = new Queue<string>(host);
  const cloned: { voice_id: string; name: string; category: string; description: string | null; labels: object }[] = [];
  const all = () => [...cloned, ...VOICES].sort((a, b) => a.name.localeCompare(b.name));

  async function speak(call: Call) {
    const input = readJson(call, Speech);
    const { model_id: model, voice_settings: settings } = input;
    if (!all().some((v) => v.voice_id === call.found[0])) throw new No('gone', `A voice with voice_id '${call.found[0]}' was not found.`);
    if (model === 'eleven_multilingual_v2' && input.language_code) throw new No('input', `Model '${model}' does not support the language_code parameter.`);
    if (model === 'eleven_v4' && (settings?.speed !== undefined || settings?.style !== undefined)) throw new No('input', `Model '${model}' does not support speed and style.`);
    if (!/^(mp3|pcm|opus|wav)_\d+/.test(call.query.get('output_format') ?? 'mp3_44100_128')) throw new No('input', 'Unknown output format.');
    const { path, words } = await studio.speech(spoken(input.text), 'mp3', settings?.speed);
    return { path, input, words, headers: { 'x-character-count': String(input.text.length), 'request-id': newId() } };
  }
  const audio = async (path: string, headers = {}): Promise<Answer> => ({ headers: { 'content-type': 'audio/mpeg', ...headers }, body: await readFile(path) });
  const store = async (call: Call, fields: z.ZodType, name: string) => {
    const { files } = readForm(call, fields, [name]);
    return host.keep(files[0]!.data, files[0]!.type);
  };

  return {
    key: ({ headers }) => headers.get('xi-api-key'),
    say(no) {
      const [status, code, words] = ERRORS[no.trouble];
      if (no.trouble === 'input' && no.field) return { status: 422, body: { detail: [{ loc: ['body', ...no.field.split('.')], msg: no.message, type: 'value_error' }] } };
      return { status, body: { detail: { status: code, message: no.message || words } } };
    },
    takes(path) {
      const [, request] = Object.entries(REQUESTS).find(([template]) => matching(template).test(path)) ?? [];
      return request && withFiles(request.fields, request.files ?? []);
    },
    routes: [
      { on: 'GET', path: /^\/openapi\.json$/, open: true, answer: () => ({ body: DESCRIPTION }) },
      { on: 'GET', path: /^\/v1\/models$/, answer: () => ({ body: Speech.shape.model_id.options.map((id) => ({ model_id: id, name: id, can_do_text_to_speech: true, languages: [{ language_id: 'en', name: 'English' }] })) }) },
      { on: 'GET', path: /^\/v1\/user\/subscription$/, answer: () => ({ body: { tier: 'creator', character_count: 18_340, character_limit: 100_000, status: 'active' } }) },
      {
        on: 'GET', path: /^\/v2\/voices$/,
        async answer({ query }) {
          const size = Number(query.get('page_size') ?? 10);
          if (size > 100) throw new No('input', 'page_size must be at most 100', 'page_size');
          const from = Number(query.get('next_page_token') ?? 0);
          const more = from + size < all().length;
          const preview = host.link((await studio.speech('Hello, this is how I sound.')).path);
          return { body: { voices: all().slice(from, from + size).map((v) => ({ ...v, preview_url: preview, verified_languages: [{ language: 'en', model_id: 'eleven_multilingual_v2', accent: 'american' }] })), has_more: more, total_count: all().length, next_page_token: more ? String(from + size) : null } };
        },
      },
      {
        on: 'POST', path: /^\/v1\/text-to-speech\/([^/]+)\/with-timestamps$/, paid: 'now',
        async answer(call) {
          const { path, words, input, headers } = await speak(call);
          const alignment = letters(input.text, words);
          return { headers, body: { audio_base64: (await readFile(path)).toString('base64'), alignment, normalized_alignment: alignment } };
        },
      },
      {
        on: 'POST', path: /^\/v1\/text-to-speech\/([^/]+)$/, paid: 'now',
        async answer(call) {
          const { path, headers } = await speak(call);
          return audio(path, headers);
        },
      },
      {
        on: 'POST', path: /^\/v1\/forced-alignment$/,
        async answer(call) {
          const { fields } = readForm(call, z.strictObject({ text }), ['file']);
          const { words } = await studio.speech(fields.text);
          return { body: { characters: [], words: words.flatMap(({ text: word, start, end }) => [{ text: word, start, end, loss: 0.1 }, { text: ' ', start: end, end, loss: 0 }]), loss: 0.1 } };
        },
      },
      {
        on: 'POST', path: /^\/v1\/speech-to-text$/, paid: 'now',
        answer: async (call) => ({ body: asScribe(heard((await studio.facts(await store(call, Listening, 'file'))).seconds)) }),
      },
      {
        on: 'POST', path: /^\/v1\/sound-generation$/, paid: 'now',
        async answer(call) {
          const input = readJson(call, Sound);
          return audio(await studio.effect(input.text, input.duration_seconds ?? 2));
        },
      },
      {
        on: 'POST', path: /^\/v1\/music$/, paid: 'now',
        async answer(call) {
          const input = readJson(call, Music);
          return audio(await studio.music(input.prompt, input.music_length_ms / 1000));
        },
      },
      { on: 'POST', path: /^\/v1\/audio-isolation$/, paid: 'now', answer: async (call) => audio(await studio.convert(await store(call, Isolating, 'audio'), 'mp3', ['-af', 'highpass=f=90'])) },
      {
        on: 'POST', path: /^\/v1\/voice-changer\/([^/]+)$/, paid: 'now',
        async answer(call) {
          if (!all().some((v) => v.voice_id === decodeURIComponent(call.found[0]!))) throw new No('input', 'A voice with that id was not found.', 'voice_id');
          const { fields } = readForm(call, Changing, ['audio']);
          check(Settings, JSON.parse(fields.voice_settings ?? '{}'));
          const said = await store(call, Changing, 'audio');
          if ((await studio.facts(said)).seconds > 300.5) throw new No('input', 'Audio must be at most 300 seconds.', 'audio');
          return audio(await studio.higher(said));
        },
      },
      {
        on: 'POST', path: /^\/v1\/voices\/add$/,
        answer(call) {
          const { fields } = readForm(call, z.strictObject({ name: text.max(100), remove_background_noise: yes.optional(), description: z.string().max(500).optional() }), ['files']);
          const voice = { voice_id: newId(10), name: fields.name, category: 'cloned', description: fields.description ?? null, labels: {} };
          cloned.push(voice);
          return { body: { voice_id: voice.voice_id, requires_verification: false } };
        },
      },
      {
        on: 'POST', path: /^\/v1\/lipsync$/, paid: 'later',
        async answer(call) {
          const { files } = readForm(call, Lips, ['video_file', 'audio_file']);
          const path = (name: string) => files.find((f) => f.name === name)!;
          const [film, voice] = await Promise.all([path('video_file'), path('audio_file')].map((f) => host.keep(f.data, f.type)));
          return { status: 202, body: { lipsync_id: queue.start(call, () => studio.refilm(film!, { voice })) } };
        },
      },
      {
        on: 'GET', path: /^\/v1\/lipsync\/(\w+)$/,
        answer({ found: [id = ''] }) {
          const now = queue.look(id);
          const base = { lipsync_id: id, outputs: null, error: null };
          if (now.stage === 'done') return { body: { ...base, status: 'completed', outputs: { synced_video: host.link(now.value, now.dead) } } };
          if (now.stage === 'failed') return { body: { ...base, status: now.no.trouble === 'refused' ? 'rejected' : 'failed', error: { code: now.no.trouble === 'refused' ? 'content_moderation' : 'processing_error', message: now.no.message, retryable: false } } };
          return { body: { ...base, status: now.stage === 'waiting' ? 'queued' : 'processing' } };
        },
      },
    ],
  };
}
