/** One product page of a small online shop, to try reading a product without the internet. */

const PRODUCT = {
  title: 'Halden Steel Pan 26 cm',
  description: 'A pan of blue steel that weighs half as much as cast iron. No coating, so nothing can wear off. It gets better with every egg.',
  reviews: [
    ['Marta K.', 5, 'Eggs slide after a week of cooking. I gave my old non-stick pans away.'],
    ['Jonas P.', 4, 'Needs a little care in the first days. After that it is the only pan I use.'],
    ['Aisha R.', 5, 'Light enough to toss vegetables with one hand.'],
  ] as const,
};

/** `picture` gives the address of a photo that shows these words. */
export function productPage(address: string, picture: (words: string) => string): string {
  const { title, description, reviews } = PRODUCT;
  const images = ['front', 'in use', 'handle', 'in its box'].map((view) => picture(`${title}, ${view}`));
  const product = {
    '@context': 'https://schema.org', '@type': 'Product', name: title, description, image: images, brand: { '@type': 'Brand', name: 'Halden' }, offers: { '@type': 'Offer', price: '89.00', priceCurrency: 'EUR', url: address },
    aggregateRating: { '@type': 'AggregateRating', ratingValue: 4.7, reviewCount: 312 }, review: reviews.map(([name, ratingValue, reviewBody]) => ({ '@type': 'Review', author: { '@type': 'Person', name }, reviewRating: { ratingValue }, reviewBody })),
  };
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title} | Halden</title><meta property="og:image" content="${images[0]}">
<script type="application/ld+json">${JSON.stringify(product)}</script></head>
<body><nav><a href="/">Home</a> <a href="/shop">Shop</a></nav><main><h1>${title}</h1>${images.map((src) => `<img src="${src}" width="600" height="600" alt="">`).join('')}
<p>${description}</p><h2>Why cooks switch</h2><ul><li>980 grams, with a handle that stays cool</li><li>Works on gas, induction and an open fire</li><li>Made in Norway, repaired for free for 25 years</li></ul>
<h2>Shipping</h2><p>Free above 50 euros. 60 days to send it back, also when it has been used.</p></main><footer>© Halden</footer></body></html>`;
}
