/** Which hooks the list shows. */
import type { AdHook } from '@cutroom/core';

export interface Listed {
  fresh: AdHook[];
  rest: AdHook[];
}

/**
 * Whatever came in after somebody had chosen what to look at stands in front, whether it fits that choice or not: it was just asked for, and maybe paid
 * for. `seen` are the hooks there were at that moment, null when nobody has chosen anything yet.
 */
export function listed(hooks: readonly AdHook[], seen: ReadonlySet<string> | null, fits: (hook: AdHook) => boolean): Listed {
  const isFresh = ({ id }: AdHook) => seen !== null && !seen.has(id);
  return { fresh: hooks.filter(isFresh), rest: hooks.filter((h) => !isFresh(h) && fits(h)) };
}
