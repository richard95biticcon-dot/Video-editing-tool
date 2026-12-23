import { useEffect } from 'react';
import { BRAND } from '@guild/shared';

/**
 * Document titles. A route declares a static title in its `handle` ({ title: 'Leaderboard' });
 * a page whose title depends on data calls useDocumentTitle(lesson?.title), which wins while mounted.
 * The tab reads "<page> · <product name>".
 */

let routeTitle: string | null = null;
const pageTitles: Array<{ id: symbol; title: string }> = [];

function apply(): void {
  if (typeof document === 'undefined') return;
  const title = pageTitles.at(-1)?.title ?? routeTitle;
  document.title = title ? `${title} · ${BRAND.name}` : `${BRAND.name} · ${BRAND.tagline}`;
}

/** Used by the shell: the title declared by the deepest matched route. */
export function setRouteTitle(title: string | null): void {
  routeTitle = title;
  apply();
}

/** Sets the document title while the calling component is mounted. Pass undefined while data loads. */
export function useDocumentTitle(title: string | null | undefined): void {
  useEffect(() => {
    if (!title) return;
    const entry = { id: Symbol('title'), title };
    pageTitles.push(entry);
    apply();
    return () => {
      const index = pageTitles.indexOf(entry);
      if (index !== -1) pageTitles.splice(index, 1);
      apply();
    };
  }, [title]);
}
