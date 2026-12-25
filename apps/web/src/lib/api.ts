import {
  CLIENT_HEADER,
  type AnalysisKind,
  type ApiError,
  type Asset,
  type AssetRole,
  type Client,
  type ClientBody,
  type CloneVoiceBody,
  type CreateProjectBody,
  type Estimate,
  type EstimateRequest,
  type ExportLeft,
  type FaceTrack,
  type FilesThere,
  type FreeSound,
  type GenerateRequest,
  type GenerateResponse,
  type ImportResult,
  type Job,
  type LayersOfFile,
  type LookBody,
  type MediaFile,
  type ModelCheck,
  type ModelInfo,
  type OpenProject,
  type OutsideStatus,
  type PackFacts,
  type PageMade,
  type PageOrder,
  type PlaceBody,
  type Presenter,
  type ProductPage,
  type Project,
  type ProjectBackup,
  type ProjectFound,
  type ProjectPages,
  type ProjectSummary,
  type ProviderId,
  type RemovedExports,
  type SaveToShelfBody,
  type Settings,
  type SettingsPatch,
  type ShelfChange,
  type ShelfItem,
  type ShelfUse,
  type SpendEntry,
  type SpendSummary,
  type StartExportBody,
  type StockItem,
  type Transcript,
  type Voice,
} from '@cutroom/core';
import { online } from './place';

export class ApiFailure extends Error implements ApiError {
  constructor(
    readonly code: string,
    message: string,
    readonly hint: string | undefined,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ApiFailure';
  }
}

export const offline = (): ApiFailure => online
  ? new ApiFailure('offline', 'Cutroom is not answering.', 'Check your internet connection, then try again. After an update it can take a minute.', 0)
  : new ApiFailure('offline', 'The local server is not answering.', 'Check that the window running the app is still open, then try again.', 0);

export function toFailure(status: number, body: string): ApiFailure {
  try {
    const { error } = JSON.parse(body) as { error: ApiError };
    return new ApiFailure(error.code, error.message, error.hint, status);
  } catch {
    // A proxy with nothing behind it answers with its own page.
    return status === 502 || status === 504 ? offline() : new ApiFailure('server', `The server answered with an error (${status}).`, 'Try again. If it keeps happening, restart the app.', status);
  }
}

export async function request(method: string, path: string, body?: unknown, init: RequestInit = {}): Promise<Response> {
  const json = body !== undefined && !(body instanceof Blob) && !(body instanceof ArrayBuffer) && !ArrayBuffer.isView(body);
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      method,
      headers: { [CLIENT_HEADER]: '1', ...(json ? { 'content-type': 'application/json' } : {}), ...init.headers },
      ...(body === undefined ? {} : { body: json ? JSON.stringify(body) : (body as BodyInit) }),
    });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw offline();
  }
  if (!response.ok) throw toFailure(response.status, await response.text());
  return response;
}

const call = async <T>(method: string, path: string, body?: unknown, init?: RequestInit): Promise<T> => (await request(method, path, body, init)).json() as Promise<T>;

const query = (values: Record<string, string | number | null | undefined>): string => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  const text = params.toString();
  return text ? `?${text}` : '';
};

export interface UploadOptions {
  /** Folder path of the file inside a dropped folder. */
  path?: string;
  role?: AssetRole;
  binId?: string | null;
  /** The picture that this one was cut out of in the browser, what did it, and where somebody clicked. */
  cutOut?: { of: string; model?: string; points?: string };
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
}

/** XMLHttpRequest because fetch cannot report upload progress. */
function upload<T = ImportResult>(url: string, file: Blob, { onProgress, signal }: UploadOptions): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.setRequestHeader(CLIENT_HEADER, '1');
    xhr.setRequestHeader('content-type', 'application/octet-stream');
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => (xhr.status < 300 ? resolve(JSON.parse(xhr.responseText) as T) : reject(toFailure(xhr.status, xhr.responseText)));
    xhr.onerror = () => reject(offline());
    xhr.onabort = () => reject(new DOMException('Upload cancelled', 'AbortError'));
    signal?.addEventListener('abort', () => xhr.abort(), { once: true });
    xhr.send(file);
  });
}

