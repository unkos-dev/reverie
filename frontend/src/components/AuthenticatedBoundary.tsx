import { Suspense, useEffect, type ReactElement } from "react";
import { Outlet } from "react-router";
import { RelayEnvironmentProvider, usePreloadedQuery, type PreloadedQuery } from "react-relay";

import { fetchSetupStatus } from "@/api/auth";
import { useSessionRecovery } from "@/hooks/useSessionRecovery";
import { queryClient, setUnauthenticatedHandler } from "@/lib/query/client";
import { queryKeys } from "@/lib/query/keys";
import { activeUserEpoch, confirmActiveAccount, useAccountState } from "@/lib/active-user";
import activeUserDocument, {
  type activeUserQuery,
} from "@/lib/relay/__generated__/activeUserQuery.graphql";
import { ViewerProvider } from "@/lib/relay/ViewerProvider";
import { ThemeSync } from "@/lib/theme/ThemeSync";

/**
 * Resolve where an unauthenticated/lapsed session should be sent.
 *
 * Provider-aware: when OIDC is enabled the redirect targets the
 * backend OIDC initiator `/auth/oidc/login`, so a session lapse against
 * a still-live upstream SSO re-authenticates silently. Otherwise it
 * targets the SPA local login form at `/login`. Provider state is read
 * from the cached `GET /auth/setup/status` (shared with the auth
 * screens); any failure to read it falls back to the always-valid local
 * form rather than stranding the user.
 */
async function resolveLoginRedirect(): Promise<string> {
  try {
    const status = await queryClient.query({
      queryKey: queryKeys.auth.setupStatus(),
      queryFn: ({ signal }) => fetchSetupStatus(signal),
      retry: false,
      staleTime: "static",
    });
    return status.oidc_enabled ? "/auth/oidc/login" : "/login";
  } catch {
    return "/login";
  }
}

function ConfirmedViewer({
  queryRef,
}: Readonly<{ queryRef: PreloadedQuery<activeUserQuery> }>): ReactElement {
  const { viewer } = usePreloadedQuery<activeUserQuery>(activeUserDocument, queryRef);
  return (
    <ViewerProvider viewer={viewer}>
      <ThemeSync />
      <Outlet />
    </ViewerProvider>
  );
}

export function AuthenticatedBoundary(): ReactElement | null {
  const state = useAccountState();
  useEffect(() => {
    let active = true;
    setUnauthenticatedHandler(() => {
      const lapseEpoch = activeUserEpoch();
      void resolveLoginRedirect().then((target) => {
        if (active && activeUserEpoch() === lapseEpoch) window.location.assign(target);
      });
    });
    return () => {
      active = false;
      setUnauthenticatedHandler(() => {});
    };
  }, []);

  useSessionRecovery();
  useEffect(() => {
    if (state.status === "idle") void confirmActiveAccount();
  }, [state.status]);

  if (state.status === "error") throw state.error;
  if (state.status !== "confirmed") return null;

  return (
    <RelayEnvironmentProvider key={state.accountId} environment={state.environment}>
      <Suspense fallback={null}>
        <ConfirmedViewer queryRef={state.queryRef} />
      </Suspense>
    </RelayEnvironmentProvider>
  );
}
