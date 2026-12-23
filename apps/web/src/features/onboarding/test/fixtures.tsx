import type { ReactElement } from 'react';
import type { Catalog, Me, UpdateMeInput } from '@guild/shared';
import { RequireAuth } from '@/lib/auth.tsx';
import { makeConfig, makeUser, mockApi, ok, renderApp, type MockRoute, type RenderAppOptions } from '@/test/utils.tsx';

/** A small library for tests: three categories, five tracks, one of them not written yet. Never the real content. */
export const CATALOG: Catalog = {
  categories: [
    { id: 'offers-monetization', title: 'Offers & Monetization' },
    { id: 'copy-persuasion', title: 'Copy & Persuasion' },
    { id: 'acquisition', title: 'Lead Generation & Traffic' },
  ],
  tracks: [
    {
      id: 'offers',
      title: 'Irresistible Offers',
      category: 'offers-monetization',
      tagline: 'Build offers people feel foolish refusing.',
      thinkers: ['Alex Hormozi — $100M Offers', 'Dan Kennedy — Magnetic Marketing'],
      lessons: 40,
      minutes: 320,
    },
    {
      id: 'pricing',
      title: 'Pricing Strategy',
      category: 'offers-monetization',
      tagline: 'Charge what the outcome is worth.',
      thinkers: ['Hermann Simon — Confessions of the Pricing Man'],
      lessons: 0,
      minutes: 0,
    },
    {
      id: 'copywriting',
      title: 'Direct-Response Copywriting',
      category: 'copy-persuasion',
      tagline: 'Write words that make people act.',
      thinkers: ['Eugene Schwartz — Breakthrough Advertising', 'Dan Kennedy — The Ultimate Sales Letter'],
      lessons: 35,
      minutes: 300,
    },
    {
      id: 'email-marketing',
      title: 'Email Marketing',
      category: 'copy-persuasion',
      tagline: 'Own the relationship.',
      thinkers: ['Seth Godin — Permission Marketing'],
      lessons: 25,
      minutes: 200,
    },
    {
      id: 'lead-generation',
      title: 'The Lead Generation Engine',
      category: 'acquisition',
      tagline: 'Get strangers to raise their hands.',
      thinkers: ['Alex Hormozi — $100M Leads', 'Claude Hopkins'],
      lessons: 30,
      minutes: 220,
    },
  ],
  totals: { tracks: 5, lessons: 130, minutes: 1040 },
};

/** A stand-in for the member endpoints that merges PATCH /api/me the way the server does. */
export function memberServer(initial: Me = makeUser()) {
  let me = initial;
  const routes: Record<string, MockRoute> = {
    'GET /api/auth/me': () => ok(me),
    'PATCH /api/me': ({ body }) => {
      const input = body as UpdateMeInput;
      me = {
        ...me,
        ...input,
        business: { ...me.business, ...input.business },
        settings: { ...me.settings, ...input.settings },
      } as Me;
      return ok(me);
    },
  };
  return { routes, current: () => me };
}

/** Mocks the API for a signed-in member, with the test catalog and any extra routes. */
export function mockMemberApi(initial: Me = makeUser(), extra: Record<string, MockRoute> = {}) {
  const server = memberServer(initial);
  const fetchMock = mockApi({
    'GET /api/config': ok(makeConfig({ library: { tracks: CATALOG.totals.tracks, lessons: CATALOG.totals.lessons } })),
    'GET /api/catalog': ok(CATALOG),
    ...server.routes,
    ...extra,
  });
  return { fetchMock, server };
}

/** Renders a page that needs a signed-in member, the way the router does (inside RequireAuth). */
export function renderMemberPage(page: ReactElement, options: RenderAppOptions = {}) {
  return renderApp(<RequireAuth>{page}</RequireAuth>, options);
}
