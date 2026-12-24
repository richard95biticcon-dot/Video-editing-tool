/** OpenAI: pictures, which come back as text inside the answer, and Whisper. */
import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import { No, readForm, readJson, withFiles, type Call, type Host, type StandIn } from './kit';
import { heard } from './media';

const Size = z.string().refine((size) => {
  const [w = 0, h = 0] = (/^(\d+)x(\d+)$/.exec(size)?.slice(1) ?? []).map(Number);
  return w % 16 === 0 && h % 16 === 0 && Math.max(w, h) <= 3840 && w * h >= 655_360 && w * h <= 8_294_400 && Math.max(w / h, h / w) <= 3;
}, 'Invalid size: both edges must be multiples of 16 and at most 3840, with 655360 to 8294400 pixels.');
const Picture = z
  .strictObject({
    model: z.enum(['gpt-image-2.6-sunburst', 'gpt-image-2.6-flare', 'gpt-image-2.5-sunburst', 'gpt-image-2.5-flare']), prompt: z.string().min(1).max(32_000), n: z.int().min(1).max(10).optional(), size: Size.optional(),
    quality: z.enum(['auto', 'low', 'medium', 'high', 'xhigh', 'max']).optional(), background: z.enum(['auto', 'opaque', 'transparent']).optional(), output_format: z.enum(['png', 'webp', 'jpeg']).optional(),
  })
  .refine((p) => p.background !== 'transparent' || p.output_format !== 'jpeg', 'Transparent background is not supported for the jpeg format.');
const Given = z.strictObject({ image_url: z.string().regex(/^(data:image\/(png|webp|jpeg);base64,|https?:\/\/)/) });
const Edit = z.strictObject({ ...Picture.shape, images: z.array(Given).min(1).max(16), mask: Given.optional() });
const Listening = z.strictObject({
  model: z.literal('whisper-1'), response_format: z.literal('verbose_json'), 'timestamp_granularities[]': z.union([z.enum(['word', 'segment']), z.array(z.enum(['word', 'segment']))]), language: z.string().length(2).optional(), prompt: z.string().optional(), temperature: z.string().optional(),
});

/** Tokens in a picture of 1024 x 1024. */
const TOKENS: Record<string, number> = { low: 830, medium: 1430, high: 1760, auto: 1760, xhigh: 3130, max: 7030 };

const ERRORS = {
  key: [401, 'invalid_request_error', 'invalid_api_key', 'Incorrect API key provided.'], plan: [403, 'invalid_request_error', 'model_not_found', 'Project does not have access to this model.'], broken: [500, 'server_error', null, 'The server had an error while processing your request.'],
  credit: [429, 'insufficient_quota', 'insufficient_quota', 'You exceeded your current quota, please check your plan and billing details.'], busy: [429, 'rate_limit_error', 'slow_down', 'Your request rate increased too quickly. Please reduce the request rate and gradually increase it again.'],
  refused: [400, 'image_generation_user_error', 'moderation_blocked', 'Your request was rejected by the safety system.'], input: [400, 'invalid_request_error', 'invalid_value', 'Invalid value.'], gone: [404, 'invalid_request_error', 'not_found', 'Not found.'],
} as const;

export function openai(host: Host): StandIn {
  const { studio } = host;
  const picture = async ({ prompt, size = '1024x1024', quality = 'auto', background, output_format = 'png' }: z.infer<typeof Picture>, given: string[] = []) => {
    const [width = 0, height = 0] = size.split('x').map(Number);
    const clear = background === 'transparent';
    const path = given[0] ? await studio.repaint(given[0], prompt, { width, height }, clear) : await studio.picture({ width, height }, prompt, clear);
    const [text, image, out] = [Math.ceil(prompt.length / 4), given.length * 1000, Math.round((TOKENS[quality]! * width * height) / 1024 ** 2)];
    return {
      body: {
        created: Math.floor(Date.now() / 1000), data: [{ b64_json: (await readFile(path)).toString('base64') }], background, output_format, size, quality,
        usage: { total_tokens: text + image + out, input_tokens: text + image, output_tokens: out, input_tokens_details: { text_tokens: text, image_tokens: image } },
      },
    };
  };
  const unpack = async ({ image_url: url }: z.infer<typeof Given>): Promise<string> => {
    const [, type, data] = /^data:(image\/\w+);base64,(.+)$/.exec(url) ?? [];
    if (!type || !data) throw new No('input', 'Failed to download the image.', 'images');
    return host.keep(Buffer.from(data, 'base64'), type);
  };

  return {
    key: ({ headers }: Call) => /^Bearer (\S+)$/.exec(headers.get('authorization') ?? '')?.[1] ?? null,
    say(no) {
      const [status, type, code, words] = ERRORS[no.trouble];
      return { status, body: { error: { message: no.message || words, type, param: no.field || null, code } } };
    },
    takes: (path) => ({ '/images/generations': Picture, '/images/edits': Edit, '/audio/transcriptions': withFiles(Listening, ['file']) })[path],
    routes: [
      { on: 'GET', path: /^\/models$/, answer: () => ({ body: { object: 'list', data: [...Picture.shape.model.options, 'whisper-1'].map((id) => ({ id, object: 'model', created: 1_797_000_000, owned_by: 'openai' })) } }) },
      { on: 'POST', path: /^\/images\/generations$/, paid: 'now', answer: (call) => picture(readJson(call, Picture)) },
      {
        on: 'POST', path: /^\/images\/edits$/, paid: 'now',
        async answer(call) {
          const { images, mask, ...rest } = readJson(call, Edit);
          const given = await Promise.all(images.map(unpack));
          if (mask) {
            const [hole, first] = await Promise.all([studio.facts(await unpack(mask)), studio.facts(given[0]!)]);
            if (hole.width !== first.width || hole.height !== first.height) throw new No('input', 'Invalid mask: the mask must have the same dimensions as the first image.', 'mask');
          }
          return picture(rest, given);
        },
      },
      {
        on: 'POST', path: /^\/audio\/transcriptions$/, paid: 'now',
        async answer(call) {
          if (call.body.length > 25 * 1024 ** 2) return { status: 413, body: { error: { message: 'Maximum content size limit (26214400) exceeded.', type: 'server_error', param: null, code: null } } };
          const { files } = readForm(call, Listening, ['file']);
          const { seconds } = await studio.facts(await host.keep(files[0]!.data, files[0]!.type));
          const words = heard(seconds);
          return { body: { task: 'transcribe', language: 'english', duration: seconds, text: words.map((w) => w.text).join(' '), words: words.map(({ text, start, end }) => ({ word: text.replace(/[.,?!]/g, ''), start, end })), usage: { type: 'duration', seconds: Math.ceil(seconds) } } };
        },
      },
    ],
  };
}
