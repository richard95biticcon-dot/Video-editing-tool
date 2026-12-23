import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import type { Catalog, PublicConfig } from '@guild/shared';
import { api, type ApiError } from './api.ts';
import { queryKeys } from './query.ts';

/** Public platform configuration (GET /api/config): registration mode, enabled features, library size. */
export function useConfig(): UseQueryResult<PublicConfig, ApiError> {
  return useQuery<PublicConfig, ApiError>({
    queryKey: queryKeys.config,
    queryFn: ({ signal }) => api.get<PublicConfig>('/config', { signal }),
    staleTime: 5 * 60_000,
  });
}

/** Light overview of the library (GET /api/catalog): categories, tracks and totals. */
export function useCatalog(): UseQueryResult<Catalog, ApiError> {
  return useQuery<Catalog, ApiError>({
    queryKey: queryKeys.catalog,
    queryFn: ({ signal }) => api.get<Catalog>('/catalog', { signal }),
    staleTime: 10 * 60_000,
  });
}
