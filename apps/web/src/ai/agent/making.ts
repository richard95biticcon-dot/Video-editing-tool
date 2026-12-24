/** Tools that bring media into the project: generating it, finding it, reading it off the web, and measuring what is there. */
import { bestStretches, bringsVoice, castOf, changesIn, describeAsset, findClip, hasResults, languageName, MOST_VOICES, quote, spokenLevels, STUDIO_PARTS, studioFindings, whyNotBuilt, type Asset, type BeatSource, type Capability, type FreeSound, type Job, type ModelInfo, type ModelParam, type Project, type StockItem, type Voice } from '@cutroom/core';
import { z } from 'zod';
import { writeDown } from '../../editor/panels/transcript/fixes';
import { sampleOf } from '../../editor/panels/transcript/voices';
import { api, ApiFailure } from '../../lib/api';
import { list, plural } from '../../lib/format';
import { verdict, whenOf } from '../../settings/findings';
import { jobDone, useApp } from '../../state/app';
import { getProject, getSequence, importAssets, settleJob, useProjectStore } from '../../state/project';
import { importFromWeb, PodcastFound, whenUsable } from '../../state/uploads';
import { findCard, follow, isMaking, setCard, type Card } from '../../studios/ads/media/card';
import { awaitTranscripts, ensureFaces, ensureTranscripts, measure, remakeClip, removeBackground, splitSound, spokenAssets } from '../actions';
import { tellVoicesIn } from '../apart';
import { changeClip, type Change } from '../beyond';
import { cutOutClip } from '../cutOut';
import { material } from '../claude';
import { expectedSeconds, fittingSettings } from '../fitting';
import { canMake, CAPABILITY_NAMES, makeMany, modelsFor, pickModel, secondsSent, type Made, type MakeRequest } from '../generate';
import { ensureLevels } from '../levels';
import { clipsHeardWith, voiceClip } from '../newSound';
import { resultKind, ROLES } from '../outcome';
import { lookForPeople, severalSpeak, spokenIn, whoNow } from '../who';
import { ledTo, mustBeKnown } from './addresses';
import { episodeList } from './podcast';
import { id, short, tool, type Hands } from './tool';
import { telling } from './waiting';

const CAPABILITIES = Object.keys(CAPABILITY_NAMES) as [Capability, ...Capability[]];
const capability = z.enum(CAPABILITIES);
/** Nobody knows how many files come out of a recording that is split, so it has a tool of its own. */
const oneThing = z.enum(CAPABILITIES.filter((c) => c !== 'split-sound') as [Capability, ...Capability[]]);
const role = z.enum(['product', 'cutout', 'logo', 'talking-head', 'broll', 'testimonial', 'screen-recording', 'voiceover', 'music', 'sfx', 'reference']);
const params = z.record(z.string(), z.union([z.string(), z.number(), z.boolean()]));
/** Something shown in the frame as it stands on the timeline. */
export const clicks = z.array(z.object({
  at: z.number().min(0).describe('Seconds on the timeline.'),
  x: z.number().min(-0.5).max(0.5).describe('Fraction of the frame, from its centre.'),
  y: z.number().min(-0.5).max(0.5).describe('Downwards.'),
  keep: z.boolean().default(true).describe('False for something that should go.'),
})).min(1).max(40);

export const failure = (error: unknown): string => {
  if ((error as Error).name === 'AbortError') throw error;
  const { message, hint } = error as Partial<ApiFailure>;
  return [message, hint].filter(Boolean).join(' ');
};

export const REFUSED = 'The person said no to this price. Do not ask for the same again. Say what could be done without it, or for less, and let them choose.';

/** How a voice was recorded. */
function heardIn(asset: Asset): string {
  const { voice, loudness = 0 } = asset;
  if (!voice) return 'It is silent from start to end, so there is no voice to improve.';
  const found = studioFindings(voice, loudness, spokenLevels(getProject().assets, asset));
  return `${STUDIO_PARTS.map(({ key, name }) => `${name}: ${found[key]}`).join('; ')}.${voice.noise.length ? '' : ' Nobody pauses in it, so its noise cannot be told from the voice.'} studio_voice can set all of it now.`;
}

// ---------------------------------------------------------------------------------------------------------------------
// Models

function paramLine(p: ModelParam): string {
  if (p.type === 'select') return `${p.key} [${p.options?.map((o) => o.value).join('|')}] default ${p.default}`;
  if (p.type === 'number') return `${p.key} ${p.min ?? ''}-${p.max ?? ''} default ${p.default}`;
  return `${p.key} (${p.type}) default ${JSON.stringify(p.default)}`;
}

function modelLine(m: ModelInfo): string {
  const price = m.free ? 'free' : m.price ? `$${m.price.usd} per ${m.price.unit}` : 'price not published';
  const inputs = [...m.inputs.required.map((i) => `${i} (required)`), ...m.inputs.optional];
  return `${m.id}${m.available ? '' : ' NEEDS A KEY'}: ${m.name}, ${price}. ${m.trouble ? `WOULD FAIL: ${m.trouble} ` : ''}${m.about.replace(/\.?$/, '.')}${m.needsPrompt ? ' Takes a prompt.' : ''}${inputs.length ? ` Inputs: ${inputs.join(', ')}${m.inputs.maxReferences ? ` (up to ${m.inputs.maxReferences} references)` : ''}.` : ''}${m.params.length ? ` Settings: ${m.params.map(paramLine).join('; ')}.` : ''}`;
}

/** What a voice is described with, word for word: "male" must not find a female one. */
const voiceWords = ({ name, about, labels, languages = [] }: Voice): string[] =>
  [name, about, ...Object.values(labels), ...languages, ...languages.map(languageName)].join(' ').toLowerCase().split(/[^\p{L}\d]+/u);

