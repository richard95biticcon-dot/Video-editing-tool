/** Puts the parts of the server together. Used by the program itself and by the tests. */
import { mkdir, readdir, rm } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { Analyzer } from './analysis';
import { Awake } from './awake';
import { Clients } from './clients';
import type { Config, SafeFetch, Services } from './contracts';
import { Converter } from './convert';
import { EventHub } from './events';
import { Exporter } from './exporter';
import { Ffmpeg } from './ffmpeg';
import { Films } from './films';
import { Finder } from './finder';
import { Importer } from './importer';
import { Intake } from './intake';
import { JobQueue } from './jobs';
import { LayerTaker } from './layerList';
import { Library } from './library';
import { MediaService } from './media';
import { safeFetch } from './net';
import { Packer } from './pack';
import { Pages } from './pages';
import { Paths } from './paths';
import { Pool } from './pool';
import { Preparer } from './prepare';
import { Projects } from './projects';
import { Remover } from './remover';
import { reveal, type Reveal } from './reveal';
import { Shelf } from './shelf';

export interface MediaServices extends Services {
  events: EventHub;
  jobs: JobQueue;
  media: MediaService;
  paths: Paths;
  ffmpeg: Ffmpeg;
  library: Library;
  projects: Projects;
  shelf: Shelf;
  clients: Clients;
  finder: Finder;
  packer: Packer;
  importer: Importer;
  intake: Intake;
  layers: LayerTaker;
  analyzer: Analyzer;
  exporter: Exporter;
  films: Films;
  pages: Pages;
  remover: Remover;
  reveal: Reveal;
  convert: Converter;
  pool: Pool;
  /** Starts the queues. Call it once every kind of job has its handler. */
  open(): Promise<void>;
  /** Stops all work in a way the next start can continue from. */
  close(): Promise<void>;
}

const CLEAN_EVERY_MS = 6 * 3_600_000;

export async function createServices(config: Config, options: { fetch?: SafeFetch; reveal?: Reveal } = {}): Promise<MediaServices> {
  const paths = new Paths(config.dataDir);
  const tables = join(config.dataDir, 'cache');
  for (const folder of [paths.projects, tables]) await mkdir(folder, { recursive: true });
  const events = new EventHub();
  const jobs = new JobQueue(paths, events);
  const awake = new Awake(events, () => jobs.list());
  const ffmpeg = new Ffmpeg(config.ffmpeg, config.ffprobe, join(config.dataDir, 'ffmpeg.pid'));
  await ffmpeg.reap();
  // A rented computer shows all its processors, and lets us use one or two of them.
  const pool = new Pool(config.hosted ? Math.min(2, availableParallelism()) : availableParallelism());
  const library = new Library(paths, events);
  const convert = new Converter(ffmpeg, tables);
  const importer = new Importer(library, jobs, convert, pool, events);
  const projects = new Projects(paths, library, importer);
  projects.onSaved = (projectId, rev) => events.publish({ type: 'saved', projectId, rev });
  const shelf = new Shelf(paths, library, projects, events);
  const clients = new Clients(paths, projects, shelf, events);
  const finder = new Finder(paths, clients);
  const packer = new Packer(paths, library, projects);
  const preparer = new Preparer(ffmpeg, pool);
  const media = new MediaService(library, projects, importer, preparer, ffmpeg, events, options.fetch ?? safeFetch);
  const intake = new Intake(paths, library, projects, media, importer, convert, jobs);
  const layers = new LayerTaker(library, intake, pool);
  const analyzer = new Analyzer(library, jobs, ffmpeg, pool);
  const exporter = new Exporter(paths, jobs, ffmpeg, events);
  const films = new Films(paths, ffmpeg);
  const pages = new Pages(paths, jobs, exporter, ffmpeg);
  const remover = new Remover(paths, jobs, library, projects);
  await jobs.load();

  const clean = async () => {
    await projects.purge();
    await exporter.tidy();
    await films.tidy();
    for (const projectId of await readdir(paths.projects)) for (const assetId of await readdir(join(paths.projects, projectId, 'media')).catch(() => [])) await preparer.tidy(join(paths.projects, projectId, 'media', assetId));
  };
  let timer: NodeJS.Timeout | undefined;
  return {
    config, events, jobs, media, paths, ffmpeg, library, projects, shelf, clients, finder, packer, importer, intake, layers, analyzer, exporter, films, pages, remover, reveal: options.reveal ?? reveal, convert, pool,
    async open() {
      // Uploads and exports that were cut off when the server stopped.
      await rm(paths.opening, { recursive: true, force: true });
      for (const projectId of await readdir(paths.projects)) await rm(join(paths.projects, projectId, 'incoming'), { recursive: true, force: true });
      await exporter.recall();
      await jobs.open();
      const tidy = () => void clean().catch((error) => console.error('Cleaning up failed:', error));
      tidy();
      timer = setInterval(tidy, CLEAN_EVERY_MS).unref();
    },
    async close() {
      clearInterval(timer);
      await jobs.close();
      awake.close();
      ffmpeg.killAll();
    },
  };
}
