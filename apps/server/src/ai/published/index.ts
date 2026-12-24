/**
 * Whether the paid models still are what Cutroom takes them for: compares every request it could send with what the services
 * publish today. Nothing is started and nothing is paid. The last result is kept, so that a model that its service would
 * refuse is not picked by itself.
 */
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import type { ModelCheck, ProviderId, ServiceCheck } from '@cutroom/core';
import { ServerError } from '../../contracts';
import { toServerError } from '../../errors';
import { VENDORS } from '../catalog';
import type { Connections } from '../connections';
import type { Model, Vendor } from '../model';
import { JsonFile } from '../store';
import { compare } from './compare';
import { rehearseAll, type Rehearsal } from './rehearse';
import { SOURCES, type Known } from './services';

const PAID = VENDORS.filter((v) => v.id !== 'local' && v.models.length);

type Rehearsed = Map<Model, Rehearsal[]>;

/** `requests` names the requests that were compared. After an update of Cutroom that changes them, the old result says nothing any more. */
type Saved = Omit<ModelCheck, 'services'> & { services: (ServiceCheck & { of: string })[] };

const signature = (all: Rehearsed): string => createHash('sha256').update(JSON.stringify([...all.values()].flat().map((r) => r.sending))).digest('hex').slice(0, 16);

const isSaved = (value: unknown): value is Saved => {
  const { at, services } = (value ?? {}) as Partial<Saved>;
  return typeof at === 'number' && Array.isArray(services) && services.every((s) => typeof s?.id === 'string' && typeof s.of === 'string' && Array.isArray(s.findings));
};

export class ModelCheckup {
  private readonly rehearsed = new Map<ProviderId, Promise<Rehearsed>>();

  private constructor(private readonly file: JsonFile<Saved | null>, private readonly connections: Connections) {}

  static async open(dataDir: string, connections: Connections): Promise<ModelCheckup> {
    const file = await JsonFile.open<Saved | null>(join(dataDir, 'model-check.json'), null, (saved) => (isSaved(saved) ? saved : null));
    const checkup = new ModelCheckup(file, connections);
    const { value } = file;
    if (value) {
      const same = await Promise.all(value.services.map(async ({ id, of }) => PAID.some((v) => v.id === id) && signature(await checkup.requestsOf(PAID.find((v) => v.id === id)!)) === of));
      if (same.includes(false)) await file.update(() => (same.includes(true) ? { ...value, services: value.services.filter((_, i) => same[i]) } : null));
    }
    return checkup;
  }

  get last(): ModelCheck | null {
    const { value } = this.file;
    return value && { ...value, services: value.services.map(({ of: _, ...service }) => service) };
  }

  /** What stands in the way of a model with its usual settings, by the last result. */
  readonly trouble = (modelId: string): string | undefined => this.file.value?.services.flatMap((s) => s.findings).find((f) => f.modelId === modelId && f.level === 'refused' && !f.when.length)?.text;

  /** Asks all services, or one. */
  async run(provider?: ProviderId): Promise<ModelCheck> {
    const asked = PAID.filter((v) => !provider || v.id === provider);
    if (!asked.length) throw new ServerError('not_found', 'This service has no models to compare.', undefined, 404);
    const fresh = await Promise.all(asked.map(async (vendor) => ({ ...(await this.look(vendor)), of: signature(await this.requestsOf(vendor)) })));
    await this.file.update((before) => ({ at: Date.now(), services: PAID.flatMap(({ id }) => fresh.find((s) => s.id === id) ?? before?.services.find((s) => s.id === id) ?? []) }));
    return this.last!;
  }

  private requestsOf(vendor: Vendor): Promise<Rehearsed> {
    const known = this.rehearsed.get(vendor.id) ?? Promise.all(vendor.models.map(async (model) => [model, await rehearseAll(model)] as const)).then((all) => new Map(all.filter(([, requests]) => requests.length)));
    this.rehearsed.set(vendor.id, known);
    return known;
  }

  private async look(vendor: Vendor): Promise<ServiceCheck> {
    const { id, name } = vendor;
    const nothing = (note: string): ServiceCheck => ({ id, name, depth: 'nothing', models: 0, requests: 0, note, findings: [] });
    const source = SOURCES[id];
    if (!source) return nothing('It publishes nothing that could be compared.');
    const keyed = this.connections.has(id) ? this.connections.open(vendor) : null;
    if (source.needsKey && !keyed) return nothing('It answers this only to somebody with a key.');
    const all = await this.requestsOf(vendor);
    const sendings = [...all.values()].flat().map((r) => r.sending);
    try {
      const known = await source.read(source.needsKey ? keyed! : this.connections.visit(vendor), sendings, keyed);
      return result(vendor, all, known);
    } catch (error) {
      const { message, hint } = toServerError(error);
      return nothing([message, hint].filter(Boolean).join(' '));
    }
  }
}

/** Puts together what was found, and how much of it could be compared at all. */
function result({ id, name }: Vendor, all: Rehearsed, known: Known): ServiceCheck {
  const { sheets, names } = known;
  if (sheets?.size && [...sheets.values()].every((sheet) => sheet === 'gone')) throw new ServerError('vendor', `${name} lists none of the models that Cutroom uses.`, 'Most likely its list has a new form, so this says nothing about the models.', 502);
  if (!sheets && !names?.listed.length) throw new ServerError('vendor', `${name} sent an empty list of models.`, 'Try again later.', 502);
  const told = (request: Rehearsal): boolean => {
    const sheet = sheets?.get(request.sending.path);
    return sheets ? sheet === 'gone' || Boolean(sheet?.takes) : true;
  };
  const covered = [...all].map(([model, requests]) => ({ model, count: requests.filter(told).length }));
  const silent = covered.filter((c) => !c.count).map((c) => c.model.name);
  const note = [
    !sheets && 'It only says which models it has, not what they take.',
    silent.length > 0 && `It does not describe ${new Intl.ListFormat('en').format(silent)}.`,
  ].filter(Boolean).join(' ');
  return {
    id, name, depth: sheets ? 'whole' : 'names', models: covered.filter((c) => c.count).length, requests: covered.reduce((sum, c) => sum + c.count, 0), ...(note && { note }),
    findings: [...all].flatMap(([model, requests]) => compare(name, model, requests, known)),
  };
}
