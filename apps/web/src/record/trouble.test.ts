import { expect, it } from 'vitest';
import { troubleOf } from './trouble';

const said = (kind: Parameters<typeof troubleOf>[0], name: string) => troubleOf(kind, new DOMException('', name));

it('has its own words for every reason a browser gives', () => {
  const names = ['NotAllowedError', 'NotFoundError', 'NotReadableError'];
  const messages = (['camera', 'microphone', 'screen'] as const).flatMap((kind) => names.map((name) => said(kind, name).message));
  expect(new Set(messages).size).toBe(messages.length);
  expect(said('camera', 'NotAllowedError').message).toBe('The browser does not let this page use the camera.');
  expect(said('microphone', 'NotReadableError').message).toBe('The microphone is busy.');
});
it('knows the other name for a device that does not start', () => {
  expect(said('camera', 'AbortError')).toEqual(said('camera', 'NotReadableError'));
});
it('passes on what the browser says when the reason is new', () => {
  expect(troubleOf('camera', new TypeError('Broken cable')).hint).toContain('Broken cable');
  expect(troubleOf('screen', null).hint).toMatch(/Try again/);
});
