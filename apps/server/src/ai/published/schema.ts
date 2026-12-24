/**
 * What does not fit in a request, by the schema that a service publishes for it. Reads as much of JSON Schema as services
 * use, in the forms of OpenAPI 3.0 and 3.1, and passes over what it does not know: a false alarm would cost more trust
 * than a missed one.
 */
export interface Schema {
  $ref?: string;
  type?: string | string[];
  nullable?: boolean;
  enum?: unknown[];
  const?: unknown;
  properties?: Record<string, Schema>;
  required?: string[];
  additionalProperties?: boolean | Schema;
  items?: Schema;
  prefixItems?: Schema[];
  anyOf?: Schema[];
  oneOf?: Schema[];
  allOf?: Schema[];
  minimum?: number;
  maximum?: number;
  /** A yes or no beside `minimum` in the older form, a number of its own in the newer one. */
  exclusiveMinimum?: number | boolean;
  exclusiveMaximum?: number | boolean;
  minLength?: number;
  maxLength?: number;
  minItems?: number;
  maxItems?: number;
}

export interface Misfit {
  /** The setting, for example "voice_settings.speed". Empty for the request as a whole. */
  at: string;
  kind: 'unknown' | 'missing' | 'value' | 'type' | 'low' | 'high' | 'short' | 'long';
  /** What was sent. For "short" and "long": how many characters or entries. */
  value?: unknown;
  /** What would fit: the values, the type, or the limit. */
  wants?: string;
  /** Of "unknown": the service passes over it without a word instead of refusing the request. */
  ignored?: boolean;
}

