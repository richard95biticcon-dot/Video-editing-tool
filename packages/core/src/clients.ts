/**
 * Clients: the people and companies that projects are made for. What is kept for one of them is never offered in a project of another, and so
 * it never reaches Claude there either. Whose something is, is decided here and nowhere else.
 */
import { emptyBrand, emptyProduct, makeProject } from './defaults';
import { mediaIn, type ShelfKind } from './shelf';
import type { BrandKit, CaptionChoice, LabelColor, Lesson, Product, Project, ProjectKind } from './types';
import { clone } from './util';

export interface Client {
  id: string;
  name: string;
  color: LabelColor;
  note?: string;
  /** What holds in every project for them, see lessons.ts. */
  learned?: Lesson[];
  createdAt: number;
  updatedAt: number;
  /** Put away: it and its projects are not in the lists any more. Everything is still there. */
  away?: boolean;
}

/** The order they are offered in: "Shop 2" comes before "Shop 10". */
export const clientsByName = (all: Iterable<Client>): Client[] => [...all].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

/** Something on the shelf, as far as it matters whose it is. Without a client it is kept for every project. */
export interface Owned {
  kind: ShelfKind;
  clientId?: string;
  standard?: boolean;
}

const WHO: ReadonlySet<ShelfKind> = new Set(['brand', 'product']);
/** Brand kits and products say who somebody is. One that belongs to no client may well be another's, so it is offered to none of them. */
export const saysWho = (kind: ShelfKind): boolean => WHO.has(kind);

/** Whether something on the shelf may be seen in a project for this client. Null: the project is for nobody in particular. */
export const fits = ({ kind, clientId }: Owned, of: string | null): boolean => (clientId ? clientId === of : !of || !saysWho(kind));

const ownedBy = <T extends Owned>(items: Iterable<T>, kind: ShelfKind, of: string | null): T[] => [...items].filter((item) => item.kind === kind && (item.clientId ?? null) === of);

/** The brand kit a new project starts with: the one that was chosen for that, or else the newest of the client. */
export function firstKit<T extends Owned & { createdAt: number }>(items: Iterable<T>, of: string | null): T | null {
  const own = ownedBy(items, 'brand', of).sort((a, b) => b.createdAt - a.createdAt);
  return own.find((item) => item.standard) ?? (of ? own[0] : null) ?? null;
}

/** The product a new project of a client starts with, as long as there is only one it can be. */
export function onlyProduct<T extends Owned>(items: Iterable<T>, of: string): T | null {
  const own = ownedBy(items, 'product', of);
  return own.length === 1 ? own[0]! : null;
}

interface Dress {
  brand?: BrandKit | null;
  product?: Product | null;
}
/**
 * Puts a brand kit and a product in the place of those a project has. Null leaves the place empty, and what is not named stays as it is. The
 * logo, fonts and pictures that only the old ones needed go with them, or they would stay in the library as those of somebody else.
 */
export function dressed(project: Project, { brand, product }: Dress): Project {
  const { assets, bins, ...rest } = project;
  const next = {
    ...rest,
    ...(brand === undefined ? {} : { brand: { ...emptyBrand(), ...brand } }),
    ...(product === undefined ? {} : { ad: { ...rest.ad, product: { ...emptyProduct(), ...product } } }),
  };
  const used = new Set(mediaIn(next, assets));
  const gone = new Set(mediaIn([brand === undefined ? null : rest.brand, product === undefined ? null : rest.ad.product], assets).filter((id) => !used.has(id)));
  return { ...next, bins, assets: Object.fromEntries(Object.entries(assets).filter(([id]) => !gone.has(id))) };
}

/** Without what was written about the product, for a project that is going to be about another one. Titles on the timeline are part of the design. */
const unwritten = (project: Project): Project => ({
  ...project,
  ad: { ...project.ad, step: 'product', angles: [], hooks: [], scripts: [], variants: [] },
  clip: { ...project.clip, topic: '' },
});

export interface Start {
  kind: ProjectKind;
  /** What is kept for every project may have been made for somebody else. */
  template?: { project: Project; shared: boolean } | null;
  /** For whom it is going to be. Null: for nobody in particular. */
  clientId: string | null;
  brand: BrandKit | null;
  product: Product | null;
}
/**
 * What a new project starts as. A shared template that is used for a client loses the brand kit, the product and everything that was written
 * about it, also when the client has none of their own yet. A template of the client keeps its product, because it may be about just that one.
 */
export function beginFor({ kind, template, clientId, brand, product }: Start): Project {
  if (template) {
    const { project, shared } = template;
    if (!clientId) return project;
    if (shared) return dressed(project.ad.product.name ? unwritten(project) : project, { brand, product });
    return dressed(project, { ...(brand ? { brand } : {}), ...(product && !project.ad.product.name ? { product } : {}) });
  }
  const project = dressed(makeProject('', kind), { brand, product });
  const { captionPreset, captionStyle } = project.brand;
  const captions: CaptionChoice = { captionPreset, ...(captionStyle ? { captionStyle: clone(captionStyle) } : {}) };
  return brand ? { ...project, ad: { ...project.ad, ...captions }, clip: { ...project.clip, recipe: { ...project.clip.recipe, ...captions } } } : project;
}
