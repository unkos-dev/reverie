/**
 * Application-wide TanStack Query client.
 *
 * The `QueryClient` is a module singleton — route loaders import it
 * directly to prefetch via `query`, components share it through the
 * `QueryClientProvider` mounted in `main.tsx`, and a single shared
 * cache means a prefetch in a loader is hot on the component that
 * renders next. Per the JSON-API ADR and the
 * `feedback_industry_standard_default` memory, the auth-failure path
 * funnels through `QueryCache.onError` and `MutationCache.onError` rather
 * than being repeated at every call site.
 *
 * The 401 redirect is wired indirectly via {@link setUnauthenticatedHandler}.
 * Importing `react-router` here would create a cycle: `main.tsx` must
 * mount the `QueryClientProvider` before the router can render, but
 * the router needs the navigate function inside the handler. The
 * `<AuthenticatedBoundary/>` layout route calls `setUnauthenticatedHandler`
 * once on mount, after both providers are alive.
 *
 * Retry policy: the default of `failureCount < 2` keeps transient
 * network noise from surfacing while ensuring `401 Unauthorized` and
 * `403 Forbidden` short-circuit immediately — retrying an auth
 * failure cannot resolve it and only delays the redirect.
 */
import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";

import { ApiError } from "@/api";
import { markSessionLapsed } from "@/lib/active-user";
import { queryKeys } from "./keys";

/**
 * Handler invoked by {@link queryClient}'s cache when a query rejects
 * with an `ApiError` whose status is 401. Stored in module-level
 * mutable state so the route layer can swap in a `useNavigate`-backed
 * implementation once the router is mounted.
 *
 * Default is a no-op — react-query may emit cache errors before the
 * router is alive (e.g. devtools-driven prefetch in tests).
 */
let unauthenticatedHandler: () => void = () => {};

/**
 * Once-guard for {@link invokeUnauthenticatedHandler}. Ensures a lapsed
 * session that trips several queries at once produces a single
 * navigation rather than a burst. Reset whenever a new handler is wired
 * via {@link setUnauthenticatedHandler}.
 */
let redirecting = false;

/**
 * Replace the 401 handler installed on {@link queryClient}'s cache.
 *
 * Called once from the `<AuthenticatedBoundary/>` mount effect with a provider-aware redirect
 * (the OIDC initiator when OIDC is enabled, else the local form `/login`).
 * Subsequent calls (e.g. on route remount during hot reload) replace the
 * previous handler and reset the once-guard so a re-wired tree can navigate
 * again.
 *
 * @param fn - The new handler. Pass a no-op `() => {}` to disable.
 */
export function setUnauthenticatedHandler(fn: () => void): void {
  unauthenticatedHandler = fn;
  redirecting = false;
}

/**
 * Invoke the wired unauthenticated handler at most once per page lifetime.
 *
 * The query and mutation cache 401 branches and `useSessionRecovery` route
 * through here so a lapsed session that trips several requests at once still
 * produces a single navigation. The guard resets when a new handler is wired
 * via {@link setUnauthenticatedHandler} (mount, HMR, test setup).
 */
export function invokeUnauthenticatedHandler(): void {
  if (redirecting) return;
  redirecting = true;
  // The session is dead, so this browser no longer has a confirmed
  // account; per-user caches stop resolving until the next sign-in names
  // one. Without this, an expired session followed by a different account
  // signing in would let the old account's cached presentation seed the
  // new one's first paint.
  markSessionLapsed();
  unauthenticatedHandler();
}

export function clearAuthenticatedQueryCache(): void {
  const setupStatus = queryClient.getQueryCache().find({
    queryKey: queryKeys.auth.setupStatus(),
    exact: true,
  });
  queryClient.removeQueries({ predicate: (query) => query !== setupStatus });
  queryClient.getMutationCache().clear();
}

function redirectOnUnauthorized(err: unknown): void {
  if (err instanceof ApiError && err.status === 401) {
    invokeUnauthenticatedHandler();
  }
}

/**
 * Singleton `QueryClient`. Route loaders import this directly to
 * prefetch via `query`; `<QueryClientProvider client={queryClient}/>` makes
 * the same instance available to components via context.
 */
export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: redirectOnUnauthorized }),
  mutationCache: new MutationCache({ onError: redirectOnUnauthorized }),
  defaultOptions: {
    queries: {
      retry: (count, err) => {
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          return false;
        }
        return count < 2;
      },
      staleTime: 30_000,
    },
  },
});
