/** Reading a product page, a brief, or text pasted from one, and showing what it says before anything is used. */
import { emptyBrand, fontsOf, type Asset, type ProductPage } from '@cutroom/core';
import { create } from 'zustand';
import { refuses, teachAll } from '../../brandkit/lessons';
import { brandOfShop, newToKit, type ShopBrand } from '../../brandkit/shop';
import { giveToCopilot, picturesOf, wordsOf } from '../../documents/store';
import { api, type ApiFailure } from '../../lib/api';
import type { Written } from '../../lib/docs';
import { keepPattern, patternFor, useChoice } from '../../export/form';
import { plural } from '../../lib/format';
import { showError, toast } from '../../state/app';
import { perProject } from '../../state/perProject';
import { getProject, importAssets, run, runTogether, undo } from '../../state/project';
import { importFiles } from '../../state/uploads';
import type { FoundRule } from './craft/brief';
import { alreadyThere, factsFrom, SINGLE, withFacts, type Answers, type FoundFact, type FoundPeople } from './craft/found';
import { asLink, quotesIn, readPage } from './craft/page';
import { readTogether, type PapersRead } from './craft/papers';
import { sortFiles } from './craft/sort';
import { sameLine } from './craft/wording';
import { doing, getAd } from './state';
import { askForFacts, factsCost } from './writer/product';

export interface Picture {
  url: string;
  on: boolean;
  /** One that lay in a document. On a page there is only its address. */
  file?: File;
}

interface Reading {
  open: boolean;
  page: ProductPage | null;
  /** The name of the document, when it is not a page. */
  called: string;
  /** What each document was taken for, when there are several. */
  papers: PapersRead['papers'];
  facts: FoundFact[];
  people: FoundPeople[];
  rules: FoundRule[];
  /** How the shop or the brand looks, as far as the brand kit does not have it yet. */
  shop: (ShopBrand & { on: boolean }) | null;
  pictures: Picture[];
  /** Why the page could not be read. */
  failed: string | null;
}
const nothing: Reading = { open: false, page: null, called: '', papers: [], facts: [], people: [], rules: [], shop: null, pictures: [], failed: null };
export const useReading = create<Reading>(() => nothing);
export function closeReading(): void {
  for (const { file, url } of useReading.getState().pictures) if (file) URL.revokeObjectURL(url);
  useReading.setState(nothing);
}
perProject(useReading);

/** More pictures than this in an ad's library are other products and banners. */
const PICKED_FIRST = 4;

/** Colours that somebody chose stand until they say otherwise. Those of an empty kit are nobody's. */
function newLook(found: ShopBrand | null): Reading['shop'] {
  const { brand } = getProject();
  const kit = found && newToKit(found.kit, brand);
  return kit && (Object.keys(kit).length || found.captions) ? { ...found, kit, on: String(brand.colors) === String(emptyBrand().colors) } : null;
}

