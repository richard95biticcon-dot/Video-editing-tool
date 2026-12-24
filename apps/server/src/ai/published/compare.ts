/** Puts what Cutroom would send for a model beside what its service publishes, and says in words where the two differ. */
import type { ModelFinding } from '@cutroom/core';
import type { Model } from '../model';
import type { Rehearsal, Sending } from './rehearse';
import { fromForm, misfits, settled, type Misfit, type Schema } from './schema';
import type { Known, Sheet } from './services';

type Problem = Pick<ModelFinding, 'level' | 'where'> & {
  /** The same for everything that is one matter, whatever was chosen. */
  key: string;
  /** Says it for all the values that were sent. `always`: also with the usual settings. */
  say(values: string, always: boolean): string;
  value?: unknown;
};

const FORM = 'multipart/form-data';
/** Where a result is read from. One of them is enough. */
const RESULTS = ['video', 'image', 'images', 'audio', 'stems', 'words'];

const shown = (value: unknown): string => {
  const text = typeof value === 'string' ? `"${value}"` : JSON.stringify(value);
  return text.length > 60 ? `${text.slice(0, 57)}…` : text;
};
const either = new Intl.ListFormat('en', { type: 'disjunction' });

function ofMisfit(service: string, path: string, { at, kind, value, wants = '', ignored }: Misfit): Problem {
  const field = at.replace(/\.\d+(?=\.|$)/g, '');
  const name = `"${field}"`;
  const listed = kind === 'short' || kind === 'long';
  const say: Record<Misfit['kind'], (values: string) => string> = {
    unknown: () => (ignored ? `${service} does not know ${name} and passes over it, so this does nothing.` : `${service} does not know ${name} and refuses a request that has it.`),
    missing: () => `${service} also wants ${name}${wants ? ` (${wants})` : ''}, and Cutroom does not send it.`,
    value: (values) => `${service} does not take ${values} for ${name}. It takes ${wants}.`,
    type: (values) => `${service} wants ${name} as ${wants}, and Cutroom sends ${values}.`,
    low: (values) => `${service} takes no less than ${wants} for ${name}, and Cutroom sends ${values}.`,
    high: (values) => `${service} takes no more than ${wants} for ${name}, and Cutroom sends ${values}.`,
    short: (values) => `${service} wants at least ${wants} characters or entries in ${name}, and Cutroom sends ${values}.`,
    long: (values) => `${service} takes no more than ${wants} characters or entries in ${name}, and Cutroom sends ${values}.`,
  };
  // Most services read "30" as 30 where a number is wanted. The other way round they do not.
  const harmless = Boolean(ignored) || (kind === 'type' && typeof value === 'string' && /number|integer/.test(wants) && Number.isFinite(Number(value)));
  return {
    key: `${path} ${kind} ${field} ${wants}`, level: harmless ? 'look' : 'refused', say: say[kind], value,
    where: { path, ...(field && { field }), ...(value !== undefined && { sent: listed ? `${String(value)} long` : shown(value) }), ...(wants && { wanted: listed ? `${kind === 'long' ? 'at most' : 'at least'} ${wants} long` : wants }) },
  };
}

function ofSheet(service: string, { path, type, body }: Sending, { root, takes, gives, leaving }: Sheet): Problem[] {
  const wrong = takes ? misfits(type === FORM ? fromForm(body, takes, root) : body, takes, root) : [];
  const results = gives && Object.keys(fieldsOf(gives, root));
  return [
    ...wrong.map((misfit) => ofMisfit(service, path, misfit)),
    ...(leaving ? [{ key: `${path} leaving`, level: 'look' as const, say: () => `${service} calls this model outdated and may switch it off soon.`, where: { path } }] : []),
    ...(results?.length && !results.some((name) => RESULTS.includes(name)) ? [{ key: `${path} result`, level: 'refused' as const, say: () => `${service} hands out the result in a form that Cutroom cannot read, so you would pay and get nothing.`, where: { path, sent: RESULTS.join(', '), wanted: results.join(', ') } }] : []),
  ];
}

const fieldsOf = (schema: Schema, root: object): Record<string, Schema> => settled(schema, root).properties ?? {};

