import { describe, expect, it } from 'vitest';
import { ServerError, type SafeFetch } from '../contracts';
import { readPage } from './page';
import { readProductPage } from './productPage';

interface Answer {
  body: string | Uint8Array;
  status?: number;
  type?: string;
  /** Where redirects led to. */
  url?: string;
}

/** A web made of the given addresses. Everything else is missing. */
function web(pages: Record<string, string | Answer>): SafeFetch & { asked: string[] } {
  const asked: string[] = [];
  const fetch: SafeFetch = async (url) => {
    asked.push(url);
    const found = pages[url] ?? { body: 'Not found', status: 404 };
    const { body, status = 200, type = 'text/html; charset=utf-8', url: final = url } = typeof found === 'string' ? { body: found } : found;
    const bytes = typeof body === 'string' ? Buffer.from(body) : body;
    return { url: final, status, headers: new Headers({ 'content-type': type }), body: (async function* () { yield bytes; })(), bytes: async () => bytes };
  };
  return Object.assign(fetch, { asked });
}
const read = (html: string, url = 'https://shop.test/p/1') => readProductPage(web({ [url]: html }), url);

const shopify = `<!doctype html><html lang="en"><head>
<meta charset="utf-8"><title>Glow Serum &ndash; Maison Verte</title>
<link rel="canonical" href="https://maisonverte.test/products/glow-serum">
<meta property="og:site_name" content="Maison Verte"><meta property="og:title" content="Glow Serum">
<meta property="og:type" content="product"><meta property="og:description" content="A light vitamin C serum.">
<meta property="og:image" content="http://maisonverte.test/cdn/shop/files/serum_1200x1200.jpg?v=171"><meta property="og:image:width" content="1200">
<meta property="og:price:amount" content="29,00"><meta property="og:price:currency" content="EUR">
<script>var Shopify = Shopify || {}; Shopify.shop = "maison.myshopify.com"; Shopify.theme = {"name":"Dawn"};</script>
<script type="application/ld+json">{"@context":"http://schema.org/","@type":"Product","name":"Glow Serum","url":"https://maisonverte.test/products/glow-serum","image":["https://maisonverte.test/cdn/shop/files/serum.jpg?v=171&width=1920"],"description":"A light vitamin C serum.","sku":"GS30","brand":{"@type":"Brand","name":"Maison Verte"},"offers":[{"@type":"Offer","sku":"GS30","availability":"http://schema.org/InStock","price":29.0,"priceCurrency":"EUR"}]}</script>
</head><body class="template-product newsletter-popup">
<div id="shopify-section-announcement-bar" class="announcement-bar"><p>Free shipping over 50 &euro;</p></div>
<header class="site-header"><nav><ul><li><a href="/">Home</a><li><a href="/collections/all">Shop</a></ul></nav></header>
<main id="MainContent"><h1>Glow Serum</h1><p>Vitamin C at 15%, in a
 bottle made of glass.</p><button>Add to cart</button><select><option>30 ml<option>50 ml</select>
<img src="//maisonverte.test/cdn/shop/files/serum_100x.jpg?v=171" srcset="//maisonverte.test/cdn/shop/files/serum_300x.jpg?v=171 300w, //maisonverte.test/cdn/shop/files/serum_900x.jpg?v=171 900w">
<p>Dermatologically tested. Made in Lyon. Use it in the morning, before your cream, and wear sunscreen. The bottle lasts about eight weeks when you use four drops a day.</p>
<section class="product-recommendations"><h2>You may also like</h2><p>Night Cream</p></section></main>
<footer><p>&copy; 2026 Maison Verte. Imprint</p></footer><div id="cookie-banner">We use cookies</div>
<script>window.dataLayer = [{"text": "<p>not visible</p>"}]</script></body></html>`;

