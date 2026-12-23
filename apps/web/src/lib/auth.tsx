import { createContext, use, useCallback, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Navigate, useLocation } from 'react-router-dom';
import {
  roleAtLeast,
  tierAtLeast,
  type AuthResult,
  type LoginInput,
  type Me,
  type RegisterInput,
  type Role,
  type Tier,
  type UpdateMeInput,
} from '@guild/shared';
import { ErrorState } from '@/ui/ErrorState.tsx';
import { PageLoader } from '@/ui/Spinner.tsx';
import { UpgradePrompt } from '@/ui/UpgradePrompt.tsx';
import { EmptyState } from '@/ui/EmptyState.tsx';
import { ShieldAlert } from 'lucide-react';
import { ApiError, api, getAuthToken, onUnauthorized, setAuthToken, usesBearerAuth } from './api.ts';
import { queryKeys } from './query.ts';
import { realtime } from './realtime.ts';
import { storage } from './storage.ts';

/**
 * Authentication.
 *
 *   const { user, status, login, logout, updateMe } = useAuth();
 *   const me = useMe();                       // inside the authenticated shell: never null
 *   <RequireRole role="moderator">…</RequireRole>
 *   <RequireTier tier="pro" feature="Live events">…</RequireTier>
 */

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous';

export interface AuthContextValue {
  status: AuthStatus;
  user: Me | null;
  /** Set when the session could not be checked (offline, server down). `user` is then null. */
  error: ApiError | null;
  login: (input: LoginInput) => Promise<Me>;
  register: (input: RegisterInput) => Promise<Me>;
  logout: () => Promise<void>;
  /** Re-fetch the signed-in member (after something changed their tier, credits, XP…). */
  refresh: () => Promise<Me | null>;
  /** PATCH /api/me and update the cached member with the server's answer. */
  updateMe: (input: UpdateMeInput) => Promise<Me>;
  /** Merge fields into the cached member without a request (e.g. XP from a realtime event). */
  patchUser: (patch: Partial<Me>) => void;
  /** True right after an explicit sign-out, so guards send the visitor to /login without a return path. */
  signedOut: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * A sign-out the server has not heard about yet.
 *
 * Signing out has to work without a connection, but in a browser the session is an httpOnly cookie that
 * this code cannot remove: if the request fails, the cookie would sign the next person in as soon as the
 * device is online again. So the intent is written down before the request and erased only when the server
 * confirmed it. While it is written down nobody is signed in on this device, whatever cookie is still there,
 * and the request is sent again before the server is asked who is signed in.
 */
const PENDING_SIGN_OUT_KEY = 'auth.pendingSignOut';

interface PendingSignOut {
  /** the bearer token of the session to end (native shells); null when the session is the cookie */
  token: string | null;
}

const endSession = (token: string | null): Promise<unknown> =>
  api.post<unknown>('/auth/logout', undefined, token ? { headers: { Authorization: `Bearer ${token}` } } : undefined);

/** Sends a sign-out that is still owed to the server. Resolves to false while it could not be delivered. */
export async function finishPendingSignOut(): Promise<boolean> {
  const pending = storage.get<PendingSignOut | null>(PENDING_SIGN_OUT_KEY, null);
  if (!pending) return true;
  try {
    await endSession(pending.token);
  } catch {
    return false;
  }
  storage.remove(PENDING_SIGN_OUT_KEY);
  return true;
}

async function fetchMe(signal?: AbortSignal): Promise<Me | null> {
  // Until the server has ended the session this device signed out of, its cookie proves nothing.
  if (!(await finishPendingSignOut())) return null;
  try {
    return await api.get<Me>('/auth/me', { signal });
  } catch (error) {
    if (error instanceof ApiError && (error.code === 'unauthorized' || error.status === 401)) {
      if (usesBearerAuth()) setAuthToken(null);
      return null;
    }
    throw error;
  }
}

export interface AuthProviderProps {
  children: ReactNode;
  /** Connect the realtime stream while signed in. Disabled in unit tests. */
  connectRealtime?: boolean;
}

export function AuthProvider({ children, connectRealtime = true }: AuthProviderProps) {
  const queryClient = useQueryClient();
  const signedOutRef = useRef(false);

  const query = useQuery<Me | null, ApiError>({
    queryKey: queryKeys.me,
    queryFn: ({ signal }) => fetchMe(signal),
    staleTime: 60_000,
  });

  const user = query.data ?? null;
  const status: AuthStatus = query.isPending ? 'loading' : user ? 'authenticated' : 'anonymous';
  const userId = user?.id ?? null;

  // The session ended under us (expired, revoked, signed out elsewhere).
  useEffect(
    () =>
      onUnauthorized(() => {
        queryClient.setQueryData<Me | null>(queryKeys.me, null);
      }),
    [queryClient],
  );

  useEffect(() => {
    if (!connectRealtime || !userId) return;
    realtime.start();
    return () => realtime.stop();
  }, [connectRealtime, userId]);

  // The server sends "me.updated" whenever the member's own record changes (tier, AI credits, XP, profile),
  // whoever changed it; a reconnect may have missed one. Either way, read the member again.
  useEffect(() => {
    if (!userId) return;
    const refetch = () => void queryClient.invalidateQueries({ queryKey: queryKeys.me });
    const unsubscribe = realtime.subscribe('me.updated', refetch);
    const forget = realtime.onReconnect(refetch);
    return () => {
      unsubscribe();
      forget();
    };
  }, [queryClient, userId]);

  const establish = useCallback(
    (result: AuthResult): Me => {
      if (usesBearerAuth()) setAuthToken(result.token);
      // The server just started a new session and replaced the cookie: nothing is owed for the old one.
      storage.remove(PENDING_SIGN_OUT_KEY);
      signedOutRef.current = false;
      queryClient.setQueryData<Me | null>(queryKeys.me, result.user);
      return result.user;
    },
    [queryClient],
  );

  const login = useCallback(
    async (input: LoginInput) => {
      // End the session of whoever signed out here while offline before starting the next one.
      await finishPendingSignOut();
      return establish(await api.post<AuthResult>('/auth/login', input));
    },
    [establish],
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      await finishPendingSignOut();
      return establish(await api.post<AuthResult>('/auth/register', input));
    },
    [establish],
  );