/** What can be made right now, what of it for free, and what a key is missing for. */
export function describeAbilities(): string {
  const { settings } = useApp.getState();
  const can = CAPABILITIES.filter(canMake);
  const free = can.filter((c) => modelsFor(c).some((m) => m.available && m.free));
  const paid = can.filter((c) => modelsFor(c).some((m) => m.available && !m.free));
  const missing = new Map<string, Capability[]>();
  for (const c of CAPABILITIES) {
    const names = list([...new Set(modelsFor(c).map((m) => settings?.providers.find((p) => p.id === m.provider)?.name ?? m.provider))], 'or');
    if (names && !can.includes(c)) missing.set(names, [...(missing.get(names) ?? []), c]);
  }
  const needs = [...missing].map(([names, jobs]) => `${jobs.join(', ')} (${names})`);
  const stock = settings?.providers.filter((p) => p.id === 'pexels' || p.id === 'pixabay') ?? [];
  if (stock.length && !stock.some((p) => p.hasKey)) needs.push(`stock footage and photos (${list(stock.map((p) => p.name), 'or')}, the key is free)`);
  return [
    can.length ? `Can be made now, free: ${free.join(', ') || 'nothing'}. For money: ${paid.join(', ') || 'nothing'}.` : 'Nothing can be made now: no keys are connected.',
    needs.length ? `Needs a key first: ${needs.join('; ')}.` : '',
  ].filter(Boolean).join('\n');
}

// ---------------------------------------------------------------------------------------------------------------------
// Generating

const place = z.object({
  at: z.number().min(0).describe('Seconds on the timeline.'),
  duration: z.number().min(0.1).max(600).optional().describe('How long it should fill. Voice lines keep their own length.'),
  role: z.enum(['main', 'broll', 'overlay', 'voice', 'music', 'sfx']).optional(),
  trackId: id.optional(),
  mode: z.enum(['place', 'insert', 'overwrite']).default('place'),
  beat: z.enum(['hook', 'problem', 'agitate', 'turn', 'mechanism', 'demo', 'benefit', 'proof', 'objection', 'comparison', 'story', 'offer', 'cta']).optional(),
});

const item = z.object({
  capability: oneThing,
  prompt: z.string().max(5000).optional().describe('For pictures and video: subject, action, setting, light, lens, one camera move. For voiceover: exactly the words to speak; with hookId or beatId leave it out, and the line that stands there is spoken. For music: mood, instruments, tempo, no lyrics.'),
  name: z.string().min(1).max(120).optional().describe('What it is called in the library, when the prompt does not say enough.'),
  modelId: z.string().optional().describe('From get_models. Leave out for the best one that has a key.'),
  image: id.optional().describe('Media id: the picture to animate, edit or cut out.'),
  endImage: id.optional(),
  video: id.optional(),
  audio: id.optional().describe('Speech for a presenter or lip sync, or the recording to clean.'),
  references: z.array(id).max(10).optional().describe('Pictures the result must stay true to, such as the real product photo.'),
  params: params.optional().describe('Model settings: aspect, seconds, voiceId, speed, language, and whatever get_models lists.'),
  role: role.optional(),
  tags: z.array(z.string().max(40)).max(10).optional(),
  place: place.optional().describe('Put it on the open timeline. Leave out to only add it to the library.'),
  hookId: id.optional().describe('In an ad project: the hook this picture or voice take belongs to.'),
  beatId: id.optional().describe('In an ad project: the script beat this picture or voice take belongs to.'),
});
type Item = z.output<typeof item>;

/** One item as it goes to a model, and the hook or beat it is for. */
interface Order {
  item: Item;
  card: Card | null;
  request: MakeRequest;
}

/** Directions for a voice, such as [excited] or <#0.4#>. Nobody hears them, so they belong in no name. */
const DIRECTIONS = /\s*(\[[^\]]*\]|[<‹][^>›]*[>›])\s*/g;

/** Fills in what a person would expect without saying: the shape of the open video, its voice, the line that is to be spoken, a length that covers the gap. */
function orderFor(item: Item, project: Project): Order {
  const { capability, image, endImage, video, audio, references, hookId, beatId = hookId, place: at, tags } = item;
  const inputs = Object.fromEntries(Object.entries({ image, endImage, video, audio, references }).filter(([, v]) => v !== undefined));
  for (const used of [image, endImage, video, audio, ...(references ?? [])]) if (used && !project.assets[used]) throw new ApiFailure('not_found', `There is no media "${used}".`, 'Take ids from get_library.', 404);
  const card = beatId ? findCard(beatId) : null;
  if (beatId && !card) throw new ApiFailure('not_found', `There is no hook or beat "${beatId}".`, 'get_studio lists them with their ids.', 404);
  const model = pickModel(capability, item.modelId, secondsSent({ inputs, params: item.params ?? {} }));
  const settings = fittingSettings(model, at?.duration, capability === 'outpaint-video' ? project.assets[video ?? ''] : undefined);
  const filed = item.role ?? ROLES[capability];
  const prompt = item.prompt ?? (capability === 'voiceover' ? card?.vo.trim() : undefined);
  const told = capability === 'voiceover' ? prompt?.replace(DIRECTIONS, ' ').trim() : prompt;
  const name = item.name ?? (card ? short(`${card.name}: ${told || card.visual}`, 60) : undefined);
  const request: MakeRequest = {
    capability, modelId: model.id, params: { ...settings, ...item.params }, ...(name ? { name } : {}),
    ...(prompt ? { prompt } : {}), ...(Object.keys(inputs).length ? { inputs } : {}), ...(filed ? { role: filed } : {}), ...(tags ? { tags } : {}),
  };
  return { item, card, request };
}

const cardSource = (c: Capability): BeatSource | 'voice' => (c === 'avatar' ? 'avatar' : ({ audio: 'voice', image: 'ai-image', video: 'ai-video' } as const)[resultKind(c)]);

