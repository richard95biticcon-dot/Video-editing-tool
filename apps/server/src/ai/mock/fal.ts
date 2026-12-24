/**
 * fal.ai: the queue, the uploads, and the endpoints Cutroom uses, each with the fields, values and limits from its schema.
 * Traps it reproduces: a failed job is "COMPLETED" too, following a job by its full name is refused, and a mistake in the
 * input is only found by the model.
 */
import { stat } from 'node:fs/promises';
import { basename } from 'node:path';
import { z } from 'zod';
import { asScribe } from './elevenlabs';
import { No, Queue, check, newId, published, readJson, type Answer, type Call, type Host, type StandIn } from './kit';
import { frame, heard, lines, spoken, type Size } from './media';

/** A file among the results. Its address is made when the result is fetched. */
class Result {
  constructor(
    readonly path: string,
    readonly more: object = {},
  ) {}
}
interface Files {
  /** The uploaded file behind an address. Anything else cannot be reached from fal. */
  open(url: string): string;
}
interface Endpoint {
  input: z.ZodType;
  run(input: never, files: Files): Promise<object>;
}
const endpoint = <T>(input: z.ZodType<T>, run: (input: T, files: Files) => Promise<object>): Endpoint => ({ input, run });

const file = z.url();
const files = (most: number) => z.array(file).min(1).max(most);
const text = z.string().min(1);
const bool = z.boolean();
const seed = z.int().optional();
const between = (low: number, high: number) => z.number().min(low).max(high);
const safe = { enable_safety_checker: bool.optional() };
const inline = { sync_mode: z.literal(false) };

