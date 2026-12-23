/** Reading a product page, or text pasted from one, and showing what it says before anything is used. */
import type { ProductPage } from '@cutroom/core';
import { create } from 'zustand';
import { api, type ApiFailure } from '../../lib/api';
import { plural } from '../../lib/format';
import { toast } from '../../state/app';
import { perProject } from '../../state/perProject';
import { getProject, importAssets, run, runTogether, undo } from '../../state/project';
import { alreadyThere, factsFrom, SINGLE, withFacts, type Answers, type FoundFact, type FoundPeople } from './craft/found';
import { asLink, readPage } from './craft/page';
import { sortFiles } from './craft/sort';
import { sameLine } from './craft/wording';
import { doing, getAd } from './state';
import { askForFacts, factsCost } from './writer/product';

export interface Picture {
  url: string;
  on: boolean;
}

interface Reading {
  open: boolean;
  page: ProductPage | null;
  facts: FoundFact[];
  people: FoundPeople[];
  pictures: Picture[];
  /** Why the page could not be read. */
  failed: string | null;
}
const nothing: Reading = { open: false, page: null, facts: [], people: [], pictures: [], failed: null };
export const useReading = create<Reading>(() => nothing);
export const closeReading = (): void => useReading.setState(nothing);
perProject(useReading);

/** More pictures than this in an ad's library are other products and banners. */
const PICKED_FIRST = 4;

function show(page: ProductPage): void {
  const { product } = getAd();
  const facts = factsFrom(readPage(page)).filter((f) => !alreadyThere(product, f).same);
  useReading.setState({
    open: true, page, people: [], failed: null,
    // What the person has typed stands until they say otherwise.
    facts: facts.map((f) => ({ ...f, on: !alreadyThere(product, f).replaces })),
    pictures: page.images.slice(0, 40).map((url, i) => ({ url, on: i < PICKED_FIRST })),
  });
}

/** What goes wrong is said at the field. */
export async function readLink(typed: string): Promise<void> {
  const url = asLink(typed);
  useReading.setState({ failed: url ? null : 'That is not a link to a page. It should look like shop.com/product.' });
  if (!url) return;
  await doing('page', 'Reading the page', async ({ signal }) => {
    try {
      const page = await api.productPage(url);
      if (!signal.aborted) show(page);
    } catch (error) {
      const { message, hint } = error as ApiFailure;
      if (!signal.aborted) useReading.setState({ failed: [message, hint].filter(Boolean).join(' ') });
    }
  });
}

