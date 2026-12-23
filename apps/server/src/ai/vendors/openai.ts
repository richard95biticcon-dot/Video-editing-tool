import { readFile, writeFile } from 'node:fs/promises';
import type { PreparedFile } from '../../contracts';
import { parse, vendorUrl, VendorError } from '../http';
import { LANGUAGE, NOTHING, aspect, languageOf, oneOf, resolution, type Ask, type Made, type Model, type Task, type Vendor } from '../model';
import { ASPECTS, FRAME_SIDE, shortSide, sizeFor } from '../sizes';
import { form, json, type FormField } from '../wire';
import { withPunctuation } from '../words';

/** USD for 1024x1024. OpenAI bills by token and publishes no table for this version; these are measured values. */
const BY_QUALITY: Record<string, number> = { low: 0.025, medium: 0.043, high: 0.053, xhigh: 0.094, max: 0.211 };

/** Both sides must be multiples of 16, which rules out 1080x1920 itself. The picture is scaled on the timeline. */
const sizeOf = ({ params }: Ask) => sizeFor(String(params.aspect), 16, shortSide(FRAME_SIDE[String(params.resolution)]!));

const imageRate = (ask: Ask): number => {
  const { width, height } = sizeOf(ask);
  return Number((BY_QUALITY[String(ask.params.quality)]! * ((width * height) / 1024 ** 2)).toFixed(4));
};

interface Usage {
  output_tokens: number;
  input_tokens: number;
  input_tokens_details?: { text_tokens?: number; image_tokens?: number };
}

/** USD per million tokens: text in 5, pictures in 8, pictures out 30. */
const costOf = ({ output_tokens, input_tokens, input_tokens_details: input }: Usage): number => {
  const images = input?.image_tokens ?? 0;
  return (output_tokens * 30 + images * 8 + (input?.text_tokens ?? input_tokens - images) * 5) / 1e6;
};

const dataUrl = async ({ path, mime }: PreparedFile): Promise<string> => `data:${mime};base64,${(await readFile(path)).toString('base64')}`;

const image = (name: string) => async (task: Task): Promise<Made> => {
  const { prompt, params, inputs } = task;
  const made = await task.once('image', async (send) => {
    const { width, height } = sizeOf(task);
    const settings = { model: name, prompt, n: 1, size: `${width}x${height}`, quality: params.quality, background: params.background, output_format: 'png' };
    const base = inputs.image && (await task.picture(inputs.image));
    const others = await Promise.all(inputs.references.map((asset) => task.picture(asset)));
    const body = base
      ? json({
          ...settings,
          images: await Promise.all([base, ...others].map(async (file) => ({ image_url: await dataUrl(file) }))),
          ...(inputs.mask && { mask: { image_url: await dataUrl(await task.mask(base, 'see-through')) } }),
        })
      : json(settings);
    const reply = parse<{ data: { b64_json: string }[]; usage?: Usage }>(await send(base ? '/images/edits' : '/images/generations', { body, stoppable: true, timeoutMs: 900_000 }));
    const picture = reply.data[0]?.b64_json;
    if (!picture) throw task.http.nothing('picture');
    const path = task.temp('png');
    await writeFile(path, Buffer.from(picture, 'base64'));
    return { path, ...(reply.usage && { usd: costOf(reply.usage) }) };
  });
  return { media: { path: made.path }, ...(made.usd !== undefined && { cost: { usd: made.usd, exact: false } }), ...(params.background === 'transparent' && { patch: { hasAlpha: true } }) };
};

const SETTINGS = [
  aspect('9:16', ASPECTS),
  resolution('1K', ['1K', '2K']),
  oneOf('quality', 'Quality', 'high', Object.keys(BY_QUALITY), 'Drives the price. Low is fine for trying ideas.'),
  oneOf('background', 'Background', 'opaque', [['opaque', 'Normal'], ['transparent', 'See-through'], ['auto', 'Let it decide']]),
];
const PRICE: Model['price'] = { unit: 'image', usd: 0.053, note: 'at high quality, 1024 × 1024' };
const EDIT: Model['inputs'] = { required: ['image'], optional: ['references', 'mask'], maxReferences: 15 };

