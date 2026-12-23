/** What a vendor module says about itself and its models, and what it is given to work with. */
import type { Asset, MediaRights, ModelInfo, ModelParam, ProviderId, ProviderStatus, StockItem, TranscriptWord, Voice } from '@cutroom/core';
import type { PreparedFile } from '../contracts';
import type { Ffmpeg } from '../ffmpeg';
import type { HttpOptions, PaidCall, VendorHttp, VendorSite } from './http';
import type { Reply } from './wire';

/** What the settings page shows about a service. */
export interface Provider extends VendorSite, Pick<ProviderStatus, 'unlocks' | 'keyUrl' | 'keyHint'> {
  id: ProviderId;
  /** Environment variables that may hold the key, first match wins. */
  env: string[];
}

export interface Vendor extends Provider {
  /** Jobs that may run there at the same time. */
  slots: number;
  connect(key: string): Pick<HttpOptions, 'bases' | 'headers' | 'query'>;
  models: Model[];
  /** One free request that only works with a good key. Returns a sentence about the account. */
  test(http: VendorHttp): Promise<string>;
  voices?(http: VendorHttp): Promise<Voice[]>;
  stock?(http: VendorHttp, search: StockSearch): Promise<StockPage>;
}

export interface StockSearch {
  text: string;
  kind: 'video' | 'image';
  shape: 'upright' | 'wide' | 'square' | null;
  page: number;
}
export interface StockPage {
  items: StockItem[];
  more: boolean;
}

export interface Model extends Omit<ModelInfo, 'available'> {
  /** `price.usd` for exactly these settings, when it depends on them. */
  rate?(ask: Ask): number | null;
  /** Units that will be billed. Left out: one, the seconds asked for, the length of the input, or the characters. */
  units?(ask: Ask): number;
  /** What those units are, where their number alone would puzzle people. */
  counts?(ask: Ask): string;
  /** Rules that single settings cannot express. Throws "invalid". */
  check?(ask: Ask): void;
  /** What the vendor's terms say about using the result, where they limit it. */
  rights?: MediaRights;
  /** Takes names it should listen for, see Ask.vocabulary. */
  vocabulary?: boolean;
  /** Reads the prompt out word for word, as every voiceover model does, unless it is given a sound. */
  script?: boolean;
  /** Voices known by name, for a model that also takes others. */
  voices?: [id: string, name: string][];
  /** Left out for models that run in the browser and for the ones with a route of their own. */
  run?(task: Task): Promise<Made | TakenApart>;
  /** Transcription instead: the words of one piece of sound, timed from the start of that piece. */
  listen?(task: Task, sound: PreparedFile): Promise<Heard>;
  /** Longest piece `listen` takes, in seconds. */
  pieceSeconds?: number;
  /** Keeps this computer busy for minutes. Such work waits for its like, and the quick things do not wait for it. */
  heavy?: boolean;
}

export interface Heard {
  words: TranscriptWord[];
  /** Two-letter code when known. */
  language: string;
}

export type Params = Record<string, string | number | boolean>;

/** A request after it was checked against its model: every setting has a value the vendor accepts. */
export interface Ask {
  model: Model;
  prompt: string;
  params: Params;
  inputs: { image?: Asset; endImage?: Asset; video?: Asset; audio?: Asset; mask?: Asset; references: Asset[] };
  /** Seconds of video or sound going in, after "from" and "to" are applied. 0 when nothing with a length goes in. */
  length: number;
  /** Names a transcriber should listen for, from the brand kit. */
  vocabulary: string[];
}

/** Sends a paid request, once. See VendorHttp.submit. */
export type Send = (path: string, call: PaidCall) => Promise<Reply>;

export interface Task extends Ask {
  http: VendorHttp;
  signal: AbortSignal;
  ffmpeg: Ffmpeg;
  /** Stays the same when a person tries an unclear request again, so a vendor that knows it will not charge twice. */
  requestKey: string;
  /**
   * Runs `make` and keeps what it returns on disk. After a restart, or when only a later step failed, the kept value is
   * returned and nothing is sent. The value must be plain JSON.
   */
  once<T>(name: string, make: (send: Send) => Promise<T>): Promise<T>;
  /** Asks again and again, more slowly each time, until `look` returns something. */
  poll<T>(look: () => Promise<T | null>, pace?: Pace): Promise<T>;
  /** What to do at the vendor when the user cancels. Resolves to true when the vendor confirms that it will not run. */
  onStop(stop: (http: VendorHttp) => Promise<boolean>): void;
  progress(value: number | null, message?: string): void;
  /** A picture made small enough to send. Keeps transparency. */
  picture(asset: Asset, options?: { maxSide?: number; maxBytes?: number; type?: 'jpg' | 'png' }): Promise<PreparedFile>;
  /** The video going in, cut to "from" and "to". `fine`: see Media.prepare. */
  clip(options?: { maxSide?: number; fine?: boolean }): Promise<PreparedFile>;
  /** The sound going in as a full quality mp3, for vendors that put it into their result. */
  sound(): Promise<PreparedFile>;
  /**
   * The mask as a png of exactly this size. In the app white marks what may change. "black" turns that around, and
   * "see-through" makes those parts transparent, because vendors do not agree on this.
   */
  mask(like: PreparedFile, change?: 'white' | 'black' | 'see-through'): Promise<PreparedFile>;
  /** Path for a file of this job, inside the data folder. */
  temp(ext: string): string;
}

