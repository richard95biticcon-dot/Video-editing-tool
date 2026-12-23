import { useMutation, useQuery, useQueryClient, type UseMutationResult, type UseQueryResult } from '@tanstack/react-query';
import type { BillingInterval, BillingRedirect, Membership, PaidTier, RedeemResult } from '@guild/shared/billing';
import { api, type ApiError } from '@/lib/api.ts';
import { useAuth } from '@/lib/auth.tsx';
import { useRealtime, useRealtimeReconnect } from '@/lib/realtime.ts';
import { leaveTo } from './navigate.ts';

export const billingKeys = {
  all: ['billing'] as const,
  membership: ['billing', 'membership'] as const,
};

/** The member's plan and what it rests on (GET /api/billing/membership). Stays current through realtime hints. */
export function useMembership(): UseQueryResult<Membership, ApiError> {
  const queryClient = useQueryClient();
  const refetch = (): void => void queryClient.invalidateQueries({ queryKey: billingKeys.membership });
  useRealtime('billing.*', refetch);
  useRealtimeReconnect(refetch);
  return useQuery<Membership, ApiError>({
    queryKey: billingKeys.membership,
    queryFn: ({ signal }) => api.get<Membership>('/billing/membership', { signal }),
  });
}

/** Starts a Stripe Checkout for a plan and sends the member there. Nothing is charged before they confirm on Stripe. */
export function useCheckout(): UseMutationResult<BillingRedirect, ApiError, { tier: PaidTier; interval: BillingInterval }> {
  return useMutation<BillingRedirect, ApiError, { tier: PaidTier; interval: BillingInterval }>({
    mutationFn: (plan) => api.post<BillingRedirect>('/billing/checkout', plan),
    onSuccess: ({ url }) => leaveTo(url),
  });
}

/** Opens the Stripe customer portal (payment method, invoices, plan changes, cancellation). */
export function usePortal(): UseMutationResult<BillingRedirect, ApiError, void> {
  return useMutation<BillingRedirect, ApiError, void>({
    mutationFn: () => api.post<BillingRedirect>('/billing/portal'),
    onSuccess: ({ url }) => leaveTo(url),
  });
}

/** After returning from Checkout: asks the server to read the result from Stripe instead of waiting for the webhook. */
export function useConfirmCheckout(): UseMutationResult<Membership, ApiError, string> {
  const queryClient = useQueryClient();
  const { refresh } = useAuth();
  return useMutation<Membership, ApiError, string>({
    mutationFn: (sessionId) => api.post<Membership>('/billing/checkout/confirm', { sessionId }),
    onSuccess: (membership) => {
      queryClient.setQueryData(billingKeys.membership, membership);
      void refresh();
    },
  });
}

export function useRedeemCode(): UseMutationResult<RedeemResult, ApiError, string> {
  const queryClient = useQueryClient();
  const { refresh } = useAuth();
  return useMutation<RedeemResult, ApiError, string>({
    mutationFn: (code) => api.post<RedeemResult>('/billing/redeem', { code }),
    onSuccess: (result) => {
      queryClient.setQueryData(billingKeys.membership, result.membership);
      // The plan just changed: everything that was locked may be open now.
      void refresh();
    },
  });
}