function endpoints({ studio }: Host): Record<string, Endpoint> {
  const film = async (shape: Size, seconds: number, words: string, still?: string, sound = true, last?: string) => new Result(await studio.film(shape, seconds, { words, still, last, sound: sound ? 'tone' : null }), { content_type: 'video/mp4' });
  /** The shape of the first frame decides. */
  const moving = async (still: string, resolution: string, seconds: number, words: string, sound = true, last?: string) => {
    const { width, height } = await studio.facts(still);
    const scale = lines(resolution) / Math.min(width, height);
    return film({ width: Math.round(width * scale), height: Math.round(height * scale) }, seconds, words, still, sound, last);
  };
  const picture = async (size: Size, words: string, clear = false) => new Result(await studio.picture(size, words, clear), { content_type: 'image/png', ...size });
  const needsLength = async (path: string, low: number, high: number, field: string) => {
    const { seconds } = await studio.facts(path);
    if (seconds < low - 0.1 || seconds > high + 0.1) throw new No('input', `Duration must be between ${low} and ${high} seconds, got ${seconds.toFixed(1)}`, field);
  };

  const kling = { duration: between(3, 30).optional(), resolution: z.enum(['720p', '1080p', '4k']).optional() };
  const klingShape = z.enum(['16:9', '9:16', '1:1', '4:3', '3:4', '21:9']);
  const klingFrame = async (path: string, field: string) => {
    const { width, height } = await studio.facts(path);
    if (Math.min(width, height) < 300) throw new No('input', 'Image dimensions are too small. Minimum is 300x300 pixels.', field);
    if (width / height < 0.4 || width / height > 2.5) throw new No('input', 'Image aspect ratio must be between 0.4 and 2.5.', field);
  };
  const h3 = {
    prompt: text, prompt_expansion_mode: z.enum(['disabled', 'balanced', 'quality']), duration: between(0.92, 15).optional(), resolution: z.enum(['480P', '768P', '1080P']).optional(), sync_mode: bool.optional(), seed, ...safe,
  };
  const h3Shape = z.enum(['21:9', '16:9', '4:3', '1:1', '3:4', '9:16']);
  const h3Film = async (input: { prompt: string; duration?: number; resolution?: string; aspect_ratio?: string }) => ({
    video: await film(frame(input.aspect_ratio ?? '16:9', lines(input.resolution ?? '768P')), (input.duration ?? 5) + 0.4, input.prompt), expanded_prompt: `${input.prompt}, in detail`, timings: { inference: 1.54 },
  });
  const h3FromWords = endpoint(z.strictObject({ ...h3, aspect_ratio: h3Shape.optional() }), h3Film);
  const wan = {
    duration: between(2, 30).nullable().optional(), resolution: z.enum(['480p', '720p', '1080p']).optional(), audio: bool.optional(), enable_prompt_expansion: bool.optional(), enable_thinking: bool.optional(), seed, ...safe,
    aspect_ratio: z.enum(['adaptive', '16:9', '4:3', '1:1', '3:4', '9:16']).optional(),
  };
  const lipsync = endpoint(
    z.strictObject({ video_url: file, audio_url: file, enable_dynamic_duration: bool.optional(), enable_caption: bool.optional(), disable_music_track: bool.optional(), enable_speech_enhancement: bool.optional() }),
    async (input, { open }) => ({ video: new Result(await studio.refilm(open(input.video_url), { voice: open(input.audio_url) })) }),
  );
  const avatar = endpoint(
    z.strictObject({ image_url: file, audio_url: file, resolution: z.enum(['1080p', '2k']).optional(), motion_expressiveness: z.enum(['default', 'less']).optional(), motion_prompt: z.string().optional(), ...safe }),
    async (input, { open }) => {
      const [still, voice] = [open(input.image_url), open(input.audio_url)];
      const { width, height } = await studio.facts(still);
      return { video: new Result(await studio.film({ width, height }, (await studio.facts(voice)).seconds, { still, sound: voice })) };
    },
  );

  const eraser = { video_url: file, auto_trim: bool.optional(), preserve_audio: bool.optional(), output_container_and_codec: z.literal('mp4_h264').optional() };
  const erased = async ({ auto_trim: trim = true, preserve_audio: sound = true }: { auto_trim?: boolean; preserve_audio?: boolean }, source: string, places: { x: number; y: number }[]) => {
    if (!trim && (await studio.facts(source)).seconds >= 5) throw new No('input', 'The video must be shorter than 5 seconds.', 'video_url');
    return new Result(await studio.patch(source, places, { sound, most: 5 }));
  };

  const exact = z.strictObject({ width: z.int(), height: z.int() });
  const gptSize = exact.refine(({ width, height }) => width % 16 === 0 && height % 16 === 0 && Math.max(width, height) <= 3840 && width * height >= 655_360 && width * height <= 8_294_400 && Math.max(width / height, height / width) <= 3, 'image_size is not supported');
  const gpt = {
    prompt: text, image_size: gptSize, quality: z.enum(['auto', 'low', 'medium', 'high', 'xhigh', 'max']).optional(), reasoning_effort: z.enum(['low', 'medium', 'high']).optional(), background: z.enum(['auto', 'transparent', 'opaque']).optional(),
    num_images: z.literal(1), output_format: z.enum(['jpeg', 'png', 'webp']), ...inline, ...safe,
  };
  const small = z.strictObject({ image_url: file, sync_mode: z.literal(false), prompt: z.string().min(1).optional() });
  const mp3 = z.enum(['mp3_44100_128', 'mp3_44100_192', 'mp3_48000_192']);

  return {
    // Video
    'kling/v4/text-to-video': endpoint(z.strictObject({ prompt: text, ...kling, aspect_ratio: klingShape.optional() }), async (i) => ({ video: await film(frame(i.aspect_ratio ?? '16:9', lines(i.resolution ?? '1080p')), i.duration ?? 5, i.prompt) })),
    'kling/v4/reference-to-video': endpoint(z.strictObject({ prompt: text, ...kling, aspect_ratio: klingShape.or(z.literal('auto')).optional(), image_urls: files(10) }), async (i, { open }) => {
      if (!i.prompt.includes('@Image1')) throw new No('input', 'The references are not used in the prompt.', 'prompt');
      i.image_urls.forEach(open);
      return { video: await film(frame(i.aspect_ratio ?? '16:9', lines(i.resolution ?? '1080p')), i.duration ?? 5, i.prompt, open(i.image_urls[0]!)) };
    }),
    'kling/v4/image-to-video': endpoint(z.strictObject({ start_image_url: file, end_image_url: file.optional(), prompt: text.optional(), ...kling }), async (i, { open }) => {
      await klingFrame(open(i.start_image_url), 'start_image_url');
      if (i.end_image_url) await klingFrame(open(i.end_image_url), 'end_image_url');
      return { video: await moving(open(i.start_image_url), i.resolution ?? '1080p', i.duration ?? 5, i.prompt ?? '', true, i.end_image_url && open(i.end_image_url)) };
    }),
    'kling/v4/video-to-video/edit': endpoint(z.strictObject({ prompt: text, video_url: file, resolution: z.enum(['720p', '1080p']).optional(), keep_audio: bool.optional() }), async (i, { open }) => {
      const source = open(i.video_url);
      const { width, height } = await studio.facts(source);
      if (Math.min(width, height) < 700) throw new No('input', 'Video dimensions are too small. Minimum is 700x700 pixels.', 'video_url');
      await needsLength(source, 3, 30, 'video_url');
      return { video: new Result(await studio.refilm(source, { words: i.prompt })) };
    }),
    'luma/agent/ray/v3.2/reframe': endpoint(
      z.strictObject({
        prompt: text, video_url: file, aspect_ratio: z.enum(['3:4', '4:3', '1:1', '9:16', '16:9', '21:9']), resolution: z.enum(['540p', '720p', '1080p']).optional(), duration: z.enum(['5s', '10s']).optional(),
        source_position: z.strictObject({ x_norm: between(0, 1), y_norm: between(0, 1), w_norm: between(0, 1), h_norm: between(0, 1) }).optional(), exr_export: bool.optional(),
      }),
      async (i, { open }) => {
        if ((await studio.facts(open(i.video_url))).seconds > 10.02) throw new No('input', 'The source video must be 10 seconds or less.', 'video_url');
        return { video: new Result(await studio.widen(open(i.video_url), frame(i.aspect_ratio, lines(i.resolution ?? '540p')), i.prompt)) };
      },
    ),
    'fal-ai/ltx-2.3/reframe': endpoint(z.strictObject({ video_url: file, aspect_ratio: z.enum(['1:1', '4:5', '5:4', '9:16', '16:9']).optional(), resolution: z.enum(['720p', '1080p']).optional() }), async (i, { open }) => {
      if ((await studio.facts(open(i.video_url))).seconds > 60.02) throw new No('input', 'The video must be at most 60 seconds long.', 'video_url');
      return { video: new Result(await studio.widen(open(i.video_url), frame(i.aspect_ratio ?? '16:9', lines(i.resolution ?? '1080p')), 'reframed')) };
    }),
    'bria/bria_video_eraser/erase/prompt': endpoint(z.strictObject({ prompt: text, ...eraser }), async (i, { open }) => {
      const { width, height } = await studio.facts(open(i.video_url));
      return { video: await erased(i, open(i.video_url), [{ x: width / 2, y: height / 2 }]) };
    }),
    'bria/bria_video_eraser/erase/keypoints': endpoint(z.strictObject({ keypoints: z.array(text).min(1), ...eraser }), async (i, { open }) => {
      const { width, height } = await studio.facts(open(i.video_url));
      const points = i.keypoints.map((point) => {
        const [, x, y, type] = /^\{'x': (\d+), 'y': (\d+), 'type': '(positive|negative)'\}$/.exec(point) ?? [];
        if (!type || Number(x) >= width || Number(y) >= height) throw new No('input', `Invalid keypoint: ${point}`, 'keypoints');
        return { x: Number(x), y: Number(y), type };
      });
      if (!points.some((p) => p.type === 'positive')) throw new No('input', 'At least one positive keypoint is required.', 'keypoints');
      return { video: await erased(i, open(i.video_url), points.filter((p) => p.type === 'positive')) };
    }),
    'minimax/h3-max-turbo/text-to-video': h3FromWords,
    'minimax/h3-max/text-to-video': h3FromWords,
    'minimax/h3-max/reference-to-video': endpoint(z.strictObject({ ...h3, aspect_ratio: h3Shape.or(z.literal('adaptive')).optional(), reference_image_urls: files(12) }), async (i, { open }) => {
      if (!i.prompt.includes('Image 1')) throw new No('input', 'The references are not used in the prompt.', 'prompt');
      i.reference_image_urls.forEach(open);
      return { ...(await h3Film(i)), seed: 42, reference_tokens: 1024 * i.reference_image_urls.length };
    }),
    'minimax/h3-max-turbo/image-to-video': endpoint(z.strictObject({ ...h3, image_url: file.optional(), end_image_url: file.optional() }), async (i, { open }) => {
      const still = i.image_url ?? i.end_image_url;
      const last = i.image_url && i.end_image_url && open(i.end_image_url);
      return { video: still ? await moving(open(still), i.resolution ?? '768P', (i.duration ?? 5) + 0.4, i.prompt, true, last) : (await h3Film(i)).video, expanded_prompt: i.prompt, timings: { inference: 1.54 } };
    }),
    'alibaba/wan-3.0/text-to-video': endpoint(z.strictObject({ prompt: text, ...wan }), async (i) => {
      const seconds = i.duration ?? 5;
      return { video: await film(frame(i.aspect_ratio === 'adaptive' ? '16:9' : (i.aspect_ratio ?? '16:9'), lines(i.resolution ?? '1080p')), seconds, i.prompt, undefined, i.audio ?? true), duration: seconds, seed: i.seed ?? 184467, actual_prompt: i.prompt };
    }),
    'alibaba/wan-3.0/image-to-video': endpoint(z.strictObject({ start_image_url: file, end_image_url: file.optional(), prompt: z.string().optional(), ...wan }), async (i, { open }) => {
      const seconds = i.duration ?? 5;
      return { video: await moving(open(i.start_image_url), i.resolution ?? '1080p', seconds, i.prompt ?? '', i.audio ?? true, i.end_image_url && open(i.end_image_url)), duration: seconds, seed: i.seed ?? 184467, actual_prompt: i.prompt };
    }),
    'fal-ai/bytedance-upscaler/upscale/video': endpoint(
      z.strictObject({
        video_url: file, target_resolution: z.enum(['1080p', '2k', '4k', '6k', '8k']).optional(), target_fps: between(1, 120).optional(), enhancement_tier: z.enum(['fast', 'standard', 'pro']).optional(),
        enhancement_preset: z.enum(['general', 'ugc', 'short_series', 'aigc', 'old_film']).optional(), fidelity: z.enum(['high', 'medium']).optional(), bit_depth: z.literal([8, 10, 12]).optional(),
      }),
      async (i, { open }) => {
        const source = open(i.video_url);
        return { video: new Result(await studio.refilm(source, { short: lines(i.target_resolution ?? '1080p') })), duration: (await studio.facts(source)).seconds };
      },
    ),
    'topaz/upscale/video/precision': endpoint(z.strictObject({ video_url: file, model: z.enum(['Proteus', 'Proteus Natural', 'Iris', 'Gaia HQ', 'Rhea']).optional(), upscale_factor: between(1, 8).optional(), H264_output: bool.optional(), ...safe }), async (i, { open }) => {
      const { width, height } = await studio.facts(open(i.video_url));
      return { video: new Result(await studio.refilm(open(i.video_url), { short: Math.min(width, height) * (i.upscale_factor ?? 2) })) };
    }),
    'bria/video/background-removal/v3': endpoint(
      z.strictObject({ video_url: file, background_color: z.enum(['Transparent', 'Black', 'White', 'Green']).optional(), output_container_and_codec: z.enum(['mp4_h265', 'mp4_h264', 'webm_vp9', 'mov_proresks']).optional(), preserve_audio: bool.optional(), auto_zoom: bool.optional() }),
      async (i, { open }) => {
        const clear = i.background_color === 'Transparent' && i.output_container_and_codec === 'webm_vp9';
        return { video: new Result(clear ? await studio.cutOutFilm(open(i.video_url)) : open(i.video_url)), request_id: `bria-${newId(3)}`, ...(!clear && { warning: 'The output has no alpha channel.' }) };
      },
    ),
    'veed/video-background-removal/fast': endpoint(z.strictObject({ video_url: file, output_codec: z.enum(['vp9', 'h264']).optional(), refine_foreground_edges: bool.optional(), subject_is_person: bool.optional() }), async (i, { open }) => ({ video: [new Result(await studio.cutOutFilm(open(i.video_url)))] })),
    'fal-ai/heygen/v3/lipsync/precision': lipsync,
    'fal-ai/heygen/v3/lipsync/speed': lipsync,
    'fal-ai/sync-lipsync/v3': endpoint(z.strictObject({ video_url: file, audio_url: file, sync_mode: z.enum(['cut_off', 'loop', 'bounce', 'silence', 'remap']).optional(), ...safe }), async (i, { open }) => ({ video: new Result(await studio.refilm(open(i.video_url), { voice: open(i.audio_url) })) })),
    'heygen/avatar-6/image-to-video': avatar,
    'heygen/avatar-6/turbo/image-to-video': avatar,

    // Pictures
    'openai/gpt-image-2.6/sunburst/text-to-image': endpoint(z.strictObject(gpt), async (i) => ({ images: [await picture(i.image_size, i.prompt, i.background === 'transparent')] })),
    'openai/gpt-image-2.6/sunburst/edit': endpoint(z.strictObject({ ...gpt, image_urls: files(16), mask_url: file.optional() }), async (i, { open }) => {
      const base = i.image_urls.map(open)[0]!;
      if (i.mask_url) {
        const [mask, image] = [await studio.facts(open(i.mask_url)), await studio.facts(base)];
        if (mask.width !== image.width || mask.height !== image.height) throw new No('input', 'The mask must have the same dimensions as the image.', 'mask_url');
      }
      return { images: [new Result(await studio.repaint(base, i.prompt, i.image_size, i.background === 'transparent'), { ...i.image_size })] };
    }),
    'ideogram/v4.6': endpoint(
      z.strictObject({
        prompt: text, image_size: exact.refine(({ width, height }) => [width, height].every((n) => n % 32 === 0 && n >= 256 && n <= 4096), 'image_size must be a multiple of 32 between 256 and 4096'), quality: z.enum(['very_low', 'low', 'medium', 'high']).optional(),
        background: z.enum(['transparent', 'opaque']).optional(), enable_prompt_expansion: bool.optional(), num_images: z.literal(1), seed, ...inline, ...safe,
      }),
      async (i) => ({ images: [await picture(i.image_size, i.prompt)], seed: i.seed ?? 42 }),
    ),
    'bytedance/seedream/v5.5/text-to-image': endpoint(
      z.strictObject({
        prompt: text, image_size: exact.refine(({ width, height }) => width * height >= 921_600 && width * height <= 8_294_400, 'Total pixels must be between 921600 and 8294400'), background: z.enum(['auto', 'opaque', 'transparent']).optional(),
        num_images: z.literal(1), output_format: z.enum(['jpeg', 'png']).optional(), watermark: bool.optional(), ...inline, ...safe,
      }),
      async (i) => ({ images: [await picture(i.image_size, i.prompt, i.background === 'transparent')] }),
    ),
    'fal-ai/z-image/turbo': endpoint(
      z.strictObject({ prompt: text, image_size: exact, num_inference_steps: z.int().min(1).max(8).optional(), acceleration: z.enum(['none', 'regular', 'high']).optional(), enable_prompt_expansion: bool.optional(), num_images: z.literal(1), output_format: z.enum(['jpeg', 'png', 'webp']).optional(), seed, ...inline, ...safe }),
      async (i) => ({ images: [await picture(i.image_size, i.prompt)], seed: i.seed ?? 42, prompt: i.prompt, has_nsfw_concepts: [i.prompt.includes('mock:black')], timings: { inference: 0.5 } }),
    ),
    'google/nano-banana-2.1/edit': endpoint(
      z.strictObject({
        prompt: text, image_urls: files(14), aspect_ratio: z.enum(['auto', '21:9', '16:9', '3:2', '4:3', '5:4', '1:1', '4:5', '3:4', '2:3', '9:16']).optional(), resolution: z.enum(['1K', '2K', '4K']).optional(), limit_generations: bool.optional(), thinking_level: z.enum(['minimal', 'medium', 'high']).optional(),
        safety_tolerance: z.enum(['1', '2', '3', '4', '5', '6']).optional(), enable_web_search: bool.optional(), num_images: z.literal(1), output_format: z.enum(['jpeg', 'png', 'webp']).optional(), seed, ...inline,
      }),
      async (i, { open }) => {
        const [base] = i.image_urls.map(open);
        const short = { '1K': 768, '2K': 1536, '4K': 3072 }[i.resolution ?? '1K'];
        return { images: [new Result(await studio.repaint(base!, i.prompt, i.aspect_ratio && i.aspect_ratio !== 'auto' ? frame(i.aspect_ratio, short) : undefined))], description: '' };
      },
    ),
    'fal-ai/bria/product-shot': endpoint(
      z.strictObject({
        image_url: file, scene_description: text, placement_type: z.literal('manual_placement'), manual_placement_selection: z.enum(['upper_left', 'upper_right', 'bottom_left', 'bottom_right', 'right_center', 'left_center', 'upper_center', 'bottom_center', 'center_vertical', 'center_horizontal']).optional(),
        num_results: z.literal(1), shot_size: z.tuple([z.int(), z.int()]), fast: bool.optional(), optimize_description: bool.optional(), ...inline,
      }),
      async (i, { open }) => ({ images: [new Result(await studio.repaint(open(i.image_url), i.scene_description, { width: i.shot_size[0], height: i.shot_size[1] }))] }),
    ),
    'bria/fibo-edit-1.5/product-holding': endpoint(z.strictObject({ person_image_url: file, product_image_urls: files(3), aspect_ratio: z.enum(['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9']).optional(), instruction: text.optional(), ...inline }), async (i, { open }) => {
      i.product_image_urls.forEach(open);
      return { image: new Result(await studio.repaint(open(i.person_image_url), i.instruction ?? 'Holding the product', i.aspect_ratio && frame(i.aspect_ratio, 768))), images: [], structured_instruction: {} };
    }),
    'bria/rmbg-3': endpoint(small, async (i, { open }) => ({ image: new Result(await studio.cutOut(open(i.image_url))) })),
    'fal-ai/birefnet/v2': endpoint(
      z.strictObject({
        image_url: file, model: z.enum(['General Use (Light)', 'General Use (Light 2K)', 'General Use (Heavy)', 'Matting', 'Portrait', 'General Use (Dynamic)']).optional(), operating_resolution: z.enum(['1024x1024', '2048x2048', '2304x2304']).optional(), output_format: z.enum(['webp', 'png', 'gif']).optional(),
        refine_foreground: bool.optional(), output_mask: bool.optional(), ...inline,
      }),
      async (i, { open }) => ({ image: new Result(await studio.cutOut(open(i.image_url))), mask_image: null }),
    ),
    'topaz/upscale/image/precision': endpoint(
      z.strictObject({ image_url: file, model: z.enum(['Standard V2', 'High Fidelity V3', 'High Fidelity V2', 'Low Resolution V2', 'CGI', 'Text Refine', 'Faces']).optional(), upscale_factor: between(1, 6).optional(), output_format: z.enum(['jpeg', 'png']).optional(), face_enhancement: bool.optional(), subject_detection: z.enum(['All', 'Foreground', 'Background']).optional(), ...safe }),
      async (i, { open }) => ({ image: new Result(await studio.enlarge(open(i.image_url), i.upscale_factor ?? 2)) }),
    ),
    'fal-ai/seedvr/upscale/image': endpoint(
      z.strictObject({ image_url: file, upscale_mode: z.enum(['target', 'factor']).optional(), upscale_factor: between(1, 10).optional(), noise_scale: between(0, 1).optional(), output_format: z.enum(['png', 'jpg', 'webp']).optional(), ...inline, ...safe }),
      async (i, { open }) => ({ image: new Result(await studio.enlarge(open(i.image_url), i.upscale_factor ?? 2)), seed: 42 }),
    ),

    // Sound
    'elevenlabs/tts/eleven-v4': endpoint(
      z.strictObject({ text, voice: text.optional(), stability: between(0, 1).optional(), similarity_boost: between(0, 1).optional(), apply_text_normalization: z.enum(['auto', 'on', 'off']).optional(), output_format: mp3.optional(), timestamps: bool.optional(), language_code: z.string().length(2).optional(), seed, ...safe }),
      async (i) => ({ audio: new Result((await studio.speech(spoken(i.text))).path) }),
    ),
    'fal-ai/minimax/speech-2.8-hd': endpoint(
      z.strictObject({
        prompt: text, output_format: z.literal('url'), ...safe,
        voice_setting: z.strictObject({ voice_id: text, speed: between(0.5, 2), vol: between(0, 10), pitch: z.int().min(-12).max(12), emotion: z.enum(['happy', 'sad', 'angry', 'fearful', 'disgusted', 'surprised', 'neutral']) }),
        audio_setting: z.strictObject({ format: z.enum(['mp3', 'pcm', 'flac']), sample_rate: z.literal([8000, 16000, 22050, 24000, 32000, 44100]), bitrate: z.literal([32000, 64000, 128000, 256000]), channel: z.literal([1, 2]) }),
        language_boost: z.enum([
          'Chinese', 'Chinese,Yue', 'English', 'Arabic', 'Russian', 'Spanish', 'French', 'Portuguese', 'German', 'Turkish', 'Dutch', 'Ukrainian', 'Vietnamese', 'Indonesian', 'Japanese', 'Italian', 'Korean', 'Thai', 'Polish', 'Romanian', 'Greek',
          'Czech', 'Finnish', 'Hindi', 'Bulgarian', 'Danish', 'Hebrew', 'Malay', 'Slovak', 'Swedish', 'Croatian', 'Hungarian', 'Norwegian', 'Slovenian', 'Catalan', 'Nynorsk', 'Afrikaans', 'auto',
        ]).optional(),
      }),
      async (i) => {
        const { path, seconds } = await studio.speech(spoken(i.prompt), 'mp3', i.voice_setting.speed);
        return { audio: new Result(path), duration_ms: Math.round(seconds * 1000) };
      },
    ),
    'google/gemini-3.8-flash-tts': endpoint(z.strictObject({ prompt: text, voice: text, style_instructions: text.optional(), ...safe }), async (i) => ({ audio: new Result((await studio.speech(spoken(i.prompt), 'wav')).path) })),
    'fal-ai/elevenlabs/speech-to-text/scribe-v2': endpoint(z.strictObject({ audio_url: file, diarize: bool.optional(), tag_audio_events: bool.optional(), language_code: z.string().optional(), keyterms: z.array(z.string().max(50)).max(100).optional() }), async (i, { open }) => {
      const { language_code, language_probability, text: full, words } = asScribe(heard((await studio.facts(open(i.audio_url))).seconds));
      return { language_code, language_probability, text: full, words: words.map(({ logprob: _, ...word }) => word) };
    }),
    'elevenlabs/sound-effects/v3': endpoint(z.strictObject({ text, duration_seconds: between(0.5, 30).optional(), prompt_influence: between(0, 1).optional(), loop: bool.optional(), output_format: mp3.optional(), ...safe }), async (i) => ({ audio: new Result(await studio.effect(i.text, i.duration_seconds ?? 2)) })),
    'mirelo-ai/sfx2.0/video-to-audio': endpoint(
      z.strictObject({ video_url: file, duration: between(1, 600).optional(), num_samples: z.int().min(1).max(4).optional(), preserve_speech: bool.optional(), return_speech: bool.optional(), upload_audio_format: z.enum(['wav', 'mp3', 'aac', 'flac']).optional(), text_prompt: text.optional() }),
      async (i, { open }) => {
        const seconds = Math.min(i.duration ?? 10, (await studio.facts(open(i.video_url))).seconds);
        return { audio: await Promise.all(Array.from({ length: i.num_samples ?? 2 }, async () => new Result(await studio.effect(i.text_prompt ?? 'whoosh', seconds, 'wav')))), model: 'sfx-2.0' };
      },
    ),
    'sonilo/v1.1/text-to-music': endpoint(z.strictObject({ prompt: text, duration: between(1, 600).optional(), num_samples: z.int().min(1).max(4).optional() }), async (i) => {
      const audio = new Result(await studio.music(i.prompt, i.duration ?? 90, 'm4a'), { content_type: 'audio/mp4' });
      return { audio, audios: [audio] };
    }),
    'elevenlabs/music/v2.5': endpoint(z.strictObject({ prompt: text, music_length_ms: z.int().min(3000).max(600_000).optional(), force_instrumental: bool.optional(), output_format: mp3.optional(), ...safe }), async (i) => ({ audio: new Result(await studio.music(i.prompt, (i.music_length_ms ?? 30_000) / 1000)) })),
    'fal-ai/elevenlabs/voice-changer': endpoint(z.strictObject({ audio_url: file, voice: text.optional(), remove_background_noise: bool.optional(), seed, output_format: mp3.optional() }), async (i, { open }) => {
      await needsLength(open(i.audio_url), 0, 300, 'audio_url');
      return { audio: new Result(await studio.higher(open(i.audio_url))) };
    }),
    'resemble-ai/chatterboxhd/speech-to-speech': endpoint(
      z.strictObject({ source_audio_url: file, target_voice: z.enum(['Aurora', 'Blade', 'Britney', 'Carl', 'Cliff', 'Richard', 'Rico', 'Siobhan', 'Vicky']).optional(), target_voice_audio_url: file.optional(), high_quality_audio: bool.optional() }),
      async (i, { open }) => ({ audio: new Result(await studio.higher(open(i.source_audio_url)), { content_type: 'audio/mpeg' }) }),
    ),
    'bytedance/seed-audio-1.5/stem-separation': endpoint(z.strictObject({ audio_url: file, prompt: text.optional(), output_format: z.enum(['mp3', 'wav']).optional() }), async (i, { open }) => {
      const whole = open(i.audio_url);
      await needsLength(whole, 2, 360, 'audio_url');
      const { seconds } = await studio.facts(whole);
      // Asked for tracks by name, it gives those. Otherwise it tells speech, music and everything else apart.
      const named = /these tracks: ([^.]+)\./.exec(i.prompt ?? '')?.[1]?.split('; ').map((name): [string, string] => [/music|song|beat/i.test(name) ? 'bgm' : /noise|effect|crowd|sound/i.test(name) ? 'sfx' : 'speaker', `${name}, by itself`]);
      const stems = named ?? [['speaker', 'One person speaking calmly'], ['bgm', 'Light upbeat music'], ['sfx', 'Clatter and room tone']];
      // With "mock:shifted" there is silence before it that nobody asked for, and with "mock:halved" the rest is missing.
      const odd = i.prompt?.includes('mock:shifted') ? ',adelay=120:all=1' : i.prompt?.includes('mock:halved') ? `,atrim=end=${seconds / 2}` : '';
      const made = { speaker: () => studio.convert(whole, 'mp3', ['-af', `highpass=f=90${odd}`]), bgm: () => studio.music('upbeat', seconds), sfx: () => studio.effect('whoosh', seconds) };
      return { stems: await Promise.all(stems.map(async ([type, description]) => ({ audio: new Result(await made[type as 'bgm'](), { content_type: 'audio/mpeg', duration: seconds, sample_rate: 44100, channels: 2 }), type, description }))) };
    }),
    'fal-ai/elevenlabs/audio-isolation': endpoint(z.strictObject({ audio_url: file.optional(), video_url: file.optional() }).refine((i) => !!i.audio_url !== !!i.video_url, 'Send either audio_url or video_url'), async (i, { open }) => ({ audio: new Result(await studio.convert(open((i.audio_url ?? i.video_url)!), 'mp3', ['-af', 'highpass=f=90'])) })),
  };
}

