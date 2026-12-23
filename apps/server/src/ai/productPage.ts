/**
 * Reads what a shop says about one product from its page: the data meant for search engines (JSON-LD, microdata), what a
 * Shopify shop gives out about every product, the tags for link previews, and the text itself. No AI is involved.
 */
import type { ProductPage } from '@cutroom/core';
import { ServerError, type SafeFetch } from '../contracts';
import { decode, plainText, tidy } from './html';
import { lookOf } from './look';
import { readPage, type Item, type Page, type Picture } from './page';

type Json = Record<string, unknown>;

/** What one source knows. Empty when it does not say. */
interface Facts {
  title: string;
  description: string;
  brand: string;
  price: string;
  currency: string;
  rating: string;
  reviews: Page['quotes'];
  images: Picture[];
}
const NOTHING: Facts = { title: '', description: '', brand: '', price: '', currency: '', rating: '', reviews: [], images: [] };

const MAX_BYTES = 8 << 20;
const MAX_IMAGES = 12;
const MAX_REVIEWS = 10;
const MAX_REVIEW = 400;
const MAX_DESCRIPTION = 5000;
const MAX_TEXT = 20_000;

const clean = (text: string): string => tidy(plainText(text)).replace(/\n/g, ' ');
const cut = (text: string, most: number): string => (text.length <= most ? text : `${text.slice(0, most - 1).replace(/\s+\S*$/, '')}…`);

// ---------------------------------------------------------------------------------------------------------------------
// Prices and ratings

/** Shops write 1299.00, 1,299.00 and 1.299,00 for the same amount. */
function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const digits = String(value ?? '').replace(/[^\d.,]/g, '').replace(/[.,]+$/, '');
  if (!digits) return null;
  const last = Math.max(digits.lastIndexOf('.'), digits.lastIndexOf(','));
  const decimals = last < 0 ? 0 : digits.length - last - 1;
  const grouped = decimals === 3 && /^\d{1,3}([.,]\d{3})+$/.test(digits);
  const plain = last < 0 || grouped ? digits.replace(/[.,]/g, '') : `${digits.slice(0, last).replace(/[.,]/g, '')}.${digits.slice(last + 1)}`;
  return Number.isFinite(Number(plain)) ? Number(plain) : null;
}

function money(amount: unknown, currency: string): string {
  const value = toNumber(amount);
  if (!value) return '';
  const code = currency.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? new Intl.NumberFormat('en-US', { style: 'currency', currency: code }).format(value) : value.toFixed(2);
}

/** One price, or from the lowest to the highest. */
function prices(amounts: unknown[], currency: string): string {
  const sorted = amounts.flatMap((a) => toNumber(a) || []).sort((a, b) => a - b);
  const [low, high] = [money(sorted[0], currency), money(sorted.at(-1), currency)];
  return low && high !== low ? `${low} to ${high}` : low;
}

function ratingText(value: unknown, best: unknown, count: unknown): string {
  const stars = toNumber(value);
  if (!stars) return '';
  const reviews = Math.round(toNumber(count) ?? 0);
  return `${Number(stars.toFixed(2))} out of ${toNumber(best) || 5}${reviews ? ` (${reviews.toLocaleString('en-US')} review${reviews === 1 ? '' : 's'})` : ''}`;
}

// ---------------------------------------------------------------------------------------------------------------------
// JSON-LD