  const logout = useCallback(async () => {
    signedOutRef.current = true;
    // Signing out always works on this device, even offline. Whether the server heard is another matter:
    // the intent is recorded first and erased only when the server confirmed it (see PENDING_SIGN_OUT_KEY).
    storage.set<PendingSignOut>(PENDING_SIGN_OUT_KEY, { token: usesBearerAuth() ? getAuthToken() : null });
    await finishPendingSignOut();
    setAuthToken(null);
    await queryClient.cancelQueries();
    queryClient.setQueryData<Me | null>(queryKeys.me, null);
    // Drop everything that belonged to the member; keep the public config and catalog.
    queryClient.removeQueries({
      predicate: (q) => {
        const root = q.queryKey[0];
        return root !== 'auth' && root !== queryKeys.config[0] && root !== queryKeys.catalog[0];
      },
    });
  }, [queryClient]);

  const refresh = useCallback(async () => {
    const result = await query.refetch();
    return result.data ?? null;
  }, [query]);

  const updateMe = useCallback(
    async (input: UpdateMeInput) => {
      const next = await api.patch<Me>('/me', input);
      queryClient.setQueryData<Me | null>(queryKeys.me, next);
      return next;
    },
    [queryClient],
  );

  const patchUser = useCallback(
    (patch: Partial<Me>) => {
      queryClient.setQueryData<Me | null>(queryKeys.me, (current) => (current ? { ...current, ...patch } : current));
    },
    [queryClient],
  );

  const error = !user && query.isError ? query.error : null;
  const signedOut = signedOutRef.current && !user;

