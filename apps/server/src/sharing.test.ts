import { describe, expect, it } from 'vitest';
import { ServerError } from './contracts';
import { fileLink, openLink } from './sharing';

const ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz-_01234';

describe('the address of the file behind a sharing link', () => {
  it.each([
    ['a file on Google Drive', `https://drive.google.com/file/d/${ID}/view?usp=sharing`, `https://drive.google.com/uc?export=download&id=${ID}`],
    ['one seen with a second account', `https://drive.google.com/file/u/1/d/${ID}/edit`, `https://drive.google.com/uc?export=download&id=${ID}`],
    ['one of a company', `https://drive.google.com/a/example.com/file/d/${ID}/preview`, `https://drive.google.com/uc?export=download&id=${ID}`],
    ['an older one', ` https://drive.google.com/open?id=${ID}&usp=drive_copy `, `https://drive.google.com/uc?export=download&id=${ID}`],
    ['one that needs its key', `https://drive.google.com/file/d/${ID}/view?usp=sharing&resourcekey=0-aB_c`, `https://drive.google.com/uc?export=download&id=${ID}&resourcekey=0-aB_c`],
    ['a file on Dropbox', 'https://www.dropbox.com/scl/fi/ab12/shoot%20day.mp4?rlkey=k3y&st=x1&dl=0', 'https://www.dropbox.com/scl/fi/ab12/shoot%20day.mp4?rlkey=k3y&st=x1&dl=1'],
    ['an older one there', 'https://dropbox.com/s/ab12/clip.mov', 'https://dropbox.com/s/ab12/clip.mov?dl=1'],
    ['one that asks to be shown', 'https://www.dropbox.com/s/ab12/clip.mov?raw=1', 'https://www.dropbox.com/s/ab12/clip.mov?dl=1'],
    // The example of Microsoft's own description, in letters that fit into an address.
    ['a file on OneDrive', 'https://1drv.ms/v/s!AiB_x?e=Q1', `https://api.onedrive.com/v1.0/shares/u!${btoa('https://1drv.ms/v/s!AiB_x?e=Q1').replace(/=+$/, '').replaceAll('/', '_').replaceAll('+', '-')}/root/content`],
    ['a podcast on Apple Podcasts', 'https://podcasts.apple.com/de/podcast/der-tag/id1200361736?i=1000600000000&l=en', 'https://itunes.apple.com/lookup?id=1200361736'],
    ['the button of a podcast', 'pcast://feeds.example.com/show.xml', 'https://feeds.example.com/show.xml'],
  ])('is found for %s', (_, typed, address) => expect(fileLink(typed).url).toBe(address));

  it.each([
    'https://example.com/clip.mp4', 'https://cdn.example.com/a/b?x=1#t=3', 'https://dl.dropboxusercontent.com/s/ab12/clip.mov', `https://drive.usercontent.google.com/download?id=${ID}&export=download&confirm=t`,
    'https://player.vimeo.com/external/123.hd.mp4?s=abc', 'https://feeds.soundcloud.com/users/soundcloud:users:1/sounds.rss', 'https://anchor.fm/s/ab12/podcast/rss', `https://drive.google.com/thumbnail?id=${ID}`,
    // Not the services they look like.
    `https://drive.google.com.example.com/file/d/${ID}/view`, 'https://notdropbox.com/s/ab12/clip.mov', 'https://example.com/?from=https://youtu.be/abc', 'https://notyoutube.com/watch?v=1', 'https://netflix.com/x.com/a',
    'file:///etc/passwd', 'nothing',
  ])('is %s itself when it is one', (address) => expect(fileLink(address).url).toBe(address));

  it('stays the same when it is asked for twice', () => {
    for (const typed of [`https://drive.google.com/file/d/${ID}/view`, 'https://www.dropbox.com/scl/fi/ab12/a.mp4?rlkey=k&dl=0']) expect(fileLink(fileLink(typed).url)).toEqual(fileLink(typed));
  });
});

