/** Where the new ads lead. The ad they are copied from may be for another product, or for another shop. */

function parsed(text: string): URL | null {
  try {
    return text.trim() ? new URL(/^https?:\/\//i.test(text.trim()) ? text.trim() : `https://${text.trim()}`) : null;
  } catch {
    return null;
  }
}
const siteOf = (url: URL): string => url.hostname.replace(/^www\./, '');
/** Without what stands behind the "?": that only counts visits. */
const pageOf = (url: URL): string => siteOf(url) + url.pathname.replace(/\/+$/, '');

/** As an account wants it: "brisk.example" is the name of a website and no address yet. */
export const asAddress = (text: string): string => (/^https?:\/\//i.test(text.trim()) ? text.trim() : parsed(text)?.href ?? '');

export interface Elsewhere {
  /** Where the copied ad leads, and where the new ones should. */
  from: string;
  to: string;
  /** The right address, with the tags that count visits. */
  link: string;
}

/** When the ad that is copied leads to something else than what the new ones are for. Null when it is right, and when nothing is known to compare it with. */
export function elsewhere(copied: string, { product, website }: { product: string; website: string }): Elsewhere | null {
  const [old, right] = [parsed(copied), parsed(product || website)];
  if (!old || !right) return null;
  // When only the website is known, the old ad may well lead to the right page of it.
  if (product ? pageOf(old) === pageOf(right) : `.${siteOf(old)}`.endsWith(`.${siteOf(right)}`)) return null;
  for (const [name, value] of old.searchParams) if (/^utm_/i.test(name) && !right.searchParams.has(name)) right.searchParams.append(name, value);
  return { from: pageOf(old), to: pageOf(right), link: right.href };
}

/** What a cell says when the address changes from `was` to `now`: one that only names the website, as it stands below a picture, names the new one. */
export function renamed(cell: string, was: string, now: string): string | null {
  const [said, old, right] = [cell, was, now].map(parsed);
  return said && old && right && pageOf(said) === siteOf(old) && siteOf(old) !== siteOf(right) ? siteOf(right) : null;
}