const WHISPER_LANGUAGES: Record<string, string> = {
  english: 'en', spanish: 'es', french: 'fr', german: 'de', italian: 'it', portuguese: 'pt', dutch: 'nl', polish: 'pl', swedish: 'sv', danish: 'da', norwegian: 'no', finnish: 'fi', turkish: 'tr', russian: 'ru',
  ukrainian: 'uk', czech: 'cs', slovak: 'sk', hungarian: 'hu', romanian: 'ro', greek: 'el', bulgarian: 'bg', croatian: 'hr', arabic: 'ar', hebrew: 'he', hindi: 'hi', indonesian: 'id', malay: 'ms',
  vietnamese: 'vi', thai: 'th', japanese: 'ja', korean: 'ko', chinese: 'zh',
};

export const openai: Vendor = {
  id: 'openai',
  name: 'OpenAI',
  unlocks: 'Pictures from text, product pictures in new scenes, and pictures with readable text in them',
  keyUrl: 'https://platform.openai.com/api-keys',
  keyHint: 'sk-…',
  dashboard: 'https://platform.openai.com/usage',
  env: ['OPENAI_API_KEY'],
  slots: 4,
  connect: (key) => ({ bases: [vendorUrl('openai', 'https://api.openai.com/v1')], headers: { authorization: `Bearer ${key}` } }),
  async test(http) {
    try {
      await http.get('/models');
      return 'The key works.';
    } catch (error) {
      if (error instanceof VendorError && error.trouble === 'plan') return 'The key works, but it is limited to some features. If something is refused later, change its permissions.';
      throw error;
    }
  },
  models: [
    {
      id: 'openai/gpt-image-2.6-sunburst', provider: 'openai', capability: 'text-to-image', name: 'GPT Image 2.6 Sunburst', tier: 'best', isDefault: true, needsPrompt: true, inputs: NOTHING,
      about: 'Follows long descriptions closely and spells text in the picture correctly. Slower than Flare. Can leave the background see-through.',
      params: SETTINGS, price: PRICE, rate: imageRate, limits: { prompt: 32_000 }, run: image('gpt-image-2.6-sunburst'),
    },
    {
      id: 'openai/gpt-image-2.6-flare', provider: 'openai', capability: 'text-to-image', name: 'GPT Image 2.6 Flare', tier: 'fast', needsPrompt: true, inputs: NOTHING,
      about: 'The quicker version, at the same price. For trying ideas before a final picture in Sunburst.',
      params: SETTINGS, price: PRICE, rate: imageRate, limits: { prompt: 32_000 }, run: image('gpt-image-2.6-flare'),
    },
    {
      id: 'openai/gpt-image-2.6-sunburst-edit', provider: 'openai', capability: 'edit-image', name: 'GPT Image 2.6 Sunburst, edit', tier: 'best', isDefault: true, needsPrompt: true, inputs: EDIT,
      about: 'Puts your product into a new scene and combines up to 16 pictures. It redraws the product, so check small print on labels.',
      params: SETTINGS, price: PRICE, rate: imageRate, limits: { prompt: 32_000 }, run: image('gpt-image-2.6-sunburst'),
    },
    {
      id: 'openai/whisper-1', provider: 'openai', capability: 'transcribe', name: 'Whisper', tier: 'fast', isDefault: true, needsPrompt: false, inputs: { required: ['audio'], optional: [] },
      about: 'Works, but does not tell speakers apart, and OpenAI switches it off on 26 February 2027. ElevenLabs and Google are better choices.',
      params: [LANGUAGE], vocabulary: true,
      price: { unit: 'minute', usd: 0.006, note: 'as reported by users; OpenAI no longer lists it' }, pieceSeconds: 1500,
      async listen(task, file) {
        const fields: FormField[] = [['model', 'whisper-1'], ['response_format', 'verbose_json'], ['timestamp_granularities[]', 'word'], ['file', { path: file.path, type: file.mime }]];
        const language = languageOf(task.params);
        if (language) fields.push(['language', language]);
        if (task.vocabulary.length) fields.push(['prompt', `${task.vocabulary.join(', ')}.`]);
        return task.once('words', async (send) => {
          const heard = parse<{ language: string; text: string; words?: { word: string; start: number; end: number }[] }>(await send('/audio/transcriptions', { body: await form(fields), stoppable: true, timeoutMs: 900_000 }));
          const words = (heard.words ?? []).map(({ word, start, end }) => ({ text: word.trim(), start, end }));
          return { language: WHISPER_LANGUAGES[heard.language] ?? heard.language, words: withPunctuation(heard.text, words) };
        });
      },
    },
  ],
};