function ofName(service: string, { path, body }: Sending, { at, listed }: NonNullable<Known['names']>): Problem[] {
  const name = body.model ?? body.model_id;
  if (typeof name !== 'string' || !listed.length || !at.test(path) || listed.includes(name)) return [];
  return [{ key: `${path} name ${name}`, level: 'look', say: () => `${service} does not list "${name}" for your account. It may have been retired, or your plan does not include it.`, where: { path, sent: name } }];
}

// ---------------------------------------------------------------------------------------------------------------------
// Prices

const UNITS: [RegExp, NonNullable<Model['price']>['unit']][] = [
  [/^images?$/i, 'image'], [/^s(ec(ond)?s?)?$/i, 'second'], [/^min(ute)?s?$/i, 'minute'], [/^megapixels?$/i, 'megapixel'], [/^(1,?000|1k|thousand) (char(acter)?s?)$/i, 'thousand characters'], [/^(videos?|items?|generations?|requests?|songs?)$/i, 'item'],
];
/** Prices are rounded on the way. */
const NEAR = 0.02;

/** Only where both count the same thing: a price for something else says nothing. */
function ofPrice(service: string, model: Model, rehearsals: Rehearsal[], prices: NonNullable<Known['prices']>): Problem[] {
  return [...new Set(rehearsals.map((r) => r.sending.path))].flatMap((path): Problem[] => {
    const theirs = prices.get(path);
    const unit = theirs && UNITS.find(([words]) => words.test(theirs.unit.trim()))?.[1];
    if (!theirs || !unit || unit !== model.price?.unit) return [];
    const ours = [...new Set(rehearsals.flatMap(({ ask, sending }) => (sending.path === path ? [model.rate?.(ask) ?? model.price!.usd] : [])))].toSorted((a, b) => a - b);
    if (ours.some((usd) => Math.abs(usd - theirs.usd) <= NEAR * theirs.usd)) return [];
    const [least, most] = [ours[0]!, ours.at(-1)!];
    const reckoned = least === most ? `$${least}` : `$${least} to $${most}`;
    return [{ key: `${path} price`, level: 'look', say: () => `${service} asks $${theirs.usd} per ${unit} now, and Cutroom reckons with ${reckoned}.`, where: { path, field: 'price', sent: reckoned, wanted: `$${theirs.usd}` } }];
  });
}

// ---------------------------------------------------------------------------------------------------------------------

/** "Resolution: 2k" and "Resolution: 4k" are one matter: "Resolution: 2k, 4k". */
function together(labels: string[]): string[] {
  const by = new Map<string, string[]>();
  for (const label of labels) {
    const [name, value] = label.split(/: (.*)/s) as [string, string | undefined];
    by.set(name, [...(by.get(name) ?? []), ...(value === undefined ? [] : [value])]);
  }
  return [...by].map(([name, values]) => (values.length ? `${name}: ${values.join(', ')}` : name));
}

/** What the service of a model would not accept, or would take differently than it is meant. */
export function compare(service: string, model: Model, rehearsals: Rehearsal[], known: Known): ModelFinding[] {
  const found = new Map<string, { problem: Problem; labels: (string | null)[]; values: Set<string> }>();
  const add = (problem: Problem, label: string | null) => {
    const matter = found.get(problem.key) ?? { problem, labels: [], values: new Set() };
    found.set(problem.key, matter);
    matter.labels.push(label);
    if (problem.value !== undefined) matter.values.add(shown(problem.value));
  };
  for (const { sending, choice } of rehearsals) {
    const { path } = sending;
    const sheet = known.sheets?.get(path);
    const problems: Problem[] = sheet === 'gone' ? [{ key: `${path} gone`, level: 'refused', say: (_, always) => `${service} no longer offers ${always ? 'this model' : 'the model that does this'}.`, where: { path } }] : sheet ? ofSheet(service, sending, sheet) : [];
    for (const problem of [...problems, ...(known.names ? ofName(service, sending, known.names) : [])]) add(problem, choice?.label ?? null);
  }
  for (const problem of known.prices ? ofPrice(service, model, rehearsals, known.prices) : []) add(problem, null);
  return [...found.values()].map(({ problem: { level, say, where }, labels, values }): ModelFinding => {
    const always = labels.includes(null);
    return {
      modelId: model.id, name: model.name, level, text: say(either.format(values), always), where: { ...where, ...(values.size > 1 && { sent: [...values].join(', ') }) },
      when: always ? [] : together(labels.filter((label) => label !== null)),
    };
  });
}
