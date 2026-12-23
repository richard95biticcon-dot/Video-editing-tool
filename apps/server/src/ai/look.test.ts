import { expect, it } from 'vitest';
import { lookOf } from './look';

it('knows a small shop by its text, its ground, its button and its typeface', () => {
  expect(lookOf('body{font-family:Georgia,serif;color:#343f32;background:#f6f1e6;margin:0}.buy{background:#b4682a;color:#fff}', '#343f32')).toEqual({ text: '#343f32', ground: '#f6f1e6', accent: '#b4682a', headingFont: 'Georgia,serif', bodyFont: 'Georgia,serif' });
});

it('follows the variables of a large shop', () => {
  const css = `/* theme */ :root, .scheme { --base-text: 18, 18, 18; --ground: 255 251 244; --accent: 200, 60, 40; --heading: "Playfair Display", serif; }
    body { color: rgba(var(--base-text), 0.9); background-color: rgb(var(--ground)); font-family: var(--body, 'Inter', sans-serif) }
    @media (min-width: 750px) { h1, .h1 { font-family: var(--heading) } }
    .button:hover { background: #000 } .button--secondary { background: #00ff00 } .button { background-color: rgb(var(--accent)) }`;
  expect(lookOf(css)).toEqual({ text: '#121212', ground: '#fffbf4', accent: '#c83c28', headingFont: '"Playfair Display", serif', bodyFont: '\'Inter\', sans-serif' });
});

it('takes a black button only where nothing has a colour', () => {
  expect(lookOf('body{background:#fff}.btn{background:#111}').accent).toBe('#111111');
  expect(lookOf('body{background:#fff}.btn{background:#111}', '#e4572e').accent).toBe('#e4572e');
  expect(lookOf('.btn{background:transparent}.cta{background:rgba(0,0,0,0)}')).toEqual({});
});

it('is not kept busy by a page that was made for that', () => {
  const started = performance.now();
  for (const piece of ['/*', '{', '}', 'a', 'body{color:var(--a', ':root{--a:var(--a)}body{color:var(--a)}']) lookOf(piece.repeat(200_000 / piece.length));
  expect(performance.now() - started).toBeLessThan(3000);
});