const ERRORS = { key: [401, 'Invalid API key'], plan: [403, 'Access denied'], credit: [403, 'User is locked. Reason: Exhausted balance. Top up your balance at fal.ai/dashboard/billing.'], busy: [429, 'Too many requests'], gone: [404, 'Not Found'], broken: [500, 'Internal Server Error'] } as const;

export function fal(host: Host): StandIn {
  const known = endpoints(host);
  const queue = new Queue<object>(host);
  /** Uploads by their public address, and by the address they are sent to. */
  const stored = new Map<string, string>();
  const slots = new Map<string, { fileUrl: string; type: string; parts: Map<number, Buffer> }>();

  const open = (url: string): string => {
    const path = stored.get(url);
    if (!path) throw new No('input', 'Failed to download the file. Please check if the URL is accessible and try again.', 'url');
    return path;
  };
  const upload = (call: Call): Answer => {
    const { content_type: type, file_name: name } = readJson(call, z.strictObject({ content_type: text, file_name: text }));
    if (call.query.get('storage_type') !== 'fal-cdn-v3') throw new No('input', 'Unknown storage type', 'storage_type');
    const id = newId();
    const fileUrl = `${host.url}/fal/stored/${id}/${encodeURIComponent(basename(name))}`;
    slots.set(id, { fileUrl, type, parts: new Map() });
    return { body: { upload_url: `${host.url}/fal/put/${id}?signature=${newId(6)}`, file_url: fileUrl } };
  };
  const slot = ({ found, query }: Call) => {
    const mine = slots.get(found[0]!);
    if (!mine || !query.has('signature')) throw new No('plan', 'The signature is missing or wrong.');
    return mine;
  };

  async function output(value: unknown, dead: boolean): Promise<unknown> {
    if (value instanceof Result) return { url: host.link(value.path, dead), file_name: basename(value.path), file_size: (await stat(value.path)).size, ...value.more };
    if (Array.isArray(value)) return Promise.all(value.map((v) => output(v, dead)));
    if (value && typeof value === 'object') return Object.fromEntries(await Promise.all(Object.entries(value).map(async ([k, v]) => [k, await output(v, dead)] as const)));
    return value;
  }
  const problem = (no: No) => ({ detail: [{ loc: ['body', ...no.field.split('.').filter(Boolean)], msg: no.trouble === 'refused' ? 'The content could not be processed because it was flagged by a content checker.' : no.message, type: no.trouble === 'refused' ? 'content_policy_violation' : no.trouble === 'broken' ? 'internal_server_error' : 'value_error' }] });
  const links = (app: string, id: string) => {
    const base = `${host.url}/fal/queue/${app}/requests/${id}`;
    return { request_id: id, response_url: base, status_url: `${base}/status`, cancel_url: `${base}/cancel` };
  };
  const wrongName = (): Answer => ({ status: 405, body: { detail: 'Method Not Allowed' } });
  /** A small OpenAPI document for one model. */
  const description = (name: string, { input }: Endpoint) => ({
    openapi: '3.0.4',
    info: { title: `Queue OpenAPI for ${name}`, version: '1.0.0' },
    components: { schemas: { Input: published(input), Output: { type: 'object', properties: Object.fromEntries(['video', 'image', 'images', 'audio', 'stems', 'words'].map((field) => [field, {}])) } } },
    paths: {
      [`/${name}/requests/{request_id}/status`]: { get: { responses: { 200: { content: { 'application/json': { schema: { type: 'object', properties: { status: { type: 'string' } } } } } } } } },
      [`/${name}`]: { post: { requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/Input' } } } } } },
      [`/${name}/requests/{request_id}`]: { get: { responses: { 200: { content: { 'application/json': { schema: { $ref: '#/components/schemas/Output' } } } } } } },
    },
  });

  return {
    key: ({ headers }) => /^Key (\S+)$/.exec(headers.get('authorization') ?? '')?.[1] ?? null,
    say(no) {
      if (no.trouble === 'input' || no.trouble === 'refused') return { status: 422, body: problem(no) };
      const [status, detail] = ERRORS[no.trouble];
      return { status, body: { detail: no.message || detail } };
    },
    takes: (path) => known[path.slice(1)]?.input,
    routes: [
      {
        on: 'GET', path: /^\/api\/models$/, open: true,
        answer({ query }) {
          const ids = query.getAll('endpoint_id');
          if (ids.length > 50) throw new No('input', 'At most 50 endpoint ids', 'endpoint_id');
          const models = ids.flatMap((id) => (known[id] ? [{ endpoint_id: id, metadata: { display_name: id, status: 'active' }, ...(query.get('expand') === 'openapi-3.0' && { openapi: description(id, known[id]) }) }] : []));
          return { body: { models, next_cursor: null, has_more: false } };
        },
      },
      { on: 'POST', path: /^\/rest\/storage\/upload\/(?:initiate|initiate-multipart)$/, answer: upload },
      {
        on: 'PUT', path: /^\/put\/(\w+)$/, signed: true,
        async answer(call) {
          const { fileUrl, type } = slot(call);
          if (call.headers.get('content-type') !== type) throw new No('plan', 'The content type is not the one that was signed.');
          stored.set(fileUrl, await host.keep(call.body, type));
          return {};
        },
      },
      {
        on: 'PUT', path: /^\/put\/(\w+)\/(\d+)$/, signed: true,
        answer(call) {
          const part = Number(call.found[1]);
          slot(call).parts.set(part, call.body);
          return { body: { partNumber: part, etag: `"${part}-${call.body.length}"` } };
        },
      },
      {
        on: 'POST', path: /^\/put\/(\w+)\/complete$/, signed: true,
        async answer(call) {
          const { fileUrl, type, parts } = slot(call);
          const { parts: listed } = readJson(call, z.strictObject({ parts: z.array(z.strictObject({ partNumber: z.int(), etag: text })).min(1) }));
          if (listed.some(({ partNumber, etag }) => etag !== `"${partNumber}-${parts.get(partNumber)?.length}"`)) throw new No('input', 'A part is missing or was changed.');
          stored.set(fileUrl, await host.keep(Buffer.concat(listed.map((p) => parts.get(p.partNumber)!)), type));
          return { body: {} };
        },
      },
      { on: 'GET', path: /^\/api\/models\/pricing$/, answer: ({ query }) => ({ body: { prices: query.getAll('endpoint_id').map((id) => ({ endpoint_id: id, unit_price: id === 'fal-ai/z-image/turbo' ? 0.005 : 1, unit: id === 'fal-ai/z-image/turbo' ? 'megapixels' : 'units', currency: 'USD' })), has_more: false, next_cursor: null } }) },
      {
        on: 'POST', path: /^\/queue\/(.+)$/, paid: 'later',
        answer(call) {
          const name = call.found[0]!;
          const target = known[name];
          if (!target) throw new No('gone', `Application '${name}' not found`);
          const input = readJson(call, z.record(z.string(), z.unknown()));
          const id = queue.start(call, async () => target.run(check(target.input, input) as never, { open }));
          return { headers: { 'x-fal-request-id': id }, body: { status: 'IN_QUEUE', ...links(name.split('/').slice(0, 2).join('/'), id), queue_position: 0 } };
        },
      },
      {
        on: 'GET', path: /^\/queue\/(.+)\/requests\/(\w+)\/status$/,
        answer({ found: [app = '', id = ''] }) {
          if (app.split('/').length !== 2) return wrongName();
          const now = queue.look(id, false);
          if (now.stage === 'waiting') return { status: 202, body: { status: 'IN_QUEUE', queue_position: 0, ...links(app, id) } };
          if (now.stage === 'running') return { status: 202, body: { status: 'IN_PROGRESS', logs: [], ...links(app, id) } };
          const bad = now.stage === 'stopped' ? { error: 'Request was cancelled by the client', error_type: 'client_cancelled' } : now.stage === 'failed' ? { error: 'Invalid status code: 422', error_type: 'bad_request' } : {};
          return { body: { status: 'COMPLETED', logs: [], metrics: { inference_time: 1.54 }, ...bad, ...links(app, id) } };
        },
      },
      {
        on: 'GET', path: /^\/queue\/(.+)\/requests\/(\w+)$/,
        async answer({ found: [app = '', id = ''] }) {
          if (app.split('/').length !== 2) return wrongName();
          const now = queue.look(id);
          if (now.stage === 'done') return { headers: { 'x-fal-request-id': id }, body: await output(now.value, now.dead) };
          if (now.stage === 'failed') return { status: now.no.trouble === 'broken' ? 500 : 422, body: problem(now.no) };
          if (now.stage === 'stopped') return { status: 499, body: { detail: 'Request was cancelled by the client', error_type: 'client_cancelled' } };
          return { status: 202, body: { detail: 'Request is still in progress' } };
        },
      },
      {
        on: 'PUT', path: /^\/queue\/(.+)\/requests\/(\w+)\/cancel$/,
        answer({ found: [app = '', id = ''] }) {
          if (app.split('/').length !== 2) return wrongName();
          const when = queue.stop(id);
          return when === 'before' ? { body: { status: 'OK' } } : when === 'during' ? { status: 202, body: { status: 'CANCELLATION_REQUESTED' } } : { status: 400, body: { status: 'ALREADY_COMPLETED' } };
        },
      },
    ],
  };
}