export interface VersionLabel {
  name: string;
  note?: string;
}

const p = (id: string) => `/api/projects/${id}`;

export const api = {
  projects: () => call<ProjectSummary[]>('GET', '/api/projects'),
  createProject: (body: CreateProjectBody) => call<OpenProject>('POST', '/api/projects', body),
  openProject: (id: string) => call<OpenProject>('GET', p(id)),
  saveProject: (project: Project, rev: number) => call<{ rev: number }>('PUT', p(project.id), { project, rev }),
  deleteProject: (id: string) => call<unknown>('DELETE', p(id)),
  /** With a version, the copy is of the project as it was then. */
  duplicateProject: (id: string, backup?: string) => call<OpenProject>('POST', `${p(id)}/duplicate`, backup ? { backup } : {}),
  /** What a file with the whole project in it would hold. */
  packFacts: (id: string) => call<PackFacts>('GET', `${p(id)}/pack`),
  packUrl: (id: string, small: boolean) => `${p(id)}/pack/file${small ? '?small=1' : ''}`,
  openPack: (file: Blob, options: UploadOptions) => upload<OpenProject>('/api/projects/open', file, options),
  backups: (id: string) => call<ProjectBackup[]>('GET', `${p(id)}/backups`),
  restore: (id: string, backup: string) => call<OpenProject>('POST', `${p(id)}/restore`, { backup }),
  version: (id: string, backup: string) => call<{ project: Project }>('GET', `${p(id)}/backups/${backup}`),
  saveVersion: (id: string, label: VersionLabel) => call<ProjectBackup>('POST', `${p(id)}/backups`, label),
  nameVersion: (id: string, backup: string, label: VersionLabel) => call<ProjectBackup>('PUT', `${p(id)}/backups/${backup}`, label),
  deleteVersion: (id: string, backup: string) => call<unknown>('DELETE', `${p(id)}/backups/${backup}`),

  /** Its name, for whom it is, and whether it is put away. */
  placeProject: (id: string, place: PlaceBody) => call<ProjectSummary>('PUT', `${p(id)}/place`, place),
  /** By everything that is written or said in them. */
  findProjects: (q: string, signal: AbortSignal) => call<ProjectFound[]>('GET', `/api/search${query({ q })}`, undefined, { signal }),

  clients: () => call<Client[]>('GET', '/api/clients'),
  addClient: (body: ClientBody) => call<Client>('POST', '/api/clients', body),
  changeClient: (id: string, change: Partial<ClientBody>) => call<Client>('PUT', `/api/clients/${id}`, change),
  deleteClient: (id: string) => call<unknown>('DELETE', `/api/clients/${id}`),

  /** With a project only what may be used there, which is nothing that is kept for another client. */
  shelf: (projectId?: string) => call<ShelfItem[]>('GET', `/api/shelf${query({ project: projectId })}`),
  saveToShelf: (body: SaveToShelfBody) => call<ShelfItem>('POST', '/api/shelf', body),
  changeOnShelf: (id: string, change: ShelfChange) => call<ShelfItem>('PUT', `/api/shelf/${id}`, change),
  deleteFromShelf: (id: string) => call<unknown>('DELETE', `/api/shelf/${id}`),
  /** Copies the media it needs into the project. */
  useFromShelf: (id: string, projectId: string) => call<ShelfUse>('POST', `/api/shelf/${id}/use`, { projectId }),

  upload: (projectId: string, file: File | Blob, name: string, options: UploadOptions = {}) => {
    const { path, role, binId, cutOut: { of: cutOf, ...by } = {} } = options;
    return upload(`${p(projectId)}/assets${query({ name, path, role, binId, cutOf, ...by })}`, file, options);
  },
  importUrl: (projectId: string, body: { url: string; name?: string; role?: AssetRole; binId?: string | null }) => call<ImportResult>('POST', `${p(projectId)}/assets/url`, body),
  /** `into`: the folder of the library that it goes into. */
  linkPath: (projectId: string, path: string, into?: string) => call<ImportResult>('POST', `${p(projectId)}/assets/link`, { path, ...(into ? { into } : {}) }),
  lookFor: (projectId: string, body: LookBody) => call<FilesThere>('POST', `${p(projectId)}/assets/look`, body),
  relinkAsset: (projectId: string, assetId: string, path: string) => call<{ asset: Asset }>('POST', `${p(projectId)}/assets/${assetId}/relink`, { path }),
  analyze: (projectId: string, assetId: string, what: AnalysisKind[]) => call<{ job: Job }>('POST', `${p(projectId)}/assets/${assetId}/analyze`, { what }),
  saveFaces: (projectId: string, assetId: string, faces: FaceTrack) => call<{ asset: Asset }>('PUT', `${p(projectId)}/assets/${assetId}/faces`, faces),
  transcript: (projectId: string, assetId: string) => call<Transcript>('GET', `${p(projectId)}/assets/${assetId}/transcript`),
  saveTranscript: (projectId: string, assetId: string, transcript: Transcript) => call<{ asset: Asset }>('PUT', `${p(projectId)}/assets/${assetId}/transcript`, transcript),
  /** An .srt or .vtt file for this recording, whatever it is called. */
  giveTranscript: (projectId: string, assetId: string, file: File) => upload<{ asset: Asset }>(`${p(projectId)}/assets/${assetId}/transcript`, file, {}),
  retryAsset: (projectId: string, assetId: string) => call<{ asset: Asset }>('POST', `${p(projectId)}/assets/${assetId}/retry`, {}),
  /** `from` and `to`: the only seconds of the video in which something is cut out. `points`: what was clicked on. */
  cutout: (projectId: string, assetId: string, matte: Blob, name: string, made: { model: string; from?: number; to?: number; points?: string }, options: UploadOptions = {}) => upload(`${p(projectId)}/assets/${assetId}/cutout${query({ name, ...made })}`, matte, options),
  layers: (projectId: string, assetId: string, signal?: AbortSignal) => call<LayersOfFile>('GET', `${p(projectId)}/assets/${assetId}/layers`, undefined, signal ? { signal } : {}),
  /** A small picture of one layer or group, for lists. */
  layerPicture: (projectId: string, assetId: string, layer: number) => `${p(projectId)}/assets/${assetId}/layers/${layer}`,
  takeLayer: (projectId: string, assetId: string, layer: number, signal: AbortSignal) => call<ImportResult>('POST', `${p(projectId)}/assets/${assetId}/layers/${layer}`, {}, { signal }),

  cancelJob: (id: string) => call<{ job: Job }>('POST', `/api/jobs/${id}/cancel`, {}),
  retryJob: (id: string) => call<{ job: Job }>('POST', `/api/jobs/${id}/retry`, {}),
  dismissJob: (id: string) => call<unknown>('DELETE', `/api/jobs/${id}`),

  models: () => call<ModelInfo[]>('GET', '/api/ai/models'),
  modelCheck: () => call<ModelCheck | null>('GET', '/api/ai/models/check'),
  checkModels: (provider?: ProviderId) => call<ModelCheck>('POST', '/api/ai/models/check', provider ? { provider } : {}),
  estimate: (body: EstimateRequest) => call<Estimate>('POST', '/api/ai/estimate', body),
  generate: (body: GenerateRequest) => call<GenerateResponse>('POST', '/api/ai/generate', body),
  /** With a project, without the voices that were copied for another client. */
  voices: (provider?: ProviderId, projectId?: string) => call<Voice[]>('GET', `/api/ai/voices${query({ provider, project: projectId })}`),
  cloneVoice: (body: CloneVoiceBody) => call<Voice>('POST', '/api/ai/voices', body),
  presenters: () => call<Presenter[]>('GET', '/api/ai/avatars'),
  productPage: (url: string) => call<ProductPage>('POST', '/api/ai/product-page', { url }),
  stock: (q: string, kind: 'video' | 'image', aspect: string, page: number) => call<{ items: StockItem[]; page: number; more: boolean }>('GET', `/api/stock${query({ q, kind, aspect, page })}`),
  importStock: (projectId: string, item: StockItem) => call<ImportResult>('POST', `${p(projectId)}/assets/stock`, { item }),
  /** Music and sounds that everybody may use. `credit` "none" leaves out what asks for the name of its maker. */
  freeSounds: (q: string, use: 'music' | 'sfx', credit: 'any' | 'none', page: number) => call<{ items: FreeSound[]; page: number; more: boolean }>('GET', `/api/sounds${query({ q, use, credit, page })}`),
  importSound: (projectId: string, id: string, use: 'music' | 'sfx') => call<ImportResult>('POST', `${p(projectId)}/assets/sound`, { id, use }),

  settings: () => call<Settings>('GET', '/api/settings'),
  saveSettings: (patch: SettingsPatch) => call<Settings>('PUT', '/api/settings', patch),
  setKey: (provider: ProviderId, key: string | null) => call<Settings>('PUT', `/api/settings/keys/${provider}`, { key }),
  testKey: (provider: ProviderId) => call<{ ok: boolean; message: string }>('POST', `/api/settings/keys/${provider}/test`, {}),
  spend: () => call<SpendSummary & { entries: SpendEntry[] }>('GET', '/api/spend'),

  exports: (projectId: string) => call<Job[]>('GET', `${p(projectId)}/exports`),
  showExports: (projectId: string) => call<{ ok: true }>('POST', `${p(projectId)}/exports/show`, {}),
  showExport: (jobId: string) => call<{ ok: true }>('POST', `/api/exports/${jobId}/show`, {}),
  removeExports: (projectId: string, jobIds: string[]) => call<RemovedExports>('POST', `${p(projectId)}/exports/remove`, { jobIds }),
  startExport: (projectId: string, body: StartExportBody) => call<{ job: Job }>('POST', `${p(projectId)}/exports`, body),
  carryOnExport: (jobId: string, hand: string) => call<ExportLeft>('POST', `/api/exports/${jobId}/carry-on`, { hand }),
  giveUpExport: (jobId: string, reason: { message: string; hint?: string | undefined }) => call<{ job: Job }>('POST', `/api/exports/${jobId}/give-up`, reason),
  exportAudio: (jobId: string, wav: Uint8Array) => call<unknown>('PUT', `/api/exports/${jobId}/audio`, wav),
  exportCover: (jobId: string, jpg: Blob) => call<unknown>('PUT', `/api/exports/${jobId}/cover`, jpg),
  /** Which of these sections have a film. */
  films: (projectId: string, keys: string[]) => call<{ ready: string[] }>('POST', `${p(projectId)}/films`, { keys }),
  finishExport: (jobId: string) => call<{ job: Job }>('POST', `/api/exports/${jobId}/finish`, {}),
  pages: (projectId: string) => call<ProjectPages>('GET', `${p(projectId)}/pages`),
  makePage: (projectId: string, body: PageOrder) => call<PageMade>('POST', `${p(projectId)}/pages`, body),

  outside: () => call<OutsideStatus>('GET', '/api/outside'),
  signOut: (everywhere: boolean) => call<{ ok: true }>('POST', '/api/signout', { everywhere }),
  allowOutside: (on: boolean) => call<OutsideStatus>('PUT', '/api/outside', { on }),
};

/** URL of a file belonging to an asset, or null when that file does not exist (yet). */
export function mediaUrl(asset: Asset, file: MediaFile): string | null {
  return asset.files[file] ?? null;
}

export function socketUrl(path: string): string {
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${path}`;
}