function show(page: ProductPage, over: Partial<Reading> = {}): void {
  const { product } = getAd();
  const facts = (over.facts ?? factsFrom(readPage(page))).filter((f) => !alreadyThere(product, f).same);
  useReading.setState({
    ...nothing, open: true, page, shop: newLook(brandOfShop(page, fontsOf(getProject().assets))),
    pictures: page.images.slice(0, 40).map((url, i) => ({ url, on: i < PICKED_FIRST })),
    ...over,
    // What the person has typed stands until they say otherwise.
    facts: facts.map((f) => ({ ...f, on: f.on && !alreadyThere(product, f).replaces })),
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
export function readText(text: string, over: Partial<Reading> = {}): void {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const { product } = getAd();
  const pounds = /\b(\d+(?:\.\d\d)?) (?:pounds|quid)\b/i.exec(text)?.[1];
  show({
    // The first line of a note goes on after the name: "Fig & Cedar, 220 g, 28 pounds."
    url: product.url, title: product.name || (lines[0] ?? '').split(/,\s|\.\s|\s[|–—]\s/)[0]!, description: lines.find((l) => l.split(' ').length > 8 && !/["“]/.test(l)) ?? '', brand: '',
    price: /[$€£]\s?\d[\d.,]*/.exec(text)?.[0] ?? (product.price || (pounds ? `£${pounds}` : '')), images: [],
    rating: /\d[.,]\d\s*(?:\/|out of|stars?|★)?.{0,20}?\(?[\d.,]+\s*(?:reviews|ratings)\)?/i.exec(text)?.[0] ?? '', ...quotesIn(lines.join('\n')), text: lines.join('\n').slice(0, 20_000),
  }, over);
}

/** Rules that hold already are not asked about again, and a tone that somebody wrote stands until they say otherwise. */
function newRules(rules: FoundRule[]): FoundRule[] {
  const { id, brand: { tone, avoid }, ad } = getProject();
  const known: Record<FoundRule['about'], (text: string) => boolean> = {
    tone: (text) => sameLine(tone) === sameLine(text), avoid: (text) => avoid.some((a) => sameLine(a) === sameLine(text)), rule: (text) => refuses(text) !== null,
    hook: (text) => ad.hooks.some((h) => sameLine(h.verbal) === sameLine(text)), names: (text) => patternFor(useChoice.getState(), id) === text,
  };
  return rules.filter((r) => !known[r.about](r.text)).map((r) => ({ ...r, on: r.on && (r.about !== 'tone' || !tone.trim()) }));
}

/** Briefs, saved pages and lists of reviews say what a shop page says. They are shown the same way, for a yes to each fact. */
async function readPapers(papers: Asset[]): Promise<void> {
  const read: { asset: Asset; written: Written }[] = [];
  for (const asset of papers) {
    const written = await wordsOf(asset).catch((error: unknown) => void showError(error));
    if (written?.text) read.push({ asset, written });
    else if (written) toast(`"${asset.name}" has no words, only pictures.`, { detail: 'The copilot can look at its pages.', life: 12_000, action: { label: 'Give it to the copilot', run: () => giveToCopilot([asset.id]) } });
  }
  if (!read.length) return;
  const { assets, brand } = getProject();
  const found = readTogether(read.map(({ asset, written }) => ({ name: asset.name, written })), fontsOf(assets), brand.colors);
  const useful = read.filter((_, i) => found?.papers[i]!.as !== 'account' && found?.papers[i]!.as !== 'notes');
  if (!useful.length) {
    const [{ asset: { id, name } }] = read as [(typeof read)[number]];
    if (found!.papers[0]!.as === 'account') toast(`"${name}" is an export of an ad account.`, { detail: 'It says nothing about the product. The finished ads are put into it under Export, "For your ad account".', life: 12_000 });
    else toast(`"${name}" holds notes on videos.`, { detail: 'They say nothing about the product. The copilot can go through them with you.', life: 12_000, action: { label: 'Give it to the copilot', run: () => giveToCopilot([id]) } });
    return;
  }
  const files = (await Promise.all(useful.map(({ asset }) => picturesOf(asset).catch(() => [])))).flat();
  readText(useful.map(({ written }) => written.text).join('\n\n'), {
    called: read.length === 1 ? read[0]!.asset.name : `${read.length} documents`,
    pictures: files.slice(0, 40).map((file, i) => ({ url: URL.createObjectURL(file), on: i < PICKED_FIRST, file })),
    ...(found ? { papers: found.papers, facts: found.facts, people: found.people, rules: newRules(found.rules), shop: newLook(found.shop) } : {}),
  });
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
export const setRule = (id: string, patch: Partial<FoundRule>): void => useReading.setState((s) => ({ rules: s.rules.map((r) => (r.id === id ? { ...r, ...patch } : r)) }));
export const toggleShop = (): void => useReading.setState(({ shop }) => ({ shop: shop && { ...shop, on: !shop.on } }));
export const setPeople = (at: number, on: boolean): void => useReading.setState((s) => ({ people: s.people.map((p, i) => (i === at ? { ...p, on } : p)) }));
export const togglePicture = (url: string): void => useReading.setState((s) => ({ pictures: s.pictures.map((p) => (p.url === url ? { ...p, on: !p.on } : p)) }));

/** A new project is called after its kind and its day, "Ads 23 Dec". Ten of those in a list tell nobody anything. */
function isUnnamed(): boolean {
  const { name, createdAt } = getProject();
  return name === `Ads ${new Date(createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`;
}

/** Puts everything that was agreed to into the product, then fetches the pictures. */
export async function takeFound(answers: Answers): Promise<void> {
  const { page, facts, people, pictures, rules, shop } = useReading.getState();
  const next = { ...withFacts(getAd().product, facts, people, answers), ...(page?.url ? { url: page.url } : {}) };
  const agreed = (about: FoundRule['about']) => rules.filter((r) => r.on && r.about === about && r.text.trim()).map((r) => r.text.trim());
  const used = facts.filter((f) => f.on).length + people.filter((p) => p.on).length + rules.filter((r) => r.on).length;
  const [tone] = agreed('tone');
  const avoid = agreed('avoid');
  const kit = { ...(shop?.on ? shop.kit : {}), ...(tone ? { tone } : {}), ...(avoid.length ? { avoid: [...getProject().brand.avoid, ...avoid] } : {}) };
  const hooks = agreed('hook').map((verbal) => ({ verbal }));
  let taught = Promise.resolve();
  runTogether('Take over what was read', (o) => {
    if (next.name && isUnnamed()) run('rename_project', { name: next.name }, o);
    if (Object.keys(next).length) run('set_product', next, o);
    if (Object.keys(kit).length) run('set_brand', kit, o);
    if (shop?.on && shop.captions) run('set_usual_captions', { where: ['brand'], preset: shop.captions.preset, style: shop.captions.style }, o);
    if (hooks.length) run('add_hooks', { hooks }, o);
    taught = teachAll(agreed('rule'), o);
  });
  const [pattern] = agreed('names');
  if (pattern) keepPattern(getProject().id, pattern);
  await taught.catch(showError);
  const wanted = pictures.filter((p) => p.on);
  closeReading();
  if (!wanted.length) {
    toast(`${plural(used, 'fact')} added.`, { tone: 'ok', detail: 'Read them once: an ad can only say what is true.' });
    return;
  }
  await doing('pictures', `Fetching ${plural(wanted.length, 'picture')}`, async ({ signal, count }) => {
    const { id } = getProject();
    const inside = wanted.flatMap(({ file }) => (file ? [{ file }] : []));
    if (inside.length) {
      const assets = await importFiles(inside, { role: 'product' });
      if (signal.aborted) return;
      addPictures(assets.map((a) => a.id));
      if (assets.length) toast(`${plural(used, 'fact')} and ${plural(assets.length, 'picture')} added.`, { tone: 'ok', detail: 'Read the facts once: an ad can only say what is true.' });
      return;
    }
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
export function sortIn(all: readonly string[]): void {
  const { assets } = getProject();
  const papers = all.flatMap((id) => (assets[id]?.kind === 'document' ? [assets[id]] : []));
  if (papers.length) void readPapers(papers);
  const assetIds = all.filter((id) => assets[id]?.kind !== 'document');
  if (!assetIds.length) return;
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