/** For shops that do not let themselves be read: the person copies the text of the page. */
export function readText(text: string): void {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const { product } = getAd();
  show({ url: product.url, title: product.name || (lines[0] ?? ''), description: lines.find((l) => l.split(' ').length > 8) ?? '', brand: '', price: /[$€£]\s?\d[\d.,]*/.exec(text)?.[0] ?? '', images: [], rating: /\d[.,]\d\s*(?:\/|out of|stars?|★)?.{0,20}?\(?[\d.,]+\s*(?:reviews|ratings)\)?/i.exec(text)?.[0] ?? '', reviews: lines.filter((l) => /^["“]/.test(l)), text: lines.join('\n').slice(0, 20_000) });
}

/** What that costs, roughly, in dollars. */
export function factsPrice(): number {
  const { page } = useReading.getState();
  return page ? factsCost(page, getAd().product) : 0;
}

/** Lets Claude go through the same text. Its facts join the list, with the words each was read from. */
export const readWithClaude = (): Promise<boolean> => doing('product', 'Claude is reading', async ({ signal, count }) => {
  const { page } = useReading.getState();
  if (!page) return;
  const { product } = getAd();
  let n = 0;
  const people = await askForFacts(page, product, {
    signal,
    onFact: (fact) => {
      const { facts, page: now } = useReading.getState();
      if (now !== page || facts.some((f) => f.field === fact.field && sameLine(f.text) === sameLine(fact.text)) || alreadyThere(product, fact).same) return;
      const taken = SINGLE.includes(fact.field as never) && facts.some((f) => f.field === fact.field && f.on);
      useReading.setState({ facts: [...facts, { ...fact, on: fact.on && !taken && !alreadyThere(product, fact).replaces }] });
      count(++n);
    },
  });
  if (useReading.getState().page === page) useReading.setState({ people });
  if (!n && !people.length) toast('Claude found nothing that is not here already.');
});

export const setFact = (id: string, patch: Partial<FoundFact>): void => useReading.setState((s) => ({ facts: s.facts.map((f) => (f.id === id ? { ...f, ...patch } : f)) }));
export const setPeople = (at: number, on: boolean): void => useReading.setState((s) => ({ people: s.people.map((p, i) => (i === at ? { ...p, on } : p)) }));
export const togglePicture = (url: string): void => useReading.setState((s) => ({ pictures: s.pictures.map((p) => (p.url === url ? { ...p, on: !p.on } : p)) }));

/** Puts everything that was agreed to into the product, then fetches the pictures. */
export async function takeFound(answers: Answers): Promise<void> {
  const { page, facts, people, pictures } = useReading.getState();
  const next = { ...withFacts(getAd().product, facts, people, answers), ...(page?.url ? { url: page.url } : {}) };
  const used = facts.filter((f) => f.on).length + people.filter((p) => p.on).length;
  if (Object.keys(next).length) run('set_product', next);
  closeReading();
  const wanted = pictures.filter((p) => p.on);
  if (!wanted.length) {
    toast(`${plural(used, 'fact')} added.`, { tone: 'ok', detail: 'Read them once: an ad can only say what is true.' });
    return;
  }
  await doing('pictures', `Fetching ${plural(wanted.length, 'picture')}`, async ({ signal, count }) => {
    const { id } = getProject();
    const got = await Promise.allSettled(wanted.map(async ({ url }, i) => {
      const result = await api.importUrl(id, { url, role: 'product' });
      count(i + 1);
      return result;
    }));
    if (signal.aborted) return;
    const results = got.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
    const assets = results.flatMap((r) => r.assets);
    importAssets(assets, results.flatMap((r) => r.bins));
    addPictures(assets.filter((a) => a.kind === 'image').map((a) => a.id));
    const missed = wanted.length - results.filter((r) => r.assets.length).length;
    const reason = got.find((r) => r.status === 'rejected')?.reason as Error | undefined;
    if (missed) toast(`${plural(missed, 'picture')} could not be fetched.`, { detail: reason?.message ?? results.find((r) => r.skipped.length)?.skipped[0]?.reason ?? 'Save them from the page and drop them here instead.' });
    else toast(`${plural(used, 'fact')} and ${plural(assets.length, 'picture')} added.`, { tone: 'ok', detail: 'Read the facts once: an ad can only say what is true.' });
  });
}

/** Puts files where they belong and says so: pictures to the product, films to the storyboard, a logo into the brand kit, music under the ads. */
export function sortIn(assetIds: readonly string[]): void {
  const { edits, said } = sortFiles(getProject(), assetIds);
  const done = !edits.length || runTogether('Sort the files', (o) => { for (const { name, input } of edits) run(name, input as never, o); });
  if (done && said.length) toast(assetIds.length === 1 ? 'Added.' : `${plural(assetIds.length, 'file')} added and sorted.`, { tone: 'ok', detail: said.join(' '), life: 9000, ...(edits.length ? { action: { label: 'Undo', run: undo } } : {}) });
}

/** Adds pictures of the product. The main one stays what it is. */
export function addPictures(assetIds: string[]): void {
  const { imageAssetIds } = getAd().product;
  const fresh = assetIds.filter((id) => !imageAssetIds.includes(id));
  const { assets } = getProject();
  const unnamed = assetIds.filter((id) => assets[id] && !assets[id].role);
  if (!fresh.length && !unnamed.length) return;
  runTogether('Add product pictures', (o) => {
    if (fresh.length) run('set_product', { imageAssetIds: [...imageAssetIds, ...fresh] }, o);
    if (unnamed.length) run('set_asset', { assetIds: unnamed, role: 'product' }, o);
  });
}