describe('a link without a file behind it', () => {
  const refusal = (typed: string): ServerError => {
    try {
      return new ServerError('none', JSON.stringify(fileLink(typed)));
    } catch (error) {
      return error as ServerError;
    }
  };

  it.each([
    [`https://drive.google.com/drive/folders/${ID}?usp=sharing`, /folder on Google Drive/, /each file/],
    [`https://drive.google.com/drive/u/1/folders/${ID}`, /folder on Google Drive/, /unpack/],
    ['https://www.dropbox.com/scl/fo/ab12/h4sh?rlkey=k&dl=0', /folder on Dropbox/, /each file/],
    ['https://www.dropbox.com/sh/ab12/AAA?dl=0', /folder on Dropbox/, /each file/],
    ['https://1drv.ms/f/s!AiB', /folder on OneDrive/, /each file/],
    ['https://contoso-my.sharepoint.com/:f:/g/personal/a_b/Exyz?e=1', /folder on SharePoint/, /Download it/],
    ['https://drive.google.com/drive/my-drive', /your own Google Drive/, /Copy link/],
    ['https://drive.google.com/', /your own Google Drive/, /Copy link/],
    ['https://www.dropbox.com/home/Shoot?preview=a.mp4', /your own Dropbox/, /Copy link/],
    ['https://onedrive.live.com/', /your own OneDrive/, /Copy link/],
    [`https://docs.google.com/presentation/d/${ID}/edit`, /document of Google/, /Download/],
    ['https://photos.app.goo.gl/AbCd', /Google Photos shows a page/, /drop it here/],
    ['https://photos.google.com/share/AF1?key=x', /Google Photos shows a page/, /drop it here/],
    ['https://contoso.sharepoint.com/:v:/s/team/Exyz', /SharePoint shows a page/, /drop it here/],
    ['https://we.tl/t-Ab12', /WeTransfer shows a page/, /drop it here/],
    ['https://www.youtube.com/watch?v=abc', /YouTube does not let/, /YouTube Studio.*ask its maker/],
    ['https://youtu.be/abc?t=4', /YouTube does not let/, /YouTube Studio/],
    ['https://m.youtube.com/shorts/abc', /YouTube does not let/, /YouTube Studio/],
    ['https://www.tiktok.com/@a/video/1', /TikTok does not let/, /ask its maker/],
    ['https://www.instagram.com/reel/abc/', /Instagram does not let/, /ask its maker/],
    ['https://x.com/a/status/1', /X does not let/, /ask its maker/],
    ['https://vimeo.com/123', /Vimeo does not let/, /download button/],
    ['https://open.spotify.com/episode/1', /Spotify does not let/, /feed \(RSS\)/],
  ])('%s says what it is and what to do', (typed, message, hint) => {
    const { code, message: said, hint: advice } = refusal(typed);
    expect([code, said]).toEqual(['unsupported', expect.stringMatching(message)]);
    expect(advice).toMatch(hint);
  });
});

