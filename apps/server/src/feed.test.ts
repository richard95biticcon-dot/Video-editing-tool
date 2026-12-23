import { describe, expect, it } from 'vitest';
import { feedsOn, isFeed, readFeed, xmlText } from './feed';

const BASE = 'https://feeds.example.com/show/feed.xml';
const read = (text: string) => readFeed(text, BASE);
const rss = (items: string, head = '<title>The Halden Hour</title>') => `<?xml version="1.0" encoding="UTF-8"?>\n<!-- made by hand -->\n<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"><channel>${head}${items}</channel></rss>`;
const item = (inside: string) => `<item>${inside}</item>`;
const file = (address = 'https://cdn.example.com/1.mp3', more = 'type="audio/mpeg" length="1234567"') => `<enclosure url="${address}" ${more}/>`;
const only = (inside: string) => read(rss(item(inside))).episodes[0];

describe('a feed', () => {
  it('is told from a page', () => {
    for (const yes of [rss(''), '\ufeff<rss>', '<feed xmlns="http://www.w3.org/2005/Atom">', '<?xml version="1.0"?><?xml-stylesheet href="a.xsl"?><!DOCTYPE rss><rdf:RDF>']) expect(isFeed(yes), yes).toBe(true);
    for (const no of ['', 'rss', '<!doctype html><html><rss>', '<svg><title>rss</title></svg>', '<opml><rss>']) expect(isFeed(no), no).toBe(false);
  });

  it('is read in the letters it is written in', () => {
    const russian = Buffer.concat([Buffer.from('<?xml version="1.0" encoding="windows-1251"?><rss><title>'), Buffer.from([0xcf, 0xf0, 0xe8, 0xe2, 0xe5, 0xf2]), Buffer.from('</title></rss>')]);
    expect(xmlText(russian)).toContain('Привет');
    expect(xmlText(Buffer.from('<?xml version="1.0" encoding="no-such"?>Grüße'))).toContain('Grüße');
    expect(xmlText(Buffer.from('\ufeff<rss>Grüße', 'utf16le'))).toContain('Grüße');
    expect(xmlText(Buffer.from('<rss>Gr\xfc\xdfe', 'latin1'))).toContain('Grüße');
  });
});