  const value = useMemo<AuthContextValue>(
    () => ({ status, user, error, login, register, logout, refresh, updateMe, patchUser, signedOut }),
    [status, user, error, login, register, logout, refresh, updateMe, patchUser, signedOut],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthContextValue {
  const context = use(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}

/** The signed-in member. Only for components rendered inside <RequireAuth> (every feature `routes` entry is). */
export function useMe(): Me {
  const { user } = useAuth();
  if (!user) throw new Error('useMe must be used inside <RequireAuth>');
  return user;
}

// ---------------------------------------------------------------------------
// Where to go after signing in
// ---------------------------------------------------------------------------

/** Accepts only same-app paths, so `?next=` can never send a member to another site. */
export function safeNextPath(next: string | null | undefined): string | null {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return null;
  if (/^\/(login|register)(\/|\?|#|$)/.test(next)) return null;
  return next;
}

/** Members who have not finished onboarding go to /welcome; everyone else to `next` or /home. */
export function postAuthPath(user: Pick<Me, 'onboarded'>, next?: string | null): string {
  if (!user.onboarded) return '/welcome';
  return safeNextPath(next) ?? '/home';
}

// ---------------------------------------------------------------------------
// Guards
// ---------------------------------------------------------------------------

/** Renders children for signed-in members; sends everyone else to /login and brings them back afterwards. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status, user, error, refresh, signedOut } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <PageLoader label="Opening your account" />;

  if (!user && error) {
    return (
      <div className="grid min-h-dvh place-items-center p-6">
        <ErrorState
          title="We could not reach the server"
          error={error}
          onRetry={() => void refresh()}
        />
      </div>
    );
  }

  if (!user) {
    const here = location.pathname + location.search + location.hash;
    const next = signedOut ? null : safeNextPath(here);
    return <Navigate to={next && next !== '/home' ? `/login?next=${encodeURIComponent(next)}` : '/login'} replace />;
  }

  return <>{children}</>;
}

/** For public pages such as the landing page and the auth screens: signed-in visitors skip them. */
export function RedirectIfAuthenticated({ children, next }: { children: ReactNode; next?: string | null }) {
  const { status, user } = useAuth();
  if (status === 'loading') return <PageLoader label="Loading" />;
  if (user) return <Navigate to={postAuthPath(user, next)} replace />;
  return <>{children}</>;
}

export interface RequireRoleProps {
  role: Role;
  children: ReactNode;
  /** Rendered instead of the default "not available" state. */
  fallback?: ReactNode;
}

/** Renders children only for members whose role is at least `role` (member < moderator < admin). */
export function RequireRole({ role, children, fallback }: RequireRoleProps) {
  const user = useMe();
  if (roleAtLeast(user.role, role)) return <>{children}</>;
  if (fallback !== undefined) return <>{fallback}</>;
  return (
    <EmptyState
      icon={ShieldAlert}
      headingLevel={1}
      title="This area is for the team"
      description="You are signed in, but your account does not have access to this page."
      action={{ label: 'Back to home', to: '/home' }}
    />
  );
}

export interface RequireTierProps {
  tier: Tier;
  children: ReactNode;
  /** What is being unlocked, in the member's words: "Live events", "This lesson". */
  feature?: string;
  /** Rendered instead of the default upgrade prompt. */
  fallback?: ReactNode;
}

/** Renders children for members on `tier` or above (free < pro < elite); otherwise an upgrade prompt linking to /upgrade. */
export function RequireTier({ tier, children, feature, fallback }: RequireTierProps) {
  const user = useMe();
  if (tierAtLeast(user.tier, tier)) return <>{children}</>;
  if (fallback !== undefined) return <>{fallback}</>;
  return <UpgradePrompt tier={tier} feature={feature} />;
}

/** Non-rendering checks for conditional UI (locks, hidden menu items). */
export function useAccess(): { hasTier: (tier: Tier) => boolean; hasRole: (role: Role) => boolean } {
  const { user } = useAuth();
  return useMemo(
    () => ({
      hasTier: (tier: Tier) => (user ? tierAtLeast(user.tier, tier) : false),
      hasRole: (role: Role) => (user ? roleAtLeast(user.role, role) : false),
    }),
    [user],
  );
}