const shopifyJson = JSON.stringify({
  product: {
    title: 'Glow Serum', vendor: 'Maison Verte', body_html: '<p>A light <strong>vitamin C</strong> serum for tired skin.</p><ul><li>15% vitamin C</li><li>Vegan</li></ul>',
    variants: [{ price: '29.00', compare_at_price: '39.00' }, { price: '45.00', compare_at_price: '60.00' }],
    images: [
      { src: 'https://cdn.shopify.com/s/files/1/1/files/serum.jpg?v=171', width: 2400, height: 2400 },
      { src: 'https://cdn.shopify.com/s/files/1/1/files/serum-hand.jpg?v=172', width: 3000, height: 3000 },
      { src: 'https://cdn.shopify.com/s/files/1/1/files/serum-box.png?v=173', width: 1600, height: 1600 },
    ],
  },
});

describe('a Shopify shop', () => {
  const page = 'https://maisonverte.test/collections/skin/products/glow-serum';
  const json = 'https://maisonverte.test/products/glow-serum.json';

  it('is read from its product data and its page together', async () => {
    const fetch = web({ [page]: shopify, [json]: { body: shopifyJson, type: 'application/json' } });
    const found = await readProductPage(fetch, `${page}?utm_source=x&variant=1#reviews`.replace('?utm_source=x&variant=1#reviews', ''));
    expect(fetch.asked).toEqual([page, json]);
    expect(found).toMatchObject({
      url: 'https://maisonverte.test/products/glow-serum', title: 'Glow Serum', brand: 'Maison Verte', rating: '', reviews: [],
      price: '€29.00 to €45.00 (before: €39.00 to €60.00)', description: 'A light vitamin C serum for tired skin.\n15% vitamin C\nVegan',
    });
    // The largest first, and the copies of serum.jpg in five sizes count as one.
    expect(found.images.map((u) => new URL(u).pathname.split('/').at(-1))).toEqual(['serum-hand.jpg', 'serum.jpg', 'serum-box.png']);
  });

  it('is read from the page when the shop has turned the data off', async () => {
    const found = await readProductPage(web({ [page]: shopify }), page);
    expect(found).toMatchObject({ title: 'Glow Serum', brand: 'Maison Verte', price: '€29.00', description: 'A light vitamin C serum.' });
    expect(found.images).toEqual(['https://maisonverte.test/cdn/shop/files/serum.jpg?v=171']);
  });

  it('is read from the data when it refuses to show the page', async () => {
    const fetch = web({ [page]: { body: 'Forbidden', status: 403 }, [json]: { body: shopifyJson, type: 'application/json' } });
    expect(await readProductPage(fetch, page)).toMatchObject({ title: 'Glow Serum', price: '29.00 to 45.00 (before: 39.00 to 60.00)', text: '' });
  });

  it('keeps what a visitor reads and leaves out menus, buttons, banners and other products', async () => {
    const { text } = await readProductPage(web({ [page]: shopify }), page);
    expect(text).toContain('Vitamin C at 15%, in a bottle made of glass.');
    expect(text.split('\n')[0]).toBe('Glow Serum');
    for (const noise of ['Shop', 'Add to cart', '30 ml', 'Night Cream', 'cookies', 'Imprint', 'Free shipping', 'not visible']) expect(text).not.toContain(noise);
  });
});