describe('the episodes of a podcast', () => {
  it('come with what is known about them', () => {
    expect(read(rss(item(`<title>One</title><pubDate>Tue, 01 Dec 2026 06:00:00 +0100</pubDate>${file()}<itunes:duration>1:02:03</itunes:duration>`)))).toEqual({
      title: 'The Halden Hour',
      episodes: [{ title: 'One', url: 'https://cdn.example.com/1.mp3', at: Date.UTC(2026, 11, 1, 5), seconds: 3723, sizeBytes: 1234567 }],
    });
    expect(only(file('https://cdn.example.com/1.mp3', 'type="audio/mpeg" length="0"'))).toEqual({ title: 'Episode without a title', url: 'https://cdn.example.com/1.mp3' });
  });

  it.each([['3723', 3723], ['62:03', 3723], ['01:02:03', 3723], [' 45.6 ', 46], ['0', undefined], ['about an hour', undefined], ['1:2:3:4', undefined], ['', undefined]])('that say they last "%s"', (said, seconds) => expect(only(`${file()}<itunes:duration>${said}</itunes:duration>`)!.seconds).toBe(seconds));

  it.each([
    ['<![CDATA[Pans & <b>pots</b>]]>', 'Pans & pots'], ['Pans &amp;amp; pots', 'Pans & pots'], ['&lt;i&gt;Pans&lt;/i&gt; &#38; pots', 'Pans & pots'], ['  Pans\n   and\tpots ', 'Pans and pots'], ['I &lt;3 pans', 'I <3 pans'],
    ['x'.repeat(400), `${'x'.repeat(299)}…`],
  ])('have a plain title for %s', (written, title) => expect(only(`<title>${written}</title>${file()}`)!.title).toBe(title));

  it('are listed with the newest first, unless a date is missing', () => {
    const on = (day: number, date = `<pubDate>${new Date(Date.UTC(2026, 10, day)).toUTCString()}</pubDate>`) => item(`<title>${day}</title>${date}${file(`https://cdn.example.com/${day}.mp3`)}`);
    const order = (...items: string[]) => read(rss(items.join(''))).episodes.map((e) => e.title);
    expect(order(on(1), on(3), on(2))).toEqual(['3', '2', '1']);
    expect(order(on(1), on(3, ''), on(2))).toEqual(['1', '3', '2']);
    expect(order(on(1), on(1), on(2))).toEqual(['2', '1']);
  });

  it('are recordings only, at addresses that can be asked', () => {
    expect(only(file('/a/1.mp3'))!.url).toBe('https://feeds.example.com/a/1.mp3');
    expect(only(file('//cdn.example.com/1.mp3?a=1&amp;b=2'))!.url).toBe('https://cdn.example.com/1.mp3?a=1&b=2');
    expect(only(file('https://cdn.example.com/1.M4A?x', ''))!.url).toBe('https://cdn.example.com/1.M4A?x');
    expect(only(file('https://cdn.example.com/1.mp4', 'type="application/octet-stream"'))).toBeDefined();
    expect(only(`${file('https://cdn.example.com/cover.jpg', 'type="image/jpeg"')}${file()}`)!.url).toBe('https://cdn.example.com/1.mp3');
    for (const no of [file('file:///etc/passwd'), file('javascript:alert(1)'), file('https://'), file(''), file('https://cdn.example.com/1.pdf', ''), file('https://cdn.example.com/1.mp3', 'type="image/png"'), file(`https://cdn.example.com/${'a'.repeat(5000)}.mp3`), '<link>https://example.com/1.mp3</link>']) expect(only(no), no).toBeUndefined();
  });

  it('are found in the other ways of writing a feed', () => {
    const atom = '<feed xmlns="http://www.w3.org/2005/Atom"><title type="text">Pans</title><entry><title type="html">&lt;b&gt;One&lt;/b&gt;</title><link rel="alternate" href="https://example.com/1"/><link rel="enclosure" type="audio/mpeg" length="50000" href="https://cdn.example.com/1.mp3"/><published>2026-12-01T05:00:00Z</published></entry></feed>';
    expect(read(atom)).toEqual({ title: 'Pans', episodes: [{ title: 'One', url: 'https://cdn.example.com/1.mp3', at: Date.UTC(2026, 11, 1, 5), sizeBytes: 50000 }] });
    expect(only('<itunes:title>Two</itunes:title><media:group><media:content url="https://cdn.example.com/2.mp4" type="video/mp4" duration="90" fileSize="90000"/></media:group>')).toEqual({ title: 'Two', url: 'https://cdn.example.com/2.mp4', seconds: 90, sizeBytes: 90000 });
    expect(read(`<rdf:RDF><channel><title>Old</title></channel>${item(`<title>One</title>${file()}`)}</rdf:RDF>`)).toMatchObject({ title: 'Old', episodes: [{ title: 'One' }] });
  });

  it('do not take the name of a picture for that of the show', () => {
    expect(read(rss(item(file()), '<image><url>a.jpg</url><title>Cover</title></image><itunes:image href="b.jpg"/><title><![CDATA[The Halden Hour]]></title>')).title).toBe('The Halden Hour');
    expect(read(rss(item(file()), '')).title).toBe('feeds.example.com');
  });
});

it('is found on the web page of its podcast', () => {
  const page = `<!doctype html><html><head><title>Show</title><script>var a = '<link rel="alternate" type="application/rss+xml" href="/script">';</script>
    <!-- <link rel="alternate" type="application/rss+xml" href="/old"> --><link rel="stylesheet" type="text/css" href="/a.css"><link rel="alternate" hreflang="de" href="/de">
    <link rel="alternate" type="application/json+oembed" href="/oembed"><link type="application/rss+xml" rel="alternate" title="Show" href="/feed?a=1&amp;b=2"><link rel=ALTERNATE type="application/atom+xml; charset=utf-8" href='//cdn.example.com/atom'>
    <link rel="alternate" type="application/rss+xml" href=""><link rel="alternate" type="application/rss+xml" href="http://[bad"><link rel="alternate" type="application/rss+xml" href="/feed?a=1&amp;b=2"></head>`;
  expect(feedsOn(page, 'https://show.example.com/about')).toEqual(['https://show.example.com/feed?a=1&b=2', 'https://cdn.example.com/atom']);
  const many = Array.from({ length: 9 }, (_, i) => `<link rel="alternate" type="application/rss+xml" href="/${i}">`).join('');
  expect(feedsOn(many, 'https://example.com')).toHaveLength(4);
});

describe('a feed from a stranger', () => {
  it('that is broken gives what can be read', () => {
    const whole = rss(item(`<title>One</title>${file('https://cdn.example.com/1.mp3')}`) + item(`<title>Two</title>${file('https://cdn.example.com/2.mp3')}`));
    for (let length = 0; length <= whole.length; length += 3) expect(read(whole.slice(0, length)).episodes.length).toBeLessThanOrEqual(2);
    expect(read(whole.replaceAll('</item>', '')).episodes.map((e) => e.title)).toEqual(['One', 'Two']);
    expect(read(rss(item(`<title>One</title>${file()}<description><![CDATA[never closed`))).episodes).toHaveLength(1);
  });

  it('cannot make anything grow, or read a file of this computer', () => {
    const bomb = `<?xml version="1.0"?><!DOCTYPE rss [<!ENTITY a "${'ha'.repeat(50)}"><!ENTITY b "${'&a;'.repeat(50)}"><!ENTITY c SYSTEM "file:///etc/passwd">]><rss><channel><title>&b;&c;</title>${item(`<title>&b; &c;</title>${file()}`)}</channel></rss>`;
    expect(read(bomb).episodes).toEqual([{ title: '&b; &c;', url: 'https://cdn.example.com/1.mp3', sizeBytes: 1234567 }]);
  });

  it('with more episodes than a list can hold keeps the newest', () => {
    const many = Array.from({ length: 6000 }, (_, i) => item(`<title>${i}</title><pubDate>${new Date(1.6e12 + i * 864e5).toUTCString()}</pubDate>${file(`https://cdn.example.com/${i}.mp3`)}`)).join('');
    const { episodes } = read(rss(many));
    expect([episodes.length, episodes[0]!.title, episodes.at(-1)!.title]).toEqual([5000, '5999', '1000']);
  });
});