/** Ties what is being made to its hook or beat, which fills itself in once that is ready. It waits for one thing at a time, so what comes on top of that follows by itself. */
function attach({ item, card }: Order, made: Made, { how }: Hands, wait: boolean): string {
  if (!card) return '';
  const source = cardSource(item.capability);
  // The one before it in the same call may be tied to it already, and the person may have changed its words while they were asked for the price.
  const now = findCard(card.id);
  if (now?.vo === card.vo && !isMaking(now)) setCard(now, { jobId: made.jobId, ...(source === 'voice' ? {} : { source }) }, how);
  else if (!wait) follow(card, made, source, how);
  return wait ? '' : ` It goes to ${card.id} when ready.`;
}

/** Puts it there while Claude waits for it, unless that has happened by itself. */
function deliver({ item, card }: Order, asset: Asset, { how }: Hands): string {
  if (!card) return '';
  const now = findCard(card.id);
  const source = cardSource(item.capability);
  const speaks = bringsVoice(asset);
  if (!now || ((source === 'voice' || speaks) && now.vo !== card.vo)) return ` It is not on ${card.id}, which was changed in the meantime.`;
  if (now.assetId !== asset.id && now.voAssetId !== asset.id) setCard(now, source === 'voice' ? { voAssetId: asset.id } : { assetId: asset.id, sourceIn: 0, source, ...(speaks ? { voAssetId: asset.id, sourceOut: null } : {}) }, how);
  return ` It is on ${card.id} now.`;
}

/** Which finished ads still play what their lines were recorded with before. */
function behind(): string {
  const project = getProject();
  const old = Object.values(project.sequences).filter((seq) => changesIn(project, seq).includes('voices') && !whyNotBuilt(project, seq) && !hasResults(project, seq.id));
  return old.length ? `\n${plural(old.length, 'finished ad')} still ${old.length > 1 ? 'have' : 'has'} older recordings: ${old.map((seq) => seq.id).join(', ')}. renew_ads puts the new ones in.` : '';
}

/** It is made and paid for, whatever goes wrong with it afterwards. Whoever does not hear that would order it again. */
function using(use: () => string): string {
  try {
    return use();
  } catch (error) {
    return ` It stays in the library: ${failure(error)}`;
  }
}

const seat = ({ at, role: lane, trackId, mode, beat }: z.output<typeof place>) => ({ at, mode, ...(lane ? { role: lane } : {}), ...(trackId ? { trackId } : {}), ...(beat ? { beat } : {}) });

// ---------------------------------------------------------------------------------------------------------------------

/** These need more than a request: other words for a picture than for a video, or a clip that lies differently afterwards. */
const CHANGED: Partial<Record<Capability, Change>> = { 'erase-from-video': 'erase', 'outpaint-video': 'wider' };

/** Music or a sound that everybody may use. */
type FreeOne = FreeSound & { use: 'music' | 'sfx' };

/** Stock results are picked by id, and the rest of what importing needs is kept here. */
const found = new Map<string, StockItem | FreeOne>();

function stock(query: string, kind: 'video' | 'image', aspect: string | undefined, page: number): Promise<{ items: StockItem[]; more: boolean }> {
  const { width, height } = getSequence();
  return api.stock(query, kind, aspect ?? (width < height ? '9:16' : width > height ? '16:9' : '1:1'), page);
}

/** An ad has no good place for the name of a composer, so it only gets what asks for none. */
async function freeSounds(query: string, use: FreeOne['use'], page: number): Promise<{ items: FreeOne[]; more: boolean }> {
  const { items, more } = await api.freeSounds(query, use, getProject().kind === 'ad' ? 'none' : 'any', page);
  return { items: items.map((item) => ({ ...item, use })), more };
}

function inShort(item: StockItem | FreeOne): string {
  if (!('use' in item)) return `${item.kind}, ${item.duration ? `${item.duration} s, ` : ''}${item.width}x${item.height}, by ${item.author} on ${item.provider}`;
  const { seconds, genres, author, source, license, credit } = item;
  return [seconds ? `${seconds} s` : '', ...genres, `${author ? `by ${author} ` : ''}on ${source}`, credit ? `${license}: the post has to name the maker` : license].filter(Boolean).join(', ');
}

const lengthOf = (asset: Asset): string => (asset.duration ? `${asset.duration.toFixed(2)} s` : `${asset.width}x${asset.height}`);

const jobLine = (job: Job): string => {
  const files = (job.assetIds ?? [job.assetId]).flatMap((assetId) => getProject().assets[assetId ?? ''] ?? []);
  if (job.status === 'done') return `${job.id} "${job.title}": ready${files.map((a) => `, ${a.id}${files.length > 1 ? ` "${a.name}"` : ''}, ${lengthOf(a)}`).join('')}.`;
  if (job.status === 'queued' || job.status === 'running') return `${job.id} "${job.title}": still being made${job.progress ? `, ${Math.round(job.progress * 100)}%` : ''}.`;
  return `${job.id} "${job.title}": ${job.status}. ${job.error ? [job.error.message, job.error.hint].filter(Boolean).join(' ') : ''}`;
};