describe('JSON-LD', () => {
  it('finds the product in a graph and leaves the others in it alone', async () => {
    const graph = {
      '@context': 'https://schema.org',
      '@graph': [
        { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', item: { '@type': 'Product', name: 'Everything' } }] },
        { '@type': 'Product', name: 'Trail Socks', image: '/socks.jpg', offers: { '@type': 'Offer', price: '9.00', priceCurrency: 'USD' } },
        {
          '@type': ['Product', 'Thing'], '@id': '#product', name: 'Trail Shoe &amp; Laces', description: '<p>Light &amp; <b>grippy</b>.</p>', brand: 'Ridge',
          image: [{ '@type': 'ImageObject', url: '/shoe-small.jpg', width: 400, height: 400 }, { '@type': 'ImageObject', contentUrl: 'https://img.ridge.test/shoe.jpg', width: { value: '2000' }, height: 2000 }],
          offers: { '@type': 'AggregateOffer', lowPrice: '89.00', highPrice: '1,129.50', priceCurrency: 'USD' },
          aggregateRating: { '@type': 'AggregateRating', ratingValue: '4.63', reviewCount: 1284 },
          review: [{ '@type': 'Review', reviewBody: 'Never slipped once.\nBuying again.' }, { '@type': 'Review', description: 'Runs small.' }, { '@type': 'Review', reviewBody: 'Never slipped once. Buying again.' }],
        },
      ],
    };
    const found = await read(`<title>Trail Shoe & Laces | Ridge</title><script type="application/ld+json">${JSON.stringify(graph)}</script><p>x`, 'https://ridge.test/shoe');
    expect(found).toEqual({
      url: 'https://ridge.test/shoe', title: 'Trail Shoe & Laces', description: 'Light & grippy.', brand: 'Ridge', price: '$89.00 to $1,129.50', rating: '4.63 out of 5 (1,284 reviews)',
      images: ['https://img.ridge.test/shoe.jpg', 'https://ridge.test/shoe-small.jpg'], reviews: ['Never slipped once. Buying again.', 'Runs small.'], text: 'x',
    });
  });

  it('reads data that is not quite JSON', async () => {
    const found = await read(`<script type='application/ld+json; charset=utf-8'>
      //<![CDATA[
      [{"@type":"http://schema.org/Product","name":"Tea","description":"Two
      lines","offers":[{"price":"4,50","priceCurrency":"eur"},],}]
      //]]></script>`);
    expect(found).toMatchObject({ title: 'Tea', description: 'Two lines', price: '€4.50' });
  });

  it('takes the price from the variants of a product group', async () => {
    const group = { '@type': 'ProductGroup', name: 'Tee', hasVariant: [{ '@type': 'Product', name: 'Tee S', image: '/s.jpg', offers: { price: 20, priceCurrency: 'GBP' } }, { '@type': 'Product', offers: { priceSpecification: { price: 25, priceCurrency: 'GBP' } } }] };
    expect(await read(`<script type="application/ld+json">${JSON.stringify(group)}</script>`)).toMatchObject({ title: 'Tee', price: '£20.00 to £25.00', images: ['https://shop.test/s.jpg'] });
  });

  it('puts together what a shop and its review app say about the same product', async () => {
    const parts = [{ '@type': 'Product', name: 'Lamp', description: 'Bright.', offers: { price: 40, priceCurrency: 'USD' } }, { '@type': 'Product', name: 'Lamp', aggregateRating: { ratingValue: 9.1, bestRating: 10, ratingCount: '1' } }];
    expect(await read(parts.map((p) => `<script type="application/ld+json">${JSON.stringify(p)}</script>`).join(''))).toMatchObject({ price: '$40.00', rating: '9.1 out of 10 (1 review)' });
  });
});

describe('other sources', () => {
  it('reads microdata', async () => {
    const found = await read(`<body itemscope itemtype="http://schema.org/WebPage"><div itemprop="mainEntity" itemscope itemtype="https://schema.org/Product">
      <h1 itemprop="name">Oak <em>Chair</em></h1><img itemprop="image" src="img/chair.jpg"><div itemprop="brand" itemscope itemtype="https://schema.org/Brand"><meta itemprop="name" content="Holz"></div>
      <div itemprop="description"><p>Solid oak.</p><p>Oiled by hand.</p></div>
      <span itemprop="offers" itemscope itemtype="https://schema.org/Offer"><span itemprop="price" content="1299">1.299,- €</span><meta itemprop="priceCurrency" content="EUR"></span>
      <div itemprop="aggregateRating" itemscope><span itemprop="ratingValue">4,8</span>/<span itemprop="bestRating">5</span> (<span itemprop="reviewCount">31</span>)</div>
      <div itemprop="review" itemscope><p itemprop="reviewBody">My favourite seat.</p></div></div>`, 'https://holz.test/shop/chair');
    expect(found).toMatchObject({ title: 'Oak Chair', brand: 'Holz', description: 'Solid oak. Oiled by hand.', price: '€1,299.00', rating: '4.8 out of 5 (31 reviews)', reviews: ['My favourite seat.'], images: ['https://holz.test/shop/img/chair.jpg'] });
  });

  it('makes do with link previews', async () => {
    const found = await read(`<head><meta name="description" content="Plain"><meta property="og:title" content="Focus App - Quiet"><meta property="og:site_name" content="Quiet">
      <meta property="og:description" content="Get things done."><meta property="og:image" content="/share.png"><meta name="twitter:image" content="https://cdn.quiet.test/tw.png?width=600"></head>`, 'https://quiet.test/');
    expect(found).toEqual({ url: 'https://quiet.test/', title: 'Focus App', description: 'Get things done.', brand: 'Quiet', price: '', images: ['https://quiet.test/share.png', 'https://cdn.quiet.test/tw.png?width=600'], rating: '', reviews: [], text: '' });
  });

  it('falls back to the title, the description and the pictures in the page', async () => {
    const found = await read(`<title>Hand-made soap</title><meta name=description content="Soap &amp; more"><base href="https://static.soap.test/x/">
      <nav><img src="menu.jpg"></nav><p>Hello<img src="logo.png"><img src=data:image/gif;base64,R0 data-src="soap.jpg" width=900><img src="tiny.jpg" width=40><picture><source srcset="a,b/bar.webp 1x, a,b/bar2.webp 2x"><img src="bar.jpg"></picture>`, 'https://soap.test/');
    expect(found).toMatchObject({ title: 'Hand-made soap', description: 'Soap & more', price: '', text: 'Hello' });
    expect(found.images).toEqual(['https://static.soap.test/x/soap.jpg', 'https://static.soap.test/x/a,b/bar.webp', 'https://static.soap.test/x/bar.jpg']);
  });

  it('reads what customers are quoted with on a page that small shops write by hand', async () => {
    const found = await read(`<head><title>Fig candle</title><style>body{color:#343f32;background:#f6f1e6;font-family:Georgia,serif}.buy{background:#b4682a}</style></head><body>
      <h1>Fig</h1><h2>What people say</h2><blockquote>Smells like a cabin.<cite>Priya</cite></blockquote><blockquote><p>“Third order.”</p><footer>— <cite>Tom, Leeds</cite></footer></blockquote><blockquote>Nobody signed this.</blockquote><h2>Good to know</h2><p>Sent in two days.</p>`);
    expect(found.reviews).toEqual(['Smells like a cabin.', '“Third order.”', 'Nobody signed this.']);
    expect(found.reviewers).toEqual({ 'Smells like a cabin.': 'Priya', '“Third order.”': 'Tom, Leeds' });
    expect(found.headings).toEqual(['What people say', 'Good to know']);
    expect(found.look).toEqual({ text: '#343f32', ground: '#f6f1e6', accent: '#b4682a', headingFont: 'Georgia,serif', bodyFont: 'Georgia,serif' });
  });

  it('takes the reviews that are written for search engines before those in the page', async () => {
    const found = await read('<script type="application/ld+json">{"@type":"Product","name":"Mug","review":{"@type":"Review","author":{"@type":"Person","name":"Ann B."},"reviewBody":"Keeps tea hot."}}</script><blockquote>Our motto<cite>The founders</cite></blockquote>');
    expect(found).toMatchObject({ reviews: ['Keeps tea hot.'], reviewers: { 'Keeps tea hot.': 'Ann B.' } });
  });

  it('returns at most twelve pictures and leaves out drawings and thumbnails', async () => {
    const image = [...Array.from({ length: 20 }, (_, i) => ({ url: `/p${i}.jpg`, width: 500 + i })), { url: '/a.svg', width: 9000 }, { url: '/b.jpg', width: 90 }];
    const { images } = await read(`<script type="application/ld+json">${JSON.stringify({ '@type': 'Product', name: 'x', image })}</script>`);
    expect(images).toHaveLength(12);
    expect(images[0]).toBe('https://shop.test/p19.jpg');
  });

  it('reads old encodings', async () => {
    const page = { body: Uint8Array.from([...Buffer.from('<meta http-equiv=content-type content="text/html; charset=windows-1252"><title>'), 0x43, 0x61, 0x66, 0xe9, 0x20, 0x80, 0x35, ...Buffer.from('</title>')]), type: 'text/html' };
    expect((await readProductPage(web({ 'https://old.test/': page }), 'old.test')).title).toBe('Café €5');
  });

  it('cuts long pages at a word', async () => {
    const { text } = await read(`<main>${Array.from({ length: 4000 }, (_, i) => `<p>Line number ${i} of a long page</p>`).join('')}</main>`);
    expect(text.length).toBeLessThanOrEqual(20_000);
    expect(text).toMatch(/ \S+…$|\n\S+…$|\w…$/);
  });
});

describe('hostile pages', () => {
  it('gets something out of broken markup', async () => {
    const found = await read(`<html><nav><title>Mug</title><div class="product"><p>First<p>Second</b></i></nope><script>/* </p> */ document.write("<main>")</script><li>One<li>Two</div`);
    expect(found).toMatchObject({ title: 'Mug', text: 'First\nSecond\nOne\nTwo' });
  });

  it('never passes on addresses that are not web pictures', async () => {
    const image = ['javascript:alert(1)', 'file:///etc/passwd', 'data:image/png;base64,AAAA', '//ok.test/a.jpg', 'http://[', ''];
    const { images } = await read(`<script type="application/ld+json">${JSON.stringify({ '@type': 'Product', name: 'x', image })}</script><img src="javascript:alert(2)">`);
    expect(images).toEqual(['https://ok.test/a.jpg']);
  });

  it('does not trust a canonical address on another site', async () => {
    expect((await read('<title>a</title><link rel=canonical href="https://evil.test/">')).url).toBe('https://shop.test/p/1');
  });

  it('stays quick on pages made to be slow', () => {
    const many = 200_000;
    for (const html of [
      '<div class="newsletter ">'.repeat(many), `${'<b>'.repeat(many)}${'</i></b>'.repeat(many)}`, '<p itemprop=x>'.repeat(many), `<div itemscope itemtype="http://schema.org/Product">${'<div itemprop=review itemscope><p itemprop=reviewBody>x'.repeat(50_000)}`,
      `<img srcset="${'a '.repeat(many)}">`, `<img srcset="${'x'.repeat(2_000_000)} y z">`, '<meta property=og:image content=/a.jpg>'.repeat(many), `<p class="${'cookie-'.repeat(many)}">`,
    ]) {
      const start = performance.now();
      readPage(html);
      expect(performance.now() - start, html.slice(0, 40)).toBeLessThan(5000);
    }
  });
});

describe('pages that cannot be read', () => {
  const failure = (pages: Record<string, string | Answer>, url: string) => readProductPage(web(pages), url).then(() => null, (error: unknown) => error as ServerError);
  it.each([
    [{}, 'https://shop.test/gone', 'not_found', 404],
    [{ 'https://shop.test/a': { body: 'no', status: 403 } }, 'https://shop.test/a', 'unsupported', 422],
    [{ 'https://shop.test/a.jpg': { body: 'x', type: 'image/jpeg' } }, 'https://shop.test/a.jpg', 'unsupported', 415],
    [{ 'https://shop.test/': '<div id=root></div><script src=app.js></script>' }, 'https://shop.test/', 'unsupported', 422],
    [{}, 'two words', 'invalid', 422],
    [{}, 'serum', 'invalid', 422],
  ])('says why (%#)', async (pages, url, code, status) => {
    const error = await failure(pages as Record<string, string | Answer>, url);
    expect(error).toBeInstanceOf(ServerError);
    expect(error).toMatchObject({ code, status });
    expect(error!.hint).toBeTruthy();
  });
});
