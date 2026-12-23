/**
 * Links that leave the app.
 *
 * Inside the desktop and mobile shells the page's own origin is an internal address
 * (app://guild, capacitor://localhost) that means nothing to anyone else, so a "copy link"
 * must be built from the community's public address instead.
 */

let publicUrl: string | null = null;

/** Called once the public configuration has loaded (PublicConfig.publicUrl). */
export function setPublicUrl(url: string | null | undefined): void {
  publicUrl = url ? url.replace(/\/+$/, '') : null;
}

/**
 * An absolute link a member can paste elsewhere: the community's public address when the operator
 * has set one, otherwise the current origin when it is http(s), otherwise the path alone.
 */
export function shareUrl(path: string): string {
  const clean = path.startsWith('/') ? path : `/${path}`;
  if (publicUrl) return `${publicUrl}${clean}`;
  if (typeof window !== 'undefined' && /^https?:$/.test(window.location.protocol)) {
    return `${window.location.origin}${clean}`;
  }
  return clean;
}