/** The part of the document that a reference names. */
const named = (root: object, ref: string): Schema =>
  (ref.replace(/^#\//, '').split('/').map((step) => decodeURIComponent(step).replace(/~1/g, '/').replace(/~0/g, '~')).reduce<unknown>((at, step) => (at as Record<string, unknown> | undefined)?.[step], root) as Schema | undefined) ?? {};

/** Without references, and together with everything that "allOf" adds. */
export function settled({ $ref, allOf = [], ...own }: Schema, root: object): Schema {
  if (!$ref && !allOf.length) return own;
  const parts = [...($ref ? [named(root, $ref)] : []), ...allOf].map((part) => settled(part, root));
  return [...parts, own].reduce((all, part) => ({
    ...all, ...part,
    ...((all.properties ?? part.properties) && { properties: { ...all.properties, ...part.properties } }),
    ...((all.required ?? part.required) && { required: [...(all.required ?? []), ...(part.required ?? [])] }),
  }), {});
}

const typeOf = (value: unknown): string => (value === null ? 'null' : Array.isArray(value) ? 'array' : Number.isInteger(value) ? 'integer' : typeof value);
const inside = (at: string, name: string | number): string => (at ? `${at}.${name}` : String(name));
const SHOWN = 14;
const list = (values: unknown[]): string => values.slice(0, SHOWN).map((v) => (typeof v === 'string' ? v : JSON.stringify(v))).join(', ') + (values.length > SHOWN ? ` and ${values.length - SHOWN} more` : '');

/** Every type that is possible for this, also inside choices. */
const typesIn = (raw: Schema, root: object): string[] => {
  const { type, anyOf, oneOf, enum: values = [], const: only } = settled(raw, root);
  return [...[type ?? []].flat(), ...values.map(typeOf), ...(only === undefined ? [] : [typeOf(only)]), ...(anyOf ?? oneOf ?? []).flatMap((choice) => typesIn(choice, root))];
};

/** A form knows only words, so this is what they stand for where numbers, a yes or a list are expected. */
export function fromForm(fields: Record<string, unknown>, raw: Schema, root: object): Record<string, unknown> {
  const { properties = {} } = settled(raw, root);
  const read = (value: unknown, expected: Schema): unknown => {
    const types = typesIn(expected, root);
    if (types.includes('array') && !types.includes('string')) return [value].flat().map((entry) => read(entry, settled(expected, root).items ?? {}));
    if (typeof value !== 'string' || types.includes('string')) return value;
    if (types.includes('boolean') && /^(true|false)$/.test(value)) return value === 'true';
    return types.some((t) => t === 'integer' || t === 'number') && Number.isFinite(Number(value || 'x')) ? Number(value) : value;
  };
  return Object.fromEntries(Object.entries(fields).map(([name, value]) => [name, properties[name] ? read(value, properties[name]) : value]));
}

/** An address with names in braces, such as "/v1/text-to-speech/{voice_id}", as what fits it. */
export const matching = (template: string): RegExp => new RegExp(`^${template.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{[^}]+\}/g, '[^/]+')}$`);

/** Several schemas of which one is enough: what is wrong with the one that comes closest. */
function nearest(tried: Misfit[][], at: string): Misfit[] {
  if (tried.some((found) => !found.length)) return [];
  const sameType = tried.filter((found) => !found.some((m) => m.kind === 'type' && m.at === at));
  const ranked = (sameType.length ? sameType : tried).toSorted((a, b) => a.length - b.length);
  // Two lists of values are one long list.
  const values = ranked.flatMap((found) => (found.length === 1 && found[0]!.kind === 'value' && found[0]!.at === at ? found : []));
  return values.length > 1 ? [{ ...values[0]!, wants: values.map((m) => m.wants).join(', ') }] : ranked[0]!;
}

function limits(value: unknown, schema: Schema, at: string): Misfit[] {
  const out: Misfit[] = [];
  const count = (length: number, least = 0, most = Infinity) => {
    if (length < least) out.push({ at, kind: 'short', value: length, wants: String(least) });
    if (length > most) out.push({ at, kind: 'long', value: length, wants: String(most) });
  };
  if (typeof value === 'string') count(value.length, schema.minLength, schema.maxLength);
  if (Array.isArray(value)) count(value.length, schema.minItems, schema.maxItems);
  if (typeof value === 'number') {
    const { minimum = -Infinity, maximum = Infinity, exclusiveMinimum: above, exclusiveMaximum: below } = schema;
    const low = typeof above === 'number' ? above : minimum;
    const high = typeof below === 'number' ? below : maximum;
    if (above === undefined || above === false ? value < low : value <= low) out.push({ at, kind: 'low', value, wants: String(low) });
    if (below === undefined || below === false ? value > high : value >= high) out.push({ at, kind: 'high', value, wants: String(high) });
  }
  return out;
}

function fields(value: Record<string, unknown>, { properties = {}, required = [], additionalProperties: others }: Schema, root: object, at: string): Misfit[] {
  const missing = required.filter((name) => value[name] === undefined).map((name): Misfit => ({ at: inside(at, name), kind: 'missing', wants: wanted(properties[name] ?? {}, root) }));
  const sent = Object.entries(value).flatMap(([name, inner]): Misfit[] => {
    if (inner === undefined) return [];
    const known = properties[name] ?? (typeof others === 'object' ? others : undefined);
    if (known) return misfits(inner, known, root, inside(at, name));
    // Without a list of settings, or where anything may be added, nobody can tell.
    if (others === true || (!Object.keys(properties).length && others !== false)) return [];
    return [{ at: inside(at, name), kind: 'unknown', value: inner, ...(others !== false && { ignored: true }) }];
  });
  return [...missing, ...sent];
}

/** What a setting takes, in a few words. */
export function wanted(raw: Schema, root: object): string {
  const { type, enum: values, const: only, anyOf, oneOf } = settled(raw, root);
  if (only !== undefined) return list([only]);
  if (values) return list(values);
  const choices = anyOf ?? oneOf;
  if (choices) return [...new Set(choices.map((choice) => wanted(choice, root)))].filter(Boolean).join(' or ');
  return [type ?? 'anything'].flat().filter((t) => t !== 'null').join(' or ');
}

export function misfits(value: unknown, raw: Schema, root: object, at = ''): Misfit[] {
  const schema = settled(raw, root);
  const { type, enum: values, items, prefixItems, nullable, anyOf, oneOf } = schema;
  if (value === null && nullable) return [];
  const choices = anyOf ?? oneOf;
  const chosen = choices ? nearest(choices.map((choice) => misfits(value, choice, root, at)), at) : [];
  if (chosen.length) return chosen;
  const is = typeOf(value);
  const types = [type ?? []].flat();
  if (types.length && !types.includes(is) && !(is === 'integer' && types.includes('number'))) return [{ at, kind: 'type', value, wants: types.join(' or ') }];
  const allowed = 'const' in schema ? [schema.const] : values;
  if (allowed && !allowed.some((one) => JSON.stringify(one) === JSON.stringify(value))) return [{ at, kind: 'value', value, wants: list(allowed) }];
  const own = limits(value, schema, at);
  if (Array.isArray(value)) return [...own, ...value.flatMap((entry, i) => misfits(entry, prefixItems?.[i] ?? items ?? {}, root, inside(at, i)))];
  if (is === 'object') return [...own, ...fields(value as Record<string, unknown>, schema, root, at)];
  return own;
}
