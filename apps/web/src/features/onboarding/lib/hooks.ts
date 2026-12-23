import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BRAND, type PublicUser } from '@guild/shared';
import { api, isApiError } from '@/lib/api.ts';
import { useConfig } from '@/lib/config.ts';
import { validateAvatarUrl, validateHandle } from './validation.ts';

/** The value, once it has stopped changing for `delayMs`. */
export function useDebounced<T>(value: T, delayMs: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return settled;
}

/** Where members write for help: the address the operator set, or the one in BRAND until the configuration has loaded. */
export function useSupportEmail(): string {
  return useConfig().data?.supportEmail || BRAND.supportEmail;
}

export type HandleAvailability = 'idle' | 'checking' | 'available' | 'taken' | 'unknown';

/**
 * Whether a handle is free, checked as the member types (after a short pause) with the core's
 * GET /api/users/:handle: a member who answers is "taken", a 404 is "available".
 * Handles the server reserves also answer 404; saving reports those next to the field.
 */
export function useHandleAvailability(handle: string, me: Pick<PublicUser, 'id' | 'handle'>): HandleAvailability {
  const settled = useDebounced(handle, 350);
  const checkable = handle !== me.handle && validateHandle(handle) === null;

  const query = useQuery<'available' | 'taken'>({
    queryKey: ['onboarding', 'handle', settled],
    enabled: checkable && settled === handle,
    staleTime: 15_000,
    gcTime: 60_000,
    retry: false,
    queryFn: async ({ signal }) => {
      try {
        const found = await api.get<PublicUser>(`/users/${encodeURIComponent(settled)}`, { signal });
        return found.id === me.id ? 'available' : 'taken';
      } catch (error) {
        if (isApiError(error, 'not_found')) return 'available';
        throw error;
      }
    },
  });

  if (!checkable) return 'idle';
  if (settled !== handle || query.isPending) return 'checking';
  if (query.isError) return 'unknown';
  return query.data;
}

export type ImageProbe = 'idle' | 'checking' | 'loaded' | 'failed';

/** Tries to load a picture link (after a short pause), so the form can say when it does not point at an image. */
export function useImageProbe(rawUrl: string): ImageProbe {
  const url = useDebounced(rawUrl.trim(), 400);
  const valid = url !== '' && validateAvatarUrl(url) === null;
  const [result, setResult] = useState<{ url: string; status: 'loaded' | 'failed' } | null>(null);

  useEffect(() => {
    if (!valid) return;
    let cancelled = false;
    const image = new Image();
    image.referrerPolicy = 'no-referrer';
    image.onload = () => {
      if (!cancelled) setResult({ url, status: 'loaded' });
    };
    image.onerror = () => {
      if (!cancelled) setResult({ url, status: 'failed' });
    };
    image.src = url;
    return () => {
      cancelled = true;
      image.onload = null;
      image.onerror = null;
    };
  }, [url, valid]);

  if (!valid || rawUrl.trim() !== url) return rawUrl.trim() && validateAvatarUrl(rawUrl) === null ? 'checking' : 'idle';
  return result?.url === url ? result.status : 'checking';
}

/** Moves focus to the first control a form has marked invalid, so the member lands on what to fix. */
export function focusFirstInvalid(form: HTMLElement | null): void {
  form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
}