export const makingTools = [
  tool({
    name: 'generate',
    changes: true,
    description:
      'Makes new media with AI: pictures, video, presenters, voiceover, music, sound effects, and changed versions of existing media. Put everything you need into one call, because the person is asked about the price once for all of it. With `place` it goes on the timeline: at once as a placeholder that fills itself when ready, or, with wait, once it exists. For several versions of one shot, place the first and give its clip all of them with set_takes. Use wait when the next step depends on the result, such as the length of a voice line; otherwise go on working.',
    input: z.object({
      items: z.array(item).min(1).max(12),
      title: z.string().min(1).max(80).describe('What this is for, shown with the price: "Four b-roll shots".'),
      wait: z.boolean().default(false),
    }),
    title: ({ title }) => `Making ${short(title)}`,
    async run({ items, title, wait }, hands) {
      const project = getProject();
      const orders = items.map((i) => orderFor(i, project));
      const started = await makeMany(title, orders.map((o) => o.request), { signal: hands.signal, approve: hands.approve });
      if (!started) return REFUSED;
      const clipIds: string[] = [];
      const lay = (command: 'add_clip' | 'add_placeholder', fields: object): string => {
        const { clipId } = hands.edit(command, fields).output as { clipId: string };
        clipIds.push(clipId);
        return ` On the timeline as ${clipId}.`;
      };
      const lines = started.map((result, n): string | Promise<string> => {
        const order = orders[n]!;
        const { item: { place: at, capability }, request } = order;
        const { name = CAPABILITY_NAMES[capability] } = request;
        if (result.status === 'rejected') return `${quote(name)}: could not start. ${failure(result.reason)}`;
        const { jobId, asset, done } = result.value;
        const tied = using(() => attach(order, result.value, hands, wait));
        const laid = at && !wait ? using(() => lay('add_placeholder', { kind: resultKind(capability), duration: at.duration ?? expectedSeconds(request), jobId, name, ...seat(at) })) : '';
        // Quick ones can be finished before anything waited for them.
        const job = useApp.getState().jobs[jobId];
        if (job) settleJob(job);
        if (!wait) return `${quote(name)}: being made, job ${jobId}${asset ? `, will be ${asset.id}` : ''}.${tied}${laid}`;
        return done.then(async (made) => {
          // Captions, and the length of a line, come from its words.
          await awaitTranscripts([made.id], hands.signal);
          const put = at ? using(() => lay('add_clip', { assetId: made.id, ...seat(at), ...(at.duration && capability !== 'voiceover' ? { duration: at.duration } : {}) })) : '';
          return `${quote(name)}: ready, ${made.id}, ${lengthOf(made)}.${using(() => deliver(order, made, hands))}${put}`;
        }, (error: unknown) => `${quote(name)}: failed. ${failure(error)}`);
      });
      const text = (await Promise.all(lines)).join('\n');
      return { text: `${text}${wait && orders.some(({ card, item }) => card && cardSource(item.capability) === 'voice') ? behind() : ''}`, clipIds };
    },
  }),

  tool({
    name: 'wait_for_media',
    description: 'Waits until media that is being made is ready, and says how each one turned out. Only wait when you need the result to go on; placeholders fill themselves.',
    input: z.object({ jobIds: z.array(id).max(40).optional().describe('Leave out for everything being made in this project.'), seconds: z.number().min(5).max(900).default(300) }),
    title: () => 'Waiting for media',
    async run({ jobIds, seconds }, { signal, say }) {
      const { id: projectId } = getProject();
      const jobs = () => useApp.getState().jobs;
      const ids = jobIds ?? Object.values(jobs()).filter((j) => j.projectId === projectId && (j.status === 'queued' || j.status === 'running') && j.kind !== 'export').map((j) => j.id);
      if (!ids.length) return 'Nothing is being made right now.';
      const unknown = ids.find((jobId) => !jobs()[jobId]);
      if (unknown) throw new ApiFailure('not_found', `There is no job "${unknown}".`, undefined, 404);
      const enough = AbortSignal.any([signal, AbortSignal.timeout(seconds * 1000)]);
      await telling(say, () => Promise.allSettled(ids.map((jobId) => jobDone(jobId, enough))), () => ids.map((jobId) => jobs()[jobId]));
      signal.throwIfAborted();
      await Promise.allSettled(ids.map(async (jobId) => {
        const { assetId, assetIds = assetId ? [assetId] : [], status } = jobs()[jobId]!;
        if (status === 'done') await Promise.all(assetIds.map((file) => whenUsable(file, enough)));
      }));
      signal.throwIfAborted();
      return ids.map((jobId) => jobLine(jobs()[jobId]!)).join('\n');
    },
  }),

  tool({
    name: 'get_models',
    description: 'Lists the AI models for a job with price, inputs, settings and what each is good at. Read it before using settings you have not seen, or when the person asks for a certain model, quality or price.',
    input: z.object({ capability }),
    title: ({ capability }) => `Comparing models: ${CAPABILITY_NAMES[capability].toLowerCase()}`,
    run: ({ capability }) => modelsFor(capability).map(modelLine).join('\n') || 'No model can do this yet.',
  }),

  tool({
    name: 'check_models',
    description: 'Compares everything the app would send to the paid services with what each of them publishes today: models that are gone, settings they no longer take, prices that changed. Free, and it starts nothing. Use it when a service refused a request as wrong or did not know a model, or before a large order. Settings, Models shows the same to the person.',
    input: z.object({ provider: z.enum(['fal', 'elevenlabs', 'google', 'openai', 'heygen', 'hedra']).optional().describe('Only this service. Left out: all of them.') }),
    title: () => 'Comparing the models with what their services publish',
    async run({ provider }) {
      const { services } = await api.checkModels(provider);
      const lines = services.filter((s) => !provider || s.id === provider).flatMap((s) => [`${s.name}: ${verdict(s)}`, ...s.findings.map((f) => `- ${f.modelId}${f.when.length ? ` with ${whenOf(f)}` : ''}: ${f.text}`)]);
      return material('what the services publish', lines.join('\n'));
    },
  }),

  tool({
    name: 'get_voices',
    description: 'Lists voices for voiceover, with what they sound like. Pass the id as params.voiceId, or save it for all ads with set_ad_settings. Provider "local" lists those installed on this computer, which are free, sound like a machine and are only for trying out.',
    input: z.object({ query: z.string().max(100).optional().describe('e.g. "warm British woman".'), provider: z.enum(['elevenlabs', 'openai', 'google', 'heygen', 'hedra', 'local']).optional() }),
    title: ({ query }) => (query ? `Looking for a voice: ${short(query)}` : 'Going through the voices'),
    async run({ query = '', provider }) {
      const wanted = [...new Set(query.toLowerCase().split(/\s+/).filter(Boolean))];
      const real = await api.voices(provider, getProject().id);
      const voices = (real.length || provider ? real : await api.voices('local')).map((voice) => ({ voice, hits: wanted.filter((w) => voiceWords(voice).some((word) => word.startsWith(w))).length }));
      if (!voices.length) return 'There are no voices to choose from.';
      const most = Math.max(...voices.map((v) => v.hits));
      const { kind, ad } = getProject();
      const best = voices.filter((v) => v.hits === most).slice(0, 60).map(({ voice: v }) => `${v.id} (${v.provider}) ${v.name}: ${v.about}${kind === 'ad' && v.id === ad.voice.voiceId ? ', SPEAKS IN THE ADS NOW' : ''}`).join('\n');
      return most === wanted.length ? best : `No voice is described with ${most ? 'all of ' : ''}these words. The models speak the language of the text all the same, often with the accent of the voice. ${most ? 'These come closest' : 'These are there'}:\n${best}`;
    },
  }),

  tool({
    name: 'transcribe',
    description: 'Writes down what is said, word by word with times. Everything that works on speech needs it first: captions, cutting by words, removing pauses and filler words, finding moments. Files that already have a transcript are skipped.',
    input: z.object({
      assetIds: z.array(id).max(40).optional().describe('Leave out for everything heard on the open sequence.'), language: z.string().max(10).optional().describe('Two-letter code; found out by itself when left out.'),
      modelId: id.optional().describe('From get_models. Left out: the usual one. Only some tell voices apart.'),
      people: z.number().int().min(1).max(MOST_VOICES).optional().describe('How many speak, if you know: helps the free model tell voices apart.'),
      again: z.boolean().default(false).describe('Listens once more to files that have a transcript and replaces it, for example with a model that tells voices apart when the words do not say who speaks.'),
    }),
    title: ({ assetIds }) => (assetIds?.length === 1 ? `Transcribing "${short(getProject().assets[assetIds[0]!]?.name ?? 'a file', 32)}"` : 'Transcribing'),
    async run({ assetIds = spokenAssets(), language, modelId, people, again }, { signal, approve }) {
      const { assets } = getProject();
      const unknown = assetIds.find((a) => !assets[a]);
      if (unknown) throw new ApiFailure('not_found', `There is no media "${unknown}".`, undefined, 404);
      if (!assetIds.length) return 'Nothing on the open sequence can be heard.';
      if (!(await ensureTranscripts(assetIds, { signal, approve, again, ...(language ? { language } : {}), ...(modelId ? { modelId } : {}), ...(people ? { people } : {}) }))) return REFUSED;
      const { transcripts } = useProjectStore.getState();
      return assetIds.map((a) => {
        const words = transcripts[a]?.words;
        const voices = new Set(words?.flatMap((w) => w.speaker ?? [])).size;
        return `${a} "${assets[a]!.name}": ${words ? `${plural(words.length, 'word')}, ${voices ? `${plural(voices, 'voice')} told apart` : 'without who says them'}` : 'has no sound'}`;
      }).join('\n');
    },
  }),

  tool({
    name: 'tell_voices_apart',
    changes: true,
    description:
      'Finds out who says what in a recording whose transcript does not say it, or says it wrongly, by how the voices sound. Free, on this computer, seconds for an hour of talk. It is much surer when you give the number of people: look at the picture or ask. ' +
      'The voices are called Speaker 1, Speaker 2 and so on in the order in which they begin; say who they are with name_speaker, and put single lines right with set_speaker. Services that tell voices apart are more exact, but cost money: see transcribe.',
    input: z.object({ assetId: id, people: z.number().int().min(1).max(MOST_VOICES).optional().describe('How many speak. Left out: found out.') }),
    title: ({ assetId }) => `Telling the voices apart in "${short(getProject().assets[assetId]?.name ?? 'a file', 32)}"`,
    async run({ assetId, people }, { signal, how }) {
      const { voices, alike } = await tellVoicesIn(assetId, { signal, how, ...(people ? { people } : {}) });
      if (voices < 2) return 'Only one voice was heard. If several people speak, say how many.';
      const said = spokenIn(assetId);
      const lines = [...new Set(said.flatMap((w) => w.speaker ?? []))].map((name) => {
        const mine = said.filter((w) => w.speaker === name);
        const part = sampleOf(said, name)!;
        return `${name}: ${plural(mine.length, 'word')}, e.g. at ${part.start.toFixed(1)}s "${short(mine.filter((w) => w.start >= part.start && w.end <= part.end).map((w) => w.text).join(' '), 90)}"`;
      });
      return `${plural(voices, 'voice')} told apart.${alike ? ' Two of them sound much alike, so lines may be with the wrong one: check a few against the picture or the sense.' : ''}\n${material('the transcript', lines.join('\n'))}`;
    },
  }),

  tool({
    name: 'add_missed_words',
    changes: true,
    description:
      'Writes down words that are said in a recording but missing in its transcript, because the transcriber did not hear them. They get times in the gap after the word with that number, where something is heard, and go on the captions that are there. ' +
      'You cannot hear them yourself: use it when the person says what is missing, or the line stands in their script. For a word that is there but wrong, use fix_words.',
    input: z.object({ assetId: id, after: z.number().int().min(-1).describe('Number of the word before them, from get_transcript. -1 puts them in front of all.'), text: z.string().trim().min(1).max(600) }),
    title: ({ text }) => `Writing down "${short(text, 40)}"`,
    async run({ assetId, after, text }, { signal, how }) {
      await ensureTranscripts([assetId], { signal });
      const said = useProjectStore.getState().transcripts[assetId]?.words ?? [];
      if (after >= said.length) throw new ApiFailure('invalid', `The transcript has ${plural(said.length, 'word')}, so there is no word ${after}.`, 'Look at it with get_transcript.', 0);
      const added = await writeDown(assetId, after, text, how);
      if (!added) return `There is no time for them: the next word comes right after word ${after}. If they are said there, add them to that word with fix_words.`;
      return `Written down as words ${added.from} to ${added.to}. The words after them have other numbers now: read the transcript again before you name any.`;
    },
  }),

  tool({
    name: 'remove_background',
    changes: true,
    description:
      'Cuts a person, product or object out of a picture or video. With clipId only what the clip shows is cut out, and the clip shows the result; with assetId the cut-out of the whole file is only added to the library. The original is kept. ' +
      'Without clicks people are kept, or what stands in front. For one particular thing in a clip, such as a product, a pet or a hand, look at a frame in which all of it can be seen and give clicks on it: free, on this computer, but slow, about a minute or more for every second of a video. ' +
      'Look at several frames of the result. Where something is missing or too much, call it again for the same clip with clicks at that moment: what was clicked on before still counts. For a flat green or blue screen that is already on the timeline, set_clip with `key` is quicker.',
    input: z.object({
      clipId: id.optional(), assetId: id.optional(), modelId: z.string().optional(), params: params.optional(),
      clicks: clicks.optional().describe('Only with clipId. In the middle of the thing. At every moment you name at least one on what should stay.'),
      everywhere: z.boolean().optional().describe('With clipId: every clip of the open timeline that shows the same recording, with one cut-out.'),
    }),
    title: () => 'Removing a background',
    async run({ clipId, assetId, modelId, params, clicks = [], everywhere }, { signal, approve, how }) {
      const extra = { ...(modelId ? { modelId } : {}), ...(params ? { params } : {}) };
      if (clipId) {
        const done = await cutOutClip(clipId, extra, clicks, { signal, approve, run: how, ...(everywhere ? { everywhere } : {}) });
        if (!done) return REFUSED;
        const { made, clipIds } = done;
        return { text: `Done: ${made.id} "${made.name}", ${clipIds.length ? `now shown by ${clipIds.join(', ')}. Look at a few frames of it.` : 'in the library. The clip was changed in the meantime and does not show it.'}`, clipIds };
      }
      if (!assetId) throw new ApiFailure('invalid', 'Name a clip or a media file with a picture.', undefined, 422);
      if (clicks.length) throw new ApiFailure('invalid', 'Clicks need a clip on the timeline.', 'Add the file to the timeline and give the id of its clip in clipId.', 422);
      const made = await removeBackground(assetId, extra, { signal, approve });
      return made ? { text: `Done: ${made.id} "${made.name}".` } : REFUSED;
    },
  }),

  tool({
    name: 'remake_clip',
    changes: true,
    description: 'Changes the picture or sound inside a clip with AI and puts the result in its place, keeping its position, timing and effects: restyle, edit (change one thing, such as a shirt or its color), sharpen, clean up speech, let somebody else say the same words with the same pauses and feeling (change-voice; the voice is a setting, see get_models and get_voices), or make lips match a new voice line (lipsync, with audio). To remove an object from a video or picture use erase-from-video; the prompt only names it, such as "cup". outpaint-video paints more of the scene around a video or picture that does not have the shape of the frame, until it fills it with nothing cut off; the prompt says what belongs there, and zoom, place and crop start again. For grain, flicker or slow motion that stutters use repair_picture: it is free.',
    input: z.object({
      clipId: id,
      capability: z.enum(['edit-image', 'upscale-image', 'edit-video', 'erase-from-video', 'outpaint-video', 'upscale-video', 'clean-voice', 'change-voice', 'lipsync', 'image-to-video']),
      prompt: z.string().max(5000).optional(),
      audio: id.optional().describe('For lipsync: the speech.'),
      references: z.array(id).max(10).optional(),
      everywhere: z.boolean().optional().describe('For clean-voice and change-voice: every clip of the open timeline that plays the same recording, for one request. A recording that is cut into pieces needs this, or its voice changes at a cut.'),
      modelId: z.string().optional(),
      params: params.optional(),
    }),
    title: ({ capability }) => `${CAPABILITY_NAMES[capability]}: remaking a clip`,
    async run({ clipId, audio, references, everywhere, prompt, modelId, params, capability }, { signal, approve, how }) {
      const inputs = { ...(audio ? { audio } : {}), ...(references ? { references } : {}) };
      const asked = { ...(prompt ? { prompt } : {}), ...(modelId ? { modelId } : {}), ...(params ? { params } : {}) };
      const change = CHANGED[capability];
      const options = { signal, approve, run: how, ...(everywhere ? { everywhere } : {}) };
      const made = await (change ? changeClip(clipId, change, asked, options) : remakeClip(clipId, { capability, ...(Object.keys(inputs).length ? { inputs } : {}), ...asked }, options));
      if (!made) return REFUSED;
      const seq = getSequence();
      const clip = findClip(seq, clipId)?.clip;
      // A voice may be heard in a clip of its own, linked to the picture, and in every other clip of its recording.
      const own = clip && [clip, voiceClip(seq, getProject().assets, clip)].find((c) => c.assetId === made.id);
      const shown = everywhere ? clipsHeardWith(seq, made.id) : own ? [own] : [];
      const file = `${made.id}, ${lengthOf(made)}`;
      if (!shown.length) return { text: `Done: ${file}. The clip was changed in the meantime, so it does not show it.`, clipIds: [clipId] };
      const does = shown[0]!.kind === 'audio' ? 'play' : 'show';
      return { text: `Done: ${list(shown.map((c) => c.id))} now ${does}${shown.length > 1 ? '' : 's'} ${file}. The original stays with ${shown.length > 1 ? 'each of them' : 'it'} as another take, see next_take.`, clipIds: shown.map((c) => c.id) };
    },
  }),

  tool({
    name: 'split_sound',
    changes: true,
    description: 'Takes what is heard in a recording apart with AI into its voice, its music and its effects, each a file of its own as long as the recording, so that one can be turned down, muted, cut or replaced while the others stay: the music out of an interview, the street without the talk, a song without the singing. With clipId the parts take the place of the sound of that clip, each on its own track and in step with the picture; with assetId they only go into the library. For other parts than these three name them, above all people who talk at the same time: ["the host", "the guest"]. The original is kept. Paid for per part, up to 6 minutes at a time. To only make speech clearer use remake_clip with clean-voice or studio_voice.',
    input: z.object({
      clipId: id.optional(),
      everywhere: z.boolean().optional().describe('With clipId: every clip of the open timeline from the same recording, for one request.'),
      assetId: id.optional(),
      parts: z.array(z.string().min(1).max(80)).min(2).max(8).optional(),
      modelId: z.string().optional(),
    }),
    title: () => 'Splitting voice, music and effects',
    async run(input, { signal, approve, how }) {
      const split = await splitSound(input, { signal, approve, run: how });
      if (!split) return REFUSED;
      const { parts, laid } = split;
      const files = parts.map((p) => `${p.id} "${p.name}" (${p.role ?? 'sound'}, ${lengthOf(p)})`).join('; ');
      if (!input.clipId) return `Done, in the library: ${files}.`;
      if (!laid) return `Done, in the library: ${files}. The clip was changed in the meantime, so they do not lie under it.`;
      const lying = getSequence().tracks.flatMap((track) => track.clips.filter((c) => laid.clipIds.includes(c.id)).map((c) => ({ id: c.id, line: `${c.id} plays "${c.name}" on ${track.name}` })));
      return { text: `Done: ${files}. Under the clip: ${lying.map((l) => l.line).join('; ')}.`, clipIds: lying.map((l) => l.id) };
    },
  }),

  tool({
    name: 'analyze_media',
    description: 'Measures a file, free of charge: silence (pauses), scenes (where shots change), worth (which seconds of a film are sharp, held calmly and show movement), loudness, beats (musical beats and tempo), repeats (places in music that sound alike, needed for fit_music), voice (noise, hum, rumble, echo, S sounds and evenness of a recording in which somebody speaks, needed for studio_voice), people (where faces are, needed for auto_reframe; in a long recording only the parts used on the open sequence or in clip candidates, so choose those first. With several speakers in the transcript also which face is whose, for each way in which the recording is filmed).',
    input: z.object({ assetId: id, what: z.array(z.enum(['silence', 'scenes', 'worth', 'loudness', 'beats', 'repeats', 'voice', 'people'])).min(1) }),
    title: ({ assetId, what }) => `Measuring ${what.join(', ')} in "${short(getProject().assets[assetId]?.name ?? 'a file', 28)}"`,
    async run({ assetId, what }, { signal }) {
      if (!getProject().assets[assetId]) throw new ApiFailure('not_found', `There is no media "${assetId}".`, undefined, 404);
      if (what.includes('people')) {
        await ensureFaces([assetId], signal);
        if (severalSpeak(assetId)) await lookForPeople(assetId, signal);
      }
      const measured = what.filter((w) => w !== 'people');
      if (what.includes('voice')) await ensureLevels([assetId], signal);
      const asset = measured.length ? await measure(assetId, measured, signal) : getProject().assets[assetId]!;
      const out: string[] = [];
      const times = (list: number[], max = 80) => `${list.slice(0, max).map((t) => t.toFixed(2)).join(', ')}${list.length > max ? ` and ${list.length - max} more` : ''}`;
      if (what.includes('silence')) out.push(`Pauses: ${asset.silences?.slice(0, 80).map(([a, b]) => `${a.toFixed(2)}-${b.toFixed(2)}`).join(', ') || 'none'}`);
      if (what.includes('scenes')) out.push(`Shots change at: ${asset.scenes?.length ? times(asset.scenes) : 'nowhere, it is one shot'}`);
      if (what.includes('worth')) out.push(`Worth seeing most, 0 to 100 within this film: ${bestStretches(asset).map(({ from, to, score }) => `${from.toFixed(1)}-${to.toFixed(1)} (${score})`).join(', ') || 'it is too short to tell'}`);
      if (what.includes('loudness')) out.push(`Loudness: ${asset.loudness === undefined ? 'no sound' : `${asset.loudness.toFixed(1)} LUFS`}`);
      if (what.includes('beats')) out.push(asset.beats?.length ? `${Math.round(asset.bpm ?? 0)} beats a minute, at ${times(asset.beats)}` : 'No steady beat found.');
      if (what.includes('repeats')) out.push(asset.repeats?.places.length ? `${asset.repeats.places.length} pairs of places sound alike, ${asset.repeats.places.filter((p) => p.likeness >= 0.9).length} of them so much that nobody hears a change. fit_music can use them now.` : 'No two places sound alike. fit_music can only let the music begin later.');
      if (what.includes('voice')) out.push(heardIn(asset));
      if (what.includes('people')) {
        const { samples = [], ranges, interval = 1 } = asset.faces ?? {};
        const seen = samples.filter((s) => s.length);
        const looked = ranges ? ranges.reduce((sum, r) => sum + r.end - r.start, 0) / interval : samples.length;
        const where = ranges ? `the parts looked at (${ranges.length > 12 ? `${ranges.length} of them, ${Math.round(looked * interval)} s in all` : ranges.map((r) => `${r.start.toFixed(0)}-${r.end.toFixed(0)} s`).join(', ')})` : 'the file';
        out.push(seen.length ? `Faces in ${Math.min(100, Math.round((seen.length / looked) * 100))}% of ${where}, at most ${Math.max(...seen.map((s) => s.length))} at once. auto_reframe can follow whoever speaks, and with both: true it shows two of them while they talk to each other.` : `No faces found in ${where}.`);
        const cast = severalSpeak(assetId) ? castOf(whoNow(assetId)) : [];
        if (cast.length) out.push(`Who is who, one line for each way in which it is filmed, faces from left to right. "told" was said by somebody, "heard" comes from the voices, "guess" is only likely. set_face puts a wrong or missing name right for all clips.\n${cast.map(({ at, shots, faces }) => `${plural(shots, 'shot')}, seen at ${at} s: ${faces.map((f) => `${f.name}${f.by ? ` (${f.by})` : ''} at x ${f.x}, y ${f.y}`).join('; ')}`).join('\n')}`);
      }
      return out.join('\n');
    },
  }),

  tool({
    name: 'search_stock',
    description: 'Searches free stock: video and photos (Pexels, Pixabay), and free music and sound effects by people who let everybody use them, also in ads. Cheaper and more real than generating for people, places and everyday scenes. Import what you want with import_stock.',
    input: z.object({
      query: z.string().min(1).max(100).describe('Two to four plain words, in English: what is seen ("woman pouring coffee"), the mood or instrument of music ("calm piano"), or what makes the sound.'),
      kind: z.enum(['video', 'image', 'music', 'sfx']).default('video'),
      aspect: z.string().optional().describe('9:16, 16:9 or 1:1. Leave out for the shape of the open video.'),
      page: z.number().int().min(1).max(20).default(1),
    }),
    title: ({ query, kind }) => `Searching free ${kind === 'music' ? 'music' : kind === 'sfx' ? 'sounds' : 'stock'} for "${short(query, 32)}"`,
    async run({ query, kind, aspect, page }) {
      const { items, more } = kind === 'music' || kind === 'sfx' ? await freeSounds(query, kind, page) : await stock(query, kind, aspect, page);
      for (const item of items) found.set(item.id, item);
      if (!items.length) return 'Nothing found. Try simpler or fewer words.';
      return material('stock search', `${items.map((item) => `${item.id}: ${short(item.title, 100)} (${inShort(item)})`).join('\n')}${more ? '\nMore on the next page.' : ''}`);
    },
  }),

  tool({
    name: 'import_stock',
    changes: true,
    description: 'Brings stock found with search_stock into the library, credited to its author.',
    input: z.object({ ids: z.array(z.string()).min(1).max(12), role: role.optional().describe('Left out: broll for pictures, music or sfx for sounds.'), tags: z.array(z.string().max(40)).max(10).optional() }),
    title: ({ ids }) => `Importing ${plural(ids.length, 'stock file')}`,
    async run({ ids, role, tags }, { signal, edit }) {
      const chosen = ids.map((stockId) => found.get(stockId));
      const unknown = chosen.indexOf(undefined);
      if (unknown >= 0) throw new ApiFailure('not_found', `"${ids[unknown]}" is not from a search in this chat.`, 'Search first, then use the ids it lists.', 404);
      const { id: projectId } = getProject();
      const results = await Promise.allSettled(chosen.map(async (item) => {
        const result = await ('use' in item! ? api.importSound(projectId, item.id, item.use) : api.importStock(projectId, item!));
        importAssets(result.assets, result.bins);
        if (!result.assets[0]) throw new ApiFailure('vendor', result.skipped[0]?.reason ?? 'It could not be imported.', undefined, 0);
        const asset = await whenUsable(result.assets[0].id, signal);
        edit('set_asset', { assetIds: [asset.id], role: role ?? ('use' in item! ? item.use : 'broll'), ...(tags ? { tags } : {}) });
        return asset;
      }));
      signal.throwIfAborted();
      return results.map((r, i) => (r.status === 'fulfilled' ? describeAsset(getProject().assets[r.value.id]!) : `${ids[i]}: ${failure(r.reason)}`)).join('\n');
    },
  }),

  tool({
    name: 'read_web_page',
    description: 'Reads a web page: title, price, rating, reviews, text and the addresses of its pictures. Use it when the person gives a link to their product or an article.',
    input: z.object({ url: z.string().url().max(2000) }),
    title: ({ url }) => `Reading ${short(url.replace(/^https?:\/\/(www\.)?/, ''), 40)}`,
    async run({ url }, hands) {
      await mustBeKnown([url], hands);
      const page = await api.productPage(url);
      ledTo([page.url, ...page.images]);
      const facts = [['Title', page.title], ['Brand', page.brand], ['Price', page.price], ['Rating', page.rating], ['Description', page.description]].filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`);
      return material(page.url, [...facts, page.images.length ? `Pictures:\n${page.images.slice(0, 30).join('\n')}` : '', page.reviews.length ? `Reviews:\n${page.reviews.slice(0, 40).map((r) => `- ${r}`).join('\n')}` : '', page.text ? `Text:\n${page.text}` : ''].filter(Boolean).join('\n\n'));
    },
  }),

  tool({
    name: 'import_from_web',
    changes: true,
    description: 'Downloads files from the web into the library, a video, picture or sound: by the address (URL) of the file, such as the product pictures found with read_web_page, or by a sharing link of Google Drive or Dropbox. The web page or feed (RSS) of a podcast, or its page on Apple Podcasts, gives the list of its episodes instead, each with the address to call this with next. Folders and sites that allow no downloads, such as YouTube, are refused: tell the person what the answer says to do instead, and look for no way around it. Only for material the person owns or may use.',
    input: z.object({ files: z.array(z.object({ url: z.string().url().max(4000), name: z.string().max(200).optional() })).min(1).max(20), role: role.optional(), find: z.string().max(100).optional().describe('Words from the title of an episode, for a podcast with many') }),
    title: ({ files }) => `Downloading ${plural(files.length, 'file')}`,
    async run({ files, role, find }, hands) {
      const { signal } = hands;
      await mustBeKnown(files.map((f) => f.url), hands);
      const results = await Promise.allSettled(files.map((f) => importFromWeb(f as { url: string; name?: string }, { signal, ...(role ? { role } : {}) })));
      signal.throwIfAborted();
      return results.map((r, i) => (r.status === 'fulfilled' ? describeAsset(getProject().assets[r.value.id]!) : r.reason instanceof PodcastFound ? episodeList(r.reason.feed, find) : `${files[i]!.url}: ${failure(r.reason)}`)).join('\n');
    },
  }),
];