export interface Pace {
  /** Seconds before the first look. */
  first?: number;
  factor?: number;
  /** Longest pause between two looks. */
  slowest?: number;
  /** Seconds after which to stop waiting. */
  limit?: number;
}

interface Billed {
  /** `exact` when the vendor named the amount, false when it is worked out from what the vendor says it used. */
  cost?: { usd: number; exact: boolean };
  /** Units the vendor counted, when it does not name an amount. */
  units?: number;
}

export interface Made extends Billed {
  /** `soundOf`: a film whose sound goes under it, for a vendor that does not say what becomes of the sound. */
  media: { path: string } | { url: string; soundOf?: string };
  /** Word timings of a voiceover. Left out: the app works them out from the text and the recording. */
  words?: TranscriptWord[];
  language?: string;
  patch?: Partial<Pick<Asset, 'hasAlpha' | 'beats' | 'bpm'>>;
}

/** What is heard in one recording, in files of their own that are all as long as it. Nobody knows before how many there will be. */
export interface TakenApart extends Billed {
  parts: Part[];
}

export interface Part {
  kind: 'voice' | 'music' | 'effects';
  url: string;
  /** What is heard in it, in the words of the service. */
  about?: string;
}

// ---------------------------------------------------------------------------------------------------------------------
// Settings

type Option = string | [value: string | number, label: string];

export const oneOf = (key: string, label: string, value: string | number, options: Option[], about?: string): ModelParam => ({
  key, label, type: 'select', default: value, options: options.map((o) => (typeof o === 'string' ? { value: o, label: o } : { value: o[0], label: o[1] })), ...(about && { about }),
});

export const amount = (key: string, label: string, value: number, min: number, max: number, step: number, about?: string): ModelParam => ({ key, label, type: 'number', default: value, min, max, step, ...(about && { about }) });

export const flag = (key: string, label: string, value: boolean, about?: string): ModelParam => ({ key, label, type: 'toggle', default: value, ...(about && { about }) });

export const line = (key: string, label: string, value: string, about?: string): ModelParam => ({ key, label, type: 'text', default: value, ...(about && { about }) });

export const aspect = (value: string, options: string[]): ModelParam => oneOf('aspect', 'Shape', value, options.map((o) => (o === 'auto' ? ['auto', 'Like the picture'] : o)));

export const seconds = (value: number, min: number, max: number, step = 1): ModelParam => amount('seconds', 'Length (seconds)', value, min, max, step);

export const resolution = (value: string, options: string[], about?: string): ModelParam => oneOf('resolution', 'Resolution', value, options, about);

export const SEED = amount('seed', 'Seed', 0, 0, 2147483647, 1, 'The same number with the same settings gives a similar result. 0 picks a new one every time.');

/** Lets a model work on the part of a long recording that is really used. */
export const RANGE: ModelParam[] = [
  amount('from', 'Start (seconds)', 0, 0, 86400, 0.01, 'Where in the recording to start.'),
  amount('to', 'End (seconds)', 0, 0, 86400, 0.01, 'Where to stop. 0 means the end.'),
];

const LANGUAGES: [string, string][] = [
  ['en', 'English'], ['es', 'Spanish'], ['fr', 'French'], ['de', 'German'], ['it', 'Italian'], ['pt', 'Portuguese'], ['nl', 'Dutch'], ['pl', 'Polish'], ['sv', 'Swedish'],
  ['da', 'Danish'], ['no', 'Norwegian'], ['fi', 'Finnish'], ['tr', 'Turkish'], ['ru', 'Russian'], ['uk', 'Ukrainian'], ['cs', 'Czech'], ['sk', 'Slovak'], ['hu', 'Hungarian'],
  ['ro', 'Romanian'], ['el', 'Greek'], ['bg', 'Bulgarian'], ['hr', 'Croatian'], ['ar', 'Arabic'], ['he', 'Hebrew'], ['hi', 'Hindi'], ['id', 'Indonesian'], ['ms', 'Malay'],
  ['vi', 'Vietnamese'], ['th', 'Thai'], ['ja', 'Japanese'], ['ko', 'Korean'], ['zh', 'Chinese'],
];
export const LANGUAGE = oneOf('language', 'Language', 'auto', [['auto', 'Detect'], ...LANGUAGES]);
export const languageName = (code: string): string | undefined => LANGUAGES.find(([known]) => known === code)?.[1];

/** Spread into a request body: vendors want no seed at all rather than 0. */
export const seedOf = (params: Params): { seed?: number } => (Number(params.seed) > 0 ? { seed: Number(params.seed) } : {});
export const languageOf = (params: Params): string | undefined => (params.language && params.language !== 'auto' ? String(params.language) : undefined);

export type ModelInputs = ModelInfo['inputs'];
export const NOTHING: ModelInputs = { required: [], optional: [] };