const SOLD = /^(Product|ProductGroup|ProductModel|IndividualProduct|SomeProducts|SoftwareApplication|WebApplication|MobileApplication|Service|Course|Book|Vehicle|Car)$/;
/** These lead to other products. */
const ELSEWHERE = new Set(['itemListElement', 'isRelatedTo', 'isSimilarTo', 'isAccessoryOrSparePartFor', 'isConsumableFor', 'breadcrumb', 'review', 'offers']);

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]);
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const typesOf = (node: Json): string[] => list(node['@type']).map((t) => String(t).replace(/^.*[/#:]/, ''));

/** A text, however it is wrapped. */
function textOf(value: unknown): string {
  for (const one of list(value)) {
    const text = typeof one === 'string' || typeof one === 'number' ? String(one) : isObject(one) ? textOf(one['@value'] ?? one.name ?? one.text) : '';
    if (text.trim()) return clean(decode(text));
  }
  return '';
}

/** Shops paste texts into JSON by hand, with real line breaks, comments around it and commas too many. */
function parseLoosely(text: string): unknown {
  const bare = text.replace(/^\s*(?:<!--|\/\/\s*<!\[CDATA\[|<!\[CDATA\[)/, '').replace(/(?:-->|\/\/\s*\]\]>|\]\]>)\s*;?\s*$/, '').replace(/;\s*$/, '');
  for (const attempt of [() => bare, () => bare.replace(/[\u0000-\u001f]+/g, ' '), () => bare.replace(/[\u0000-\u001f]+/g, ' ').replace(/,\s*([}\]])/g, '$1')]) {
    try {
      return JSON.parse(attempt());
    } catch {
      // Try the next, more forgiving way.
    }
  }
  return null;
}

function* findSold(node: unknown, depth = 0): Generator<Json> {
  if (depth > 8) return;
  if (Array.isArray(node)) for (const one of node.slice(0, 500)) yield* findSold(one, depth + 1);
  else if (isObject(node)) {
    if (typesOf(node).some((t) => SOLD.test(t))) yield node;
    else for (const [key, value] of Object.entries(node)) if (typeof value === 'object' && !ELSEWHERE.has(key)) yield* findSold(value, depth + 1);
  }
}

const imageOf = (value: unknown): Picture[] =>
  list(value).flatMap((one): Picture[] => {
    if (typeof one === 'string') return [{ url: decode(one), width: 0, height: 0 }];
    if (!isObject(one)) return [];
    const url = [one.contentUrl, one.url, one['@id']].find((u) => typeof u === 'string');
    return url ? [{ url: decode(String(url)), width: toNumber(textOf(one.width)) ?? 0, height: toNumber(textOf(one.height)) ?? 0 }] : [];
  });

function offerPrice(offers: unknown[]): Pick<Facts, 'price' | 'currency'> {
  const found = offers.filter(isObject).flatMap((offer) => {
    const specified = list(offer.priceSpecification).filter(isObject);
    const currency = textOf(offer.priceCurrency) || textOf(specified[0]?.priceCurrency);
    const amounts = [offer.lowPrice, offer.highPrice, offer.price ?? specified[0]?.price].filter((a) => a !== undefined && a !== '');
    return amounts.length ? [{ currency, amounts }] : list(offer.offers).filter(isObject).map((o) => ({ currency: textOf(o.priceCurrency), amounts: [o.price] }));
  });
  const currency = found[0]?.currency ?? '';
  return { price: prices(found.flatMap((f) => f.amounts), currency), currency };
}

function fromJson(product: Json): Facts {
  const variants = list(product.hasVariant).filter(isObject);
  const rating = list(product.aggregateRating).find(isObject);
  const offers = [...list(product.offers), ...(product.offers ? [] : variants.flatMap((v) => list(v.offers)))];
  return {
    title: textOf(product.name),
    description: textOf(product.description),
    brand: textOf(product.brand) || textOf(product.manufacturer),
    ...offerPrice(offers),
    rating: rating ? ratingText(textOf(rating.ratingValue), textOf(rating.bestRating), textOf(rating.reviewCount) || textOf(rating.ratingCount)) : '',
    reviews: [...list(product.review), ...list(product.reviews)].filter(isObject).map((r) => ({ text: textOf(r.reviewBody) || textOf(r.description), by: textOf(r.author) })),
    images: [...imageOf(product.image), ...variants.flatMap((v) => imageOf(v.image))],
  };
}

/** A page can describe several products. The one it is about has its name in the title, and says the most. */
function bestProduct(page: Page): Facts | null {
  const about = `${page.heading} ${page.title} ${page.meta.get('og:title')?.[0] ?? ''}`.toLowerCase();
  const found = page.data.flatMap((text) => [...findSold(parseLoosely(text))]).slice(0, 200).map(fromJson);
  const score = (f: Facts) => (f.title && about.includes(f.title.toLowerCase()) ? 10 : 0) + [f.price, f.description, f.images[0], f.brand, f.rating].filter(Boolean).length;
  const [best] = found.toSorted((a, b) => score(b) - score(a));
  if (!best) return null;
  // Some shops describe the same product twice, once for search engines and once by their review app.
  const twins = found.filter((f) => f !== best && f.title === best.title);
  return [best, ...twins].reduce(together);
}

// ---------------------------------------------------------------------------------------------------------------------
// The other sources

function fromMicrodata(items: Item[]): Facts | null {
  const isProduct = ({ type }: Item) => /schema\.org\/(Product|SoftwareApplication|Service|Book)\b/i.test(type);
  const product = items.find(isProduct) ?? items.flatMap((i) => [...i.props.values()].flat()).find((v): v is Item => typeof v !== 'string' && isProduct(v));
  if (!product) return null;
  const all = (item: Item, name: string) => item.props.get(name) ?? [];
  const things = (name: string) => all(product, name).filter((v): v is Item => typeof v !== 'string');
  const text = (item: Item | undefined, name: string): string => {
    const [value] = item ? all(item, name) : [];
    return value === undefined ? '' : typeof value === 'string' ? value : text(value, 'name');
  };
  const [rating] = things('aggregateRating');
  const offers = things('offers');
  const amounts = [...offers.flatMap((o) => ['price', 'lowPrice', 'highPrice'].map((name) => text(o, name)).filter(Boolean)), ...(offers.length ? [] : [text(product, 'price')])];
  const currency = text(offers[0], 'priceCurrency') || text(product, 'priceCurrency');
  return {
    title: text(product, 'name'),
    description: text(product, 'description'),
    brand: text(product, 'brand') || text(product, 'manufacturer'),
    price: prices(amounts, currency),
    currency,
    rating: rating ? ratingText(text(rating, 'ratingValue'), text(rating, 'bestRating'), text(rating, 'reviewCount') || text(rating, 'ratingCount')) : '',
    reviews: [...things('review'), ...things('reviews')].map((r) => ({ text: text(r, 'reviewBody') || text(r, 'description'), by: text(r, 'author') })),
    images: all(product, 'image').flatMap((v) => (typeof v === 'string' ? [{ url: v, width: 0, height: 0 }] : [{ url: text(v, 'url') || text(v, 'contentUrl'), width: 0, height: 0 }])),
  };
}

function fromTags({ meta, title, heading }: Page): Facts {
  const get = (...names: string[]) => names.map((name) => meta.get(name)?.[0]).find(Boolean) ?? '';
  const site = get('og:site_name');
  const currency = get('product:price:currency', 'og:price:currency');
  const named = get('og:title', 'twitter:title') || heading || title;
  const images = [...(meta.get('og:image') ?? []), ...(meta.get('og:image:secure_url') ?? []), ...(meta.get('twitter:image') ?? []), ...(meta.get('twitter:image:src') ?? [])];
  return {
    // "Glow Serum | Maison Verte" is the name of the page, not of the product.
    title: site && named.endsWith(site) ? named.slice(0, -site.length).replace(/[\s|:·–—-]+$/, '') || named : named,
    description: get('og:description', 'description', 'twitter:description'),
    brand: get('product:brand', 'og:brand') || site,
    price: money(get('product:price:amount', 'og:price:amount'), currency),
    currency,
    rating: '',
    reviews: [],
    images: images.map((url, i) => ({ url, width: i === 0 ? toNumber(get('og:image:width')) ?? 0 : 0, height: i === 0 ? toNumber(get('og:image:height')) ?? 0 : 0 })),
  };
}

interface ShopifyProduct {
  title?: string;
  vendor?: string;
  body_html?: string | null;
  variants?: { price?: string; compare_at_price?: string | null; price_currency?: string }[];
  images?: { src?: string; width?: number; height?: number }[];
}

const HANDLE = /\/products\/([^/?#]+?)(?:\.\w+)?\/?$/;

/** Shopify shops give out every product as JSON, with the full description and every picture in its original size. */
async function fromShopify(fetch: SafeFetch, page: URL, currency: string): Promise<Facts | null> {
  const handle = HANDLE.exec(page.pathname)?.[1];
  if (!handle) return null;
  let product: ShopifyProduct | undefined;
  try {
    const reply = await fetch(`${page.origin}/products/${handle}.json`, { headers: { accept: 'application/json' }, maxBytes: MAX_BYTES, timeoutMs: 15_000 });
    if (reply.status !== 200) return null;
    ({ product } = JSON.parse(Buffer.from(await reply.bytes()).toString('utf8')) as { product?: ShopifyProduct });
  } catch {
    return null; // Shops can turn this off. The page itself is still there.
  }
  if (!product?.title) return null;
  const { variants = [], images = [] } = product;
  const [first] = variants;
  const code = first?.price_currency || currency;
  const now = prices(variants.map((v) => v.price), code);
  const before = variants.length && variants.every((v) => (toNumber(v.compare_at_price) ?? 0) > (toNumber(v.price) ?? 0)) ? prices(variants.map((v) => v.compare_at_price), code) : '';
  return {
    title: product.title,
    description: product.body_html ? plainText(product.body_html) : '',
    brand: product.vendor ?? '',
    price: now && before ? `${now} (before: ${before})` : now,
    currency: code,
    rating: '',
    reviews: [],
    images: images.flatMap(({ src, width = 0, height = 0 }) => (src ? [{ url: src, width, height }] : [])),
  };
}

/** The first one is trusted more. Of two descriptions the longer one says more. */
function together(a: Facts, b: Facts): Facts {
  return {
    title: a.title || b.title,
    description: b.description.length > a.description.length ? b.description : a.description,
    brand: a.brand || b.brand,
    price: a.price || b.price,
    currency: a.currency || b.currency,
    rating: a.rating || b.rating,
    reviews: [...a.reviews, ...b.reviews],
    images: [...a.images, ...b.images],
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Pictures

/** Settings for the size and format of a picture, which say nothing about what it shows. */
const SIZE_PARAMS = new Set(['width', 'height', 'w', 'h', 'q', 'quality', 'format', 'fm', 'fit', 'crop', 'dpr', 'auto', 'v', 'ver', 'scale', 'sw', 'sh', 'sm', 'wid', 'hei']);
const DECORATION = /(logo|icon|sprite|placeholder|spinner|loading|badge|payment|visa|paypal|klarna|flag|avatar|star|arrow|pixel)/i;
/** Assumed for pictures that do not say: more than a thumbnail, less than an original. */
const USUAL_SIDE = 800;
const SMALLEST = 200;

/** Shopify and WordPress put the size into the file name: serum_400x.jpg, serum-300x300.jpg. */
const withoutSize = (path: string): string => path.replace(/(?:_\d{2,4}x\d{0,4}(?:_crop_\w+)?(?:@\dx)?|-\d{2,4}x\d{2,4})(?=\.\w+$)/i, '');

function choosePictures(found: Picture[], base: string): string[] {
  const kept = new Map<string, { url: string; size: number }>();
  for (const { url, width, height } of found) {
    if (!url.trim() || !URL.canParse(url, base)) continue;
    const full = new URL(url, base);
    if (!/^https?:$/.test(full.protocol) || /\.(svg|gif|ico)$/i.test(full.pathname)) continue;
    const shopify = /(^|\.)shopify\.com$/.test(full.hostname) || full.pathname.includes('/cdn/shop/');
    const asked = Number(full.searchParams.get('width') ?? full.searchParams.get('w')) || Number(/[_-](\d{2,4})x\d{0,4}(?=[._@])/.exec(full.pathname)?.[1]) || 0;
    const side = Math.max(width, height, asked);
    if (side && side < SMALLEST && !shopify) continue;
    const settings = [...full.searchParams.keys()].filter((name) => SIZE_PARAMS.has(name.toLowerCase()));
    const key = new URL(full);
    for (const name of settings) key.searchParams.delete(name);
    key.pathname = withoutSize(key.pathname);
    if (shopify) {
      // Without a size Shopify sends the original.
      full.pathname = withoutSize(full.pathname);
      for (const name of settings) if (name !== 'v') full.searchParams.delete(name);
    }
    // Shopify serves the same file from its own address and from the shop's.
    const id = (shopify ? key.pathname.split('/').at(-1)! : `${key.hostname}${key.pathname}${key.search}`).toLowerCase();
    const size = side || USUAL_SIDE;
    const known = kept.get(id);
    if (!known || size > known.size) kept.set(id, { url: full.href, size });
  }
  return [...kept.values()].sort((a, b) => b.size - a.size).slice(0, MAX_IMAGES).map(({ url }) => url);
}

// ---------------------------------------------------------------------------------------------------------------------
// The page

function addressOf(typed: string): URL {
  const text = typed.trim();
  const full = /^[a-z][a-z\d+.-]*:/i.test(text) && !/^[\w.-]+:\d/.test(text) ? text : `https://${text}`;
  if (!URL.canParse(full) || !/[.:]/.test(new URL(full).hostname)) throw new ServerError('invalid', `“${cut(text, 100)}” is not a web address.`, 'Copy the address of the product page from your browser.', 422);
  const url = new URL(full);
  url.hash = '';
  return url;
}

/** The page as text, in whatever encoding it says it has. */
function toText(bytes: Uint8Array, type: string): string {
  const start = Buffer.from(bytes.subarray(0, 2048)).toString('latin1');
  const named = /charset\s*=\s*["']?([\w-]+)/i.exec(type)?.[1] ?? /<meta[^>]{0,200}charset\s*=\s*["']?([\w-]+)/i.exec(start)?.[1] ?? 'utf-8';
  try {
    return new TextDecoder(named).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}

const BY_HAND = 'Open it in your browser, copy the text into the brief, and drag the pictures into the library.';

async function load(fetch: SafeFetch, address: URL): Promise<{ url: URL; html: string; status: number }> {
  const reply = await fetch(address.href, { headers: { accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5', 'accept-language': 'en-US,en;q=0.8,*;q=0.5' }, maxBytes: 64 << 20, timeoutMs: 30_000 });
  const url = new URL(reply.url);
  const { status } = reply;
  if (status === 404 || status === 410) throw new ServerError('not_found', 'There is no page at that address.', 'Check it in your browser, then copy it again.', 404);
  const type = reply.headers.get('content-type') ?? 'text/html';
  if (status < 300 && !/html|xml|text\/plain/i.test(type)) throw new ServerError('unsupported', 'That address leads to a file, not to a web page.', 'To use a picture or a video from the web, import it into the library instead.', 415);
  const chunks: Uint8Array[] = [];
  let size = 0;
  // The part that matters comes first, so the rest of a huge page can stay where it is.
  for await (const chunk of reply.body) {
    chunks.push(chunk);
    if ((size += chunk.length) > MAX_BYTES) break;
  }
  return { url, status, html: toText(Buffer.concat(chunks), type) };
}

export async function readProductPage(fetch: SafeFetch, typed: string): Promise<ProductPage> {
  const { url, html, status } = await load(fetch, addressOf(typed));
  const readable = status < 400;
  const page = readPage(readable ? html : '');
  const tags = fromTags(page);
  const structured = [bestProduct(page), fromMicrodata(page.items)].filter((f) => f !== null).reduce(together, NOTHING);
  const isShopify = /cdn\.shopify\.com|\/cdn\/shop\/|Shopify\.(shop|theme)/.test(html);
  const shop = isShopify || !readable ? await fromShopify(fetch, url, structured.currency || tags.currency) : null;
  if (!readable && !shop) throw new ServerError('unsupported', status === 429 || status === 503 ? 'The shop is refusing visitors right now.' : `The shop does not let programs read this page (${status}).`, BY_HAND, 422);

  const facts = shop ? together(shop, structured) : structured;
  const base = URL.canParse(page.base, url.href) ? new URL(page.base, url.href).href : url.href;
  const main = choosePictures([...facts.images, ...tags.images], base);
  const others = page.pictures.filter((p) => !DECORATION.test(p.url.split(/[?#]/)[0]!.split('/').at(-1)!));
  const images = main.length >= 4 ? main : [...new Set([...main, ...choosePictures([...facts.images, ...tags.images, ...others], base)])].slice(0, MAX_IMAGES);
  // What is written for search engines says who a review is from more often than the page itself does, but small shops only have the page.
  const said = (facts.reviews.some((r) => r.text) ? facts.reviews : page.quotes).map(({ text, by }) => ({ text: cut(clean(text), MAX_REVIEW), by: cut(clean(by), 60) }));
  const reviews = [...new Set(said.map((r) => r.text).filter(Boolean))].slice(0, MAX_REVIEWS);
  const reviewers = Object.fromEntries(said.filter((r) => r.by && reviews.includes(r.text)).map((r) => [r.text, r.by]));
  const headings = [...new Set(page.headings)];
  const look = lookOf(page.styles, page.meta.get('theme-color')?.[0]);
  const text = cut([...new Set(page.text.split('\n'))].join('\n'), MAX_TEXT);
  const title = clean(facts.title || tags.title);
  const description = cut(tidy(facts.description || decode(tags.description)), MAX_DESCRIPTION);
  if (!title && !text && !description) throw new ServerError('unsupported', 'This page is empty until a browser runs its programs, so it cannot be read from here.', BY_HAND, 422);
  const canonical = URL.canParse(page.canonical, base) ? new URL(page.canonical, base) : url;
  return {
    url: canonical.hostname === url.hostname ? canonical.href : url.href, title, description, brand: clean(facts.brand || tags.brand), price: facts.price || tags.price, images, rating: facts.rating, reviews, text,
    ...(Object.keys(reviewers).length ? { reviewers } : {}), ...(headings.length ? { headings } : {}), ...(Object.keys(look).length ? { look } : {}),
  };
}