describe('following a link', () => {
  type Answer = { type?: string; body?: string; to?: string } | ServerError;
  /** A web of a few addresses. Everything else does not exist. */
  const web = (pages: Record<string, Answer>) => {
    const asked: string[] = [];
    const request = async (url: string) => {
      asked.push(url);
      const answer = pages[url] ?? new ServerError('not_found', 'There is no file at that address.');
      if (answer instanceof ServerError) throw answer;
      const bytes = Buffer.from(answer.body ?? 'film');
      return { url: answer.to ?? url, status: 200, headers: new Headers(answer.type ? { 'content-type': answer.type } : {}), body: (async function* () { yield bytes; })(), bytes: async () => bytes };
    };
    return { asked, open: (typed: string) => openLink(typed, request) };
  };
  const drive = `https://drive.google.com/uc?export=download&id=${ID}`;
  const page = `https://drive.google.com/file/d/${ID}/view`;
  const html = 'text/html; charset=utf-8';
  const rss = '<?xml version="1.0"?><rss><channel><title>The Halden Hour</title><item><title>One</title><enclosure url="/1.mp3" type="audio/mpeg"/></item></channel></rss>';

  it('gives the file, and the address that keeps', async () => {
    const { asked, open } = web({ [drive]: { type: 'video/mp4', to: 'https://drive.usercontent.google.com/download?id=1&soon=gone' } });
    const found = await open(page);
    expect(found).toMatchObject({ url: drive, type: 'video/mp4', file: { url: expect.stringContaining('usercontent') } });
    expect(asked).toEqual([drive]);
  });

  it('says why Google sent a page', async () => {
    await expect(web({ [drive]: { type: html, to: 'https://accounts.google.com/v3/signin/identifier?x=1', body: '<html>Sign in' } }).open(page)).rejects.toThrow('This file on Google Drive is not shared with everybody.');
    const large = '<html lang="de"><form id="download-form" action="https://drive.usercontent.google.com/download" method="get"><input type="hidden" name="confirm" value="t"></form>';
    await expect(web({ [drive]: { type: html, to: 'https://drive.usercontent.google.com/download?id=1', body: large } }).open(page)).rejects.toMatchObject({ message: expect.stringMatching(/this large/), hint: expect.stringMatching(/Download anyway/) });
    await expect(web({ [drive]: { type: html, body: '<title>Google Drive - Quota exceeded</title>' } }).open(page)).rejects.toThrow(/too many people/);
    await expect(web({ [drive]: { type: html, body: '<html>' } }).open(page)).rejects.toThrow(/may not be shared/);
    await expect(web({}).open(page)).rejects.toMatchObject({ code: 'not_found' });
  });

  it('says so when Dropbox or OneDrive keep a file back', async () => {
    await expect(web({ 'https://www.dropbox.com/s/ab12/a.mp4?dl=1': { type: html, to: 'https://www.dropbox.com/login' } }).open('https://www.dropbox.com/s/ab12/a.mp4?dl=0')).rejects.toThrow(/password or a sign-in/);
    const refused = web({ [fileLink('https://1drv.ms/v/s!AiB').url]: new ServerError('unsupported', 'The other site refused the download (401).') });
    await expect(refused.open('https://1drv.ms/v/s!AiB')).rejects.toMatchObject({ message: 'OneDrive did not give this file out.', hint: expect.stringMatching(/in your browser/) });
    const busy = web({ [fileLink('https://1drv.ms/v/s!AiB').url]: new ServerError('busy', 'Later.') });
    await expect(busy.open('https://1drv.ms/v/s!AiB')).rejects.toThrow('Later.');
  });

  it('goes on from a short link to what it stands for', async () => {
    const { asked, open } = web({ 'https://sho.rt/1': { type: html, to: page }, [drive]: { type: 'video/mp4' }, 'https://sho.rt/2': { type: html, to: 'https://www.youtube.com/watch?v=abc' }, 'https://sho.rt/3': { type: html, to: 'https://example.com/' } });
    expect(await open('https://sho.rt/1')).toMatchObject({ url: drive });
    expect(asked).toEqual(['https://sho.rt/1', drive]);
    await expect(open('https://sho.rt/2')).rejects.toThrow(/YouTube/);
    await expect(open('https://sho.rt/3')).rejects.toThrow('That address is a web page, not a media file.');
  });

  it('lists the episodes of a podcast, whatever its feed is sent as', async () => {
    const feed = { feed: { title: 'The Halden Hour', episodes: [{ title: 'One', url: 'https://example.com/1.mp3' }] } };
    for (const type of ['application/rss+xml', 'text/xml', html]) expect(await web({ 'https://example.com/show': { type, body: rss } }).open('https://example.com/show')).toEqual(feed);
    for (const address of ['https://example.com/show.rss', 'https://example.com/podcast/feed/']) expect(await web({ [address]: { type: 'text/plain', body: rss.replace('"/1.mp3"', '"https://example.com/1.mp3"') } }).open(address)).toEqual(feed);
    await expect(web({ 'https://example.com/feed': { type: 'text/xml', body: '<rss><channel><title>My blog</title><item><title>Hi</title></item></channel></rss>' } }).open('https://example.com/feed')).rejects.toMatchObject({ message: 'The feed "My blog" has no recordings in it.' });
  });

  it('finds the podcast a page is about, and leaves blogs alone', async () => {
    const head = (...feeds: string[]) => ({ type: html, body: `<!doctype html><html><head>${feeds.map((href) => `<link rel="alternate" type="application/rss+xml" href="${href}">`).join('')}</head><body>Hi` });
    const blog = { type: 'text/xml', body: '<rss><channel><title>Articles</title><item><title>Hi</title></item></channel></rss>' };
    const { asked, open } = web({ 'https://example.com/show': head('/blog', '/gone', '/feed/podcast'), 'https://example.com/blog': blog, 'https://example.com/feed/podcast': { type: 'text/xml', body: rss } });
    expect(await open('https://example.com/show')).toMatchObject({ feed: { title: 'The Halden Hour' } });
    expect(asked).toEqual(['https://example.com/show', 'https://example.com/blog', 'https://example.com/gone', 'https://example.com/feed/podcast']);
    await expect(web({ 'https://example.com/post': head('/blog'), 'https://example.com/blog': blog }).open('https://example.com/post')).rejects.toThrow('That address is a web page, not a media file.');
    // What was asked for stays what is talked about: a file on Drive, not the news of Google.
    await expect(web({ [drive]: head('https://example.com/feed/podcast'), 'https://example.com/feed/podcast': { type: 'text/xml', body: rss } }).open(page)).rejects.toThrow(/may not be shared/);
  });

  it('finds the feed of a podcast through the register of Apple', async () => {
    const [entry, address] = ['https://itunes.apple.com/lookup?id=42', 'https://feeds.example.com/show'];
    const typed = 'https://podcasts.apple.com/us/podcast/the-halden-hour/id42';
    const answer = (body: object) => ({ type: 'text/javascript; charset=utf-8', body: JSON.stringify(body) });
    const { asked, open } = web({ [entry]: answer({ resultCount: 1, results: [{ kind: 'podcast', feedUrl: address }] }), [address]: { type: 'text/xml', body: rss } });
    expect(await open(typed)).toMatchObject({ feed: { title: 'The Halden Hour' } });
    expect(asked).toEqual([entry, address]);
    for (const nothing of [answer({ resultCount: 0, results: [] }), { type: 'text/javascript', body: '<oops' }, answer({ results: 7 })]) await expect(web({ [entry]: nothing }).open(typed)).rejects.toThrow(/where the feed of this podcast is/);
  });

  it('does not go round in circles, and does not read for ever', async () => {
    const [entry, typed] = ['https://itunes.apple.com/lookup?id=42', 'https://podcasts.apple.com/us/podcast/x/id42'];
    const { asked, open } = web({ [entry]: { type: 'application/json', body: JSON.stringify({ results: [{ feedUrl: 'https://sho.rt/round' }] }) }, 'https://sho.rt/round': { type: html, to: typed } });
    await expect(open(typed)).rejects.toMatchObject({ code: 'unsupported' });
    expect(asked.length).toBeLessThanOrEqual(4);
    let sent = 0;
    let closed = false;
    const endless = (async function* () {
      try {
        for (;;) yield (sent++, Buffer.alloc(1 << 20, 32));
      } finally {
        closed = true;
      }
    })();
    await expect(openLink('https://example.com/feed', async (url) => ({ url, status: 200, headers: new Headers({ 'content-type': 'text/xml' }), body: endless, bytes: async () => new Uint8Array() }))).rejects.toThrow(/too large/);
    expect([sent, closed]).toEqual([25, true]);
  });
});
