import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { BRAND, type Catalog, type PublicConfig } from '@guild/shared';
import { api, type ApiError } from './api.ts';
import { setPublicUrl } from './links.ts';
import { queryKeys } from './query.ts';

/**
 * Public platform configuration (GET /api/config): registration mode, enabled features, library size, the
 * community's public address, its support address and which legal documents are published.
 */
export function useConfig(): UseQueryResult<PublicConfig, ApiError> {
  return useQuery<PublicConfig, ApiError>({
    queryKey: queryKeys.config,
    queryFn: async ({ signal }) => {
      const config = await api.get<PublicConfig>('/config', { signal });
      // Links a member copies (shareUrl) are built from the address the operator gave, once it is known.
      setPublicUrl(config.publicUrl);
      return config;
    },
    staleTime: 5 * 60_000,
  });
}

/**
 * Where members write for help: the operator's address, or the built-in one until the configuration has
 * loaded (or when the server is older than this client).
 */
export function useSupportEmail(): string {
  return useConfig().data?.supportEmail || BRAND.supportEmail;
}

/** Light overview of the library (GET /api/catalog): categories, tracks and totals. */
export function useCatalog(): UseQueryResult<Catalog, ApiError> {
  return useQuery<Catalog, ApiError>({
    queryKey: queryKeys.catalog,
    queryFn: ({ signal }) => api.get<Catalog>('/catalog', { signal }),
    staleTime: 10 * 60_000,
  });
}
