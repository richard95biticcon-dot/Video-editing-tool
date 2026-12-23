/**
 * Which addresses the copilot opens without asking. The words of a file, a title or a page may try to make it call somewhere, with something it has read
 * written into the address. So it goes where the person told it to go, and to what was found there, letter by letter. The person is asked about the rest.
 */
import { ApiFailure } from '../../lib/api';
import { getProject } from '../../state/project';
import type { Hands } from './tool';

/** "https://www.shop.com/pan/#reviews" and "shop.com/pan" are one place. */
const plain = (address: string): string => address.trim().replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/#.*$/, '').replace(/\/+$/, '').replace(/^[^/?]+/, (host) => host.toLowerCase());
const siteOf = (address: string): string => plain(address).replace(/[/?].*$/, '');

const NAMED = /(?:https?:\/\/)?(?:[\p{L}\d](?:[\p{L}\d-]*[\p{L}\d])?\.)+\p{L}{2,}(?::\d+)?(?:\/[^\s<>"'“”]*)?/giu;
/** The sites somebody has written down, however short: "look at shop.com" is enough for all of its pages. */
const sitesIn = (text: string): string[] => (text.match(NAMED) ?? []).map(siteOf);

/** What the pages, feeds and searches of this window have led to. */
const led = new Set<string>();
export const ledTo = (addresses: readonly string[]): void => addresses.forEach((address) => led.add(plain(address)));

/** Those of the addresses that nobody has named and nothing has led to. */
export function unnamed(addresses: readonly string[], typed: readonly string[], known: readonly string[] = []): string[] {
  const sites = new Set(typed.flatMap(sitesIn));
  const places = new Set(known.map(plain));
  return [...new Set(addresses)].filter((address) => !sites.has(siteOf(address)) && !places.has(plain(address)) && !led.has(plain(address)));
}

/** Throws when the person does not want one of them opened. An assistant outside of the app has been told to by somebody whose words are not known here, and could open them itself. */
export async function mustBeKnown(addresses: readonly string[], { mayOpen, memory, signal }: Hands): Promise<void> {
  if (!mayOpen) return;
  const strange = unnamed(addresses, memory?.typed() ?? [], [getProject().ad.product.url]);
  if (!strange.length) return;
  const yes = await mayOpen(strange);
  signal.throwIfAborted();
  if (!yes) throw new ApiFailure('refused', 'The person does not want this address opened.', 'Go on without it, or ask them for the right link.', 403);
  ledTo(strange);
}
