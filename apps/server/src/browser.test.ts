import { expect, it } from 'vitest';
import { openOnMac, type Run } from './browser';

const URL = 'http://127.0.0.1:4317';
/** A Mac with these browsers, and what is written down about the one that was chosen. */
async function mac(installed: string[], choice: string | null): Promise<string[]> {
  const asked: string[] = [];
  const run: Run = async (program, args) => {
    if (program.endsWith('plutil')) return choice;
    asked.push(args.join(' '));
    return args[0] !== '-b' || installed.includes(args[1]!) ? '' : null;
  };
  await openOnMac(URL, run, '/Users/me');
  return asked;
}
const choose = (id: string): string => JSON.stringify([{ LSHandlerContentType: 'public.html', LSHandlerRoleAll: 'com.apple.safari' }, { LSHandlerURLScheme: 'https', LSHandlerRoleAll: id }]);

it('opens Chrome, or a relative of it, where Safari would open otherwise', async () => {
  expect(await mac(['com.google.Chrome'], null)).toEqual([`-b com.google.Chrome ${URL}`]);
  expect((await mac(['com.brave.Browser'], choose('org.mozilla.firefox'))).at(-1)).toBe(`-b com.brave.Browser ${URL}`);
});

it('leaves it at the browser somebody chose when the app works in it', async () => {
  expect(await mac(['com.google.Chrome', 'com.microsoft.edgemac'], choose('com.microsoft.edgemac'))).toEqual([URL]);
  expect(await mac(['com.google.Chrome'], choose('com.google.chrome'))).toEqual([URL]);
});

it('opens what there is when none of them is installed, or the choice cannot be read', async () => {
  expect((await mac([], null)).at(-1)).toBe(URL);
  expect((await mac([], '{"not": "a list"}')).at(-1)).toBe(URL);
});
