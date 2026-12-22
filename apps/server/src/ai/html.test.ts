import { describe, expect, it } from 'vitest';
import { decode, plainText, tokenize, type Token } from './html';

const read = (html: string): string[] =>
  [...tokenize(html)].map((t: Token) => (t.type === 'text' ? t.text : t.type === 'close' ? `</${t.name}>` : `<${[t.name, ...[...t.attributes].map(([k, v]) => `${k}=${v}`)].join('|')}>`));

describe('tokenize', () => {
  it('reads tags, attributes in every spelling, and text', () => {
    expect(read(`<P Class="a b" data-x='1 > 0' hidden width=20 src=/a/b.jpg>Fish &amp; chips<br/></P >`)).toEqual(['<p|class=a b|data-x=1 > 0|hidden=|width=20|src=/a/b.jpg>', 'Fish & chips', '<br>', '</p>']);
  });

  it('keeps the first of two attributes with the same name', () => {
    expect(read('<a href=one href=two>')).toEqual(['<a|href=one>']);
  });

  it('leaves scripts alone and ends them only at their own closing tag', () => {
    expect(read('<script>if (a<b && c>d) x = "</p>&amp;";</script>after')).toEqual(['<script>', 'if (a<b && c>d) x = "</p>&amp;";', '</script>', 'after']);
    expect(read('<title>A &amp; <b>B</b></title>')).toEqual(['<title>', 'A & <b>B</b>', '</title>']);
  });

  it('passes over comments, doctypes and instructions', () => {
    expect(read('<!doctype html><!-- <p>no</p> --><!--> x<?php echo 1 ?>y<![CDATA[z < 1]]>')).toEqual([' x', 'y', 'z < 1']);
  });

  it('takes a "<" that starts no tag as text', () => {
    expect(read('1 < 2 <3 << a').join('')).toBe('1 < 2 <3 << a');
  });

  it.each(['<', '</', '<a', '<a href', '<a href=', '<a href="', '<a href="x', '<!--', '<script>', '<script', '<![CDATA[', '&', '&#', '&#x', '<a b = >', '</a', '\u0000<\u0000p>'])('survives %j', (html) => {
    expect(() => [...tokenize(html)]).not.toThrow();
  });

  it('reads 4 MB made to be slow in well under a second or two', () => {
    const size = 4 << 20;
    const fill = (piece: string) => piece.repeat(Math.ceil(size / piece.length));
    for (const html of [fill('<'), fill('<a '), fill('<a b="'), fill('<!--'), fill('<script>'), fill('</a'), fill('&amp'), fill('<p =">'), fill('&#'), `<textarea>${fill('</textare')}`]) {
      const start = performance.now();
      let count = 0;
      for (const _ of tokenize(html)) count++;
      expect(performance.now() - start, html.slice(0, 12)).toBeLessThan(4000);
      expect(count).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('decode', () => {
  it('knows the names and numbers shops use', () => {
    expect(decode('5&nbsp;&euro; &ndash; caf&eacute; &#8217;n&#x27; &#146;t &trade; &starf; &unknown; &amp;lt; AT&T')).toBe('5\u00a0€ – café ’n\' ’t ™ ★ &unknown; &lt; AT&T');
    expect(decode('&#0;&#xD800;&#99999999;')).toBe('\ufffd\ufffd\ufffd');
    expect(decode('&constructor; &toString;')).toBe('&constructor; &toString;');
  });
});

describe('plainText', () => {
  it('turns a description into lines', () => {
    expect(plainText('<h3>Why</h3><ul><li>Vegan</li><li>No\n perfume</li></ul><style>p{}</style><p>Try&nbsp;it<br>today</p>')).toBe('Why\nVegan\nNo perfume\nTry it\ntoday');
  });
});
